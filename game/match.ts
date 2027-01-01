// SPDX-License-Identifier: AGPL-3.0-or-later

import { newId } from "../connection-test/signal.ts";
import { type Board, type Engine, type Frame, type Hand, type Replay } from "./engine.ts";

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

export function isSnapshot(
  run: Engine,
  game: unknown,
  {
    seat,
    bots,
    teams,
    extension,
  }: { seat: number; bots: boolean[]; teams: boolean; extension: boolean },
): game is Snapshot {
  try {
    return run.accepts({ seat, bots, teams, extension, game });
  } catch {
    // Invalid or excessively nested packets must not escape to the renderer.
    return false;
  }
}
