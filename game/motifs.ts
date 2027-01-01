// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Card } from "./engine.ts";

// Shared horizon and rounded details keep the five scenes related even at
// the small scale of a full hand. No shared SVG IDs are needed for doubles.
const clouds = `<path fill="#fffdf3" opacity=".8" d="M0 22q4-8 12-6a9 9 0 0 1 17 2q6-1 7 4h6a2 2 0 0 1 0 4H0ZM122 34q1-5 9-5a10 10 0 0 1 17-5q7-4 12 0v10Z"/>`;

const sparkle = "M0-9Q1-1 8 0 1 1 0 9-1 1-8 0-1-1 0-9Z";

function wheel(x: number, y: number, radius: number): string {
  return `<g transform="translate(${x} ${y}) rotate(-8) scale(.86 1)">
    <circle r="${radius}" fill="#15243c"/>
    <circle r="${radius * 0.61}" fill="#e1f3fc"/>
    <circle r="${radius * 0.36}" fill="#406580"/>
    <circle r="1.5" fill="#ffda82"/>
  </g>`;
}

const hills = `<circle cx="105" cy="33" r="25" fill="#fff7a4"/>${clouds}
  <path fill="#68c850" d="M0 39q39-27 90 8 30-28 70-12v32H0Z"/>
  <path fill="#30966a" d="M0 35q18 5 38 22L0 65Zm160-7q-20 6-32 21l32-2Z"/>
  <path fill="#b9dd45" d="M0 58q73-6 160-23v35H0Z"/>`;

const coast = `<circle cx="49" cy="28" r="21" fill="#fff47f"/>${clouds}
  <path fill="#4493db" d="M0 34q33 2 160 0v34H0Z"/>
  <path fill="#aff7ee" d="M0 41h80L2 46Zm160-1-45 3 45 4Z"/>
  <path fill="#ffd46a" d="M0 50q93 12 160-4v24H0Z"/>
  <path fill="#216d6b" d="M126 51q9-22 8-29l-16 7q1-8 12-10-12-5-18-1 6-13 22-4 9-12 22-5l-16 7q11-1 14 10l-15-5q0 18-7 30Z"/>`;

const city = `<circle cx="97" cy="33" r="30" fill="#fff6ae"/>${clouds}
  <path fill="#667cc1" d="M0 61V32h21V17h20v22h21V23h18v19h32V19h20v20h20V24h8v37Z"/>
  <path fill="#404e8b" d="M0 61V40h41V27h13v20h43V36h28V29h19v12h16v20Z"/>
  <path fill="#ffe293" d="M27 21h9v4h-9Zm0 8h9v4h-9Zm91-5h7v4h-7Zm12 11h10v4h-10Z"/>`;

const peaks = `<circle cx="119" cy="27" r="20" fill="#ffe35d"/>${clouds}
    <path fill="#75d9dd" d="M0 49 24 26 49 42 79 9 131 55 160 38v40H0Z"/>
    <path fill="#fff" d="M57 33 79 9l21 19-17-7 1 6-7-8-4 8-4-1Z"/>
    <path fill="#359eb5" d="M0 34q15 0 48 24h61l51-16v32H0Z"/>
    <path fill="#96d348" d="M0 51q111 7 160-1v22H0Z"/>`;

const night = `<path fill="#4966b2" d="M0 34 110 4 35 33 160 17v50H0Z"/>
  <path fill="#53cfca" d="M0 30 92 10 69 25 160 8 54 34 64 24Z"/>
  <path fill="#1e3755" d="M0 60V40l46-12 54 22 32-19 28 8v22Z"/>
  <path fill="#fff" transform="translate(118 20)" d="${sparkle}"/>
  <path fill="#fff" transform="translate(41 22) scale(.7)" d="${sparkle}"/>`;

function drive(
  view: string,
  color: string,
  trim: string,
  highlight: string,
  speed: number,
): string {
  const scale = 0.73 + speed * 0.05;
  return `${view}
    <path fill="#425e7e" d="M0 58h160v52H0Z"/>
    <path fill="#a5cbce" d="M0 76q32 18 98 25Q32 92 0 84ZM160 64l-16 5h16ZM160 76l-24 10 24-5Z"/>
    <path fill="#fffcda" d="M0 96q36 11 89 14H35L0 103Z"/>
    <g transform="translate(80 82) scale(${scale}) translate(-84 -82)">
    <path fill="#1e3755" d="M5 77q90-6 133 1L96 98Z"/>
    <g fill="#fffef0" opacity="${speed / 5}">
      <path d="M1 44h45L4 48Zm-1 22 40 1-20 3Z"/>
      <path stroke="#fffef0" stroke-linecap="round" stroke-width="2.5" d="M10 55h31M4 55H2M18 38h28"/>
    </g>
    <path fill="${trim}" d="M26 69V51q4-12 26-21 10-5 35-4 14 2 29 18 23 3 26 14 3 11-2 17l-39 14Z"/>
    <path fill="${color}" d="M26 64q-4-8 3-18 17-20 38-20 19-2 29 2l20 16q17 1 25 11l1 11-43 11Z"/>
    <path fill="${highlight}" d="m76 56 40-12q17 1 23 9l-37 6Z"/>
    <path fill="#fffadf" d="m94 49 10-3q11 1 22 9l-11 2Z"/>
    <path fill="#17243d" d="M38 46q9-16 39-16 16 0 33 14L76 53Z"/>
    <path fill="#67d5e7" d="m44 45 12-9 5-1-4 12Zm18 3 5-15q2-1 8 17Zm16 1-6-12 18-3-7 14Z"/>
    <path fill="${color}" d="m62 28 7-1 13 27h-4Z"/>
    <path fill="#ffeabc" d="M25 51h9l-8 5Z"/>
    <path fill="${trim}" d="M32 70q4-25 16-19 8 1 10 20l15 3q5-21 17-18 16 1 16 28l-8 5-64-14Z"/>
    <path fill="#1e3755" d="M94 58q26 3 47-5v6q-18 7-35 8Z"/>
    <path fill="#fffded" d="M95 58q7 8 17 7l13-4-18-1Zm39 0 6-5v5Z"/>
    <path fill="#233450" d="M100 78q10 1 41-9v7L99 89Z"/>
    <path fill="#fffadb" d="m65 52-7 10h5l-3 9 11-12h-5l4-7Z"/>
    ${wheel(44, 68, 12)}${wheel(88, 78, 15)}</g>`;
}

const canyon = `<circle cx="86" cy="50" r="46" fill="#ffdd6e"/>${clouds}
    <path fill="#ff9246" d="M0 66 16 44 24 46 53 24 111 53 125 48 151 35 160 47V110H0Z"/>
    <path fill="#de583c" d="M0 47 31 63 63 57 113 68 160 51V110H0Z"/>
    <path fill="#fc7c38" d="M0 85q109-6 160-16v41H0Z"/>
    <path fill="#bb4539" d="M0 100q42-17 160-22L90 90l70 6v14H0Z"/>
    <path fill="#f35f2d" d="m0 71 23-5 12 5ZM0 110l41-7 11 7Zm160-19-22 4 22 6Z"/>`;

function empty(): string {
  return `<g transform="rotate(-9 80 54)">
      <rect x="114" y="46" width="18" height="23" rx="5" fill="#61243c"/>
      <rect x="29" y="29" width="91" height="57" rx="10" fill="#d42e2e" stroke="#702136" stroke-width="4"/>
      <rect x="32" y="28" width="85" height="51" rx="7" fill="#ff6041"/>
      <rect x="38" y="36" width="73" height="37" rx="5" fill="#5b243a" stroke="#fff0bd" stroke-width="4"/>
      <rect x="45" y="42" width="12" height="25" rx="2" fill="#ff4539"/>
    </g>
    <path stroke="#782336" stroke-width="4" fill="#ffe049" d="m115 50 21 35q4 8-3 8H83q-8 0-3-8l21-35q7-10 14 0Z"/>
    <path stroke="#fff7b2" stroke-width="3" fill="none" stroke-linecap="round" d="m86 84 19-31q3-5 6 0"/>
    <path fill="#74253c" d="M104 60h8l-1 16h-6Z"/>
    <circle cx="108" cy="83" r="4" fill="#74253c"/>`;
}

const lake = `<circle cx="82" cy="48" r="45" fill="#95f8dc"/>${clouds}
    <path fill="#109aad" d="M0 59 20 38l28 24 24-25 47 19 18-19 23 20v53H0Z"/>
    <path fill="#00748e" d="M0 53q109 38 160-5v62H0Z"/>
    <path fill="#21c6ac" d="M0 88q101-20 160-13v35H0Z"/>
    <ellipse cx="85" cy="95" rx="49" ry="5" fill="#02838b"/>`;

function spare(): string {
  return `<g transform="rotate(6 80 55)">
      <path stroke="#113c56" stroke-width="11" fill="none" d="M59 40V26q0-7 7-7h27q7 0 7 7v14"/>
      <path stroke="#7ab5c5" stroke-linecap="round" stroke-width="3" fill="none" d="M57 28q0-12 10-12h23"/>
      <rect x="32" y="34" width="95" height="55" rx="8" fill="#3792a6" stroke="#0c4056" stroke-width="4"/>
      <rect x="34" y="33" width="91" height="50" rx="5" fill="#e4ffff"/>
      <rect x="41" y="41" width="77" height="35" rx="4" fill="#0c4056"/>
      <path fill="#71ea48" d="M46 46h18v25H46Zm24 0h19v25H70Zm25 0h18v25H95Z"/>
      <path fill="#c0ff7b" d="M46 46h18l-18 15Zm24 0h19L70 61Zm25 0h18L95 61Z"/>
    </g>
    <path fill="#fffedf" transform="translate(29 30) scale(1.3)" d="${sparkle}"/>
    <path fill="#fffedf" transform="translate(133 75)" d="${sparkle}"/>`;
}

const valley = `<circle cx="103" cy="47" r="39" fill="#ffe6aa"/>${clouds}
    <path fill="#b976d6" d="m0 47 18-11 36 23 48-5 21-16 37 18v54H0Z"/>
    <path fill="#7655b6" d="M0 63q75 9 160-9v56H0Z"/>
    <path fill="#433585" d="m0 36 5 12 5 2 6-12 7 20 8-11 9 27-40 9Zm160 0-8 22-4-7-8 11-6-14-10 29h36Z"/>
    <path fill="#a297f9" d="M0 86q48-14 160-14v38H0Z"/>
    <path fill="#8563c9" d="m0 91 40-6-40 12Zm160-9-43 7 43 2ZM0 110l111-10-13 10Z"/>
    <ellipse cx="79" cy="98" rx="52" ry="5" fill="#6249a5"/>
    <path fill="#fff" transform="translate(31 39)" d="${sparkle}"/>
    <path fill="#fff" transform="translate(126 15) scale(.75)" d="${sparkle}"/>`;

function station(): string {
  return `<path fill="none" stroke="#292550" stroke-width="7" d="M87 61q16 0 16 12c0 25 26 25 26 4V51"/>
    <g transform="translate(127 49) rotate(-23)">
      <path stroke="#292550" stroke-width="4" stroke-linecap="round" d="M-5-8v-14M5-8v-14"/>
      <path fill="#ffe57a" stroke="#292550" stroke-width="4" d="M-11-12h22V0Q1 15-11 0Z"/>
    </g>
    <rect x="40" y="15" width="55" height="81" rx="9" fill="#aeb6fb" stroke="#292550" stroke-width="4"/>
    <rect x="42" y="16" width="45" height="76" rx="7" fill="#fffdf0"/>
    <rect x="47" y="22" width="35" height="49" rx="5" fill="#34316a"/>
    <path fill="#ffdf4f" d="M67 28 51 50h12l-5 16 20-24H65l9-14Z"/>
    <rect x="51" y="77" width="26" height="6" rx="3" fill="#19c9a8"/>
    <rect x="35" y="89" width="65" height="9" rx="3" fill="#292550"/>`;
}

function tire(flat: boolean): string {
  const spokes = Array.from(
    { length: 5 },
    (_, i) => `<path fill="#f3fdff" transform="rotate(${i * 72})" d="M-5-4-7-22H7L5-4Z"/>`,
  ).join("");
  return `<g transform="translate(${flat ? 70 : 81} ${flat ? 62 : 54}) rotate(${flat ? 0 : -14})">
    ${
      flat
        ? '<path fill="#13243a" d="M-38 12a42 42 0 1 1 81-2q18 1 18 12T46 33h-85q-13 0-13-10t14-11Z"/>'
        : '<circle fill="#13243a" r="44"/>'
    }
    <circle r="30" fill="#b5d8e6"/>
    <circle r="23" fill="#3c5870"/>
    <path d="M-36 0q1-31 34-36M10-35l6 2" stroke="#50657c" stroke-width="5" fill="none" stroke-linecap="round"/>
    ${spokes}
    <circle r="9" fill="#17283c"/><circle r="4" fill="${flat ? "#fa492c" : "#40dcc7"}"/>
  </g>${
    flat
      ? `<g transform="translate(113 34) rotate(34)">
      <path d="M-13-10h26v10H5v22L0 33l-5-11V0h-8Z" fill="#feffff" stroke="#5b243a" stroke-width="4" stroke-linejoin="round"/>
    </g>
    <path d="M109 65l26-17-7 12 10 3-27 6Z" fill="#ffe448"/>`
      : `<path fill="#fff" transform="translate(46 23)" d="${sparkle}"/>
    <path d="M100 78l8 9 19-24" stroke="#fff" stroke-width="14" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M100 78l8 9 19-24" stroke="#0aab67" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
  }`;
}

function motor(): string {
  return `<g transform="translate(77 56)">
    ${Array.from({ length: 8 }, (_, i) => `<rect transform="rotate(${i * 45})" x="-10" y="-44" width="20" height="19" rx="3" fill="#492843"/>`).join("")}
    <circle r="36" fill="#492843"/><circle r="29" fill="#a08490"/>
    <circle r="24" fill="#542541"/>
    <path fill="#ffe166" d="M0-19h13L2-3h10L-7 20-3 5h-10Z"/>
  </g>
  <path fill="#ff383a" stroke="#fff5df" stroke-width="3" stroke-linejoin="round" d="M105 54l8 14 12-10 7 11-11 9 8 13-9 5-9-12-13 9-7-10 12-10-9-13Z"/>`;
}

function light(go: boolean): string {
  const y = go ? 74 : 33;
  return `<rect x="74" y="69" width="12" height="41" fill="#193144"/>
    <path fill="#102238" d="m51 24-19-2q1 23 22 24Zm0 40-19-2q1 23 22 24Zm58-40 19-2q-1 23-22 24Zm0 40 19-2q-1 23-22 24Z"/>
    <rect x="47" y="6" width="66" height="92" rx="15" fill="#13253d"/>
    <rect x="52" y="11" width="56" height="81" rx="11" fill="#2c4862"/>
    <circle cx="80" cy="${go ? 32 : 74}" r="16" fill="#12273a"/>
    <circle cx="80" cy="${y}" r="21" fill="${go ? "#19ea63" : "#ff252a"}" stroke="${go ? "#abff71" : "#ffada0"}" stroke-width="4"/>
    <path d="M68 ${y}q1-10 12-12" fill="none" stroke="#fffef0" stroke-linecap="round" stroke-width="4"/>
    <path fill="#fffadf" d="M40 ${y}l-13-9v12Zm80 0 13-9v12Z"/>`;
}

function sign(kind: "limit" | "unlimit" | "priority"): string {
  const pole =
    '<path fill="#23304c" d="M73 53h14v57H73Z"/><path fill="#bcb9de" d="M76 57h4v53h-4Z"/>';
  if (kind === "priority") {
    return `${pole}<g transform="translate(80 52) rotate(45)">
      <rect x="-32" y="-32" width="64" height="64" rx="4" stroke="#32264a" stroke-width="4" fill="white"/>
      <rect x="-24" y="-24" width="48" height="48" rx="2" fill="#ffd138"/>
      <path fill="#ffe674" d="M-24-24h48l-48 48Z"/>
    </g>`;
  }
  const limited = kind === "limit";
  return `${pole}
    <circle fill="#fffcee" stroke="#2d304a" stroke-width="3" cx="80" cy="50" r="43"/>
    <circle fill="none" stroke="${limited ? "#ff272b" : "#dadce3"}" stroke-width="8" cx="80" cy="50" r="37"/>
    <g fill="none" stroke="${limited ? "#202542" : "#b0b4ba"}" stroke-width="7">
      <path d="M76 34H58v15h9a9 9 0 1 1 0 18H55"/>
      <rect x="86" y="34" width="17" height="33" rx="8"/>
    </g>${limited ? "" : '<path d="M44 69l56-55M52 79l57-57M61 86l55-55" stroke="#13253d" stroke-width="6"/>'}`;
}

function repair(): string {
  return `<g transform="translate(80 57) rotate(42)">
    <path fill="#f1fbff" stroke="#143450" stroke-width="4" d="M-11-8q-28-19-1-47v22l12 6 12-6v-22q27 28-1 47l3 41q0 15-14 15t-14-15Z"/>
    <path fill="#84b4c6" d="M-6-9h12v29H-6Z"/>
    <circle cy="33" r="6" fill="#143450"/>
  </g>
  <path fill="#fff9cd" transform="translate(47 37) scale(1.45)" d="${sparkle}"/>
  <path fill="#fff9cd" transform="translate(104 84)" d="${sparkle}"/>`;
}

function garage(): string {
  return `<path fill="#fdfcf4" stroke="#27234d" stroke-width="4" d="M39 95V39l41-24 41 24v56Z"/>
    <path fill="#ff6648" stroke="#27234d" stroke-width="4" stroke-linejoin="round" d="M28 37 80 9l52 28v12L80 23 28 49Z"/>
    <rect x="50" y="42" width="60" height="54" rx="4" fill="#403778"/>
    <g transform="translate(40 43) scale(.5)">${repair()}</g>
    <path d="M32 96h96" stroke="#242349" stroke-linecap="round" stroke-width="6"/>`;
}

function service(): string {
  return `<rect x="50" y="17" width="21" height="11" rx="4" fill="#ff6648" stroke="#282341" stroke-width="3"/>
    <path fill="#ffd34f" stroke="#282341" stroke-linejoin="round" stroke-width="4" d="M27 81V37q0-9 7-9h67q7 0 12 7l19 28v18Z"/>
    <path fill="#f98631" d="M29 63h100v16H29Z"/>
    <path fill="#26547a" d="M92 36h13l15 22H92Z"/>
    <path fill="#9ad7e7" d="M92 36h13L92 53Z"/>
    <path fill="#fffdf3" d="M120 64h10v8h-10Z"/>
    <g transform="translate(32 30) scale(.35)">${tire(false)}</g>
    ${wheel(47, 82, 14)}${wheel(109, 82, 14)}`;
}

const scenes: Record<Card, [string, string]> = {
  km25: ["#92eeca", drive(hills, "#14cb9b", "#085c68", "#74e5a9", 1)],
  km50: ["#65d4ed", drive(coast, "#3373ec", "#22386b", "#50b6ee", 2)],
  km75: ["#ffb18e", drive(city, "#ffbf12", "#a8451a", "#ffda61", 3)],
  km100: ["#40caff", drive(peaks, "#ff3822", "#ad172e", "#ff864a", 4)],
  km200: ["#242d63", drive(night, "#ff4a99", "#751d58", "#ff929d", 5)],
  flat: ["#ffb849", canyon + tire(true)],
  motor: ["#ffb849", canyon + motor()],
  empty: ["#ffb849", canyon + empty()],
  stop: ["#ffb849", canyon + light(false)],
  limit: ["#ffb849", canyon + sign("limit")],
  go: ["#3ce1d7", lake + light(true)],
  repair: ["#3ce1d7", lake + repair()],
  unlimit: ["#3ce1d7", lake + sign("unlimit")],
  tire: ["#3ce1d7", lake + tire(false)],
  spare: ["#3ce1d7", lake + spare()],
  priority: ["#c497ff", valley + sign("priority")],
  garage: ["#c497ff", valley + garage()],
  service: ["#c497ff", valley + service()],
  station: ["#c497ff", valley + station()],
};

export function motif(card: Card): string {
  const [sky, scene] = scenes[card];
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"
    viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice">
    <path fill="${sky}" d="M0 0h160v110H0Z"/>${scene}
  </svg>`;
}
