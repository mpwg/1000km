// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "bun:test";
import { engine } from "./engine";

test("the built Wasm replays the same private cards, rejects invalid turns and finishes a rally", async () => {
  const simulate = await engine(
    await Bun.file("target/wasm32-unknown-unknown/release/rally.wasm").arrayBuffer(),
  );
  const record = {
    seed: 101,
    teams: true,
    start: 0,
    count: 4,
    moves: [] as [number, number][],
  };
  const first = simulate(record)!;
  expect(first.seats[0].hand).toHaveLength(7);
  expect(first.seats[0].preferred).toBe(first.bot);
  expect(first.seats[1].preferred).toBeNull();
  expect(first.seats[1].hand).toHaveLength(6);
  expect(first.seats[0].options.filter((o) => o.route === "discard").map((o) => o.slot)).toEqual([
    0, 1, 2, 3, 4, 5, 6,
  ]);
  expect(first.seats[0].options.some((o) => o.route === "drive")).toBe(false);
  expect(first.board.goal).toBe(1000);
  expect(first.board.remaining).toBe(85);
  expect(first.seats[1].options).toEqual([]);
  expect(simulate({ ...record, moves: [[2, 1]] })).toBeNull();
  // Every non-decision spends a physical card and can trigger at most one reaction.
  for (let i = 0; i < 220; i++) {
    const current = simulate(record)!;
    if (current.board.actor === null) break;
    record.moves.push([current.board.actor, current.bot!]);
  }
  const finish = simulate(record)!.board;
  expect(finish.actor).toBeNull();
  expect(finish.winner !== null || finish.remaining === 0).toBe(true);
  expect(finish.sides.some((side) => side.rank === 1)).toBe(true);
  for (const side of finish.sides) {
    expect(side.score).toBe(side.km + Object.values(side.bonus).reduce((a, b) => a + b, 0));
  }
  expect(simulate({ ...record, moves: [] })).toEqual(first);
});
