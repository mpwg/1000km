// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "bun:test";
import type { Car } from "./engine";
import { results } from "./score";
import { translate, type Lang } from "./text";

const car: Car = {
  status: "ready",
  km: 1000,
  score: 2800,
  rank: 1,
  trumps: ["station", "service", "garage", "priority"],
  blitz: ["station"],
  distances: Array(10).fill("km100"),
  bonus: {
    victory: 400,
    trumps: 400,
    set: 300,
    blitz: 200,
    careful: 300,
    shutout: 0,
    extension: 200,
  },
};
const opponent: Car = {
  status: "stop",
  km: 100,
  score: 100,
  rank: 2,
  trumps: [],
  blitz: [],
  distances: ["km100"],
  bonus: { victory: 0, trumps: 0, set: 0, blitz: 0, careful: 0, shutout: 0, extension: 0 },
};

function result(lang: Lang, sides: Car[], winner: number | null) {
  return results(
    (key, values) => translate(lang, key, values),
    {
      bots: sides.map((_, i) => i > 0),
      teams: false,
      present: sides.map(() => true),
      seat: 0,
      extension: true,
      game: {
        board: {
          sides,
          actor: null,
          reaction: null,
          revision: 60,
          remaining: 0,
          discard: null,
          events: [],
          winner,
          goal: 1000,
          extendedBy: 0,
          extending: false,
        },
        id: "game",
        votes: [],
        options: [],
        hand: [],
        preferred: null,
      },
    },
    false,
  )
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
}

test("the results show each earned bonus and keep the 200 reaction points separate from the four trumps", () => {
  const text = result("de", [car, opponent], 0);
  expect(text).toContain("2800 Pkt.");
  expect(text).toMatch(/Blitzreaktion\w* \+200/);
  expect(text).toContain("Trümpfe +400");
  expect(text).toContain("Alle vier Trümpfe +300");
  expect(text).toContain("Rallyesieg +400");
  expect(text).toContain("Ohne 200 km +300");
  expect(text).toContain("Verlängerung +200");
});

test("finishing first is identified separately from the point ranking", () => {
  const text = result(
    "en",
    [
      {
        ...opponent,
        km: 950,
        score: 1850,
        rank: 1,
        bonus: { ...opponent.bonus, trumps: 300, blitz: 600 },
      },
      {
        ...opponent,
        km: 1000,
        score: 1600,
        rank: 2,
        bonus: { ...opponent.bonus, victory: 400, extension: 200 },
      },
    ],
    1,
  );
  expect(text).toContain("Mika");
  expect(text).toMatch(/First across the line · Mika/);
  expect(text).toContain("1850 pts");
});

test("a failed extension shows exhaustion and the opponent's bonus without declaring a finisher", () => {
  const text = result(
    "en",
    [
      { ...opponent, km: 700, score: 700 },
      { ...opponent, km: 600, rank: 1, score: 800, bonus: { ...opponent.bonus, extension: 200 } },
    ],
    null,
  );
  expect(text).toContain("Nobody reached the finish");
  expect(text).toContain("Extension +200");
});
