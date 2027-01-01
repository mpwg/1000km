// SPDX-License-Identifier: AGPL-3.0-or-later

import { isId, newId } from "../connection-test/signal.ts";
import type { Board, Engine, Frame, Hand, Replay } from "./engine.ts";

export type Save = {
  schema: 1;
  id: string;
  bots: boolean[];
  votes: number[];
  record: Replay;
};
export type Match = { save: Save; frame: Frame };
export type Snapshot = Hand & { id: string; board: Board; votes: number[] };

export function begin(run: Engine, bots: boolean[], teams: boolean, start = 0): Match {
  const record: Replay = {
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
    count: bots.length,
    start,
    teams,
    moves: [],
  };
  const match = restore(run, {
    schema: 1,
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
    save.schema !== 1 ||
    !isId(save.id) ||
    !Array.isArray(save.bots) ||
    save.bots[0] !== false ||
    !save.bots.every((b) => typeof b === "boolean") ||
    save.bots.length !== save.record?.count ||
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
      return begin(run, save.bots, save.record.teams, (save.record.start + 1) % save.bots.length);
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
