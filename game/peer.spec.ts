// SPDX-License-Identifier: AGPL-3.0-or-later

import { execFileSync } from "node:child_process";
import { chromium, expect, test, webkit, type Page, type Route } from "@playwright/test";
import type { Mode } from "../connection-test/signal.ts";
import type { Hooks } from "./peer.ts";

// Exercise the transport independently of the lobby, using the real signaling
// service and a fresh browser document for every guest.
async function connect(page: Page, url: string, mode: Mode = "lan") {
  const bundle = execFileSync("bun", ["build", "game/peer.ts", "--target=browser"]);
  await page.route(
    (path) => path.pathname === "/1000km/",
    (route) =>
      route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Peer</title>" }),
  );
  await page.route("**/peer.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: bundle }),
  );
  await page.goto(url);
  return page.evaluateHandle(async (network) => {
    const moduleUrl = "/peer.js";
    const peer: typeof import("./peer.ts") = await import(moduleUrl);
    const events: unknown[] = [];
    const hooks: Hooks = {
      open: () => events.push("open"),
      close: (reason) => events.push(reason),
      message: (value) => events.push(value),
    };
    const link = peer.hasInvite(location.href)
      ? peer.join(location.href, hooks)
      : peer.invite(network, (link) => events.push(link), hooks);
    return { events, link };
  }, mode);
}

test("the hosted game publishes invitations under the game path", async ({ page }) => {
  // Keep the entire test on this machine, including the production host branch.
  await page.route("https://games.gehri.xyz/**", (route) => route.abort());
  const offer = page.waitForRequest((request) => request.method() === "POST");
  await connect(page, "https://games.gehri.xyz/1000km/");
  expect((await offer).url()).toBe("https://games.gehri.xyz/1000km/_signal/");
});

test("one scan opens a private two-way link that keeps working without signaling", async ({
  page,
  browserName,
}) => {
  const mode = browserName === "chromium" ? "lan" : "internet";
  const guestBrowser = await (browserName === "chromium" ? webkit : chromium).launch();
  try {
    const guestPage = await guestBrowser.newPage();
    const offer = page.waitForRequest((request) => request.method() === "POST");
    const host = await connect(page, "/1000km/?private=host#settings", mode);
    await expect
      .poll(() => host.evaluate((p) => p.events[0]), { timeout: 15_000 })
      .toMatch(/^http:\/\/[^/]+\/1000km\/#join=[a-f0-9]{32}$/);
    expect((await offer).postDataJSON().mode).toBe(mode);
    const url = await host.evaluate((p) => p.events[0] as string);
    const guest = await connect(guestPage, url);
    await expect.poll(() => guest.evaluate((p) => p.events), { timeout: 18_000 }).toEqual(["open"]);
    await expect.poll(() => host.evaluate((p) => p.events)).toEqual([url, "open"]);

    const other = await connect(await guestBrowser.newPage(), url);
    await expect.poll(() => other.evaluate((p) => p.events)).toEqual(["expired"]);
    await page.route("**/*", (route) => route.abort());
    await guestPage.route("**/*", (route) => route.abort());
    await host.evaluate((p) => p.link.send({ hand: [3, 5], revision: 1 }));
    await expect
      .poll(() => guest.evaluate((p) => p.events))
      .toEqual(["open", { hand: [3, 5], revision: 1 }]);
    await guest.evaluate((p) => p.link.send({ card: 5, revision: 1 }));
    await expect
      .poll(() => host.evaluate((p) => p.events.at(-1)))
      .toEqual({ card: 5, revision: 1 });
    await guest.evaluate((p) => p.link.close());
    await expect
      .poll(() => host.evaluate((p) => p.events.at(-1)), { timeout: 12_000 })
      .toBe("closed");
  } finally {
    await guestBrowser.close();
  }
});

test("an unused invitation expires locally after five minutes", async ({ page }) => {
  await page.clock.install();
  const host = await connect(page, "/1000km/");
  await expect.poll(() => host.evaluate((p) => p.events[0])).toContain("#join=");
  await page.clock.fastForward(300_100);
  await expect.poll(() => host.evaluate((p) => p.events[1]), { timeout: 1000 }).toBe("expired");
});

test("canceling an invite stops that host and an abandoned scan times out", async ({
  page,
  context,
}) => {
  const host = await connect(page, "/1000km/");
  await expect.poll(() => host.evaluate((p) => p.events[0])).toContain("#join=");
  const url = await host.evaluate((p) => {
    p.link.close();
    p.link.close();
    return p.events[0] as string;
  });
  const guestPage = await context.newPage();
  await guestPage.clock.install();
  const answer = guestPage.waitForResponse((response) => response.request().method() === "PUT");
  const guest = await connect(guestPage, url);
  expect((await answer).status()).toBe(204);
  await guestPage.clock.fastForward(26_000);
  await expect.poll(() => guest.evaluate((p) => p.events), { timeout: 1000 }).toEqual(["failed"]);
  expect(await host.evaluate((p) => p.events)).toEqual([url, "closed"]);
});

test("both sides refuse relay candidates before accepting an offer or answer", async ({
  page,
  context,
}) => {
  async function markAsRelay(route: Route) {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    if (response.status() === 204) return route.fulfill({ response });
    const signal = await response.json();
    // Mark local addresses as relay candidates without contacting a relay.
    signal.sdp = signal.sdp.replaceAll(" typ host", " typ relay");
    await route.fulfill({ json: signal });
  }
  await page.route("**/_signal/*/answer", markAsRelay);
  const host = await connect(page, "/1000km/");
  await expect.poll(() => host.evaluate((p) => p.events[0])).toContain("#join=");
  const url = await host.evaluate((p) => p.events[0] as string);
  const guestPage = await context.newPage();
  await guestPage.route("**/_signal/*", markAsRelay);
  const guest = await connect(guestPage, url);
  await expect.poll(() => guest.evaluate((p) => p.events)).toEqual(["failed"]);
  expect(await host.evaluate((p) => p.events)).toEqual([url]);
  await connect(await context.newPage(), url);
  await expect.poll(() => host.evaluate((p) => p.events)).toEqual([url, "failed"]);
});

test("the host notices an idle guest leaving without an explicit goodbye", async ({
  page,
  browserName,
}) => {
  const guestBrowser = await (browserName === "chromium" ? webkit : chromium).launch();
  try {
    const host = await connect(page, "/1000km/");
    await expect.poll(() => host.evaluate((p) => p.events[0])).toContain("#join=");
    const url = await host.evaluate((p) => p.events[0] as string);
    const guestPage = await guestBrowser.newPage();
    await connect(guestPage, url);
    await expect
      .poll(() => host.evaluate((p) => p.events), { timeout: 15_000 })
      .toEqual([url, "open"]);
    await guestPage.close();
    await expect
      .poll(() => host.evaluate((p) => p.events[2]), { timeout: 18_000 })
      .toMatch(/^(failed|closed)$/);
  } finally {
    await guestBrowser.close();
  }
});
