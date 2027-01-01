// SPDX-License-Identifier: AGPL-3.0-or-later

// All points are in the same 800 × 520 illustration space. The gradients
// are local to the poster, so no external assets need to load before play.
function paint(): string {
  return `<defs>
    <linearGradient id="km-art-sky" x2="0" y2="1">
      <stop stop-color="#36c8e3"/><stop offset="1" stop-color="#ddf8e1"/>
    </linearGradient>
    <linearGradient id="km-art-sun" x2=".2" y2="1">
      <stop stop-color="#ffdc58"/><stop offset="1" stop-color="#ffab31"/>
    </linearGradient>
    <linearGradient id="km-art-peak" x2=".5" y2="1">
      <stop stop-color="#267897"/><stop offset="1" stop-color="#79d7c6"/>
    </linearGradient>
    <linearGradient id="km-art-road" x2=".25" y2="1">
      <stop stop-color="#728bad"/><stop offset="1" stop-color="#2a4466"/>
    </linearGradient>
    <linearGradient id="km-art-body" x2=".1" y2="1">
      <stop stop-color="#ff6441"/><stop offset=".46" stop-color="#ff3621"/>
      <stop offset=".8" stop-color="#df1526"/><stop offset="1" stop-color="#ad0d34"/>
    </linearGradient>
    <linearGradient id="km-art-glass" x2=".2" y2="1">
      <stop stop-color="#133552"/><stop offset="1" stop-color="#387991"/>
    </linearGradient>
    <linearGradient id="km-art-tyre" x2=".3" y2="1">
      <stop stop-color="#465773"/><stop offset=".7" stop-color="#122038"/>
    </linearGradient>
  </defs>`;
}

function sky(): string {
  return `<path fill="url(#km-art-sky)" d="M0 0h800v262H0z"/>
    <circle cx="181" cy="106" r="95" fill="#ffffb8" opacity=".22"/>
    <circle cx="181" cy="106" r="77" fill="url(#km-art-sun)"/>
    <g fill="#fffdf1">
      <path d="M0 94q4-20 27-16a39 39 0 0 1 77 6q28-6 33 17h30c12 0 12 9 2 9H0Z"/>
      <path d="M253 72h19q3-11 20-10a23 23 0 0 1 44-1q19-3 21 12h17v6H253c-7 0-7-7 0-7"/>
      <path d="M586 69q3-5 34-5 5-23 27-18a35 35 0 0 1 69-2q14-5 23 2a54 54 0 0 1 61-30v61H594q-14 0-8-8"/>
    </g>
    <path d="M219 91h50m15 0h15M565 91h52m-30 9h20M12 38h10" stroke="#fffaea" stroke-linecap="round" stroke-width="4" opacity=".9"/>
    <g fill="none" stroke="#226487" stroke-width="3" stroke-linecap="round">
      <path d="M281 26q9-1 16 6 3-10 15-12M325 41q5-2 12 4 2-7 10-9M549 19q8-1 13 6 4-9 13-9"/>
    </g>`;
}

function peaks(): string {
  return `<path fill="#94d5dc" d="M0 155 43 112q6-5 12 1l60 36 41-17 42 17 45-36q8-7 15 0l82 50 209-34 61-55q8-9 17-2l34 33 46-13 93 40v111H0Z"/>
    <path fill="#f3ffef" d="m584 98 27-25q8-9 16-1l33 33-27-13-2 7-14-19-3 15-8-3-31 16ZM203 144l40-31q8-7 15 0l33 21-30-10-4 5-8-12-5 13-5-3Z"/>
    <path fill="url(#km-art-peak)" d="m116 245 125-80 60-47q6-5 15-3l11 1 36-32 19-4 36-51q7-11 18-3l49 43 24-4q8-1 12 5l32 47 39 15 52 54 72 69Z"/>
    <path fill="#54b0bb" d="m430 27-24 75-38 33 10 5-69 82-147 5 78-61 61-48q6-5 15-3l11 1 36-32 19-4 36-51Z"/>
    <path fill="#348ca7" d="m499 100 59 50-7-14 35 27 101 58-92 3Z"/>
    <path fill="#f9fff3" d="m282 134 19-16q6-5 15-3l11 1 36-32 19-4 36-51q7-11 18-3l49 43 24-4q8-1 12 5l32 47 39 15 28 30-58-31 3 13-43-32 8 26-38-48-9 13-30-27 18 42-19-15 28 55-65-74-29 38 1-21-26 24-45 26 23-26-20 8-7-8Z"/>
    <path fill="#b3e4ee" d="m429 31 52 58-28-13 18 42-19-15 28 55-65-74-29 38 1-21 25-42-5 23Zm81 41 35 43-25-15 10 38-38-48Z"/>
    <path fill="#83d7d2" d="m273 161 32-19-18 25-67 38Zm48 8 41-28-36 50-58 20Z"/>
    <path fill="#3ba5af" d="M453 232q87-59 155-82l71-47 19-7 29-34q6-6 10-3l63 50v141ZM0 128l48 7 28-24q5-3 12 1l64 49 25-6 72 33 49 44H0Z"/>
    <path fill="#f5fff3" d="m652 122 27-19 19-7 29-34q6-6 10-3l63 50-32-14 7 16-19-14-15-6-4-16-16 29-4-11-18 21-7-4ZM59 126l17-15q5-3 12 1l46 36-29-12-4 4-19-20-4 11-2-7Z"/>
    <path fill="#27849b" d="M800 127q-52-26-130 19l-66 44 31-4-32 43 197 32ZM0 149q41-19 78 1l71 42-62-14 118 63H0Z"/>
    <path fill="#9bd653" d="M0 179q64-11 110 7l157 52 206 26q102-47 167-64t160-27v134H0Z"/>
    <path fill="#39b38b" d="M0 171q76-15 158 57l42 19H0Zm800-8q-109 27-222 89l222 10Z"/>
    <path fill="#fffde1" d="M549 248q7-19 57-23t79-26q-19 24-62 29t-38 20Z"/>`;
}

function pine(x: number, y: number, height: number, light: string, dark: string): string {
  return `<g transform="translate(${x} ${y}) scale(${height / 100})">
    <path fill="${dark}" d="M-2 0v-13h-21q-5 0-2-5l12-21h-6q-4 0-2-4l11-19h-4q-3 0-2-3l14-32q2-5 4 0l14 32q1 3-2 3h-4l11 19q2 4-2 4h-6l12 21q3 5-2 5H3V0Z"/>
    <path fill="${light}" d="M0-99v86h-23q-5 0-2-5l12-21h-6q-4 0-2-4l11-19h-4q-3 0-2-3l14-32Z"/>
  </g>`;
}

function forest(): string {
  const far = [
    [100, 227, 49],
    [129, 232, 61],
    [146, 238, 48],
    [163, 239, 57],
    [178, 246, 31],
    [193, 243, 40],
    [573, 245, 43],
    [585, 240, 26],
    [600, 234, 43],
    [618, 230, 54],
    [636, 225, 47],
    [647, 221, 61],
    [664, 219, 75],
    [690, 219, 66],
    [712, 210, 47],
    [725, 214, 78],
    [745, 222, 72],
  ];
  const near = [
    [-3, 236, 191],
    [38, 231, 127],
    [74, 236, 100],
    [93, 226, 60],
    [108, 240, 82],
    [132, 242, 51],
    [636, 250, 51],
    [675, 242, 68],
    [706, 242, 102],
    [730, 240, 77],
    [761, 236, 156],
    [799, 229, 182],
  ];
  return (
    far.map(([x, y, h]) => pine(x, y, h, "#157e7e", "#106278")).join("") +
    near.map(([x, y, h]) => pine(x, y, h, "#0b756c", "#0f495e")).join("") +
    `<path fill="#148076" d="M0 215q81-6 151 24l20 12H0Zm800-12q-61 14-137 39l-34 31h171Z"/>
       <path fill="#9ed74e" d="M0 224q109 6 204 32l-7 33L0 279Zm800-6-154 37 41 36 113-11Z"/>`
  );
}

function road(): string {
  return `<path fill="url(#km-art-road)" d="M0 250h230v-11h570v281H0Z"/>
    <path fill="#efe9d4" d="M0 241q48 9 216 15L0 266Zm800 13-133 19 133-2Z"/>
    <path fill="#fff9dd" d="M0 397Q280 516 800 503v17H480Q190 490 0 413Z"/>
    <path fill="#f94229" d="m0 397 33 13-5 13-28-10Zm73 26 57 16-17 10-57-17Zm112 30 88 17-31 10-85-20Zm159 29 120 12-55 16-109-20Zm212 17 138 5-58 16H507Z"/>
    <path fill="#5c8e5a" d="M0 413q190 77 480 107H0Z"/>
    <path fill="#9ccc49" d="M0 426q124 61 282 94H0Z"/>
    <path fill="#d4e95e" d="M0 454q156 51 228 66H97Zm0 44 79 22H0Z"/>
    <path fill="#cfe2e4" d="M800 300q-75-3-125 2l125-18ZM800 387l-117 28 117-8Z"/>
    <path fill="#2b4967" d="M0 339q103 47 256 73L0 351Zm0 29q92 42 178 59L0 382Z"/>
    <path fill="#bed5e1" opacity=".55" d="M68 396q250 102 623 90-319 23-623-90Zm732 64-149 10 149-1Zm0-29-101 15 101-10ZM0 308l154 2L0 303Z"/>
    <g fill="#344561">
      <path d="M780 220h11v48h-11Zm-55 10h8v35h-8Zm-39 6h6v27h-6Zm-36 5h5v20h-5ZM14 215h12v52H14zm68 12h8v30h-8zm56 6h7v29h-7z"/>
      <path d="m608 250 192-36v24l-192 19ZM0 215l216 33v10L0 241Z"/>
    </g>
    <path fill="#bed7db" d="m608 246 192-36v22l-192 20ZM0 211l216 33v10L0 235Z"/>
    <path fill="#fffcea" d="m608 246 192-36v7l-192 31ZM0 211l216 33v3L0 218Z"/>
    <path fill="#f54b38" d="m759 219 17-3v20l-17 2Zm-56 9 12-2v15l-12 1ZM38 218l18 3v18l-18-2Zm69 10 11 2v14l-11-1Z"/>`;
}

function wheel(x: number, y: number, scale: number): string {
  const spokes = Array.from(
    { length: 5 },
    (_, i) =>
      `<g transform="rotate(${i * 72})">
      <path fill="#6488a3" d="M-5-8Q3-20-9-44q8-2 21 1 11 22-5 38Z"/>
      <path fill="#e1f6fc" d="M-5-8Q3-20-9-44l13-1Q18-22 4-6Z"/>
    </g>`,
  ).join("");
  return `<g transform="translate(${x} ${y}) scale(${scale}) rotate(-8)">
    <path fill="#101d32" d="M-4-67h34c62 0 62 133 0 134H0Z"/>
    <ellipse rx="50" ry="67" fill="url(#km-art-tyre)"/>
    <path fill="#657f97" d="M-49-2Q-44-65 3-66-43-56-49-2Z"/>
    <g transform="scale(.73 1)">
      <circle r="50" fill="#141f36" stroke="#69849c" stroke-width="2"/>
      <circle r="44" fill="#20354b" stroke="#d3edff" stroke-width="3"/>
      ${spokes}
      <circle r="15" fill="#19273f" stroke="#59728b" stroke-width="2"/>
      <circle r="8" fill="#ff3724"/>
    </g>
    <path fill="none" stroke="#536881" stroke-width="2" stroke-linecap="round" d="M-25 46q20 23 43 6M28 42l4-6"/>
  </g>`;
}

function motion(): string {
  return `<path fill="#162745" opacity=".8" d="M40 339Q126 337 188 324L680 363Q711 390 674 406L448 470Q421 475 384 465L85 367l96 16Z"/>
    <path fill="#101b33" d="m157 358 38-20 458 38-13 30-214 56Z"/>
    <path fill="#e3ffff" d="m0 276 183-11-67 9ZM60 295l135 7-100 2Zm-18 25 144 10-25 5Z"/>
    <g stroke="#ecfffe" stroke-linecap="round">
      <path d="M22 310h18m60 5 54 4M73 253l100-6" stroke-width="4"/>
      <path d="M34 331l43 5m29 7 76 16M5 286h67" stroke-width="2"/>
    </g>
    <path fill="#ffe397" d="M87 353l11 1-4 5ZM68 327l-17-7 11 11ZM136 367l13 6 8-2Z"/>`;
}

function chassis(): string {
  return `<path fill="#15243d" d="M169 304 547 255l98 98-47 35-95 50-329-85Z"/>
    <path fill="#101d32" d="M583 334h71q8 72-22 76l-33 1Z"/>
    <path fill="url(#km-art-body)" d="M145 330q-9-63 25-84 76-73 159-76c88-7 115-4 151 13q37 18 88 68c68 14 102 20 116 44q13 23 7 64 4 22-9 28c-47 22-127 41-167 47q-15 3-34-3l-111-25-120-37-82-18q-20-5-23-21Z"/>
    <path fill="#ff7850" d="M156 259q96-110 273-91-58 4-104 9c-78 3-122 42-169 82Z"/>
    <path fill="#ffcf94" d="M216 210q60-44 157-42-94 7-157 42Z"/>
    <path fill="#bf1634" d="m147 286 157 19 77-8 22 17-153 10Z"/>
    <path fill="#ff8956" d="m158 258 145 22 120-6-44 21-70 1Z"/>
    <path fill="#ffe1b3" d="m164 258 146 25-65-7Z"/>
    <path fill="#cd0f2c" d="m144 313 273 27 71 59v32l-325-81q-21-5-19-37Z"/>
    <path fill="#8f1432" d="m144 328 275 47-46 30-207-54q-20-4-22-23Z"/>
    <path fill="#ff5621" d="m251 347 140-3-31 31Z"/>
    <path fill="#142d47" d="m241 365 123 31 16-1-3 15-125-34Z"/>
    <path fill="#91bfcf" d="m245 364 125 28-4 6Z"/>
    <path fill="#741328" d="M156 344q5-56 46-61c43-5 57 41 59 90l-94-21ZM360 402c-4-65 37-99 71-93q63 10 58 125Z"/>
    <path fill="#121e37" d="M158 345q6-55 45-58c38-4 53 37 56 85l-92-20ZM363 403c-3-55 31-96 69-89q58 10 55 119Z"/>
    <path fill="#ffb163" d="M155 321q16-68 75-36-55-23-75 36Zm199 49c17-77 78-83 111-48-36-25-85-19-111 48Z"/>
    <path fill="#8f1930" d="M150 274q0-9 5-12l36 10q8 3 2 7l-43 1Z"/>
    <path fill="#ffce54" d="m152 264 33 11-35-3Z"/>
    <path d="M268 284q-9 27-2 69l83 21q4-23 23-42l3-32" fill="none" stroke="#9e1930" stroke-width="2" opacity=".62"/>
    <path fill="#841434" d="m275 297 24 4q4 1 1 6l-24-4q-5-1-1-6Z"/>
    <path fill="#ff995f" d="m275 297 24 4 1 2-27-4Z"/>
    <g transform="translate(316 335) skewY(13) scale(.83 1)">
      <circle r="37" fill="#fffbed"/>
      <path fill="#fd3925" d="M5-30-22 4h16l-6 26L23-7H6l13-23Z"/>
    </g>
    ${wheel(206, 344, 0.73)}
    ${wheel(422, 398, 1)}`;
}

function cabin(): string {
  return `<path fill="#17283c" d="M196 247q72-65 128-58c76 3 149-25 201 19l43 43-184 45-179-32q-22-4-9-17Z"/>
    <path fill="url(#km-art-glass)" d="M201 249q54-50 104-53 20 0 62 89l-163-26q-11-2-3-10Z"/>
    <path fill="#54b5cd" d="m202 249 138-25q12 18 23 51l-40-18-51-6-47 10-21-2q-12-2-2-10Z"/>
    <path fill="#92d9e3" d="m201 249 55-17-37 28-15-1q-11-2-3-10Zm53 17 61-61-32 65Z"/>
    <path fill="#193049" d="m253 267 15-66 16-5-15 75Z"/>
    <path fill="#ef261e" d="M314 185q28 8 73 104l-4 6-7-2q-31-80-62-103Z"/>
    <path fill="#ffe3ad" d="M325 196q25 12 54 84-44-78-54-84Z"/>
    <path fill="url(#km-art-glass)" d="M341 193q116-22 156 2 22 14 63 54l-168 36Z"/>
    <path fill="#459daf" d="M380 236q67-26 152-13l26 25-45-4-49 14-50-8-22 30Z"/>
    <path fill="#87dbe8" d="M386 212q34-11 60-10l-31 62-23 15-12-39Zm78 0h9l-25 41h-10Z"/>
    <path fill="#17304b" d="m387 274 30-18q17-13 27 1l14-21 17 1 7 11 17-9q15-9 29 1l28-1 12 12-182 41Z"/>
    <path fill="#0f243d" d="M395 282q60-75 82-33l-5 1q-22-31-74 36Z"/>
    <path fill="#315773" d="m352 201 65-10 73 2-91 8Z"/>
    <path fill="#233e56" d="M442 190v9l-10 1q-6 0-5 4l1 5q0 3 3 2l35-5q3 0 2-4l-1-4q0-3-4-2l-15 2v-8Z"/>
    <path fill="#fafce9" d="M342 190q92-22 145-2l-28-3q-45-1-117 10Z"/>
    <path fill="#23334c" d="M353 267q10 1 29 21l-4 10-35-14Z"/>
    <path fill="#ae122e" d="M330 277q-5-17 10-19 31 0 28 16-6 20-30 12Z"/>
    <path fill="#fb4424" d="M331 263q12-15 36 4l-35 12Z"/>
    <path fill="#ffb26b" d="M333 261q12-9 26 1-15-3-26 3Z"/>
    <path fill="#19263c" d="M326 271q0-10 7-9l15 3q8 2 5 10l-6 9q-21 3-21-13Z"/>
    <path fill="#618aa0" d="M329 269q0-5 6-3l14 3-17 9Z"/>
    <path fill="#19263c" d="M563 252q14-18 25-13l9 9-17 8Z"/>
    <path fill="#fa3423" d="M575 241q-1-16 25-13 10 5 0 16l-20 1Z"/>
    <path fill="#ffb26b" d="M577 235q6-10 21-5-14 0-21 5Z"/>`;
}

function nose(): string {
  return `<path fill="#ff5c34" d="M381 295q65-29 187-44 91 10 113 40c-28 11-113 30-169 33Z"/>
    <path fill="#ff8951" d="M391 294q64-26 177-43 37 3 75 17-107-15-252 26Z"/>
    <path fill="#fff4dd" d="m465 270 34-8q67 5 131 43l-40 8q-61-34-125-43Zm44-10 7-1q70 8 130 42l-8 2q-65-35-129-43Z"/>
    <path fill="#ffb962" d="M425 296q75 14 107 17-89-3-107-17Z"/>
    <path fill="#f12620" d="M466 312q62 17 155-7l60-15q21 19 8 79-32 26-195 52l-8-56Z"/>
    <path fill="#b51330" d="M483 363q19 41 138 5l71-24q-2 39-9 42-64 32-190 50Z"/>
    <path fill="#ff7841" d="M501 375q62 5 148-23l-31 18q-74 20-117 5Z"/>
    <path fill="#23334a" d="M469 314q2-6 16-4 84 19 171-15l19-9q11-4 14 8l2 18q-15 17-41 18-21-4-77 13-38 17-76 6-18-7-28-35Z"/>
    <path fill="#437e99" d="M477 318q14 14 27 14 20 2 50-3l-23 15q-41 7-54-26Zm178-7 24-19 2 15Z"/>
    <path fill="none" stroke="#8beaff" stroke-width="5" d="M500 337q97 0 177-30"/>
    <path fill="none" stroke="#fffde8" stroke-linecap="round" stroke-width="7" d="M482 319q13 20 22 20l39-1 16-8M649 314l22 2 11-19"/>
    <path fill="#081e36" d="M490 432q0-45 26-41 108 2 160-40 16-13 18 9 10 1 4 26-38 33-188 55-23 0-29-6Z"/>
    <path fill="#f22c24" d="M497 403q7-16 32-11l-21 14-5 18Zm170-36 19-17q5 4 4 19l-7-7Z"/>
    <path fill="#364561" d="M510 424q93-11 162-47l-3 13q-66 31-159 43Z"/>
    <path fill="#beeff5" d="M490 434q94-10 189-46-76 35-185 50Z"/>
  `;
}

export function panorama(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"
    viewBox="0 0 800 520" preserveAspectRatio="xMidYMid slice">
    ${paint()}${sky()}${peaks()}${forest()}${road()}
    ${motion()}${chassis()}${cabin()}${nose()}
  </svg>`;
}
