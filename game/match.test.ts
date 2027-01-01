// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "bun:test";
import { engine } from "./engine";
import { begin, restore, advance, snapshot, isSnapshot, type Match } from "./match";

const run = await engine(
  await Bun.file("target/wasm32-unknown-unknown/release/rally.wasm").arrayBuffer(),
);

function action(m: Match, choice: number | "rematch" = 0) {
  return { id: m.save.id, revision: m.frame.board.revision, choice };
}

test("guests reject forged choices and unrecognized fields before rendering", () => {
  const bots = [false, false];
  const setup = { bots, teams: false, extension: false, seat: 1 };
  const view = snapshot(begin(run, bots, false, 1), 1);
  const attack = { route: "attack", slot: 0, delta: 0, target: null };
  for (const packet of [
    { ...view, options: [attack], preferred: 0 },
    { ...view, seed: 1 },
    { ...view, hand: [{ go: null }] },
    { ...view, board: { ...view.board, actor: undefined } },
    { ...view, board: { ...view.board, winner: 1 } },
    { ...view, board: { ...view.board, events: [{ ...attack, actor: 0, card: "flat" }] } },
  ]) {
    expect(isSnapshot(run, packet, setup)).toBe(false);
  }
});

test("all mixed lineups share one board but each packet includes only the addressed hand", () => {
  for (const n of [2, 3, 4]) {
    for (let mask = 0; mask < 2 ** (n - 1); mask++) {
      const bots = Array.from({ length: n }, (_, i) => i > 0 && !!(mask & (1 << (i - 1))));
      for (const teams of n === 4 ? [false, true] : [false]) {
        const match = begin(run, bots, teams);
        expect(match.save.schema).toBe(2);
        expect(match.save.record.extension).toBe(false);
        expect(match.frame.board.sides.length).toBe(teams ? 2 : n);
        for (let i = 0; i < n; i++) {
          const packet = snapshot(match, i);
          expect(isSnapshot(run, packet, { seat: i, bots, teams, extension: false })).toBe(true);
          expect(packet.hand).toEqual(match.frame.seats[i].hand);
          expect(packet.board).toEqual(match.frame.board);
          expect(Object.keys(packet).sort()).toEqual([
            "board",
            "hand",
            "id",
            "options",
            "preferred",
            "votes",
          ]);
          expect(packet.preferred).toBe(i === match.frame.board.actor ? match.frame.bot : null);
          expect(JSON.stringify(packet)).not.toMatch(/"(seats|seed|deck|moves|bot)":/);
        }
      }
    }
  }
});

test("guests keep all kilometres from the last card, even beyond the finish line", () => {
  for (const teams of [false, true]) {
    const bots = [false, false, false, false];
    const { save } = begin(run, bots, teams);
    let overrun = false;
    for (let seed = 1; seed <= 30 && !overrun; seed++) {
      let m = restore(run, { ...save, record: { ...save.record, seed } })!;
      while (m.frame.board.actor !== null) {
        m = advance(run, m, m.frame.board.actor, action(m, m.frame.bot!))!;
      }
      const { winner, sides, goal } = m.frame.board;
      if (winner !== null && sides[winner].km > goal) {
        overrun = true;
        const view = snapshot(m, 1);
        expect(isSnapshot(run, view, { seat: 1, bots, teams, extension: false })).toBe(true);
      }
    }
    expect(overrun).toBe(true);
  }
});

test("a stale or spoofed action cannot advance a seat even when a reaction gives it another turn", () => {
  const m = begin(run, [false, false, true, true], true);
  expect(advance(run, m, 1, action(m))).toBeNull();
  expect(advance(run, m, 0, { ...action(m), seat: 1 })).toBeNull();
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
    const opening = start.frame.seats[0];
    const go = opening.options.findIndex(
      (o) => o.route === "aid" && opening.hand[o.slot!] === "go",
    );
    if (go === -1) continue;
    const second = advance(run, start, 0, action(start, go))!;
    const attack = second.frame.seats[1].options.findIndex((o) => o.route === "attack");
    if (attack !== -1) reaction = advance(run, second, 1, action(second, attack))!;
  }
  expect(reaction).toBeDefined();
  expect(reaction!.frame.board.actor).toBe(2);
  const loaded = restore(run, JSON.parse(JSON.stringify(reaction!.save)))!;
  expect(snapshot(loaded, 2)).toEqual(snapshot(reaction!, 2));
  const reply = action(
    loaded,
    loaded.frame.seats[2].options.findIndex((o) => o.route === "yield"),
  );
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

test("the optional extension and pending choice survive saving and a rematch", () => {
  const { save } = begin(run, [false, true], false, 0, true);
  expect(save.record.extension).toBe(true);
  let pending: Match | undefined;
  for (let seed = 1; seed <= 20 && !pending; seed++) {
    let m = restore(run, { ...save, record: { ...save.record, seed } })!;
    for (let i = 0; i < 221 && m.frame.board.actor !== null; i++) {
      if (m.frame.board.extending) {
        pending = m;
        break;
      }
      m = advance(run, m, m.frame.board.actor, action(m, m.frame.bot!))!;
    }
  }
  expect(pending).toBeDefined();
  const loaded = restore(run, JSON.parse(JSON.stringify(pending!.save)))!;
  const seat = loaded.frame.board.actor!;
  const options = loaded.frame.seats[seat].options;
  const finish = advance(
    run,
    loaded,
    seat,
    action(
      loaded,
      options.findIndex((o) => o.route === "finish"),
    ),
  )!;
  expect(finish.frame.board.actor).toBeNull();
  const extended = advance(
    run,
    loaded,
    seat,
    action(
      loaded,
      options.findIndex((o) => o.route === "extend"),
    ),
  )!;
  expect(extended.frame.board.goal).toBe(1000);
  expect(extended.frame.board.extendedBy).toBe(seat);
  const next = advance(run, finish, 0, action(finish, "rematch"))!;
  expect(next.save.record.extension).toBe(true);
  expect(next.frame.board.goal).toBe(700);
  expect(next.frame.board.extendedBy).toBeNull();
});

test("unknown schemas and damaged records never become a valid active rally", () => {
  const { save } = begin(run, [false, true], false);
  for (const payload of [
    null,
    {},
    [],
    { ...save, schema: 1 },
    { ...save, schema: 3 },
    { ...save, bots: [true, true] },
    { ...save, votes: [0] },
    { ...save, record: { ...save.record, moves: [[1, 0]] } },
    { ...save, record: { ...save.record, count: 3 } },
    { ...save, record: { ...save.record, extension: "on" } },
  ]) {
    expect(restore(run, payload)).toBeNull();
  }
});
