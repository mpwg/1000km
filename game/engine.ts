// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Match } from "./match.ts";

export const cards = [
  "km25",
  "km50",
  "km75",
  "km100",
  "km200",
  "flat",
  "motor",
  "empty",
  "stop",
  "limit",
  "go",
  "repair",
  "unlimit",
  "tire",
  "spare",
  "priority",
  "garage",
  "service",
  "station",
] as const;
export const routes = [
  "drive",
  "attack",
  "aid",
  "trump",
  "discard",
  "blitz",
  "yield",
  "extend",
  "finish",
] as const;
export const statuses = [
  "start",
  "ready",
  "repaired",
  "stop",
  "flat",
  "motor",
  "empty",
  "limit",
] as const;
export type Card = (typeof cards)[number];
export type Route = (typeof routes)[number];
export type Status = (typeof statuses)[number];
export type Choice = {
  route: Route;
  slot: number | null;
  target: number | null;
  delta: number;
};
export type Move = {
  actor: number;
  card: Card | null;
  route: Route;
  target: number | null;
  delta: number;
};
export const bonuses = [
  "victory",
  "trumps",
  "set",
  "blitz",
  "careful",
  "shutout",
  "extension",
] as const;
export type Bonus = Record<(typeof bonuses)[number], number>;
export type Car = {
  km: number;
  status: Status;
  trumps: Card[];
  blitz: Card[];
  distances: Card[];
  bonus: Bonus;
  score: number;
  rank: number;
};
export type Board = {
  revision: number;
  actor: number | null;
  reaction: number | null;
  sides: Car[];
  events: Move[];
  goal: number;
  remaining: number;
  discard: Card | null;
  extending: boolean;
  extendedBy: number | null;
  winner: number | null;
};
export type Hand = { hand: Card[]; options: Choice[]; preferred: number | null };
export type Replay = {
  seed: number;
  count: number;
  start: number;
  teams: boolean;
  extension?: boolean;
  moves: [number, number][];
};
export type Frame = { board: Board; seats: Hand[]; bot: number | null };
export type Rules = {
  cards: {
    card: Card;
    family: "road" | "obstacle" | "remedy" | "safety";
    copies: number;
    protects: Card | null;
  }[];
  points: Record<
    | "perKm"
    | "victory"
    | "perTrump"
    | "set"
    | "perBlitz"
    | "winCareful"
    | "perShutout"
    | "extension",
    number
  >;
};
type Identity = { id: string; seed: number };
type ViewRequest = {
  game: unknown;
  seat: number;
  bots: boolean[];
  teams: boolean;
  extension: boolean;
};
type Request =
  | {
      type: "begin";
      identity: Identity;
      bots: boolean[];
      teams: boolean;
      start: number;
      extension: boolean;
    }
  | { type: "restore"; save: unknown }
  | { type: "advance"; save: unknown; seat: number; action: unknown; identity: Identity };
export type Engine = {
  (record: Replay): Frame | null;
  match(request: Request): Match | null;
  accepts(request: ViewRequest): boolean;
  rules: Rules;
};

interface Exports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  rally_input(size: number): number;
  rally_evaluate(): number;
  rally_match(): number;
  rally_snapshot(): number;
  rally_rules(): number;
  rally_output(): number;
}

export async function engine(wasm: ArrayBuffer): Promise<Engine> {
  const { instance } = await WebAssembly.instantiate(wasm);
  const api = instance.exports as Exports;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  function read<T>(length: number): T {
    const output = new Uint8Array(api.memory.buffer, api.rally_output(), length);
    return JSON.parse(decoder.decode(output));
  }
  function invoke<T>(value: Replay | Request | ViewRequest, evaluate: () => number): T | null {
    const input = encoder.encode(JSON.stringify(value));
    if (input.length > 65_536) return null;
    const start = api.rally_input(input.length);
    new Uint8Array(api.memory.buffer, start, input.length).set(input);
    const length = evaluate();
    return length ? read<T | null>(length) : null;
  }
  return Object.assign((record: Replay) => invoke<Frame>(record, api.rally_evaluate), {
    match: (request: Request) => invoke<Match>(request, api.rally_match),
    accepts: (request: ViewRequest) => invoke<boolean>(request, api.rally_snapshot) === true,
    rules: read<Rules>(api.rally_rules()),
  });
}
