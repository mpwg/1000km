// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "bun:test";
import { engine } from "./engine";

test("the browser guide gets its quantities, protections and payouts from the same Wasm as the rally", async () => {
  const run = await engine(
    await Bun.file("target/wasm32-unknown-unknown/release/rally.wasm").arrayBuffer(),
  );
  expect(run.rules?.cards.length).toBe(19);
  expect(run.rules.cards.reduce((total, face) => total + face.copies, 0)).toBe(110);
  expect(run.rules.cards.find((face) => face.card === "station")).toMatchObject({
    family: "safety",
    copies: 1,
    protects: "empty",
  });
  expect(run.rules.points).toEqual({
    perKm: 1,
    victory: 400,
    perTrump: 100,
    set: 300,
    perBlitz: 200,
    winCareful: 300,
    perShutout: 500,
    extension: 200,
  });
});
