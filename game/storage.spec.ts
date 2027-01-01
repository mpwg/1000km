// SPDX-License-Identifier: AGPL-3.0-or-later

import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import type { Save } from "./match.ts";

const initial: Save = {
  schema: 1,
  id: "0123456789abcdef0123456789abcdef",
  bots: [false, false, true],
  votes: [],
  record: { seed: 381, count: 3, start: 0, teams: false, moves: [] },
};

async function openTab(page: Page) {
  const bundle = execFileSync("bun", ["build", "game/storage.ts", "--target=browser"]);
  await page.route("**/1000km/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Storage</title>",
    }),
  );
  await page.route("**/storage.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: bundle }),
  );
  await page.goto("/1000km/");
  const api = await page.evaluateHandle(async () => {
    const path = "./storage.js";
    return (await import(path)) as typeof import("./storage.ts");
  });
  return {
    api,
    read: () => api.evaluate((storage) => storage.readSave()),
    write: (expected: unknown, next: Save | null) =>
      api.evaluate((storage, values) => storage.writeSave(values.expected, values.next), {
        expected,
        next,
      }),
  };
}

test("a confirmed rally survives reopening until explicitly cleared", async ({ page, context }) => {
  const first = await openTab(page);
  expect(await first.read()).toBeNull();
  expect(await first.write(null, initial)).toBe(true);
  await page.close();
  const second = await openTab(await context.newPage());
  expect(await second.read()).toEqual(initial);
  expect(await second.write(initial, null)).toBe(true);
  expect(await second.read()).toBeNull();
});

test("a write commits the submitted snapshot even if its caller moves on", async ({ page }) => {
  const tab = await openTab(page);
  await tab.write(null, initial);
  const accepted = await tab.api.evaluate((storage, save) => {
    const pending = storage.writeSave(save, { ...save, votes: [1] });
    save.record.moves.push([0, 1]);
    return pending;
  }, initial);
  expect(accepted).toBe(true);
  expect(await tab.read()).toEqual({ ...initial, votes: [1] });
});

test("only one tab can commit against a snapshot, even at the same move count", async ({
  page,
  context,
}) => {
  const first = await openTab(page);
  const second = await openTab(await context.newPage());
  await first.write(null, initial);
  const left = { ...initial, votes: [0] };
  const right = { ...initial, votes: [1] };
  const accepted = await Promise.all([first.write(initial, left), second.write(initial, right)]);
  expect(accepted.filter(Boolean)).toHaveLength(1);
  const winner = accepted[0] ? left : right;
  expect(await first.read()).toEqual(winner);
  expect(await second.write(initial, null)).toBe(false);
  expect(await first.write(null, initial)).toBe(false);
  expect(await second.read()).toEqual(winner);
});

test("an unknown schema is preserved until the user clears that exact save", async ({ page }) => {
  const tab = await openTab(page);
  const future = { schema: 2, data: ["future", "game"] };
  await tab.write(null, future as unknown as Save);
  expect(await tab.read()).toEqual(future);
  expect(await tab.write(initial, null)).toBe(false);
  expect(await tab.write(future, null)).toBe(true);
});

test("database errors cannot be mistaken for an empty slot or a successful write", async ({
  page,
}) => {
  const tab = await openTab(page);
  await tab.write(null, initial);
  // A newer installation owns the database schema.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("1000km:rally", 2);
        request.onblocked = () =>
          reject(new Error("A finished save kept its database connection open"));
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          request.result.close();
          resolve();
        };
      }),
  );
  await expect(tab.read()).rejects.toThrow();
  await expect(tab.write(initial, null)).rejects.toThrow();
});
