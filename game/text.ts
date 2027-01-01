// SPDX-License-Identifier: AGPL-3.0-or-later

const pairs = {
  games: ["Alle Spiele", "All games"],
  settings: ["Einstellungen", "Settings"],
  rules: ["Spielregeln", "How to play"],
  close: ["Schließen", "Close"],
  language: ["Sprache", "Language"],
  volume: ["Lautstärke", "Volume"],
  sound: ["Spielgeräusche", "Sound effects"],
  source: ["Quellcode (AGPL-3.0-or-later)", "Source code (AGPL-3.0-or-later)"],
  repository: ["Repository", "Repository"],
  licences: ["Lizenzen", "Licenses"],
  ready: ["Offline spielbar", "Available offline"],
  error: ["Offline-Modus nicht verfügbar", "Offline mode unavailable"],
  updated: ["Update bereit", "Update ready"],
  loadError: [
    "Spiel konnte nicht geladen werden. Bitte lade die Seite erneut.",
    "Could not load the game. Please reload this page.",
  ],
  saveError: [
    "Der Spielstand ist nur in diesem Tab verfügbar. Lass ihn geöffnet.",
    "This game is only available in this tab. Keep it open.",
  ],
  conflict: [
    "Ein anderer Tab hat den Spielstand geändert. Lade die Seite neu.",
    "Another tab changed the save. Reload to continue.",
  ],
  damaged: [
    "Dieser Spielstand lässt sich nicht lesen. Du kannst ihn vor einem Neustart sichern.",
    "This save could not be read. You can export it before resetting.",
  ],
  download: ["Spielstand sichern", "Export save"],
  reload: ["Neu laden", "Reload"],
  newRace: ["Neue Rallye", "New rally"],
  start: ["Rallye starten", "Start rally"],
  lineUp: ["Startaufstellung", "Starting grid"],
  drivers: ["Fahrer", "Drivers"],
  scoring: ["Wertung", "Scoring"],
  solo: ["Einzel", "Individual"],
  teams: ["Teams", "Teams"],
  team: ["Team {letter}", "Team {letter}"],
  me: ["Du", "You"],
  host: ["Host", "Host"],
  driver: ["Fahrer {n}", "Driver {n}"],
  bot: ["Bot", "Bot"],
  qr: ["QR-Code", "QR code"],
  youWon: ["Du gewinnst!", "You win!"],
  invite: ["Fahrer {n} einladen", "Invite driver {n}"],
  connected: ["Verbunden", "Connected"],
  remove: ["Fahrer {n} durch Bot ersetzen", "Replace driver {n} with a bot"],
  inviteHint: [
    "QR-Code scannen und Link öffnen. Der Beitritt erfolgt automatisch.",
    "Scan the QR code and open the link to join automatically.",
  ],
  inviteAlt: ["QR-Code zur Einladung", "Invitation QR code"],
  link: ["Einladungslink", "Invitation link"],
  cancel: ["Abbrechen", "Cancel"],
  waiting: ["Warte auf den Start durch den Host.", "Waiting for the host to start."],
  connecting: ["Verbindung wird aufgebaut …", "Connecting…"],
  preparing: ["QR-Code wird erstellt …", "Preparing QR code…"],
  joinInfo: ["Direktverbindung zum Host", "Direct link to the host"],
  lan: ["Nur WLAN", "LAN only"],
  internet: ["Internet", "Internet"],
  network: ["Verbindung", "Network"],
  networkHint: [
    "Einmal gültig für fünf Minuten. Spieldaten laufen direkt zwischen den Geräten.",
    "One use within five minutes. Game data travels directly between devices.",
  ],
  loopback: [
    "Für ein zweites Gerät öffne die Vorschau über die LAN-Adresse des Hosts.",
    "For another device open the preview at the host’s LAN address.",
  ],
  expired: [
    "Dieser Code ist abgelaufen oder vergeben. Scanne einen neuen Code beim Host.",
    "This code has expired or was used. Scan a new code from the host.",
  ],
  failed: [
    "Keine direkte Verbindung möglich. Prüfe das Netz und versuche es mit einem neuen Code.",
    "No direct connection. Check your network and try a fresh code.",
  ],
  closed: [
    "Die Verbindung zum Host ist getrennt. Scanne beim Host einen neuen Code für deinen Platz. Ohne seinen Spielstand beginnt eine neue Rallye.",
    "The host disconnected. Scan a new code for your seat. If the host lost the save, start a new rally.",
  ],
  retry: ["Erneut versuchen", "Try again"],
  pause: ["Rallye pausiert", "Rally paused"],
  missing: [
    "{driver} fehlt. Mit einem neuen QR-Code geht es am selben Platz weiter.",
    "{driver} is missing. A fresh QR code reconnects this seat.",
  ],
  pausedGuest: ["Warte auf die Rückkehr von {driver}.", "Waiting for {driver} to reconnect."],
  leave: ["Rallye verlassen", "Leave rally"],
  leaveHost: ["Rallye beenden", "End rally"],
  leaveHint: [
    "Du verlässt die Rallye. Für die Rückkehr brauchst du einen neuen QR-Code.",
    "You’ll need a fresh QR code to return to this rally.",
  ],
  endHint: [
    "Die Rallye endet für alle. Der aktuelle Spielstand wird gelöscht.",
    "This ends the rally for everyone and removes the current save.",
  ],
  back: ["Zurück", "Back"],
  yourTurn: ["Du bist dran", "Your turn"],
  turn: ["{driver} fährt", "{driver} is driving"],
  reacts: ["{driver} reagiert", "{driver} is responding"],
  react: ["Akku leer! Reagiere jetzt", "Flat battery! Respond now"],
  choose: ["Wähle eine Karte und deine Route.", "Choose a card and a route."],
  fast: ["Direkt", "Direct"],
  safe: ["Umweg", "Detour"],
  drain: ["{name} stoppen", "Stop {name}"],
  yield: ["Weiter", "Continue"],
  swap: ["Akku tauschen", "Swap battery"],
  install: ["Schnellladen", "Fast charge"],
  charge: ["Ladestopp", "Charging stop"],
  boost: ["Sprint", "Sprint"],
  eco: ["Cruisen", "Cruise"],
  shortSpare: ["Ersatz&shy;akku", "Spare battery"],
  shortStation: ["Schnell&shy;lade&shy;station", "Fast charger"],
  spare: ["Ersatzakku", "Spare battery"],
  station: ["Schnellladestation", "Fast charger"],
  empty: ["Leerer Akku", "Flat battery"],
  readyRoute: ["Direkt", "Direct"],
  detour: ["Geschützt", "Protected"],
  shield: ["Dauerschutz", "Immune"],
  onEmpty: ["Akku leer", "Battery empty"],
  points: ["{n} Pkt.", "{n} pts"],
  km: ["{n} km", "{n} km"],
  hand: ["Deine Karten", "Your cards"],
  gameLog: ["Letzte Züge", "Recent turns"],
  lead: ["Erste Durchfahrt bei {km} km · +25 Punkte", "First past {km} km · +25 points"],
  selected: ["{card} · {km} km", "{card} · {km} km"],
  reactionHelp: [
    "Mit Ersatzakku oder Schnellladestation sofort kontern. „Weiter“ lässt den Akku leer.",
    "Use a spare or fast charger now. Continue leaves your battery empty.",
  ],
  noCounter: [
    "Keine passende Karte. Mit „Weiter“ bestätigst du den leeren Akku.",
    "No counter available. Continue to accept the flat battery.",
  ],
  chargeHelp: [
    "Nutze Ersatzakku oder Schnellladestation. Jede andere Karte kostet einen Ladestopp ohne Strecke.",
    "Use a spare or fast charger. Any other card costs a charging stop without moving.",
  ],
  emptyHelp: [
    "Stoppe ein ungeschütztes Auto und fahre selbst 75 km.",
    "Stop an exposed car and drive 75 km yourself.",
  ],
  emptyNoTarget: [
    "Kein offenes Ziel. Du kannst die Karte zum Fahren nutzen.",
    "No exposed target. You can still drive with this card.",
  ],
  spareHelp: [
    "Zum Fahren nutzen oder als einmalige Hilfe bei leerem Akku behalten.",
    "Drive now or keep this as a one-time fix for a flat battery.",
  ],
  stationHelp: [
    "Schützt bis zum Ziel vor „Leerer Akku“.",
    "Protects against a flat battery for the rest of the rally.",
  ],
  routeHelp: [
    "Der Umweg schützt bis zur nächsten Fahrt vor „Leerer Akku“.",
    "The detour protects against a flat battery until your next drive.",
  ],
  results: ["Punktewertung", "Points ranking"],
  firstAcross: ["Zuerst im Ziel · {name}", "First across the line · {name}"],
  exhausted: ["Niemand hat das Ziel erreicht", "Nobody reached the finish"],
  victory: ["Rallyesieg", "Rally win"],
  trumps: ["Trümpfe", "Trumps"],
  set: ["Alle vier Trümpfe", "All four trumps"],
  blitz: ["Blitzreaktion", "Instant counter"],
  careful: ["Ohne 200 km", "No 200 km cards"],
  shutout: ["Gegner mit 0 km", "Opponents at 0 km"],
  extension: ["Verlängerung", "Extension"],
  distance: ["Strecke", "Distance"],
  total: ["Summe", "Total"],
  breakdown: ["Wertungsbogen", "Score sheet"],
  won: ["{name} gewinnt!", "{name} wins!"],
  draw: ["Geteilter Sieg", "Joint winners"],
  scoreDetail: ["{km} km + {points} Bonus", "{km} km + {points} bonus"],
  rematch: ["Revanche", "Rematch"],
  votes: ["Revanche · {yes} von {total} bereit", "Rematch · {yes} of {total} ready"],
  routing: ["Fahrt und Umweg", "Driving and detours"],
  howDrive: [
    "Spiele eine deiner fünf Karten. Du ziehst automatisch nach. Direkt fährst du die volle Strecke. Der Umweg kostet 25 km und schützt bis zur nächsten Fahrt vor einem leeren Akku.",
    "Play one of your five cards. A replacement is drawn automatically. Go direct for full distance or take a detour for 25 km less and protection from a flat battery until your next drive.",
  ],
  howEmpty: [
    "Mit „Leerer Akku“ kannst du 75 km fahren und ein ungeschütztes Auto stoppen, das schon unterwegs ist. Auf deiner letzten Fahrt entfällt der Angriff. Das Spiel wartet ohne Zeitlimit auf eine Antwort.",
    "Drive 75 km with Flat battery and stop an exposed car that has already started. You cannot attack on your finishing move. The game waits for a response without a timer.",
  ],
  howHelp: [
    "Ein Ersatzakku hilft einmal. Eine gespielte Schnellladestation schützt bis zum Ziel. Beide Karten kontern sofort, ohne den nächsten Zug zu verbrauchen. „Weiter“ lässt den Akku leer. Dann kannst du im nächsten Zug eine Hilfe spielen und fahren oder eine andere Karte für einen Ladestopp abgeben.",
    "A spare battery works once. Playing a fast charger protects you to the finish. Both can counter immediately without using your next turn. Continue leaves the battery empty. Next turn, play either aid and drive or spend any other card on a charging stop.",
  ],
  howScore: [
    "Bei 1000 km endet die Rallye. Überschuss verfällt. Jeder Kilometer gibt einen Punkt. Wer zuerst 250, 500 oder 750 km erreicht, erhält jeweils 25 Extrapunkte. Die höchste Punktzahl gewinnt. Bei Gleichstand zählt die Strecke, dann teilt ihr den Platz.",
    "The rally ends at 1,000 km. Extra distance is ignored. Each km scores one point. First past 250, 500 or 750 km earns 25 bonus points per gate. Most points wins. Distance breaks ties, then places are shared.",
  ],
  howTeam: [
    "Im Team fahren 1 und 3 gegen 2 und 4. Ihr teilt Auto und Punkte, behaltet eigene Karten. Bei einer Störung reagiert der nächste Fahrer des betroffenen Teams.",
    "In teams, 1 and 3 face 2 and 4. Partners share a car and score but keep separate hands. The next driver on the affected team responds.",
  ],
  howJoin: [
    "Für jeden Gast wählt der Host einen eigenen QR-Code. Ein Scan und das Öffnen des Links genügen. Der Host verwaltet alle Karten. Bei einem Abbruch lädt er den fehlenden Platz erneut ein.",
    "The host shows one QR code per guest. Scan and open the link to join. The host manages all cards and can invite a missing seat again after a disconnect.",
  ],
} as const;

export type Key = keyof typeof pairs;
export type Lang = "de" | "en";
const build = (index: 0 | 1) =>
  Object.fromEntries(Object.entries(pairs).map(([k, v]) => [k, v[index]])) as Record<Key, string>;
export const catalog = { de: build(0), en: build(1) };
export function language(preferences: readonly string[]): Lang {
  return (
    preferences.map((s) => s.split("-")[0].toLowerCase()).find((v) => v === "de" || v === "en") ??
    "en"
  );
}
export function translate(lang: Lang, key: Key, values: Record<string, string | number> = {}) {
  return catalog[lang][key].replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
}
