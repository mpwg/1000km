// SPDX-License-Identifier: AGPL-3.0-or-later

import encodeQR from "qr";
import { DeckView } from "./cards.ts";
import { names } from "./score.ts";
import { engine } from "./engine.ts";
import { REVISION, VERSION, WASM_URL, registerOffline } from "./offline.ts";
import { icon } from "./icons.ts";
import { RallyRoom, missing } from "./table.ts";
import { language, translate, type Lang } from "./text.ts";
import { grid, race, tableau, pause, pill, recordText, type Text } from "./view.ts";

const main = document.querySelector("main")!;
const dialog = document.querySelector("dialog")!;
const header = document.querySelector("header")!;
const notice = document.querySelector("#notice")!;
const footer = document.querySelector("footer")!;
const repo = "https://github.com/mpwg/1000km";
let lang: Lang = language(navigator.languages);
let volume = 0.25;
try {
  const stored = localStorage.getItem("1000km:lang");
  if (stored === "de" || stored === "en") lang = stored;
  const level = Number(localStorage.getItem("1000km:volume") ?? "0.25");
  if (level >= 0 && level <= 1) volume = level;
} catch {
  /* Preferences are optional. */
}
const t: Text = (key, args) => translate(lang, key, args);
let offline: "ready" | "updated" | "error" | undefined;
let room: RallyRoom;
let update = () => {};
let selected = -1;
let lastControlWasPlay = false;
let deck: DeckView;
let viewedSide = 0;
let last = "";
let modal: "settings" | "rules" | "leave" | "side" | "log" | undefined;
let opener: string | undefined;
let sound: AudioContext | undefined;

function cue(action: string) {
  if (!volume || !window.AudioContext) return;
  try {
    sound ??= new AudioContext();
    if (sound.state === "suspended") void sound.resume();
    const tone = sound.createOscillator(),
      gain = sound.createGain();
    const time = sound.currentTime;
    const drive = action === "start" || action === "play" || action === "rematch";
    tone.type = "sine";
    tone.frequency.setValueAtTime(drive ? 145 : 620, time);
    tone.frequency.exponentialRampToValueAtTime(drive ? 470 : 330, time + (drive ? 0.12 : 0.04));
    gain.gain.setValueAtTime(0.18 * volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + (drive ? 0.28 : 0.095));
    tone.connect(gain).connect(sound.destination);
    tone.start(time);
    tone.stop(time + 0.3);
  } catch {
    /* Sound must not block a turn. */
  }
}
function remember(key: string, value: string) {
  try {
    localStorage.setItem("1000km:" + key, value);
  } catch {
    room.warning = "saveError";
  }
}

function shell() {
  document.documentElement.lang = lang;
  header.innerHTML = `<a href="https://games.gehri.xyz/">${icon("back")}${t("games")}</a>
  <div class="wordmark"><i></i>1000<span>km</span></div>
  <nav><button data-do="settings" class="round" aria-label="${t("settings")}">${icon("settings")}</button><button data-do="rules" class="round" aria-label="${t("rules")}">${icon("rules")}</button></nav>`;
  footer.innerHTML = `<span>Version ${VERSION}</span> · <a target="_blank" rel="noopener" href="${repo}/commit/${REVISION}">Commit ${REVISION.slice(0, 12)}</a> · <a target="_blank" rel="noopener" href="${repo}">${t("repository")}</a>`;
}

function overlay(title: string, body: string) {
  dialog.innerHTML = `<div class="modal-head"><h2 id="modal-heading">${title}</h2><button class="round" data-do="close" aria-label="${t("close")}">${icon("close")}</button></div>${body}`;
  if (!dialog.open) dialog.showModal();
}

function showDialog() {
  const { table, invite } = room;
  const guest = !!table.seat;
  const exitLabel = t(guest ? "leave" : "leaveHost");
  if (invite) {
    const { seat, url, error } = invite;
    const content = error
      ? `<p>${t(error)}</p><button class="main-action" data-do="invite-${seat}">${t("retry")}</button>`
      : url
        ? `<img class="qr" alt="${t("inviteAlt")}" src="${encodeQR(url, "data-url", { border: 4, scale: 6, ecc: "medium" })}">
    <p>${t("inviteHint")}</p>
    <input class="link" readonly aria-label="${t("link")}" value="${url}"><small>${t(["localhost", "127.0.0.1"].includes(location.hostname) ? "loopback" : "networkHint")}</small>`
        : `<p class="busy" role="status">${t("preparing")}</p>`;
    overlay(
      t("invite", { n: seat + 1 }),
      `<div class="invite-panel"><div class="switch" role="group" aria-label="${t("network")}">${pill("internet", t("internet"), room.mode === "internet")}${pill("lan", t("lan"), room.mode === "lan")}</div>${content}</div>`,
    );
    return;
  }
  switch (modal) {
    case "settings":
      overlay(
        t("settings"),
        `<div class="prefs">
    <strong>${t("language")}</strong><div class="switch">${pill("de", "Deutsch", lang === "de")}${pill("en", "English", lang === "en")}</div>
    <label for="volume">${t("volume")}</label><input id="volume" type="range" min="0" max="100" step="5" value="${Math.round(volume * 100)}">
    ${table.game || guest ? `<button class="text-btn danger" data-do="leave">${icon("exit")}${exitLabel}</button>` : ""}
    <small>1000km · ${VERSION}${offline ? " · " + t(offline) : ""}</small>
    <a target="_blank" rel="noopener" href="${repo}/tree/${REVISION}">${t("source")}</a>
    <a target="_blank" rel="noopener" href="./THIRD-PARTY.txt">${t("licences")}</a>
    </div>`,
      );
      break;
    case "rules":
      overlay(t("rules"), deck.guide(t));
      break;
    case "side":
      overlay(
        t("tableau", { name: names(t, table).side(viewedSide) }),
        tableau(t, table, viewedSide),
      );
      break;
    case "log":
      overlay(
        t("gameLog"),
        `<ol class="history">${table.game?.board.events.map((e) => `<li>${recordText(t, table, e)}</li>`).join("") || t("start")}</ol>`,
      );
      break;
    case "leave":
      overlay(
        exitLabel,
        `<p>${t(guest ? "leaveHint" : "endHint")}</p><button class="main-action" data-do="exit">${exitLabel}</button><button class="text-btn" data-do="close">${t("cancel")}</button>`,
      );
      break;
    default:
      if (dialog.open) {
        dialog.close();
        if (opener) focusControl(opener);
        opener = undefined;
      }
  }
}

function focusControl(id: string) {
  document.querySelector<HTMLElement>(`[data-do="${id}"]`)?.focus({ preventScroll: true });
}

function render() {
  const focus = (document.activeElement as HTMLElement)?.dataset.do;
  const { table, message, warning } = room;
  const { game } = table;
  const absent = missing(table);
  notice.innerHTML = warning
    ? `<div role="alert">${t(warning)} ${warning === "conflict" ? `<button data-do="reload">${t("reload")}</button>` : ""}</div>`
    : "";
  if (message) {
    const recoverable = message === "damaged" || message === "legacy";
    main.innerHTML = `<section class="info"><h2>${t(recoverable ? "newRace" : "joinInfo")}</h2><p role="status">${t(message)}</p>
    ${recoverable ? `<button class="text-btn" data-do="export">${t("download")}</button>` : ""}
    ${message !== "connecting" ? `<button class="main-action" data-do="${recoverable ? "leave" : "exit"}">${t("newRace")}</button>` : ""}</section>`;
  } else if (!game) main.innerHTML = grid(t, table, deck);
  else if (absent >= 0) main.innerHTML = pause(t, table, absent);
  else {
    const key = game.id + game.board.revision;
    const justMoved = last === game.id + (game.board.revision - 1);
    if (last !== key) {
      selected = game.options[game.preferred ?? 0]?.slot ?? -1;
      last = key;
    }
    main.innerHTML = race(t, table, selected, room.pending || warning === "conflict", deck);
    const move = game.board.events[0];
    if (justMoved && move?.delta > 0) {
      const side = move.actor % game.board.sides.length;
      const track = main.querySelector<HTMLElement>(`[data-side="${side}"] .track`);
      const start = game.board.sides[side].km - move.delta;
      track?.style.setProperty("--start", `${(start * 100) / game.board.goal}%`);
      track?.classList.add("moving");
    }
  }
  showDialog();
  if (focus && dialog.open === !!dialog.querySelector(`[data-do="${focus}"]`)) focusControl(focus);
  update();
}
function dismiss() {
  modal = undefined;
  if (room.invite) room.cancel();
  else render();
}

dialog.addEventListener("cancel", (e) => {
  e.preventDefault();
  dismiss();
});
dialog.addEventListener("click", (e) => {
  if (e.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    dismiss();
});
dialog.addEventListener("input", (e) => {
  const field = e.target as HTMLInputElement;
  if (field.id === "volume") {
    volume = Number(field.value) / 100;
    remember("volume", String(volume));
  }
});
dialog.addEventListener("change", () => cue("select"));
document.addEventListener("click", (event) => {
  const element = event.target as Element;
  if (element instanceof HTMLInputElement && element.readOnly) element.select();
  const btn = element.closest<HTMLButtonElement>("button[data-do]");
  if (!room || !btn || btn.disabled) return;
  const id = btn.dataset.do!;
  const [action, index] = id.split("-");
  const i = Number(index);
  // A reaction or an extension decision can leave the same driver in control.
  const { seat, game } = room.table;
  const repeated = action === "play" && lastControlWasPlay && event.detail > 1;
  lastControlWasPlay = action === "play" && !repeated;
  if (repeated && game?.board.events[0]?.actor === seat) return;
  cue(action);
  if (!dialog.open) opener = id;
  switch (action) {
    case "de":
    case "en":
      lang = action;
      remember("lang", lang);
      shell();
      render();
      focusControl(action);
      break;
    case "settings":
    case "rules":
    case "leave":
    case "log":
      modal = action;
      showDialog();
      break;
    case "close":
      dismiss();
      break;
    case "extension":
      room.configure(room.table.bots.length, false, !room.table.extension);
      break;
    case "side":
      viewedSide = i;
      modal = "side";
      showDialog();
      break;
    case "count":
      room.configure(i, room.table.teams);
      break;
    case "solo":
    case "teams":
      room.configure(4, action === "teams");
      break;
    case "invite":
      room.offer(i);
      break;
    case "lan":
    case "internet":
      if (room.invite && room.mode !== action) room.offer(room.invite.seat, action);
      break;
    case "remove":
      room.remove(i);
      break;
    case "start":
      void room.start();
      break;
    case "select":
      selected = i;
      render();
      break;
    case "play":
      room.play(i);
      break;
    case "rematch":
      room.play("rematch");
      break;
    case "export":
      room.exportSave();
      break;
    case "exit":
      void room.exit();
      break;
    case "reload":
      location.reload();
      break;
  }
});

async function boot() {
  shell();
  const response = await fetch(WASM_URL);
  if (!response.ok) throw new Error("Missing Wasm");
  const run = await engine(await response.arrayBuffer());
  deck = new DeckView(run.rules);
  room = new RallyRoom(run, render);
  await room.load();
  update = registerOffline(
    () => room.safeToUpdate && !dialog.open,
    (state) => {
      offline = state;
    },
  );
  window.addEventListener("pagehide", () => room.disconnect());
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });
}
void boot().catch((error) => {
  console.error(error);
  main.innerHTML = `<p role="alert">${t("loadError")}</p>`;
});
