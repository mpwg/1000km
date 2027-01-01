// SPDX-License-Identifier: AGPL-3.0-or-later

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import type { Save } from "./match.ts";

const initial: Save = {
  schema: 2,
  id: "0123456789abcdef0123456789abcdef",
  bots: [false, false, true],
  votes: [],
  record: { seed: 381, count: 3, start: 0, teams: false, extension: false, moves: [] },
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
  const future = { schema: 3, data: ["future", "game"] };
  await tab.write(null, future as unknown as Save);
  expect(await tab.read()).toEqual(future);
  expect(await tab.write(initial, null)).toBe(false);
  expect(await tab.write(future, null)).toBe(true);
});

async function loadRoom(page: Page) {
  for (const name of ["table", "engine"]) {
    const body = execFileSync("bun", ["build", `game/${name}.ts`, "--target=browser"]);
    await page.route(`**/${name}.js`, (route) =>
      route.fulfill({ contentType: "text/javascript", body }),
    );
  }
  await page.route("**/rally.wasm", (route) =>
    route.fulfill({ path: "target/wasm32-unknown-unknown/release/rally.wasm" }),
  );
  return page.evaluateHandle(async () => {
    const tableUrl = "./table.js",
      engineUrl = "./engine.js";
    const { RallyRoom, isTable }: typeof import("./table.ts") = await import(tableUrl);
    const { engine }: typeof import("./engine.ts") = await import(engineUrl);
    const run = await engine(await (await fetch("./rally.wasm")).arrayBuffer());
    const room = new RallyRoom(run, () => {});
    await room.load();
    return { room, isTable: (value: unknown) => isTable(run, value), run };
  });
}

test("the previous ruleset is exportable and cannot be replayed or silently replaced", async ({
  page,
}) => {
  const tab = await openTab(page);
  const legacy = {
    ...initial,
    schema: 1,
    record: { seed: 381, count: 3, start: 0, teams: false, moves: [[0, 0]] },
  };
  await tab.write(null, legacy as unknown as Save);
  const session = await loadRoom(page);
  expect(
    await session.evaluate(async ({ room }) => {
      await room.start();
      return [room.message, room.table.game];
    }),
  ).toEqual(["legacy", null]);
  expect(await tab.read()).toEqual(legacy);
  const download = page.waitForEvent("download");
  await session.evaluate(({ room }) => room.exportSave());
  expect(JSON.parse(readFileSync(await (await download).path(), "utf8"))).toEqual(legacy);
});

test("the optional extension follows the lobby to storage and is disabled for teams", async ({
  page,
}) => {
  const tab = await openTab(page);
  const session = await loadRoom(page);
  expect(
    await session.evaluate(async ({ room }) => {
      room.configure(4, true, true);
      const teams = room.table.extension;
      room.configure(2, false, true);
      room.configure(3, false);
      await room.start();
      return [teams, room.table.extension];
    }),
  ).toEqual([false, true]);
  expect(await tab.read()).toMatchObject({ schema: 2, record: { count: 3, extension: true } });
  const loaded = await loadRoom(page);
  expect(await loaded.evaluate(({ room }) => room.table.extension)).toBe(true);
});

test("guests reject incompatible rules and malformed lobby settings", async ({ page }) => {
  await openTab(page);
  const session = await loadRoom(page);
  const results = await session.evaluate(({ isTable, room }) => {
    const lobby = { ...room.table, bots: [false, false], seat: 1 };
    return [
      isTable(lobby),
      isTable({ ...lobby, extension: true }),
      isTable({ ...lobby, extension: undefined }),
      isTable({ ...lobby, teams: true }),
      isTable({ ...lobby, bots: [true, false] }),
      isTable({
        ...lobby,
        teams: true,
        extension: true,
        bots: [false, false, true, true],
        present: [true, true, true, true],
      }),
    ];
  });
  expect(results).toEqual([true, true, false, false, false, false]);
});

test("guests accept changing legal hands and reject invalid card and score data", async ({
  page,
}) => {
  await openTab(page);
  const session = await loadRoom(page);
  const checks = await session.evaluate(({ isTable, run }, save) => {
    const { bots, record, id, votes } = save;
    const table = { bots, teams: false, extension: false, seat: 1, present: [true, true, true] };
    record.start = 1;
    const frame = run(record)!;
    const game = { ...frame.seats[1], id, votes, board: frame.board };
    const { sides } = frame.board;
    const badSide = (patch: unknown) => ({
      ...game.board,
      sides: [Object.assign({}, sides[0], patch), ...sides.slice(1)],
    });
    const invalid = [
      { ...game, hand: ["eco"] },
      { ...game, preferred: -1 },
      { ...game, preferred: game.options.length },
      { ...game, options: [{ ...game.options[0], slot: 7 }] },
      { ...game, options: [{ ...game.options[0], route: "fast" }] },
      { ...game, votes: [2] },
      ...[
        { ...game.board, reaction: 3 },
        { ...game.board, extending: "no" },
        { ...game.board, extendedBy: 4 },
        { ...game.board, winner: 3 },
        { ...game.board, remaining: -1 },
        { ...game.board, goal: 5000 },
        { ...game.board, discard: "boost" },
        badSide({ status: "detour" }),
        badSide({ distances: ["motor"] }),
        badSide({ trumps: ["go"] }),
        badSide({ blitz: ["priority"] }),
        badSide({ bonus: { ...sides[0].bonus, blitz: "none" } }),
      ].map((board) => ({ ...game, board })),
    ];
    let active = frame;
    for (let i = 0; i <= 220; i++) {
      const { board, seats, bot } = active;
      if (!isTable({ ...table, game: { ...seats[1], id, votes, board } })) {
        return { rejectedRevision: board.revision, hand: seats[1] };
      }
      if (board.actor === null) break;
      record.moves.push([board.actor, bot!]);
      active = run(record)!;
    }
    return invalid.filter((candidate) => isTable({ ...table, game: candidate }));
  }, initial);
  expect(checks).toEqual([]);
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
