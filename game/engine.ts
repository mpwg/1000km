// SPDX-License-Identifier: AGPL-3.0-or-later

export type Card = "eco" | "boost" | "spare" | "empty" | "station";
export type Route = "fast" | "safe" | "drain" | "yield" | "swap" | "install" | "charge";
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
  gate: number | null;
};
export type Car = {
  km: number;
  battery: "ready" | "station" | "empty" | "detour";
  score: number;
  rank: number;
};
export type Board = {
  revision: number;
  actor: number | null;
  reaction: number | null;
  sides: Car[];
  events: Move[];
  gates: (number | null)[];
};
export type Hand = { hand: Card[]; options: Choice[] };
export type Replay = {
  seed: number;
  count: number;
  start: number;
  teams: boolean;
  moves: [number, number][];
};
export type Frame = { board: Board; seats: Hand[]; bot: number | null };
export type Engine = (record: Replay) => Frame | null;

interface Exports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  rally_input(size: number): number;
  rally_evaluate(): number;
  rally_output(): number;
}

export async function engine(wasm: ArrayBuffer): Promise<Engine> {
  const { instance } = await WebAssembly.instantiate(wasm);
  const api = instance.exports as Exports;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  return (record) => {
    const input = encoder.encode(JSON.stringify(record));
    if (input.length > 65_536) return null;
    const start = api.rally_input(input.length);
    new Uint8Array(api.memory.buffer, start, input.length).set(input);
    const length = api.rally_evaluate();
    if (!length) return null;
    const output = new Uint8Array(api.memory.buffer, api.rally_output(), length);
    return JSON.parse(decoder.decode(output));
  };
}
