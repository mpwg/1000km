// SPDX-License-Identifier: AGPL-3.0-or-later

const shapes = {
  back: "M14 5l-7 7 7 7",
  next: "M4 12h16m-7-7 7 7-7 7",
  settings:
    "M3 6h5m5 0h8M3 18h10m5 0h3 M8 6a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0 M13 18a2.5 2.5 0 1 1 5 0 2.5 2.5 0 1 1-5 0",
  rules:
    "M9 8a3.1 3.1 0 1 1 4.4 3c-1 .6-1.4 1.2-1.4 2.4M12 17.6v.2M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0",
  close: "M6 6l12 12M6 18 18 6",
  flag: "M5 22V4c6-5 9 4 16-1v11c-7 5-10-4-16 1",
  qr: "M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h4v4M15 21h1M21 13h.1",
  shield: "M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8.5 11.5l2.5 2.6 5-5.3",
  log: "M8 5h13M3 5h.2M8 12h13M3 12h.2M8 19h13M3 19h.2",
  bot: "M8 11v2m8-2v2M12 3v3M5 6h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2",
  check: "M4 12l5 5L20 6",
  user: "M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8ZM4 21q0-6 8-6t8 6",
  electric: "M14 2 4 14h7l-1 8 10-13h-7z",
  bolt: "M12 2 3 14h8l-1 8 11-13h-9z",
  trophy: "M6 3h12v5q0 7-6 7t-6-7zM6 5H2q0 7 5 7m11-7h4q0 7-5 7M12 15v6m-5 0h10",
  exit: "M11 3H4v18h7M9 12h12m-5-5 5 5-5 5",
};
export function icon(name: keyof typeof shapes) {
  return `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="${shapes[name]}"/></svg>`;
}

const colors = ["#ef4239", "#2684ec", "#0ba78b", "#975cdd"];
export function helmet(i: number) {
  return `<svg aria-hidden="true" class="helmet" viewBox="0 0 50 44">
  <path fill="${colors[i]}" d="M7 36C2 25 3 5 20 3q18-3 23 14l3 18q-19 11-39 1"/>
  <path fill="#fff" opacity=".8" d="M6 16Q12 4 25 5 13 9 6 22m-1 3 11 2 10 14-6-1-8-10-7-2"/>
  <path fill="#132b42" d="M19 18q0-3 4-3h20l3 13-21 1q-6-1-6-11"/>
  <path fill="#85dfe8" d="M24 18h16l-6 3-9 4z"/>
  <path fill="#101d46" opacity=".22" d="M7 33q18 5 38-1l1 4q-23 10-39 0"/>
  <circle cx="16" cy="21" r="2" fill="#222e49"/>
  </svg>`;
}
export function car(i: number) {
  return `<svg aria-hidden="true" class="car" viewBox="0 0 88 40">
    <ellipse cx="43" cy="34" rx="40" ry="3" fill="#10314a" opacity=".18"/>
    <path d="M5 16 24 5Q39 0 54 6l15 10q16 1 17 10v6H3Q0 22 5 16" fill="${colors[i]}"/>
    <path fill="#12364a" d="m16 15 11-7 9-1 1 8zm25-8 11 2 11 7H42z"/>
    <path fill="#c1f9ff" d="m20 14 9-5 5-1-7 6zm23-6 9 2 7 5z"/>
    <path fill="#fff7c0" d="m75 20 9 3 1 3h-7Z"/>
    <path stroke="#172937" stroke-width="5" fill="#c4d2de" d="M12 29a7 7 0 1 0 14 0 7 7 0 1 0-14 0M59 29a7 7 0 1 0 14 0 7 7 0 1 0-14 0"/>
    <path fill="white" d="m46 17-11 8h7l-2 6 11-9h-7z"/>
  </svg>`;
}
