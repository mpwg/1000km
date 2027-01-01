// SPDX-License-Identifier: AGPL-3.0-or-later

import { names, results, scoreSheet } from "./score.ts";
import { panorama } from "./art.ts";
import { motif } from "./motifs.ts";
import type { Move, Car } from "./engine.ts";
import { icon, helmet, car } from "./icons.ts";
import type { Table } from "./table.ts";
import type { DeckView } from "./cards.ts";
import type { Key } from "./text.ts";

export type Text = (key: Key, values?: Record<string, string | number>) => string;

export function pill(command: string, label: string, selected: boolean, disabled = false) {
  return `<button data-do="${command}" aria-pressed="${selected}" ${disabled ? "disabled" : ""}>${label}</button>`;
}
function group(t: Text, key: Key, body: string) {
  return `<div class="field"><b>${t(key)}</b><div class="switch" role="group" aria-label="${t(key)}">${body}</div></div>`;
}
export function inviteButton(t: Text, i: number) {
  return `<button data-do="invite-${i}" class="invite" aria-label="${t("invite", { n: i + 1 })}">${icon("qr")} ${t("qr")}</button>`;
}

export function grid(t: Text, table: Table, deck: DeckView) {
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
     <div class="fan">${(["km50", "km100", "station"] as const).map((card) => `<div class="${deck.style(card)}">${deck.face(t, card)}</div>`).join("")}</div>
   </div>
   <div class="setup">
    <h1>${t(control ? "newRace" : "lineUp")}</h1>
    ${options}
    <div class="course"><b>${icon("flag")}${t("km", { n: teams ? 1000 : 700 })}</b>
      ${control && !teams ? `<button data-do="extension" aria-pressed="${table.extension}">${t("switchExtension")}<i></i></button>` : t(teams ? "teams" : table.extension ? "extensionAllowed" : "solo")}
    </div>
    ${control ? `<h2>${t("lineUp")}</h2>` : ""}
    <ol class="seats">${seats}</ol>
    ${control ? `<button class="main-action" data-do="start" ${!present.every(Boolean) ? "disabled" : ""}>${icon("flag")}${t("start")}${icon("next")}</button>` : `<p role="status">${t("waiting")}</p>`}
   </div>
 </section>`;
}

function stateName(car: Car): Key {
  return (
    {
      start: "starting",
      ready: "go",
      repaired: "needsGo",
      stop: "stop",
      motor: "motor",
      empty: "empty",
      flat: "flat",
      limit: "pace",
    } as const
  )[car.status];
}
export function tableau(t: Text, table: Table, index: number) {
  const car = table.game!.board.sides[index];
  const trumps = car.trumps
    .map(
      (card) =>
        `<li>${motif(card)}<b>${t(card)}</b>${car.blitz.includes(card) ? `<small>${t("blitz")}</small>` : ""}</li>`,
    )
    .join("");
  return `<article><h3>${t(stateName(car))}</h3>
    <p>${car.distances.map((card) => t(card)).join(" + ") || t("km", { n: 0 })}</p>
    <h3>${t("trumps")}</h3><ol class="guide">${trumps || "–"}</ol>
    <h3>${t("breakdown")}</h3>${scoreSheet(t, car)}</article>`;
}

export function recordText(t: Text, table: Table, event: Move) {
  const { side, driver } = names(t, table);
  const text =
    event.target === null
      ? t(event.route)
      : !table.teams && event.target === table.seat
        ? t("againstYou")
        : t("attack", { name: side(event.target) });
  return [driver(event.actor), event.card ? t(event.card) : "", text].filter(Boolean).join(" · ");
}

export function race(t: Text, table: Table, selected: number, waiting: boolean, deck: DeckView) {
  const { bots, seat, teams } = table;
  const { board, hand, options } = table.game!;
  const { sides, actor, reaction, events, goal, extending } = board;
  if (actor === null) return results(t, table, waiting);
  const { driver, side } = names(t, table);
  const me = sides[seat % sides.length];
  const active = actor === seat;
  const reacting = reaction !== null;
  const incoming = events[0]?.card;
  const title = active
    ? reacting && incoming
      ? t("react", { card: t(incoming) })
      : t(extending ? "extensionDecision" : "yourTurn")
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
      const progress = Math.min(100, (s.km * 100) / goal);
      return `<button type="button" data-do="side-${i}" data-side="${i}" class="lane ${actor % sides.length === i ? "active" : ""}" aria-haspopup="dialog">
      <span class="driver">${helmet(i)}<span><strong>${side(i)}</strong><small>${drivers}</small></span></span>
      <span class="track"><span class="trail" style="width:${progress}%"></span>
        <span class="vehicle" style="left:${progress}%">${car(i)}</span>
        <span class="protection">${s.trumps.map((card) => `<span aria-label="${t(card)}" role="img">${motif(card)}</span>`).join("")}</span>
      </span>
      <span class="distance"><strong>${t("km", { n: s.km })}</strong><small class="${s.status}">${t(stateName(s))}</small></span>
      <b class="score">${t("points", { n: s.score })}</b>
    </button>`;
    })
    .join("");

  const choice = options.find((o) => o.slot === selected);
  const picked = hand[selected];
  function hint() {
    if (!active) return events.length ? recordText(t, table, events[0]) : t("hand");
    if (extending) return t("extensionHelp");
    if (reacting) return picked ? t("reactionHelp", { card: t(picked) }) : t("noCounter");
    if (!picked || !choice) return t("hand");
    const help =
      choice.route === "discard"
        ? t("discardHelp")
        : choice.route === "drive" && me.km + choice.delta >= goal
          ? t("lastDrive")
          : deck.effect(t, picked, me);
    return t("playHint", { card: t(picked), effect: help });
  }
  const cards = hand
    .map((card, i) => {
      const available = options.some((o) => o.slot === i);
      return `<button data-card="${card}" data-do="select-${i}" class="${deck.style(card)}" aria-label="${t(card)}" aria-pressed="${available && selected === i}" ${!available || waiting ? "disabled" : ""}>${deck.face(t, card)}</button>`;
    })
    .join("");
  const actions = options
    .map((o, i) => {
      if (o.slot !== null && o.slot !== selected) return "";
      const label = o.target !== null ? t("attack", { name: side(o.target) }) : t(o.route);
      const symbol =
        o.route === "blitz"
          ? "bolt"
          : o.route === "trump"
            ? "shield"
            : o.route === "finish"
              ? "flag"
              : "next";
      return `<button data-route="${o.route}" data-do="play-${i}" ${waiting ? "disabled" : ""}>${icon(symbol)}${label}${o.delta ? `<b>+${t("km", { n: o.delta })}</b>` : ""}</button>`;
    })
    .join("");
  return `<section class="race" data-revision="${board.revision}" data-seat="${seat}" data-actor="${actor}">
  <div class="board">
   <div class="race-title"><b>${icon("flag")}${t(teams ? "teams" : "solo")} · ${t("km", { n: goal })}</b>
   <span data-stock aria-label="${t("stock")}"><i></i>${board.remaining}</span>
   <button class="text-btn" data-do="log">${icon("log")}${t("gameLog")}</button></div>
   ${rows}
  </div>
  <div class="turn" role="status"><h1>${title}</h1><p>${hint()}</p></div>
  <div class="hand ${active ? "active-hand" : ""}" role="group" aria-label="${t("hand")}">${cards}</div>
  <div class="actions">${actions}</div>
  <div class="last">${active && events.length ? `<span>${recordText(t, table, events[0])}</span>` : ""}
    <span>${t("pile")} · ${board.discard ? t(board.discard) : "–"}</span></div>
 </section>`;
}

export function pause(t: Text, table: Table, seat: number) {
  return `<section class="info" data-seat="${table.seat}">${helmet(seat)}<h1>${t("pause")}</h1><p>${t(table.seat ? "pausedGuest" : "missing", { driver: t("driver", { n: seat + 1 }) })}</p>${!table.seat ? inviteButton(t, seat) : ""}<button class="text-btn" data-do="leave">${t(table.seat ? "leave" : "leaveHost")}</button></section>`;
}
