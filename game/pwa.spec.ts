// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";

test("the installed rally cold-starts offline without claiming neighboring paths", async ({
  page,
  request,
  context,
}) => {
  const response = await request.get("/1000km?from=shelf");
  expect(response.status()).toBe(200);
  expect(new URL(response.url()).pathname + new URL(response.url()).search).toBe(
    "/1000km/?from=shelf",
  );
  await page.goto("/1000km/");
  const manifestURL = await page
    .locator("link[rel=manifest]")
    .evaluate((link: HTMLLinkElement) => link.href);
  const manifest = await request.get(manifestURL);
  expect(manifest.headers()["content-type"]).toContain("application/manifest+json");
  const { start_url, id, scope, icons, games } = await manifest.json();
  for (const relative of [start_url, id, scope]) {
    expect(new URL(relative, manifestURL).pathname).toBe("/1000km/");
  }
  expect(games.de).toBeTruthy();
  expect(games.en).toBeTruthy();
  for (const size of [192, 512]) {
    const icon = icons.find((item: { sizes: string }) => item.sizes === `${size}x${size}`);
    const url = new URL(icon.src, manifestURL);
    expect(url.pathname.startsWith("/1000km/")).toBe(true);
    expect(
      await page.evaluate(async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return [image.naturalWidth, image.naturalHeight];
      }, url.href),
    ).toEqual([size, size]);
  }
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(
    page.url(),
  );
  for (const path of ["/1000km/unknown", "/1000km/connection-test/", "/1000km2/"]) {
    expect(await page.evaluate(async (url) => (await fetch(url)).status, path)).toBe(404);
  }
  await page.close();
  await context.setOffline(true);
  const offline = await context.newPage();
  const failed: string[] = [];
  offline.on("requestfailed", (request) => failed.push(request.url()));
  await offline.goto("/1000km/?from=shelf");
  await expect(offline.locator('a[href="https://games.gehri.xyz/"]').first()).toBeVisible();
  const notices = await offline.evaluate(async () => (await fetch("./THIRD-PARTY.txt")).text());
  expect(notices).toBe(readFileSync("THIRD-PARTY.txt", "utf8"));
  const fonts = await offline.evaluate(async () => {
    const loaded = await Promise.all(Array.from(document.fonts, (font) => font.load()));
    return loaded.map((face) => face.status);
  });
  expect(fonts.length).toBeGreaterThan(0);
  expect(fonts.every((state) => state === "loaded")).toBe(true);
  expect(failed).toEqual([]);
});

test("an online start repairs a dropped shell before the next offline launch", async ({
  context,
  page,
}) => {
  await page.goto("/1000km/");
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(async () => {
    for (const name of await caches.keys()) {
      await caches.delete(name);
    }
  });
  await page.reload();
  await expect(page.locator('a[href="https://games.gehri.xyz/"]').first()).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('a[href="https://games.gehri.xyz/"]').first()).toBeVisible();
  expect(await page.evaluate(async () => (await fetch("./icon-512.png")).ok)).toBe(true);
});

// Model an unsaved turn in each tab, independently of the actual lobby UI.
function playTurn({ VERSION, registerOffline, WASM_URL }: typeof import("./offline.ts")) {
  document.title = VERSION;
  let saved = false;
  const update = registerOffline(
    () => saved,
    (state) => (document.querySelector("output")!.value = state),
  );
  document.querySelector("button")!.onclick = () => {
    localStorage.setItem("rally", "325");
    saved = true;
    update();
  };
  void fetch(WASM_URL)
    .then((response) => response.arrayBuffer())
    .then((bytes) => WebAssembly.compile(bytes));
}

function prepareFixture(root: string) {
  mkdirSync(join(root, "game"), { recursive: true });
  for (const file of readdirSync("game")) {
    if (
      ["build.ts", "offline.ts", "sw.ts", "manifest.webmanifest"].includes(file) ||
      file.startsWith("icon")
    ) {
      cpSync(join("game", file), join(root, "game", file));
    }
  }
  cpSync("LICENSE", join(root, "LICENSE"));
  const wasm = "target/wasm32-unknown-unknown/release/rally.wasm";
  cpSync(wasm, join(root, wasm));
  writeFileSync(
    join(root, "game/index.html"),
    `<!doctype html>
    <link rel="manifest" href="./manifest.webmanifest"><title>Update test</title>
    <button>Save</button><output></output><script type="module" src="./main.ts"></script>`,
  );
  writeFileSync(
    join(root, "game/main.ts"),
    `import * as game from "./offline.ts"; (${playTurn.toString()})(game);`,
  );
}

function build(root: string, version: string, env: Record<string, string> = {}) {
  writeFileSync(join(root, "package.json"), JSON.stringify({ version, type: "module" }));
  const result = spawnSync("bun", ["game/build.ts"], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, RELEASE_TAG: "", SOURCE_REVISION: "", ...env },
  });
  return { status: result.status, error: result.stderr };
}

test("a release cannot ship an incorrect version or source revision", async ({}, info) => {
  const root = info.outputPath("release");
  prepareFixture(root);
  const revision = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).stdout.trim();
  const env = { RELEASE_TAG: "v1.2.3", SOURCE_REVISION: revision };
  expect(build(root, "1.2.3", env).status).toBe(0);
  expect(build(root, "1.2.4", env).status).not.toBe(0);
  expect(build(root, "1.2.3", { ...env, SOURCE_REVISION: "0".repeat(40) }).status).not.toBe(0);
});

test("incomplete updates leave the old build active until all tabs have saved", async ({
  context,
  page,
}, info) => {
  const root = info.outputPath("app");
  prepareFixture(root);
  const mime: Record<string, string> = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".webmanifest": "application/manifest+json",
    ".png": "image/png",
    ".wasm": "application/wasm",
  };
  const assets = new Map<string, Buffer>();
  function deploy(version: string) {
    const result = build(root, version);
    expect(result.status, result.error).toBe(0);
    const dist = join(root, "dist/1000km");
    for (const name of readdirSync(dist)) {
      assets.set("/1000km/" + name, readFileSync(join(dist, name)));
    }
  }
  deploy("1.0.0");
  let damaged = false;
  let corruptResponses = 0;
  const server = createServer((request, response) => {
    const pathname = new URL(request.url!, "http://localhost").pathname;
    const path = pathname === "/1000km/" ? "/1000km/index.html" : pathname;
    const bytes = assets.get(path);
    response.writeHead(bytes ? 200 : 404, {
      "Content-Type": mime[extname(path)] ?? "text/plain",
      "Cache-Control": "no-store",
    });
    if (damaged && path.endsWith(".wasm")) {
      ++corruptResponses;
      response.end("truncated");
    } else {
      response.end(bytes);
    }
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing HTTP address");
    const url = `http://127.0.0.1:${address.port}/1000km/`;
    await page.goto(url);
    await expect(page.locator("output")).toHaveText("ready");
    await page.evaluate(async () => {
      const cache = await caches.open("another-game");
      await cache.put("/other/", new Response("other"));
    });
    const second = await context.newPage();
    await second.goto(url);
    await expect(second.locator("output")).toHaveText("ready");
    deploy("1.1.0");
    damaged = true;
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update();
    });
    await expect.poll(() => corruptResponses).toBeGreaterThan(0);
    await page.waitForFunction(async () => !(await navigator.serviceWorker.ready).installing);
    await context.setOffline(true);
    await second.evaluate(async () => {
      for (const name of await caches.keys()) {
        await (await caches.open(name)).delete("./icon-512.png");
      }
    });
    await second.reload();
    await expect(second).toHaveTitle(/^1\.0\.0/);
    await expect(second.locator("output")).toHaveText("error");
    await second.getByRole("button").click();
    damaged = false;
    await context.setOffline(false);
    await expect(page.locator("output")).toHaveText("updated", { timeout: 12_000 });
    await expect(second).toHaveTitle(/^1\.0\.0/);
    await page.getByRole("button").click();
    for (const client of [page, second]) {
      await expect(client).toHaveTitle(/^1\.1\.0/);
      await expect(client.locator("output")).toHaveText("ready");
      expect(await client.evaluate(() => localStorage.getItem("rally"))).toBe("325");
    }
    expect(await page.evaluate(async () => (await caches.match("/other/"))?.text())).toBe("other");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
