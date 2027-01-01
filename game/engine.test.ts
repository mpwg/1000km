// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "bun:test";
import { engine } from "./engine";

test("the built Wasm replays the same private cards, rejects invalid turns and finishes a rally", async () => {
  const simulate = await engine(
    await Bun.file(
      "target/wasm32-unknown-unknown/release/rally.wasm",
    ).arrayBuffer(),
  );
  const record = {
    seed: 101,
    teams: true,
    start: 0,
    count: 4,
    moves: [] as [number, number][],
  };
  const first = simulate(record)!;
  expect(first.seats[0].hand).toHaveLength(5);
  expect(first.seats[0].options[0].route).toBe("fast");
  expect(first.seats[1].options).toEqual([]);
  expect(simulate({ ...record, moves: [[2, 1]] })).toBeNull();
  for (let i = 0; i < 80; i++) {
    const current = simulate(record)!;
    if (current.board.actor === null) break;
    record.moves.push([current.board.actor, current.bot!]);
  }
  expect(simulate(record)?.board.actor).toBeNull();
  expect(simulate({ ...record, moves: [] })).toEqual(first);
});
