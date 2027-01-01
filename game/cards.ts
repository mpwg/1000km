// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Card, Car, Rules } from "./engine.ts";
import { motif } from "./motifs.ts";
import type { Key } from "./text.ts";
import type { Text } from "./view.ts";

const short: Partial<Record<Card, Key>> = {
  flat: "shortFlat",
  motor: "shortMotor",
  limit: "shortLimit",
  repair: "shortRepair",
  unlimit: "shortUnlimit",
  tire: "shortTire",
  spare: "shortSpare",
  priority: "shortPriority",
  garage: "shortGarage",
  station: "shortStation",
};
const hints: Partial<Record<Card, Key>> = {
  go: "goHelp",
  repair: "repairHelp",
  unlimit: "unlimitHelp",
  tire: "tireHelp",
  spare: "spareHelp",
  priority: "priorityHelp",
  limit: "limitHelp",
};

export class DeckView {
  private faces: Record<Card, Rules["cards"][number]>;
  constructor(private rules: Rules) {
    this.faces = Object.fromEntries(
      rules.cards.map((face) => [face.card, face]),
    ) as typeof this.faces;
  }

  style(card: Card) {
    return `card ${this.faces[card].family} ${card}`;
  }
  face(t: Text, card: Card) {
    const { family } = this.faces[card];
    const distance = family === "road";
    const label = distance ? t("road") : t(short[card] ?? card);
    const title = distance ? t(card).replace(" km", " <small>km</small>") : t(family);
    return `<span class="value">${title}</span>${motif(card)}<span class="caption">${label}</span>`;
  }
  effect(t: Text, card: Card, car?: Car) {
    const { protects, family } = this.faces[card];
    if (protects) return t("permanent", { hazard: t(protects) });
    if (car?.trumps.includes("priority") && ["repair", "spare", "tire"].includes(card))
      return t("autoGo");
    return t(hints[card] ?? (family === "road" ? "driveHelp" : "attackHelp"));
  }
  guide(t: Text) {
    const chapters = (entries: [Key, Key][]) =>
      entries.map(([title, desc]) => `<h3>${t(title)}</h3><p>${t(desc)}</p>`).join("");
    const values = Object.entries(this.rules.points) as [keyof Rules["points"], number][];
    const groups = (["road", "obstacle", "remedy", "safety"] as const)
      .map(
        (family) =>
          `<h4>${t(family)}</h4><ol class="guide">${this.rules.cards
            .filter((c) => c.family === family)
            .map(
              ({ card, copies }) =>
                `<li data-guide="${card}">${motif(card)}<div><b>${t(card)}</b>${family === "remedy" || family === "safety" ? `<small>${this.effect(t, card)}</small>` : ""}</div><b>×${copies}</b></li>`,
            )
            .join("")}</ol>`,
      )
      .join("");
    return `<article>${chapters([
      ["routing", "howDrive"],
      ["road", "howRoad"],
      ["obstacle", "howAttack"],
      ["remedy", "howHelp"],
      ["trumps", "howTrump"],
      ["blitz", "howBlitz"],
      ["teams", "howTeam"],
      ["finishLine", "howFinish"],
      ["extension", "howExtension"],
      ["scoring", "howScore"],
    ])}
  <table class="schedule">${values.map(([label, value]) => `<tr><th scope="row">${t(label)}</th><td>${value}</td></tr>`).join("")}</table>
  <h3>${t("cardGuide")}</h3>${groups}${chapters([["lineUp", "howJoin"]])}</article>`;
  }
}
