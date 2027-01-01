// SPDX-License-Identifier: AGPL-3.0-or-later

import { panorama } from "./art.ts";
import { motif } from "./motifs.ts";
import type { Card, Move, Car } from "./engine.ts";
import { icon, helmet, car } from "./icons.ts";
import { missing, type Table } from "./table.ts";
import type { Key } from "./text.ts";

export type Text = (key: Key, values?: Record<string, string | number>) => string;
export const kilometres: Record<Card, number> = {
  boost: 150,
  eco: 100,
  station: 50,
  spare: 75,
  empty: 75,
};

export function pill(command: string, label: string, selected: boolean, disabled = false) {
  return `<button data-do="${command}" aria-pressed="${selected}" ${disabled ? "disabled" : ""}>${label}</button>`;
}
function group(t: Text, key: Key, body: string) {
  return `<div class="field"><b>${t(key)}</b><div class="switch" role="group" aria-label="${t(key)}">${body}</div></div>`;
}
export function inviteButton(t: Text, i: number) {
  return `<button data-do="invite-${i}" class="invite" aria-label="${t("invite", { n: i + 1 })}">${icon("qr")} ${t("qr")}</button>`;
}

function cardFace(t: Text, card: Card) {
  return `<span class="value">${kilometres[card]} <small>km</small></span>${motif(card)}<span class="caption">${t(card === "station" ? "shortStation" : card === "spare" ? "shortSpare" : card)}</span>`;
}
function names(t: Text, table: Table) {
  const driver = (i: number) =>
    i === table.seat
      ? t("me")
      : table.bots[i]
        ? ["", "Mika", "Nora", "Luca"][i]
        : t("driver", { n: i + 1 });
  const side = (i: number) => (table.teams ? t("team", { letter: i % 2 ? "B" : "A" }) : driver(i));
  return { driver, side };
}
export function grid(t: Text, table: Table) {
  const { bots, seat, teams, present } = table;
  const { driver, side } = names(t, table);
  const count = bots.length;
  const control = seat === 0;
  const options = control
    ? group(
        t,
        "drivers",
        [2, 3, 4]
          .map((n) => pill("count-" + n, String(n), count === n, bots.slice(n).includes(false)))
          .join(""),
      ) +
      (count === 4
        ? group(t, "scoring", pill("solo", t("solo"), !teams) + pill("teams", t("teams"), teams))
        : "")
    : "";
  const seats = bots
    .map((bot, i) => {
      const connected = !bot && present[i];
      return `<li>
    ${helmet(i)}
    <div><strong>${driver(i)}</strong>${teams ? `<small>${side(i)}</small>` : ""}</div>
    <span class="role ${connected && i ? "joined" : ""}">${icon(bot ? "bot" : i ? "check" : "user")}${t(bot ? "bot" : i === 0 ? "host" : connected ? "connected" : "connecting")}</span>
    ${control && i ? (bot || !connected ? inviteButton(t, i) : `<button class="round" data-do="remove-${i}" aria-label="${t("remove", { n: i + 1 })}">${icon("close")}</button>`) : ""}
    </li>`;
    })
    .join("");
  return `<section class="grid" data-seat="${seat}">
   <div class="poster" aria-hidden="true">
     <div class="scene">${panorama()}</div>
     <div class="fan">${(["eco", "boost", "station"] as const).map((card) => `<div class="card ${card}">${cardFace(t, card)}</div>`).join("")}</div>
   </div>
   <div class="setup">
    <h1>${t(control ? "newRace" : "lineUp")}</h1>
    ${options}
    ${control ? `<h2>${t("lineUp")}</h2>` : ""}
    <ol class="seats">${seats}</ol>
    ${control ? `<button class="main-action" data-do="start" ${missing(table) !== -1 ? "disabled" : ""}>${icon("flag")}${t("start")}${icon("next")}</button>` : `<p role="status">${t("waiting")}</p>`}
   </div>
 </section>`;
}

function stateName(car: Car): Key {
  return ({ ready: "readyRoute", detour: "detour", empty: "onEmpty", station: "shield" } as const)[
    car.battery
  ];
}

export function recordText(t: Text, table: Table, event: Move) {
  const { side, driver } = names(t, table);
  const text = event.target === null ? t(event.route) : t("drain", { name: side(event.target) });
  return [
    driver(event.actor),
    event.card ? t(event.card) : "",
    text,
    event.delta ? "+" + t("km", { n: event.delta }) : "",
    event.gate ? t("lead", { km: event.gate }) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function race(t: Text, table: Table, selected: number, waiting: boolean) {
  const { bots, seat, teams } = table;
  const { board, hand, options, votes } = table.game!;
  const { sides, actor, reaction, events } = board;
  const { driver, side } = names(t, table);
  const head = `data-revision="${board.revision}" data-seat="${seat}"`;
  if (actor === null) {
    const ranked = sides.map((s, i) => ({ ...s, i })).sort((a, b) => a.rank - b.rank);
    const voters = bots.filter((bot) => !bot).length;
    const winner = ranked[0];
    return `<section class="results" ${head} data-results>
      <div class="cup">${icon("trophy")}</div>
      <h2>${t("results")}</h2>
      <h1>${ranked[1].rank === 1 ? t("draw") : !teams && winner.i === seat ? t("youWon") : t("won", { name: side(winner.i) })}</h1>
      <ol>${ranked.map((s) => `<li><b>${s.rank}.</b>${helmet(s.i)}<div><strong>${side(s.i)}</strong><small>${t("scoreDetail", { km: s.km, points: s.score - s.km })}</small></div><b data-score>${t("points", { n: s.score })}</b></li>`).join("")}</ol>
      <button class="main-action" data-do="rematch" ${votes.includes(seat) || waiting ? "disabled" : ""}>${t("rematch")}${icon("next")}</button>
      ${voters > 1 ? `<p role="status">${t("votes", { yes: votes.length, total: voters })}</p>` : ""}
      <button class="text-btn" data-do="leave">${t("newRace")}</button>
    </section>`;
  }
  const current = seat % sides.length;
  const me = sides[current];
  const active = actor === seat;
  const reacting = reaction !== null;
  const title = active
    ? t(reacting ? "react" : "yourTurn")
    : t(reacting ? "reacts" : "turn", { driver: driver(actor) });
  const rows = sides
    .map((s, i) => {
      const drivers = teams
        ? [i, i + 2].map((j) => driver(j)).join(" + ")
        : bots[i]
          ? t("bot")
          : i === seat
            ? t("driver", { n: i + 1 })
            : t(i === 0 ? "host" : "connected");
      return `<div data-side="${i}" class="lane ${actor % sides.length === i ? "active" : ""}">
      <div class="driver">${helmet(i)}<div><strong>${side(i)}</strong><small>${drivers}</small></div></div>
      <div class="track"><div class="trail" style="width:${s.km / 10}%"></div>
        ${board.gates.map((gate, j) => `<i class="gate ${gate === i ? "earned" : ""}" style="left:${25 * (j + 1)}%">${gate === i ? "+25" : ""}</i>`).join("")}
        <span class="vehicle" style="left:${s.km / 10}%">${car(i)}</span>
      </div>
      <div class="distance"><strong>${t("km", { n: s.km })}</strong><small class="${s.battery}">${t(stateName(s))}</small></div>
      <b class="score">${t("points", { n: s.score })}</b>
    </div>`;
    })
    .join("");
  let hint: Key = "choose";
  if (reacting) hint = options.length === 1 ? "noCounter" : "reactionHelp";
  else if (me.battery === "empty") hint = "chargeHelp";
  else if (hand[selected] === "empty")
    hint = options.some((o) => o.target !== null) ? "emptyHelp" : "emptyNoTarget";
  else if (hand[selected] === "station") hint = "stationHelp";
  else if (hand[selected] === "spare") hint = "spareHelp";
  else if (me.battery !== "station") hint = "routeHelp";
  const cards = hand
    .map((card, i) => {
      const available = options.some((o) => o.slot === i);
      return `<button data-card="${card}" data-do="select-${i}" class="card ${card}" aria-label="${t("selected", { card: t(card), km: kilometres[card] })}" aria-pressed="${available && selected === i}" ${!available || waiting ? "disabled" : ""}>${cardFace(t, card)}</button>`;
    })
    .join("");
  const actions = options
    .map((o, i) => {
      if (o.slot !== null && o.slot !== selected) return "";
      const label = o.target !== null ? t("drain", { name: side(o.target) }) : t(o.route);
      const symbol = o.route === "safe" ? "shield" : o.route === "fast" ? "next" : "electric";
      return `<button data-route="${o.route}" data-do="play-${i}" ${waiting ? "disabled" : ""}>${icon(symbol)}${label}${o.delta ? `<b>+${t("km", { n: o.delta })}</b>` : ""}</button>`;
    })
    .join("");
  return `<section class="race" ${head} data-actor="${actor}">
  <div class="board">
   <div class="race-title"><b>${icon("flag")}${t(teams ? "teams" : "solo")} · 1000 km</b>
   <button class="text-btn" data-do="log">${icon("log")}${t("gameLog")}</button></div>
   ${rows}
  </div>
  <div class="turn" role="status"><h1>${title}</h1><p>${active ? t(hint) : events.length ? recordText(t, table, events[0]) : t("hand")}</p></div>
  <div class="hand ${reacting && active ? "reacting" : ""}" role="group" aria-label="${t("hand")}">${cards}</div>
  <div class="actions">${actions}</div>
  ${active && events.length ? `<p class="last">${recordText(t, table, events[0])}</p>` : ""}
 </section>`;
}

export function pause(t: Text, table: Table, seat: number) {
  return `<section class="info" data-seat="${table.seat}">${helmet(seat)}<h1>${t("pause")}</h1><p>${t(table.seat ? "pausedGuest" : "missing", { driver: t("driver", { n: seat + 1 }) })}</p>${!table.seat ? inviteButton(t, seat) : ""}<button class="text-btn" data-do="leave">${t(table.seat ? "leave" : "leaveHost")}</button></section>`;
}
