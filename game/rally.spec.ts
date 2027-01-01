// SPDX-License-Identifier: AGPL-3.0-or-later

import { chromium, expect, test, webkit, type Page } from "@playwright/test";
import type { Replay } from "./engine";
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
  const route = page.locator("[data-route]").first();
  await route.press("Enter");
  await expect(board).not.toHaveAttribute("data-revision", revision!);
}
test("a mobile offline rally resumes the same hand, finishes by keyboard, and restarts in German", async ({
  page,
  context,
}, info) => {
  test.setTimeout(155_000);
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
  await expect(cards).toHaveCount(7);
  await expect(offline.locator("[data-stock]")).toContainText("85");
  const first = offline.locator("[data-card]:enabled").first();
  await first.press("Enter");
  await expect(first).toHaveAttribute("aria-pressed", "true");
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
  for (let i = 0; i < 130; i++) {
    await offline.locator('[data-actor="0"],[data-results]').first().waitFor();
    if (await offline.locator("[data-results]").count()) break;
    await turn(offline);
  }
  await expect(button(offline, "Revanche")).toBeEnabled();
  await offline.screenshot({ path: info.outputPath("results.png"), fullPage: true });
  await button(offline, "Revanche").press("Enter");
  await expect(cards).toHaveCount(6);
  await expect(offline.locator(".race-title")).toContainText("1000 km");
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
  await page.locator("[data-route]").first().dblclick();
  await expect(page.locator("[data-revision='2']")).toBeVisible();
  await other.locator("[data-route]").click();
  await expect(other.getByRole("alert")).toContainText("tab");
  await other.reload();
  await expect(other.locator("[data-revision='2']")).toBeVisible();
});

async function resume(page: Page, record: Replay, bots: boolean[]) {
  await page.evaluate(
    (save) =>
      new Promise<void>((resolve, reject) => {
        const db = indexedDB.open("1000km:rally");
        db.onsuccess = () => {
          const tx = db.result.transaction("saves", "readwrite");
          tx.objectStore("saves").put(save, "current");
          tx.oncomplete = () => {
            db.result.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
        db.onerror = () => reject(db.error);
      }),
    { schema: 2, id: "0123456789abcdef0123456789abcdef", bots, votes: [], record },
  );
  await page.reload();
}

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
      await expect(p.locator(".race-title")).toContainText("700 km");
      await expect(p.locator("[data-card]")).toHaveCount(p === host ? 7 : 6);
    }
    for (let i = 0; i < 131; i++) {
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
  await expect(page.locator("[data-route]")).toBeInViewport({ ratio: 1, timeout: 800 });
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.locator("[data-route]")).toBeInViewport({ ratio: 1, timeout: 800 });
  await expect(page.locator(".score").first()).toBeVisible({ timeout: 800 });
  await fits(page);
  for (const width of [667, 812]) {
    await page.setViewportSize({ width, height: 375 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.locator("[data-side]").last()).toBeInViewport({ ratio: 1, timeout: 800 });
    await expect(page.locator("[data-route]")).toBeInViewport({ ratio: 1, timeout: 800 });
    await fits(page);
  }
  await page.screenshot({ path: info.outputPath("landscape.png"), fullPage: true });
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
    await resume(
      host,
      {
        count: 4,
        teams: true,
        start: 0,
        seed: 149,
        extension: false,
        moves: [
          [0, 0],
          [1, 0],
          [2, 1],
        ],
      },
      [false, true, true, false],
    );
    const guest = await other.newPage({ locale: "de-CH", viewport: { width: 375, height: 812 } });
    await scan(host, guest, 4);
    await expect(guest.locator("[data-route=yield]")).toHaveText("Weiter");
    await expect(host.locator("[data-route]")).toHaveCount(0);
    await guest.close();
    const back = await other.newPage({ locale: "de-CH", viewport: { width: 375, height: 812 } });
    await expect(button(host, "Invite driver 4")).toBeVisible({ timeout: 20000 });
    await scan(host, back, 4);
    await expect(back.locator("[data-route=yield]")).toBeVisible();
    await expect(back.locator("[data-card=repair]")).toBeDisabled();
    await back.locator("[data-card=station]").click();
    await back.screenshot({ path: info.outputPath("reaction.png"), fullPage: true });
    await back.locator("[data-route=blitz]").dblclick();
    await expect(host.locator("[data-actor='3'][data-revision='4']")).toBeVisible();
    await expect(back.locator("[data-side='1']")).toContainText("300 Pkt.");
    await expect(back.locator("[data-card]")).toHaveCount(7);
    await back.locator("[data-side='1']").click();
    const sheet = back.getByRole("dialog");
    await expect(sheet).toContainText("Schnellladestation");
    await expect(sheet.locator("dd")).toHaveText(["0 km", "+100", "+200", "300 Pkt."]);
    await back.keyboard.press("Escape");
    await expect(back.locator("[data-route=yield]")).toHaveCount(0);
    // A card selection between taps makes the second input a deliberate play, even if the
    // browser carries over its click count from the previous action at these coordinates.
    await back.locator("[data-card=km100]").click();
    await back.locator("[data-route=drive]").dispatchEvent("click", { detail: 2 });
    await expect(host.locator("[data-revision='5']")).toBeVisible({ timeout: 2000 });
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
  test.setTimeout(155_000);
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
    // A recorded opener with Go, then two bot turns, gives the driver a choice of distances.
    await resume(
      phone,
      {
        count: 3,
        teams: false,
        start: 0,
        seed: 4,
        extension: false,
        moves: [
          [0, 0],
          [1, 6],
          [2, 1],
        ],
      },
      [false, true, true],
    );
    await phone.locator("[data-card=km75]").tap();
    await phone.locator("[data-route=drive]").tap();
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
    for (let i = 0; i < 130; i++) {
      await phone.locator('[data-actor="0"],[data-results]').first().waitFor();
      if (await phone.locator("[data-results]").count()) break;
      const before = await phone.locator("[data-revision]").getAttribute("data-revision");
      const best = phone.locator('[data-card="km200"]:enabled, [data-card="station"]:enabled');
      if (await best.count()) await best.first().tap();
      else {
        const picked = phone.locator("[data-card][aria-pressed=true]");
        if (await picked.count()) await picked.tap();
      }
      const action = phone.locator("[data-route]:not([data-route=yield])").first();
      if (await action.count()) await action.tap();
      else await phone.locator("[data-route=yield]").tap();
      await expect(phone.locator("[data-revision]")).not.toHaveAttribute("data-revision", before!);
    }
    await expect(phone.locator("[data-score]")).toHaveCount(3);
    await phone.locator("summary").first().tap();
    await expect(phone.locator("details[open] .breakdown")).toContainText("Summe");
    await fits(phone);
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
  await page.locator("[data-route]").first().click();
  await expect(page.locator("[data-actor='0'][data-revision='2']")).toBeVisible();
  // Chromium can keep counting quick taps at the same coordinates across
  // separate turns, even after the host has acknowledged both players.
  await page.locator("[data-route]").first().dispatchEvent("click", { detail: 2 });
  await expect(page.locator("[data-revision='2']")).toHaveCount(0, { timeout: 1000 });
});

test("the host can enable extension for solo and sees the deck state and public tableau", async ({
  page,
}) => {
  await page.goto("/1000km/");
  await expect(start(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Allow extension" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await button(page, "Allow extension").click();
  await expect(button(page, "Allow extension")).toHaveAttribute("aria-pressed", "true");
  await start(page).click();
  await expect(page.locator(".race-title")).toContainText("700 km");
  await expect(page.locator("[data-stock]")).toContainText("97");
  await expect(page.locator("[data-card]")).toHaveCount(7);
  await expect(page.locator("[data-route=drive]")).toHaveCount(0);
  await page.locator("[data-side='0']").click();
  await expect(page.getByRole("dialog")).toContainText("0 km");
  await expect(page.getByRole("dialog")).toContainText("Trumps");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-revision='0']")).toBeVisible();
});

test("the bilingual guide shows the entire EV deck and the agreed scoring schedule", async ({
  page,
}) => {
  await page.goto("/1000km/");
  await expect(start(page)).toBeVisible();
  for (const [rules, charger, bonus] of [
    ["How to play", "Fast charger", "Instant counter"],
    ["Spielregeln", "Schnellladestation", "Blitzreaktion"],
  ]) {
    await button(page, rules).click();
    const modal = page.getByRole("dialog");
    await expect(modal).toContainText(charger);
    await expect(modal.locator("[data-guide]")).toHaveCount(19);
    await expect(modal.getByRole("row").filter({ hasText: bonus })).toContainText("200");
    await expect(modal).not.toContainText(/detour|Umweg|Benzin|Tankstelle/i);
    await modal.locator("[data-guide=station]").scrollIntoViewIfNeeded();
    await expect(modal.locator("[data-do=close]")).toBeInViewport({ ratio: 1, timeout: 800 });
    await page.keyboard.press("Escape");
    if (rules === "How to play") {
      await button(page, "Settings").click();
      await button(page, "Deutsch").click();
      await page.keyboard.press("Escape");
    }
  }
});

for (const extend of [true, false]) {
  test(`a saved 700 km decision lets the driver ${extend ? "extend to 1000 km" : "secure the 400 points"}`, async ({
    page,
  }, info) => {
    await page.goto("/1000km/");
    await expect(start(page)).toBeVisible();
    await resume(
      page,
      {
        count: 2,
        teams: false,
        start: 0,
        seed: 108,
        extension: true,
        moves: [
          [0, 0],
          [1, 2],
          [0, 3],
          [1, 2],
          [0, 0],
          [1, 3],
          [0, 1],
          [1, 0],
          [0, 0],
          [0, 2],
          [1, 2],
          [0, 1],
          [1, 0],
          [0, 0],
          [1, 2],
          [0, 0],
        ],
      },
      [false, true],
    );
    await expect(page.locator("[data-side='0']")).toContainText("700 km");
    await expect(page.locator("[data-route=extend]")).toBeEnabled();
    await expect(page.locator("[data-route=finish]")).toBeEnabled();
    if (extend) {
      await page.locator("[data-route=extend]").click();
      await expect(page.locator(".race-title")).toContainText("1000 km");
      await page.reload();
      await expect(page.locator(".race-title")).toContainText("1000 km");
    } else {
      await page.locator("[data-route=finish]").click();
      await expect(page.locator("[data-score]").first()).toHaveText("1100 pts");
      await page.locator("summary").first().click();
      await expect(page.locator("details[open] dd")).toHaveText(["700 km", "+400", "1100 pts"]);
      await page.screenshot({ path: info.outputPath("score-details.png") });
    }
  });
}
