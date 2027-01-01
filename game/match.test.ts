// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "bun:test";
import { engine } from "./engine";
import { begin, restore, advance, snapshot, type Match } from "./match";

const run = await engine(
  await Bun.file("target/wasm32-unknown-unknown/release/rally.wasm").arrayBuffer(),
);

function action(m: Match, choice: number | "rematch" = 0) {
  return { id: m.save.id, revision: m.frame.board.revision, choice };
}

test("all mixed lineups share one board but each packet includes only the addressed hand", () => {
  for (const n of [2, 3, 4]) {
    for (let mask = 0; mask < 2 ** (n - 1); mask++) {
      const bots = Array.from({ length: n }, (_, i) => i > 0 && !!(mask & (1 << (i - 1))));
      for (const teams of n === 4 ? [false, true] : [false]) {
        const match = begin(run, bots, teams);
        expect(match.frame.board.sides.length).toBe(teams ? 2 : n);
        for (let i = 0; i < n; i++) {
          const packet = snapshot(match, i);
          expect(packet.hand).toEqual(match.frame.seats[i].hand);
          expect(packet.board).toEqual(match.frame.board);
          expect(Object.keys(packet).sort()).toEqual(["board", "hand", "id", "options", "votes"]);
          expect(JSON.stringify(packet)).not.toMatch(/"(seats|seed|deck|moves|bot)":/);
        }
      }
    }
  }
});

test("a stale or spoofed action cannot advance a seat even when a reaction gives it another turn", () => {
  const m = begin(run, [false, false, true, true], true);
  expect(advance(run, m, 1, action(m))).toBeNull();
  expect(advance(run, m, 0, action(m, 100))).toBeNull();
  expect(advance(run, m, 0, action(m, "rematch"))).toBeNull();
  const next = advance(run, m, 0, action(m))!;
  expect(advance(run, next, 1, action(m))).toBeNull();
  expect(advance(run, next, 1, { ...action(next), id: m.save.id + "x" })).toBeNull();
  expect(restore(run, JSON.parse(JSON.stringify(next.save)))).toEqual(next);
});

test("a pending team reaction survives restoration and the same reply cannot become a drive", () => {
  const m = begin(run, [false, false, true, true], true);
  let reaction: Match | undefined;
  for (let seed = 1; seed < 100 && !reaction; seed++) {
    const start = restore(run, {
      ...m.save,
      record: { ...m.save.record, seed },
    })!;
    const second = advance(run, start, 0, action(start))!;
    const drain = second.frame.seats[1].options.findIndex((o) => o.route === "drain");
    if (drain !== -1) reaction = advance(run, second, 1, action(second, drain))!;
  }
  expect(reaction!.frame.board.actor).toBe(2);
  const loaded = restore(run, JSON.parse(JSON.stringify(reaction!.save)))!;
  expect(snapshot(loaded, 2)).toEqual(snapshot(reaction!, 2));
  const reply = action(loaded, 0);
  const after = advance(run, loaded, 2, reply)!;
  expect(after.frame.board.actor).toBe(2);
  expect(after.frame.board.reaction).toBeNull();
  expect(advance(run, after, 2, reply)).toBeNull();
});

test("every human votes once for a fresh rally with the same lineup and a rotating starter", () => {
  let m = begin(run, [false, true, false, true], true);
  while (m.frame.board.actor !== null) {
    m = advance(run, m, m.frame.board.actor, action(m, m.frame.bot!))!;
  }
  const vote = action(m, "rematch");
  const waiting = advance(run, m, 2, vote)!;
  expect(advance(run, waiting, 2, vote)).toBeNull();
  expect(advance(run, waiting, 1, vote)).toBeNull();
  expect(waiting.frame.board.actor).toBeNull();
  const second = advance(run, waiting, 0, vote)!;
  expect(second.save.id).not.toBe(m.save.id);
  expect(advance(run, second, 0, vote)).toBeNull();
  expect(second.save.bots).toEqual([false, true, false, true]);
  expect(second.frame.board.actor).toBe(1);
  expect(second.frame.board.sides.map((s) => s.km)).toEqual([0, 0]);
});

test("unknown schemas and damaged records never become a valid active rally", () => {
  const { save } = begin(run, [false, true], false);
  for (const payload of [
    null,
    {},
    [],
    { ...save, schema: 2 },
    { ...save, bots: [true, true] },
    { ...save, votes: [0] },
    { ...save, record: { ...save.record, moves: [[1, 0]] } },
    { ...save, record: { ...save.record, count: 3 } },
  ]) {
    expect(restore(run, payload)).toBeNull();
  }
});
