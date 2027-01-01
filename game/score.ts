// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Car } from "./engine.ts";
import { icon, helmet } from "./icons.ts";
import type { Table } from "./table.ts";
import type { Text } from "./view.ts";

export function names(t: Text, table: Table) {
  const driver = (i: number) =>
    i === table.seat
      ? t("me")
      : table.bots[i]
        ? ["", "Mika", "Nora", "Luca"][i]
        : t("driver", { n: i + 1 });
  const side = (i: number) => (table.teams ? t("team", { letter: i % 2 ? "B" : "A" }) : driver(i));
  return { driver, side };
}

export function scoreSheet(t: Text, car: Car) {
  const keys = ["victory", "trumps", "set", "blitz", "careful", "shutout", "extension"] as const;
  return `<dl class="breakdown"><dt>${t("distance")}</dt><dd>${t("km", { n: car.km })}</dd>
    ${keys
      .filter((key) => car.bonus[key] > 0)
      .map((key) => `<dt>${t(key)}</dt><dd>+${car.bonus[key]}</dd>`)
      .join("")}
    <dt>${t("total")}</dt><dd>${t("points", { n: car.score })}</dd></dl>`;
}

export function results(t: Text, table: Table, waiting: boolean) {
  const { bots, seat, teams } = table;
  const { board, votes } = table.game!;
  const { sides } = board;
  const { side } = names(t, table);
  const head = `data-revision="${board.revision}" data-seat="${seat}"`;
  const ranked = sides.map((s, i) => ({ ...s, i })).sort((a, b) => a.rank - b.rank);
  const voters = bots.filter((bot) => !bot).length;
  const winner = ranked[0];
  return `<section class="results" ${head} data-results>
      <div class="cup">${icon("trophy")}</div>
      <h2>${t("results")}</h2>
      <h1>${ranked[1].rank === 1 ? t("draw") : !teams && winner.i === seat ? t("youWon") : t("won", { name: side(winner.i) })}</h1>
      <p class="finisher">${board.winner === null ? t("exhausted") : t("firstAcross", { name: side(board.winner) })}</p>
      <ol>${ranked
        .map(
          (s) => `<li class="${s.rank === 1 ? "leading" : ""}"><details>
        <summary><b>${s.rank}.</b>${helmet(s.i)}<span><strong>${side(s.i)}</strong><small>${t("scoreDetail", { km: s.km, points: s.score - s.km })}</small></span><b data-score>${t("points", { n: s.score })}</b>${icon("next")}</summary>
        ${scoreSheet(t, s)}
      </details></li>`,
        )
        .join("")}</ol>
      <button class="main-action" data-do="rematch" ${votes.includes(seat) || waiting ? "disabled" : ""}>${t("rematch")}${icon("next")}</button>
      ${voters > 1 ? `<p role="status">${t("votes", { yes: votes.length, total: voters })}</p>` : ""}
      <button class="text-btn" data-do="leave">${t("newRace")}</button>
    </section>`;
}
