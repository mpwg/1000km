// SPDX-License-Identifier: AGPL-3.0-or-later

import { isId, type Mode } from "../connection-test/signal.ts";
import type { Engine } from "./engine.ts";
import { advance, begin, restore, snapshot, type Match, type Snapshot } from "./match.ts";
import { hasInvite, invite, join, type Link } from "./peer.ts";
import { readSave, writeSave } from "./storage.ts";

type Failure = "expired" | "closed" | "failed";
export interface Table {
  bots: boolean[];
  teams: boolean;
  present: boolean[];
  seat: number;
  game: Snapshot | null;
}
export interface Invitation {
  seat: number;
  url?: string;
  error?: Failure;
}
export function missing(t: Table) {
  return t.bots.findIndex((bot, i) => !bot && !t.present[i]);
}

// A guest only renders the view assigned to its already authenticated channel.
function isTable(value: unknown): value is Table {
  const t = value as Table;
  if (
    !t ||
    !Array.isArray(t.bots) ||
    t.bots.length < 2 ||
    t.bots.length > 4 ||
    typeof t.teams !== "boolean" ||
    !t.bots.every((b) => typeof b === "boolean") ||
    !Array.isArray(t.present) ||
    !t.present.every((b) => typeof b === "boolean") ||
    t.bots.length !== t.present.length ||
    !Number.isInteger(t.seat) ||
    t.seat < 1 ||
    t.bots[t.seat] !== false ||
    !t.present[t.seat]
  )
    return false;
  const g = t.game;
  if (g === null) return true;
  const cards = ["empty", "eco", "boost", "station", "spare"];
  const routes = ["fast", "safe", "drain", "yield", "swap", "install", "charge"];
  const ints = (...values: unknown[]) => values.every(Number.isSafeInteger);
  return (
    !!g &&
    isId(g.id) &&
    Array.isArray(g.hand) &&
    g.hand.length === 5 &&
    g.hand.every((card) => cards.includes(card)) &&
    Array.isArray(g.votes) &&
    Array.isArray(g.options) &&
    g.options.every(
      (o) => o && routes.includes(o.route) && ints(o.slot ?? 0, o.delta, o.target ?? 0),
    ) &&
    !!g.board &&
    ints(g.board.actor ?? 0, g.board.reaction ?? 0, g.board.revision) &&
    Array.isArray(g.board.gates) &&
    g.board.gates.length === 3 &&
    Array.isArray(g.board.sides) &&
    g.board.sides.length === (t.teams ? 2 : t.bots.length) &&
    g.board.sides.every(
      (s) =>
        s &&
        ints(s.km, s.score, s.rank) &&
        ["ready", "empty", "station", "detour"].includes(s.battery),
    ) &&
    Array.isArray(g.board.events) &&
    g.board.events.every(
      (e) =>
        e &&
        ints(e.actor, e.target ?? 0, e.delta, e.gate ?? 0) &&
        routes.includes(e.route) &&
        (!e.card || cards.includes(e.card)),
    )
  );
}

export class RallyRoom {
  table: Table = { seat: 0, bots: [false, true], teams: false, present: [true, true], game: null };
  invite?: Invitation;
  mode: Mode = "internet";
  message?: "connecting" | Failure | "damaged";
  warning?: "conflict" | "saveError";
  pending = false;
  private saved: unknown = null;
  private match: Match | null = null;
  private peers = new Map<number, Link>();
  private host?: Link;
  private timer?: number;
  private queue = Promise.resolve();
  private writing = false;
  private loaded = false;
  private guest = false;

  constructor(
    private run: Engine,
    private changed: () => void,
  ) {}

  async load() {
    const url = location.href;
    if (hasInvite(url)) {
      this.guest = true;
      this.message = "connecting";
      this.changed();
      const host = join(url, {
        open: () => {},
        message: (value) => {
          if (this.host !== host || !isTable(value)) return;
          this.message = undefined;
          this.pending = false;
          this.table = value;
          this.changed();
        },
        close: (reason) => {
          if (this.host !== host) return;
          this.host = undefined;
          this.pending = false;
          this.message = reason;
          this.changed();
        },
      });
      this.host = host;
      history.replaceState(null, "", location.pathname + "#guest");
    } else if (location.hash === "#guest") {
      this.guest = true;
      this.message = "closed";
    } else {
      try {
        this.saved = await readSave();
        if (this.saved !== null) {
          const match = restore(this.run, this.saved);
          if (!match) this.message = "damaged";
          else {
            this.table.bots = match.save.bots;
            this.table.teams = match.save.record.teams;
            this.table.present = match.save.bots.map((bot, i) => !i || bot);
            this.match = match;
          }
        }
      } catch {
        this.warning = "saveError";
      }
    }
    this.loaded = true;
    this.refresh();
  }

  get safeToUpdate() {
    return (
      this.loaded &&
      !this.guest &&
      !this.writing &&
      !this.invite &&
      !this.warning &&
      !this.message &&
      this.peers.size === 0 &&
      (!this.match || this.match.frame.board.actor === 0 || this.match.frame.board.actor === null)
    );
  }

  private view(seat: number): Table {
    return { ...this.table, seat, game: this.match ? snapshot(this.match, seat) : null };
  }

  private refresh() {
    window.clearTimeout(this.timer);
    if (!this.guest) {
      this.table = this.view(0);
      for (const [seat, peer] of this.peers)
        if (this.table.present[seat]) peer.send(this.view(seat));
      const actor = this.match?.frame.board.actor;
      if (
        this.warning !== "conflict" &&
        this.match &&
        actor != null &&
        this.table.bots[actor] &&
        missing(this.table) === -1
      ) {
        const { id, board } = this.table.game!;
        const choice = this.match.frame.bot;
        this.timer = window.setTimeout(
          () => this.submit(actor, { id, revision: board.revision, choice }),
          680,
        );
      }
    }
    this.changed();
  }

  configure(count: number, teams: boolean) {
    if (this.guest || this.match || this.invite || count < 2 || count > 4) return;
    for (const seat of this.peers.keys()) if (seat >= count) return;
    this.table.bots = Array.from({ length: count }, (_, i) => this.table.bots[i] ?? true);
    this.table.present = this.table.bots.map((bot, i) => i === 0 || bot || !!this.table.present[i]);
    this.table.teams = count === 4 && teams;
    this.refresh();
  }

  private detach(seat: number) {
    const peer = this.peers.get(seat);
    this.peers.delete(seat);
    peer?.close();
  }

  remove(seat: number) {
    if (this.match || this.guest) return;
    this.detach(seat);
    this.table.present[seat] = this.table.bots[seat] = true;
    this.refresh();
  }

  cancel() {
    if (!this.invite) return;
    const { seat } = this.invite;
    this.invite = undefined;
    this.detach(seat);
    if (!this.match) this.remove(seat);
    else this.refresh();
  }

  offer(seat: number, mode = this.mode) {
    if (
      this.guest ||
      seat < 1 ||
      seat >= this.table.bots.length ||
      (this.table.bots[seat] === false && this.table.present[seat])
    )
      return;
    this.cancel();
    this.mode = mode;
    this.table.present[seat] = this.table.bots[seat] = false;
    const request: Invitation = { seat };
    this.invite = request;
    const link = invite(
      mode,
      (url) => {
        if (this.invite === request) {
          request.url = url;
          this.changed();
        }
      },
      {
        open: () => {
          if (this.peers.get(seat) !== link) return;
          this.invite = undefined;
          this.table.present[seat] = true;
          this.refresh();
        },
        message: (action) => {
          if (this.peers.get(seat) === link && this.table.present[seat])
            this.submit(seat, action, link);
        },
        close: (reason) => {
          if (this.peers.get(seat) !== link) return;
          this.peers.delete(seat);
          this.table.present[seat] = false;
          if (this.invite === request) {
            request.error = reason;
            request.url = undefined;
          }
          this.refresh();
        },
      },
    );
    this.peers.set(seat, link);
    this.refresh();
  }

  private async commit(next: Match | null) {
    this.writing = true;
    try {
      const data = next?.save ?? null;
      if (!(await writeSave(this.saved, data))) {
        this.warning = "conflict";
        return;
      }
      this.saved = data;
      this.warning = undefined;
    } catch {
      this.warning = "saveError";
    } finally {
      this.writing = false;
    }
    this.match = next;
  }

  async start() {
    if (
      this.guest ||
      this.message ||
      this.match ||
      this.writing ||
      this.invite ||
      missing(this.table) >= 0 ||
      this.warning === "conflict"
    )
      return;
    await this.commit(begin(this.run, this.table.bots, this.table.teams));
    this.refresh();
  }
  play(choice: number | "rematch") {
    const game = this.table.game;
    if (!game || this.pending || missing(this.table) >= 0) return;
    const action = { choice, id: game.id, revision: game.board.revision };
    this.pending = true;
    if (this.guest) this.host?.send(action);
    else this.submit(0, action);
  }

  private submit(seat: number, action: unknown, source?: Link) {
    this.queue = this.queue.then(async () => {
      if (source && this.peers.get(seat) !== source) return;
      if (this.match && missing(this.table) === -1 && this.warning !== "conflict") {
        const next = advance(this.run, this.match, seat, action);
        if (next) await this.commit(next);
      }
      if (!seat) this.pending = false;
      this.refresh();
    });
  }

  exportSave() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(this.saved)], { type: "application/json" }),
    );
    link.download = "1000km.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  disconnect() {
    const host = this.host;
    this.host = undefined;
    host?.close();
    for (const seat of this.peers.keys()) this.detach(seat);
    window.clearTimeout(this.timer);
  }

  async exit() {
    await this.queue;
    if (!this.guest && this.warning !== "conflict") await this.commit(null);
    this.disconnect();
    history.replaceState(null, "", location.pathname);
    location.reload();
  }
}
