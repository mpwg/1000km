// SPDX-License-Identifier: AGPL-3.0-or-later

import { chromium, expect, test, webkit, type Page } from "@playwright/test";
import decodeQR from "qr/decode.js";

const start = (page: Page) => page.getByRole("button", { name: "Start rally" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  await expect(page.locator("header a")).toBeInViewport();
}
async function turn(page: Page) {
  const board = page.locator("[data-revision]");
  const revision = await board.getAttribute("data-revision");
  const route = page
    .locator(
      '[data-route="fast"], [data-route="yield"], [data-route="charge"], [data-route="swap"], [data-route="install"]',
    )
    .first();
  await route.press("Enter");
  await expect(board).not.toHaveAttribute("data-revision", revision!);
}
test("a mobile offline rally resumes the same hand, finishes by keyboard, and restarts in German", async ({
  page,
  context,
}, info) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/1000km/");
  await expect(start(page)).toBeVisible();
  await fits(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.close();
  await context.setOffline(true);
  const offline = await context.newPage();
  await offline.setViewportSize({ width: 375, height: 812 });
  await offline.goto("/1000km/");
  await button(offline, "4").click();
  await button(offline, "Teams").click();
  await offline.screenshot({ path: info.outputPath("mobile-grid.png"), fullPage: true });
  await start(offline).press("Enter");
  await expect(offline.locator("[data-side]")).toHaveCount(2);
  const cards = offline.locator("[data-card]");
  await expect(cards).toHaveCount(5);
  await cards.nth(1).press("Enter");
  await expect(cards.nth(1)).toHaveAttribute("aria-pressed", "true");
  await turn(offline);
  await expect(offline.locator('[data-actor="0"]')).toBeVisible();
  const codes = () => cards.evaluateAll((nodes) => nodes.map((el) => el.getAttribute("data-card")));
  const hand = await codes();
  const rev = await offline.locator("[data-revision]").getAttribute("data-revision");
  await button(offline, "Settings").click();
  await button(offline, "Deutsch").click();
  await offline.screenshot({ path: info.outputPath("settings.png"), fullPage: true });
  await offline.keyboard.press("Escape");
  await expect(button(offline, "Einstellungen")).toBeFocused();
  await expect(offline.getByRole("link", { name: "Alle Spiele" })).toHaveAttribute(
    "href",
    "https://games.gehri.xyz/",
  );
  await offline.reload();
  await expect(offline.locator("[data-revision]")).toHaveAttribute("data-revision", rev!);
  expect(await codes()).toEqual(hand);
  await expect(offline.locator("html")).toHaveAttribute("lang", "de");
  await offline.setViewportSize({ width: 320, height: 650 });
  await fits(offline);
  await offline.screenshot({ path: info.outputPath("hand.png"), fullPage: true });
  await offline.setViewportSize({ width: 812, height: 375 });
  await fits(offline);
  await offline.setViewportSize({ width: 390, height: 844 });
  for (let i = 0; i < 24; i++) {
    await offline.locator('[data-actor="0"],[data-results]').first().waitFor();
    if (await offline.locator("[data-results]").count()) break;
    await turn(offline);
  }
  await expect(button(offline, "Revanche")).toBeEnabled();
  await offline.screenshot({ path: info.outputPath("results.png"), fullPage: true });
  await button(offline, "Revanche").press("Enter");
  await expect(cards).toHaveCount(5);
  await expect(offline.locator("[data-side]")).toHaveCount(2);
});

test("a stale tab cannot replace a newer turn or silently erase a saved rally", async ({
  page,
  context,
}) => {
  await page.goto("/1000km/");
  await start(page).click();
  await expect(page.locator("[data-revision='0']")).toBeVisible();
  const other = await context.newPage();
  await other.goto("/1000km/");
  await expect(other.locator("[data-revision='0']")).toBeVisible();
  await page
    .locator("[data-card=eco], [data-card=boost], [data-card=empty], [data-card=spare]")
    .first()
    .click();
  await page.locator("[data-route=safe]").dblclick();
  await expect(page.locator("[data-revision='2']")).toBeVisible();
  await other.locator("[data-route=fast]").click();
  await expect(other.getByRole("alert")).toContainText("tab");
  await other.reload();
  await expect(other.locator("[data-revision='2']")).toBeVisible();
});

async function scan(host: Page, guest: Page, driver: number) {
  await button(host, `Invite driver ${driver}`).click();
  const img = host.getByRole("img", { name: "Invitation QR code" });
  await expect(img).toBeVisible({ timeout: 15000 });
  const pixels = await img.evaluate(async (el: HTMLImageElement) => {
    await el.decode();
    const canvas = document.createElement("canvas");
    const width = (canvas.width = el.naturalWidth);
    const height = (canvas.height = el.naturalHeight);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(el, 0, 0);
    return { width, height, data: Array.from(ctx.getImageData(0, 0, width, height).data) };
  });
  const url = decodeQR({ ...pixels, data: Uint8Array.from(pixels.data) });
  expect(new URL(url).pathname).toBe("/1000km/");
  await guest.goto(url);
  await expect(guest.locator(`[data-seat="${driver - 1}"]`)).toBeVisible({ timeout: 20000 });
  await expect(img).toBeHidden();
}

test("four direct seats complete an individual rally and vote for one rematch", async ({
  page: host,
  browserName,
}) => {
  test.setTimeout(110_000);
  const other = await (browserName === "chromium" ? webkit : chromium).launch();
  try {
    await host.goto("/1000km/");
    await button(host, "4").click();
    const pages = [host];
    for (const seat of [2, 3, 4]) {
      const guest = await other.newPage({ locale: "en-US", viewport: { width: 390, height: 844 } });
      pages.push(guest);
      await scan(host, guest, seat);
    }
    await start(host).click();
    for (const p of pages) {
      await expect(p.locator("[data-side]")).toHaveCount(4);
      await expect(p.locator("[data-card]")).toHaveCount(5);
    }
    for (let i = 0; i < 65; i++) {
      await expect(host.locator(`[data-revision="${i}"]`)).toBeVisible();
      if (await host.locator("[data-results]").count()) break;
      const actor = Number(await host.locator("[data-actor]").getAttribute("data-actor"));
      const active = pages[actor];
      await expect(active.locator(`[data-revision="${i}"]`)).toBeVisible();
      await turn(active);
    }
    for (const p of pages) await expect(button(p, "Rematch")).toBeVisible();
    const scores = await Promise.all(pages.map((p) => p.locator("[data-score]").allTextContents()));
    expect(scores[0]).toHaveLength(4);
    for (const list of scores) expect(list).toEqual(scores[0]);
    for (const p of pages.slice(1)) await button(p, "Rematch").click();
    await expect(button(host, "Rematch")).toBeEnabled();
    await button(host, "Rematch").click();
    for (const p of pages)
      await expect(p.locator('[data-actor="1"][data-revision="0"]')).toBeVisible();
  } finally {
    await other.close();
  }
});

test("a mixed four-seat race pauses after a move and a fresh QR returns the same private hand", async ({
  page: host,
  browserName,
}, info) => {
  test.setTimeout(70000);
  const other = await (browserName === "chromium" ? webkit : chromium).launch();
  try {
    await host.goto("/1000km/");
    await button(host, "4").click();
    if (browserName === "webkit") await button(host, "Teams").click();
    const guest = await other.newPage();
    await scan(host, guest, 2);
    await start(host).click();
    await turn(host);
    await expect(guest.locator("[data-actor='1']")).toBeVisible();
    const hand = await guest.locator("[data-card]").allTextContents();
    await guest.close();
    await expect(button(host, "Invite driver 2")).toBeVisible({ timeout: 18000 });
    await host.screenshot({ path: info.outputPath("paused.png"), fullPage: true });
    await host.reload();
    const back = await other.newPage();
    await scan(host, back, 2);
    await expect(back.locator("[data-actor='1'][data-revision='1']")).toBeVisible();
    expect(await back.locator("[data-card]").allTextContents()).toEqual(hand);
    await turn(back);
    await expect(host.locator("[data-revision='1']")).toHaveCount(0);
  } finally {
    await other.close();
  }
});

test("the entire four-driver board and next move fit a laptop without scrolling", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/1000km/");
  await button(page, "4").click();
  await start(page).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: info.outputPath("desktop.png"), fullPage: true });
  await expect(page.locator("[data-route=fast]")).toBeInViewport({ ratio: 1, timeout: 800 });
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.locator("[data-route=fast]")).toBeInViewport({ ratio: 1, timeout: 800 });
  await expect(page.locator(".score").first()).toBeVisible({ timeout: 800 });
  await fits(page);
});

test("resuming a team counter preserves the decision and ignores a repeated tap", async ({
  page: host,
  browserName,
}, info) => {
  test.setTimeout(80000);
  const other = await (browserName === "chromium" ? webkit : chromium).launch();
  try {
    await host.goto("/1000km/");
    await expect(start(host)).toBeVisible();
    // Seat 3 has just played Flat battery against team B, with seat 4 due next.
    await host.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const db = indexedDB.open("1000km:rally");
          db.onsuccess = () => {
            const tx = db.result.transaction("saves", "readwrite");
            tx.objectStore("saves").put(
              {
                schema: 1,
                id: "0123456789abcdef0123456789abcdef",
                bots: [false, true, true, false],
                votes: [],
                record: {
                  count: 4,
                  teams: true,
                  start: 0,
                  seed: 6,
                  moves: [
                    [0, 0],
                    [1, 0],
                    [2, 6],
                  ],
                },
              },
              "current",
            );
            tx.oncomplete = () => {
              db.result.close();
              resolve();
            };
            tx.onabort = () => reject(tx.error);
          };
          db.onerror = () => reject(db.error);
        }),
    );
    await host.reload();
    const guest = await other.newPage({ locale: "de-CH", viewport: { width: 375, height: 812 } });
    await scan(host, guest, 4);
    await expect(guest.locator("[data-route=yield]")).toHaveText("Weiter");
    await expect(host.locator("[data-route]")).toHaveCount(0);
    await guest.close();
    const back = await other.newPage({ locale: "de-CH", viewport: { width: 375, height: 812 } });
    await expect(button(host, "Invite driver 4")).toBeVisible({ timeout: 20000 });
    await scan(host, back, 4);
    await expect(back.locator("[data-route=yield]")).toBeVisible();
    await expect(back.locator("[data-card=boost]")).toBeDisabled();
    await back.locator("[data-card=station]").click();
    await back.screenshot({ path: info.outputPath("reaction.png"), fullPage: true });
    await back.locator("[data-route=install]").dblclick();
    await expect(host.locator("[data-actor='3'][data-revision='4']")).toBeVisible();
    await expect(back.locator("[data-side='1']")).toContainText("Dauerschutz");
    await expect(back.locator("[data-route=yield]")).toHaveCount(0);
  } finally {
    await other.close();
  }
});

test("leaving a rally asks for confirmation, then resets to the clean game URL", async ({
  page,
}) => {
  await page.goto("/1000km/");
  await start(page).click();
  await expect(page.locator("[data-revision='0']")).toBeVisible();
  await button(page, "Settings").click();
  await button(page, "End rally").click();
  await button(page, "Cancel").click();
  await expect(page.locator("[data-revision='0']")).toBeVisible();
  await button(page, "Settings").click();
  await button(page, "End rally").click();
  await button(page, "End rally").click();
  await expect(start(page)).toBeVisible();
  await expect(page).toHaveURL(/\/1000km\/$/, { timeout: 1000 });
  await page.reload();
  await expect(start(page)).toBeVisible();
});

test("touch play advances the car, respects reduced motion and saves a muted three-driver game", async ({
  browser,
  browserName,
}, info) => {
  test.setTimeout(65000);
  const phone = await browser.newPage({
    locale: "de-CH",
    isMobile: true,
    hasTouch: true,
    viewport: browserName === "webkit" ? { width: 390, height: 844 } : { width: 360, height: 800 },
  });
  try {
    await phone.goto("/1000km/");
    await button(phone, "3").tap();
    await button(phone, "Einstellungen").tap();
    await phone.getByLabel("Lautstärke").fill("0");
    await button(phone, "Schließen").tap();
    await button(phone, "Rallye starten").tap();
    await expect(phone.locator("[data-side]")).toHaveCount(3);
    await phone.locator("[data-route=fast]").tap();
    await expect(phone.locator("[data-side='0'] .vehicle")).not.toHaveCSS("left", "0px");
    await expect(phone.locator("[data-side='0'] .vehicle")).toHaveCSS("animation-name", "advance", {
      timeout: 500,
    });
    await phone.emulateMedia({ reducedMotion: "reduce" });
    await expect(phone.locator("[data-side='0'] .vehicle")).toHaveCSS("animation-name", "none");
    await phone.route("https://games.gehri.xyz/", (route) =>
      route.fulfill({ contentType: "text/html", body: "<!doctype html><title>All games</title>" }),
    );
    await phone.getByRole("link", { name: "Alle Spiele" }).tap();
    await phone.waitForURL("https://games.gehri.xyz/");
    await phone.goBack();
    await expect(phone.locator("[data-side]")).toHaveCount(3);
    await button(phone, "Einstellungen").tap();
    await expect(phone.getByLabel("Lautstärke")).toHaveValue("0");
    await button(phone, "Schließen").tap();
    for (let i = 0; i < 30; i++) {
      await phone.locator('[data-actor="0"],[data-results]').first().waitFor();
      if (await phone.locator("[data-results]").count()) break;
      const before = await phone.locator("[data-revision]").getAttribute("data-revision");
      const best = phone.locator('[data-card="boost"]:enabled, [data-card="station"]:enabled');
      if (await best.count()) await best.first().tap();
      const action = phone.locator("[data-route]:not([data-route=yield])").first();
      if (await action.count()) await action.tap();
      else await phone.locator("[data-route=yield]").tap();
      await expect(phone.locator("[data-revision]")).not.toHaveAttribute("data-revision", before!);
    }
    await expect(phone.locator("[data-score]")).toHaveCount(3);
    await phone.screenshot({ path: info.outputPath("touch-finish.png"), fullPage: true });
    await button(phone, "Revanche").tap();
    await expect(phone.locator("[data-side]")).toHaveCount(3);
  } finally {
    await phone.close();
  }
});

test("the browser's tap count cannot suppress a new turn after another driver acted", async ({
  page,
}) => {
  await page.goto("/1000km/");
  await start(page).click();
  await page.locator("[data-card]:not(.station)").first().click();
  await page.locator("[data-route=safe]").click();
  await expect(page.locator("[data-actor='0'][data-revision='2']")).toBeVisible();
  // Chromium can keep counting quick taps at the same coordinates across
  // separate turns, even after the host has acknowledged both players.
  await page.locator("[data-route=fast]").dispatchEvent("click", { detail: 2 });
  await expect(page.locator("[data-revision='2']")).toHaveCount(0, { timeout: 1000 });
});
