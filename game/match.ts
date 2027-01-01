// SPDX-License-Identifier: AGPL-3.0-or-later

import { isId, newId } from "../connection-test/signal.ts";
import {
  bonuses,
  cards,
  routes,
  statuses,
  type Board,
  type Card,
  type Car,
  type Engine,
  type Frame,
  type Hand,
  type Replay,
} from "./engine.ts";

export type Save = {
  schema: 2;
  id: string;
  bots: boolean[];
  votes: number[];
  record: Replay;
};
export type Match = { save: Save; frame: Frame };
export type Snapshot = Hand & { id: string; board: Board; votes: number[] };

function identity() {
  return { id: newId(), seed: crypto.getRandomValues(new Uint32Array(1))[0] };
}

export function begin(
  run: Engine,
  bots: boolean[],
  teams: boolean,
  start = 0,
  extension = false,
): Match {
  const match = run.match({ type: "begin", identity: identity(), bots, teams, start, extension });
  if (!match) throw new Error("Invalid rally setup");
  return match;
}

export function restore(run: Engine, save: unknown): Match | null {
  return run.match({ type: "restore", save });
}

export function advance(run: Engine, match: Match, seat: number, action: unknown): Match | null {
  return run.match({ type: "advance", save: match.save, seat, action, identity: identity() });
}

// This is the entire game payload sent to one guest. The seed and move log
// stay on the host as they would be sufficient to reconstruct every hand.
export function snapshot({ save, frame }: Match, seat: number): Snapshot {
  return {
    id: save.id,
    votes: save.votes,
    board: frame.board,
    ...frame.seats[seat],
  };
}

function natural(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}

function index(value: number | null, length: number) {
  return value === null || (natural(value) && value < length);
}

function cardList(value: Card[]) {
  return Array.isArray(value) && value.every((card) => cards.includes(card));
}

function validCar(car: Car, sides: number, goal: number) {
  return (
    !!car &&
    natural(car.km) &&
    // A final 200 km card can start 25 km before the line.
    car.km <= goal + 175 &&
    natural(car.score) &&
    natural(car.rank) &&
    car.rank >= 1 &&
    car.rank <= sides &&
    statuses.includes(car.status) &&
    cardList(car.distances) &&
    car.distances.every((card) => card.startsWith("km")) &&
    cardList(car.trumps) &&
    car.trumps.every((card) => ["priority", "garage", "service", "station"].includes(card)) &&
    cardList(car.blitz) &&
    car.blitz.every((card) => car.trumps.includes(card)) &&
    !!car.bonus &&
    bonuses.every((key) => natural(car.bonus[key]))
  );
}

// Check the public board and only this guest's hand. Guests cannot replay or
// infer another player's private hand in order to validate a host's move.
export function isSnapshot(
  value: unknown,
  {
    seat,
    bots,
    teams,
    extension,
  }: { seat: number; bots: boolean[]; teams: boolean; extension: boolean },
): value is Snapshot {
  const game = value as Snapshot;
  const board = game?.board;
  const sides = teams ? 2 : bots.length;
  return (
    !!board &&
    isId(game.id) &&
    natural(board.revision) &&
    natural(board.remaining) &&
    board.remaining <= 110 &&
    index(board.actor, bots.length) &&
    index(board.reaction, bots.length) &&
    index(board.winner, sides) &&
    index(board.extendedBy, sides) &&
    typeof board.extending === "boolean" &&
    (extension || (!board.extending && board.extendedBy === null)) &&
    board.goal === (teams || board.extendedBy !== null ? 1000 : 700) &&
    (board.discard === null || cards.includes(board.discard)) &&
    Array.isArray(board.sides) &&
    board.sides.length === sides &&
    board.sides.every((car) => validCar(car, sides, board.goal)) &&
    Array.isArray(board.events) &&
    board.events.every(
      (move) =>
        move &&
        natural(move.actor) &&
        move.actor < bots.length &&
        routes.includes(move.route) &&
        natural(move.delta) &&
        index(move.target, sides) &&
        (move.card === null || cards.includes(move.card)),
    ) &&
    Array.isArray(game.votes) &&
    game.votes.every((i) => natural(i) && bots[i] === false) &&
    cardList(game.hand) &&
    game.hand.length <= 7 &&
    Array.isArray(game.options) &&
    index(game.preferred, game.options.length) &&
    (game.preferred !== null) === (board.actor === seat) &&
    (board.actor === seat || !game.options.length) &&
    game.options.every(
      (o) =>
        o &&
        routes.includes(o.route) &&
        natural(o.delta) &&
        index(o.slot, game.hand.length) &&
        index(o.target, sides),
    )
  );
}
