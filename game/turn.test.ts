// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "bun:test";
import type { Table } from "./table";
import { translate } from "./text";
import type { Card, Car, Choice } from "./engine";

import { grid, race } from "./view";
import { engine } from "./engine";
import { DeckView } from "./cards";
const run = await engine(
  await Bun.file("target/wasm32-unknown-unknown/release/rally.wasm").arrayBuffer(),
);
const deck = new DeckView(run.rules);
function turn(
  hand: Card[],
  options: Choice[],
  selected: number,
  state: Partial<NonNullable<Table["game"]>["board"]> = {},
) {
  const car: Car = {
    status: "ready",
    km: 0,
    score: 0,
    rank: 1,
    distances: [],
    trumps: [],
    blitz: [],
    bonus: { victory: 0, trumps: 0, set: 0, blitz: 0, careful: 0, shutout: 0, extension: 0 },
  };
  const board = {
    actor: 0,
    revision: 7,
    reaction: null,
    remaining: 90,
    sides: [car, car, car],
    events: [],
    discard: null,
    goal: 700,
    winner: null,
    extending: false,
    extendedBy: null,
    ...state,
  };
  const table: Table = {
    seat: 0,
    teams: false,
    extension: true,
    bots: [false, true, true],
    present: [true, true, true],
    game: { id: "match", preferred: null, board, votes: [], hand, options },
  };
  return race((key, args) => translate("de", key, args), table, selected, false, deck);
}
const action = { slot: null, delta: 0, target: null };
test("extension decision shows both choices without requiring a selected card", () => {
  const html = turn(
    [],
    [
      { ...action, route: "extend" },
      { ...action, route: "finish" },
    ],
    -1,
    { extending: true },
  );
  expect(html).toContain("1000 km");
  expect(html).toContain("400");
  expect(html).toContain('data-route="finish"');
  expect(html).toContain('data-route="extend"');
});
test("attacks name each available opponent and never add distance", () => {
  const html = turn(
    ["empty"],
    [1, 2].map((target) => ({ ...action, target, slot: 0, route: "attack" })),
    0,
  );
  expect(html).toContain("Gegen Mika");
  expect(html).toContain("Gegen Nora");
  expect(html).toContain("Leerer Akku");
  expect(html.match(/data-route="attack"/g)).toHaveLength(2);
  expect(html).not.toContain("+75");
});
test("a forced discard exposes the discard pile and the selected card without a drive action", () => {
  const html = turn(["spare"], [{ ...action, slot: 0, route: "discard" }], 0, {
    discard: "station",
    remaining: 0,
  });
  expect(html).toContain("Schnellladestation");
  expect(html).toContain("Ersatzakku");
  expect(html).toContain('data-route="discard"');
  expect(html).not.toContain('data-route="drive"');
});
test("the pending attack and legal trump are named, even when the spare is also in hand", () => {
  const html = turn(
    ["spare", "station"],
    [
      { ...action, route: "yield" },
      { ...action, slot: 1, route: "blitz" },
    ],
    1,
    { reaction: 1, events: [{ actor: 1, card: "empty", route: "attack", target: 0, delta: 0 }] },
  );
  expect(html).toContain('data-route="blitz"');
  expect(html).toContain("Leerer Akku!");
  expect(html).toContain("Gegen dich");
  expect(html).toContain("Schnellladestation");
  expect(html).toContain("Weiter");
  expect(html).toContain("Blitzreaktion");
  expect(html).toMatch(/data-card="spare"[^>]*disabled/);
});

test("the guest sees one distance next to the enabled extension", () => {
  const html = grid(
    (key, args) => translate("de", key, args),
    {
      bots: [false, false],
      teams: false,
      present: [true, true],
      game: null,
      seat: 1,
      extension: true,
    },
    deck,
  );
  expect(html.match(/700 km/g)).toHaveLength(1);
  expect(html).toContain("Verlängerung");
});
