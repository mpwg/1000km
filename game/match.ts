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

export function begin(
  run: Engine,
  bots: boolean[],
  teams: boolean,
  start = 0,
  extension = false,
): Match {
  const record: Replay = {
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
    count: bots.length,
    start,
    teams,
    extension,
    moves: [],
  };
  const match = restore(run, {
    schema: 2,
    id: newId(),
    record,
    bots,
    votes: [],
  });
  if (!match) throw new Error("Invalid rally setup");
  return match;
}

export function restore(run: Engine, value: unknown): Match | null {
  const save = value as Save | null;
  if (
    !save ||
    save.schema !== 2 ||
    !isId(save.id) ||
    !Array.isArray(save.bots) ||
    save.bots[0] !== false ||
    !save.bots.every((b) => typeof b === "boolean") ||
    save.bots.length !== save.record?.count ||
    typeof save.record.extension !== "boolean" ||
    !Array.isArray(save.votes) ||
    new Set(save.votes).size !== save.votes.length ||
    !save.votes.every((i) => Number.isInteger(i) && save.bots[i] === false) ||
    save.votes.length >= save.bots.filter((b) => !b).length
  )
    return null;
  const frame = run(save.record);
  if (!frame || (frame.board.actor !== null && save.votes.length)) return null;
  return { save, frame };
}

export function advance(run: Engine, match: Match, seat: number, input: unknown): Match | null {
  const {
    save,
    frame: { board },
  } = match;
  const action = input as {
    id?: string;
    revision?: number;
    choice?: unknown;
  } | null;
  if (!action || action.id !== save.id || action.revision !== board.revision) return null;
  const choice = action.choice;
  if (choice === "rematch") {
    if (board.actor !== null || save.bots[seat] !== false || save.votes.includes(seat)) return null;
    const votes = [...save.votes, seat];
    if (save.bots.every((bot, i) => bot || votes.includes(i))) {
      return begin(
        run,
        save.bots,
        save.record.teams,
        (save.record.start + 1) % save.bots.length,
        save.record.extension,
      );
    }
    return { save: { ...save, votes }, frame: match.frame };
  }
  if (
    board.actor !== seat ||
    typeof choice !== "number" ||
    !Number.isInteger(choice) ||
    !match.frame.seats[seat].options[choice]
  )
    return null;
  const moves: [number, number][] = [...save.record.moves, [seat, choice]];
  return restore(run, { ...save, record: { ...save.record, moves } });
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
