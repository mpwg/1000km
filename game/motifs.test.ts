// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "bun:test";
import { cards } from "./engine.ts";
import { motif } from "./motifs.ts";

test("every card has distinct art even with captions hidden", () => {
  const illustrations = cards.map(motif);
  expect(new Set(illustrations).size).toBe(cards.length);
});

test("repeated cards render offline without duplicate IDs or additional spoken labels", async () => {
  const hand = cards.flatMap((card) => [motif(card), motif(card)]).join("");
  let decorative = 0;
  let conflicts = 0;
  await new HTMLRewriter()
    .on('svg[aria-hidden="true"]', {
      element() {
        decorative++;
      },
    })
    .on("[id], [href], image, text, script", {
      element() {
        conflicts++;
      },
    })
    .transform(new Response(hand))
    .text();
  expect(decorative).toBe(cards.length * 2);
  expect(conflicts).toBe(0);
});
