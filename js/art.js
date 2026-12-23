/** Bespoke macaron Jiangnan illustrations for cards, buildings, spirits, tickets, and events. */

function svg(inner, w = 256, h = 320) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${inner}</svg>`;
}

function frame(bg1, bg2, accent, inner) {
  return svg(`
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${bg1}"/>
        <stop offset="1" stop-color="${bg2}"/>
      </linearGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fff4c4"/>
        <stop offset="0.5" stop-color="#f0c14a"/>
        <stop offset="1" stop-color="#c49212"/>
      </linearGradient>
      <radialGradient id="shine" cx="32%" cy="24%" r="70%">
        <stop offset="0" stop-color="#ffffff" stop-opacity=".55"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="256" height="320" rx="22" fill="url(#bg)"/>
    <rect x="8" y="8" width="240" height="304" rx="18" fill="none" stroke="url(#gold)" stroke-width="6"/>
    <rect x="18" y="18" width="220" height="284" rx="14" fill="none" stroke="${accent}" stroke-opacity=".45" stroke-width="2"/>
    <ellipse cx="70" cy="48" rx="54" ry="22" fill="#ffffff" opacity=".18"/>
    <path d="M28 268c28-18 52-10 78 0s50 16 86-4 36-8 36-8v36H28z" fill="#ffffff" opacity=".12"/>
    ${inner}
    <rect width="256" height="320" rx="22" fill="url(#shine)"/>
  `);
}

function cloud(x, y, s = 1, fill = "#fff8ee") {
  return `<g transform="translate(${x} ${y}) scale(${s})" opacity=".9">
    <ellipse cx="0" cy="8" rx="22" ry="12" fill="${fill}"/>
    <ellipse cx="16" cy="4" rx="16" ry="11" fill="${fill}"/>
    <ellipse cx="-14" cy="6" rx="14" ry="10" fill="${fill}"/>
  </g>`;
}

const CARD_ART_SVG = {
  remote: frame("#7ec8f8", "#3d7ec8", "#ffe08a", `
    ${cloud(48, 46, 1.1)} ${cloud(188, 58, 0.8, "#e8f6ff")}
    <rect x="78" y="86" width="100" height="100" rx="22" fill="#ffe08a" stroke="#c49212" stroke-width="5"/>
    <circle cx="104" cy="112" r="8" fill="#9d2430"/><circle cx="152" cy="112" r="8" fill="#9d2430"/>
    <circle cx="128" cy="136" r="8" fill="#9d2430"/><circle cx="104" cy="160" r="8" fill="#9d2430"/>
    <circle cx="152" cy="160" r="8" fill="#9d2430"/>
    <rect x="168" y="78" width="18" height="46" rx="8" fill="#f4efe6" stroke="#8aa0b8" stroke-width="3"/>
    <circle cx="177" cy="72" r="10" fill="#ff6b6b"/>
    <path d="M177 62c18-18 34-8 40 8" fill="none" stroke="#fff4c4" stroke-width="4"/>
    <circle cx="64" cy="214" r="16" fill="#ffd36a"/><circle cx="196" cy="206" r="12" fill="#ff9ec4"/>
  `),
  block: frame("#ffd0b0", "#e07a4a", "#fff4c4", `
    ${cloud(52, 50)}
    <rect x="46" y="168" width="164" height="28" rx="8" fill="#d8c4a0"/>
    <rect x="58" y="118" width="18" height="78" rx="4" fill="#f4efe6"/>
    <rect x="180" y="118" width="18" height="78" rx="4" fill="#f4efe6"/>
    <rect x="52" y="108" width="152" height="28" rx="6" fill="#ff6b4a"/>
    <path d="M60 108h20l-16 28H44zM100 108h20l-16 28H84zM140 108h20l-16 28h-20zM180 108h20l-16 28h-20z" fill="#fff8ec"/>
    <circle cx="128" cy="96" r="12" fill="#ff3b30"/>
    <circle cx="128" cy="96" r="6" fill="#ffe08a"/>
  `),
  mine: frame("#c8d0d8", "#4a5568", "#ffd36a", `
    ${cloud(190, 48, 0.9, "#eef2f6")}
    <ellipse cx="128" cy="214" rx="70" ry="16" fill="#2a3038" opacity=".35"/>
    <ellipse cx="128" cy="168" rx="62" ry="28" fill="#6a7380"/>
    <ellipse cx="128" cy="156" rx="62" ry="28" fill="#8b95a3"/>
    <ellipse cx="128" cy="148" rx="48" ry="18" fill="#c5ced8"/>
    <circle cx="128" cy="142" r="12" fill="#ff3b30"/>
    <circle cx="128" cy="142" r="6" fill="#ffe08a"/>
    <rect x="86" y="168" width="10" height="22" rx="3" fill="#4a5560"/>
    <rect x="160" y="168" width="10" height="22" rx="3" fill="#4a5560"/>
    <path d="M70 120l18 10M186 118l-16 12" stroke="#ffe08a" stroke-width="4"/>
  `),
  bomb: frame("#ffb0a8", "#8a2430", "#ffe08a", `
    ${cloud(50, 52, 0.9, "#ffe8e0")}
    <circle cx="128" cy="168" r="62" fill="#2a2e38"/>
    <circle cx="112" cy="150" r="18" fill="#ffffff" opacity=".18"/>
    <rect x="118" y="92" width="20" height="22" rx="6" fill="#c49212"/>
    <path d="M128 92c8-28 28-34 42-18" fill="none" stroke="#f0c14a" stroke-width="6" stroke-linecap="round"/>
    <circle cx="174" cy="70" r="10" fill="#ff9a3a"/>
    <circle cx="182" cy="62" r="5" fill="#fff4c4"/>
    <circle cx="168" cy="58" r="4" fill="#ff6b4a"/>
  `),
  equal: frame("#b8f0d8", "#2f8a68", "#fff4c4", `
    ${cloud(48, 48)}
    <rect x="118" y="78" width="20" height="120" rx="6" fill="#c49212"/>
    <path d="M48 118h160" stroke="#8a6230" stroke-width="8" stroke-linecap="round"/>
    <path d="M70 118 L58 168 h48 z" fill="#ffe08a" stroke="#c49212" stroke-width="3"/>
    <path d="M186 118 L174 168 h48 z" fill="#ffe08a" stroke="#c49212" stroke-width="3"/>
    <circle cx="82" cy="156" r="10" fill="#f0c14a"/><circle cx="198" cy="156" r="10" fill="#f0c14a"/>
    <rect x="96" y="198" width="64" height="18" rx="8" fill="#fff8ec"/>
  `),
  free: frame("#c8e8ff", "#3a78b0", "#ffe08a", `
    ${cloud(196, 50, 0.9, "#eef8ff")}
    <path d="M128 78 L196 108 v52 c0 46-32 74-68 90-36-16-68-44-68-90v-52z" fill="#7ec8f8" stroke="#fff8ec" stroke-width="6"/>
    <path d="M128 108 L168 126 v32 c0 26-18 42-40 52-22-10-40-26-40-52v-32z" fill="#e8f6ff"/>
    <path d="M112 150 l12 14 28-32" fill="none" stroke="#2f8a68" stroke-width="8" stroke-linecap="round"/>
  `),
  audit: frame("#ffe8b0", "#c49212", "#9d2430", `
    ${cloud(50, 50)}
    <circle cx="118" cy="142" r="52" fill="#e8f6ff" stroke="#3a78b0" stroke-width="8"/>
    <circle cx="118" cy="142" r="34" fill="#fff8ec"/>
    <rect x="156" y="176" width="18" height="62" rx="8" transform="rotate(-38 165 207)" fill="#8a6230"/>
    <circle cx="86" cy="214" r="16" fill="#f0c14a"/><circle cx="118" cy="226" r="16" fill="#ffe08a"/>
    <circle cx="150" cy="214" r="16" fill="#f0c14a"/>
  `),
  buy: frame("#ffe4b8", "#d4923a", "#9d2430", `
    ${cloud(188, 48, 0.85)}
    <rect x="62" y="86" width="132" height="150" rx="10" fill="#fff4d8" stroke="#c49212" stroke-width="5"/>
    <path d="M78 118h100M78 142h100M78 166h72" stroke="#c4a070" stroke-width="5" stroke-linecap="round"/>
    <circle cx="168" cy="196" r="22" fill="#9d2430"/>
    <circle cx="168" cy="196" r="12" fill="#f0c14a"/>
    <path d="M86 214 l22-28 18 16 28-36" fill="none" stroke="#2f8a68" stroke-width="5"/>
  `),
  wreck: frame("#f0c8a0", "#8a4a28", "#ffe08a", `
    ${cloud(48, 48, 0.9, "#ffe8d0")}
    <rect x="58" y="168" width="70" height="58" fill="#e8b888" stroke="#8a4a28" stroke-width="4"/>
    <path d="M50 168 L93 128 L136 168z" fill="#c45a3a"/>
    <rect x="86" y="190" width="16" height="36" fill="#6a3a20"/>
    <circle cx="176" cy="118" r="28" fill="#8b93a0" stroke="#4a5560" stroke-width="5"/>
    <path d="M176 146 L150 214" stroke="#6a7380" stroke-width="8"/>
    <circle cx="86" cy="150" r="6" fill="#d8c4a0"/><circle cx="108" cy="142" r="5" fill="#c4a070"/>
  `),
  turtle: frame("#c8f0c8", "#2f8a58", "#ffe08a", `
    ${cloud(190, 50, 0.85, "#e8ffe8")}
    <ellipse cx="128" cy="168" rx="70" ry="46" fill="#3dce86" stroke="#1f7a48" stroke-width="5"/>
    <ellipse cx="128" cy="168" rx="42" ry="28" fill="#7ee0b0"/>
    <circle cx="188" cy="150" r="18" fill="#7ee0b0"/>
    <circle cx="194" cy="146" r="3" fill="#1f3a28"/>
    <ellipse cx="78" cy="196" rx="16" ry="10" fill="#2f8a58"/>
    <ellipse cx="168" cy="200" rx="16" ry="10" fill="#2f8a58"/>
    <circle cx="70" cy="96" r="18" fill="none" stroke="#ffe08a" stroke-width="5"/>
  `),
  reverse: frame("#e0c8ff", "#6a3a9a", "#ffe08a", `
    ${cloud(50, 50, 0.9, "#f4e8ff")}
    <path d="M78 168c0-40 28-68 68-68 22 0 40 10 52 26" fill="none" stroke="#ffe08a" stroke-width="12" stroke-linecap="round"/>
    <path d="M186 108 l22 8 -8 22" fill="#ffe08a"/>
    <path d="M178 188c0 40-28 68-68 68-22 0-40-10-52-26" fill="none" stroke="#ff9ec4" stroke-width="12" stroke-linecap="round"/>
    <path d="M70 248 l-22-8 8-22" fill="#ff9ec4"/>
  `),
  monster: frame("#d8c0f0", "#5a2d78", "#ffe08a", `
    ${cloud(48, 50, 0.9, "#f0e4ff")}
    <ellipse cx="128" cy="176" rx="62" ry="52" fill="#7a4aaa"/>
    <circle cx="128" cy="128" r="40" fill="#8a5aba"/>
    <circle cx="112" cy="124" r="10" fill="#fff4c4"/><circle cx="146" cy="124" r="10" fill="#fff4c4"/>
    <circle cx="114" cy="126" r="4" fill="#2a1840"/><circle cx="148" cy="126" r="4" fill="#2a1840"/>
    <path d="M112 148 q16 14 32 0" fill="none" stroke="#2a1840" stroke-width="4"/>
    <path d="M78 150 l-22-18 8 28zM178 150 l22-18 -8 28z" fill="#6a3a9a"/>
    <rect x="96" y="214" width="18" height="28" rx="6" fill="#5a2d78"/>
    <rect x="142" y="214" width="18" height="28" rx="6" fill="#5a2d78"/>
  `),
  banish: frame("#f0d8ff", "#6a3a8a", "#ffe08a", `
    ${cloud(188, 48)}
    <rect x="86" y="78" width="84" height="112" rx="8" fill="#fff4d0" stroke="#c49212" stroke-width="5"/>
    <path d="M104 108h48M104 132h48M104 156h32" stroke="#9d2430" stroke-width="5"/>
    <circle cx="168" cy="196" r="28" fill="#6a4d88"/>
    <circle cx="160" cy="190" r="4" fill="#fff4c4"/><circle cx="176" cy="190" r="4" fill="#fff4c4"/>
    <path d="M70 214 L186 86" stroke="#ffe08a" stroke-width="8" stroke-linecap="round"/>
  `),
  moto: frame("#ffe0b0", "#d4782a", "#fff4c4", `
    ${cloud(50, 48)}
    <circle cx="86" cy="196" r="28" fill="#2a2e38"/><circle cx="86" cy="196" r="12" fill="#c5ced8"/>
    <circle cx="176" cy="196" r="28" fill="#2a2e38"/><circle cx="176" cy="196" r="12" fill="#c5ced8"/>
    <path d="M86 196 L128 140 H168 L176 196" fill="none" stroke="#c42828" stroke-width="10" stroke-linejoin="round"/>
    <rect x="118" y="124" width="40" height="18" rx="6" fill="#f0c14a"/>
    <path d="M168 140 l22-18" stroke="#8a6230" stroke-width="6"/>
  `),
  car: frame("#c8e0ff", "#3a6aaa", "#ffe08a", `
    ${cloud(190, 50, 0.85, "#eef6ff")}
    <rect x="48" y="150" width="160" height="52" rx="16" fill="#4a8ad8"/>
    <path d="M78 150 L102 112 H162 L186 150z" fill="#7eb0ea"/>
    <rect x="108" y="120" width="28" height="22" rx="4" fill="#e8f6ff"/>
    <circle cx="86" cy="204" r="18" fill="#2a2e38"/><circle cx="176" cy="204" r="18" fill="#2a2e38"/>
    <circle cx="86" cy="204" r="8" fill="#c5ced8"/><circle cx="176" cy="204" r="8" fill="#c5ced8"/>
    <rect x="196" y="164" width="12" height="10" rx="3" fill="#ffe08a"/>
  `),
  missile: frame("#ffd0c0", "#c44a3a", "#ffe08a", `
    ${cloud(48, 50, 0.9, "#ffe8e0")}
    <g transform="rotate(-32 128 160)">
      <rect x="108" y="78" width="40" height="120" rx="18" fill="#f4efe6" stroke="#8a2430" stroke-width="4"/>
      <path d="M108 96 L128 58 L148 96z" fill="#e23b3b"/>
      <rect x="108" y="150" width="40" height="16" fill="#3a78b0"/>
      <path d="M108 186 L88 214 H108zM148 186 L168 214 H148z" fill="#c49212"/>
    </g>
    <circle cx="78" cy="214" r="10" fill="#ff9a3a" opacity=".8"/>
    <circle cx="62" cy="230" r="7" fill="#d8c4a0" opacity=".7"/>
  `),
  stay: frame("#ffe8c0", "#d4a20a", "#9d2430", `
    ${cloud(188, 50)}
    <rect x="70" y="168" width="116" height="56" rx="10" fill="#f4efe6" stroke="#c4a070" stroke-width="4"/>
    <circle cx="128" cy="118" r="28" fill="#e23b3b"/>
    <circle cx="128" cy="118" r="12" fill="#fff8ec"/>
    <path d="M128 146 v70" stroke="#8a2430" stroke-width="8"/>
    <path d="M108 216 h40" stroke="#8a2430" stroke-width="8" stroke-linecap="round"/>
  `),
  worker: frame("#d0f0c8", "#3a8a4a", "#ffe08a", `
    ${cloud(50, 48)}
    <rect x="86" y="128" width="84" height="78" rx="16" fill="#f0c14a" stroke="#c49212" stroke-width="4"/>
    <circle cx="128" cy="108" r="28" fill="#ffe0b0"/>
    <rect x="104" y="92" width="48" height="16" rx="6" fill="#3a78b0"/>
    <circle cx="118" cy="110" r="4" fill="#2a1840"/><circle cx="140" cy="110" r="4" fill="#2a1840"/>
    <rect x="168" y="86" width="14" height="70" rx="4" fill="#8a6230"/>
    <path d="M160 86 h40 l-8 18 h-24z" fill="#c5ced8"/>
    <circle cx="78" cy="214" r="8" fill="#ffe08a"/><circle cx="176" cy="222" r="6" fill="#ff9a3a"/>
  `),
  sleep: frame("#c8d4ff", "#3a4a8a", "#ffe08a", `
    ${cloud(50, 56, 1, "#e8eeff")}
    <circle cx="168" cy="92" r="28" fill="#ffe08a"/>
    <circle cx="180" cy="84" r="22" fill="#3a4a8a"/>
    <text x="78" y="168" font-size="54" font-family="serif" fill="#fff8ec">Z</text>
    <text x="118" y="198" font-size="40" font-family="serif" fill="#ffe08a">z</text>
    <text x="150" y="222" font-size="28" font-family="serif" fill="#ffd0e8">z</text>
    <ellipse cx="128" cy="248" rx="70" ry="12" fill="#ffffff" opacity=".2"/>
  `),
  doll: frame("#ffd8e8", "#c45a8a", "#ffe08a", `
    ${cloud(190, 48, 0.85, "#ffe8f0")}
    <rect x="88" y="118" width="80" height="86" rx="18" fill="#7ec8f8" stroke="#3a78b0" stroke-width="4"/>
    <circle cx="128" cy="96" r="30" fill="#ffe0b0"/>
    <circle cx="116" cy="94" r="5" fill="#2a1840"/><circle cx="140" cy="94" r="5" fill="#2a1840"/>
    <rect x="112" y="108" width="32" height="8" rx="4" fill="#ff8fb4"/>
    <circle cx="128" cy="70" r="8" fill="#f0c14a"/>
    <rect x="70" y="140" width="18" height="40" rx="8" fill="#7ec8f8"/>
    <rect x="168" y="140" width="18" height="40" rx="8" fill="#7ec8f8"/>
    <circle cx="86" cy="214" r="7" fill="#ffe08a"/><circle cx="176" cy="208" r="6" fill="#fff4c4"/>
  `),
  summon: frame("#ffe8b0", "#c49212", "#9d2430", `
    ${cloud(48, 52)} ${cloud(190, 64, 0.8)}
    <path d="M128 70 L148 128 H108z" fill="#ffe08a"/>
    <circle cx="128" cy="168" r="42" fill="#fff4c4" opacity=".9"/>
    <circle cx="128" cy="160" r="22" fill="#f0c14a"/>
    <path d="M96 214 q32-28 64 0" fill="#e23b3b"/>
    <circle cx="128" cy="86" r="10" fill="#fff8ec"/>
    <path d="M70 230 h116" stroke="#fff4c4" stroke-width="6" opacity=".5"/>
  `),
  sleepwalk: frame("#d0d8ff", "#4a5aaa", "#ffe08a", `
    ${cloud(52, 50, 1, "#eef0ff")}
    <circle cx="168" cy="86" r="24" fill="#ffe08a"/>
    <path d="M70 210 q30-70 70-40 q28 22 50-18" fill="none" stroke="#c9b6ff" stroke-width="10" stroke-linecap="round"/>
    <circle cx="96" cy="168" r="16" fill="#ffe0b0"/>
    <rect x="86" y="184" width="22" height="36" rx="8" fill="#7ec8f8"/>
    <path d="M150 150 q20-30 48-8" fill="none" stroke="#ff9ec4" stroke-width="6"/>
    <circle cx="198" cy="138" r="8" fill="#ff9ec4"/>
  `),
  repay: frame("#c8f0e0", "#2f7a62", "#ffe08a", `
    ${cloud(188, 50)}
    <rect x="58" y="108" width="140" height="100" rx="12" fill="#f4efe6" stroke="#2f7a62" stroke-width="5"/>
    <rect x="78" y="128" width="100" height="18" rx="6" fill="#7ee0b0"/>
    <circle cx="128" cy="176" r="22" fill="#f0c14a"/>
    <path d="M118 176 h20M128 166 v20" stroke="#8a6230" stroke-width="4"/>
    <path d="M86 230 h84" stroke="#9d2430" stroke-width="8" stroke-linecap="round"/>
  `),
  teleport: frame("#d8c8ff", "#5a3aaa", "#ffe08a", `
    ${cloud(50, 50, 0.9, "#f0e8ff")}
    <ellipse cx="86" cy="176" rx="36" ry="48" fill="none" stroke="#7ec8f8" stroke-width="8"/>
    <ellipse cx="86" cy="176" rx="20" ry="30" fill="#c8e8ff" opacity=".7"/>
    <ellipse cx="176" cy="156" rx="36" ry="48" fill="none" stroke="#ff9ec4" stroke-width="8"/>
    <ellipse cx="176" cy="156" rx="20" ry="30" fill="#ffe0f0" opacity=".7"/>
    <path d="M110 176 H150" stroke="#ffe08a" stroke-width="6" stroke-dasharray="8 6"/>
    <circle cx="128" cy="96" r="10" fill="#fff4c4"/>
  `),
  nuke: frame("#ffe0a0", "#c45a2a", "#fff4c4", `
    ${cloud(48, 48, 0.85, "#ffe8c8")}
    <path d="M128 78 L148 128 H108z" fill="#8b93a0"/>
    <rect x="112" y="128" width="32" height="48" rx="8" fill="#c5ced8"/>
    <ellipse cx="128" cy="214" rx="70" ry="18" fill="#ff9a3a" opacity=".7"/>
    <path d="M128 176 c-28 8-40 28-28 46 18-8 38-8 56 0 12-18 0-38-28-46z" fill="#f0c14a"/>
    <circle cx="128" cy="168" r="16" fill="#ffe08a"/>
    <path d="M70 230 q58-24 116 0" fill="none" stroke="#fff4c4" stroke-width="5"/>
  `),
};

const BUILDING_ART_SVG = {
  mall: svg(`
    <rect width="256" height="200" rx="18" fill="#ffe0f0"/>
    ${cloud(40, 28, 0.8)}
    <rect x="36" y="78" width="184" height="96" rx="10" fill="#ff8fb4"/>
    <rect x="52" y="96" width="36" height="36" rx="6" fill="#fff8ec"/>
    <rect x="110" y="96" width="36" height="36" rx="6" fill="#fff8ec"/>
    <rect x="168" y="96" width="36" height="36" rx="6" fill="#fff8ec"/>
    <rect x="108" y="140" width="40" height="34" rx="6" fill="#c45a8a"/>
    <path d="M28 78 L128 36 L228 78z" fill="#f0c14a"/>
    <circle cx="128" cy="58" r="10" fill="#fff4c4"/>
  `, 256, 200),
  lab: svg(`
    <rect width="256" height="200" rx="18" fill="#d8f0ff"/>
    ${cloud(196, 26, 0.75, "#eef8ff")}
    <rect x="48" y="70" width="160" height="104" rx="12" fill="#7ec8f8"/>
    <rect x="68" y="90" width="28" height="28" rx="4" fill="#e8f6ff"/>
    <rect x="114" y="90" width="28" height="28" rx="4" fill="#e8f6ff"/>
    <rect x="160" y="90" width="28" height="28" rx="4" fill="#e8f6ff"/>
    <rect x="108" y="132" width="40" height="42" rx="6" fill="#3a78b0"/>
    <path d="M118 58 h20 v28 h-20z" fill="#f0c14a"/>
    <circle cx="128" cy="50" r="12" fill="#7ee0b0"/>
    <circle cx="176" cy="150" r="14" fill="#ff9ec4"/>
  `, 256, 200),
  oil: svg(`
    <rect width="256" height="200" rx="18" fill="#ffe8c0"/>
    ${cloud(42, 28, 0.8)}
    <rect x="40" y="150" width="176" height="24" rx="6" fill="#c4a070"/>
    <path d="M78 150 L108 58 H148 L178 150z" fill="#8a6230"/>
    <rect x="118" y="70" width="20" height="80" fill="#f0c14a"/>
    <circle cx="128" cy="58" r="16" fill="#3a3a44"/>
    <rect x="168" y="118" width="36" height="32" rx="6" fill="#6a7380"/>
    <circle cx="70" cy="132" r="14" fill="#2a2e38"/>
  `, 256, 200),
  hotel: svg(`
    <rect width="256" height="200" rx="18" fill="#ffe0d0"/>
    ${cloud(200, 26, 0.75)}
    <rect x="52" y="62" width="152" height="114" rx="10" fill="#f0b45a"/>
    <rect x="70" y="80" width="24" height="24" rx="4" fill="#fff8ec"/>
    <rect x="116" y="80" width="24" height="24" rx="4" fill="#fff8ec"/>
    <rect x="162" y="80" width="24" height="24" rx="4" fill="#fff8ec"/>
    <rect x="70" y="116" width="24" height="24" rx="4" fill="#fff8ec"/>
    <rect x="162" y="116" width="24" height="24" rx="4" fill="#fff8ec"/>
    <rect x="112" y="132" width="32" height="44" rx="6" fill="#9d2430"/>
    <path d="M44 62 L128 28 L212 62z" fill="#c45a3a"/>
  `, 256, 200),
  temple: svg(`
    <rect width="256" height="200" rx="18" fill="#e8f8d8"/>
    ${cloud(40, 28, 0.8, "#f4ffe8")}
    <rect x="70" y="108" width="116" height="68" rx="8" fill="#c45a3a"/>
    <path d="M52 108 L128 58 L204 108z" fill="#f0c14a"/>
    <path d="M64 86 L128 46 L192 86z" fill="#e23b3b"/>
    <rect x="112" y="132" width="32" height="44" rx="4" fill="#6a3a20"/>
    <circle cx="128" cy="96" r="10" fill="#fff4c4"/>
    <rect x="48" y="168" width="160" height="12" rx="4" fill="#c4a070"/>
  `, 256, 200),
  securities: svg(`
    <rect width="256" height="200" rx="18" fill="#e0e8ff"/>
    ${cloud(198, 26, 0.75, "#eef2ff")}
    <rect x="48" y="68" width="160" height="108" rx="12" fill="#5a6ad8"/>
    <path d="M68 148 L96 120 L124 132 L160 92 L196 108" fill="none" stroke="#ffe08a" stroke-width="6"/>
    <circle cx="196" cy="108" r="7" fill="#7ee0b0"/>
    <rect x="108" y="148" width="40" height="28" rx="4" fill="#3a4a8a"/>
    <rect x="68" y="84" width="22" height="16" rx="3" fill="#c8d4ff"/>
    <rect x="166" y="84" width="22" height="16" rx="3" fill="#c8d4ff"/>
  `, 256, 200),
};

function spiritBody(skin, robe, hat, extra) {
  return `
    <ellipse cx="128" cy="214" rx="62" ry="14" fill="#000" opacity=".12"/>
    <path d="M78 214 q50-86 100 0" fill="${robe}"/>
    <circle cx="128" cy="118" r="36" fill="${skin}"/>
    <circle cx="116" cy="116" r="4" fill="#2a1840"/>
    <circle cx="140" cy="116" r="4" fill="#2a1840"/>
    <path d="M118 132 q10 8 20 0" fill="none" stroke="#c45a3a" stroke-width="3"/>
    ${hat}
    ${extra}
  `;
}

const SPIRIT_ART_SVG = {
  angel: svg(`
    <rect width="256" height="256" rx="22" fill="#eef6ff"/>
    ${cloud(40, 36, 0.8)} ${cloud(190, 48, 0.7)}
    <ellipse cx="78" cy="140" rx="28" ry="16" fill="#fff8ec"/>
    <ellipse cx="178" cy="140" rx="28" ry="16" fill="#fff8ec"/>
    ${spiritBody("#ffe0b0", "#fff8ec", `<circle cx="128" cy="78" r="16" fill="#ffe08a"/>`, `<circle cx="128" cy="168" r="10" fill="#ff9ec4"/>`)}
  `, 256, 256),
  wealth: svg(`
    <rect width="256" height="256" rx="22" fill="#fff0c8"/>
    ${cloud(42, 34, 0.8)}
    ${spiritBody("#f0c2a0", "#e23b3b", `<path d="M92 92 h72 l-10-28 h-52z" fill="#f0c14a"/>`, `<circle cx="128" cy="176" r="16" fill="#f0c14a"/><rect x="108" y="168" width="40" height="8" fill="#c49212"/>`)}
  `, 256, 256),
  fortune: svg(`
    <rect width="256" height="256" rx="22" fill="#ffe0e8"/>
    ${cloud(190, 36, 0.75, "#fff0f4")}
    ${spiritBody("#ffe0b0", "#ff6b8a", `<rect x="96" y="78" width="64" height="18" rx="8" fill="#9d2430"/>`, `<rect x="112" y="164" width="32" height="24" rx="4" fill="#f0c14a"/>`)}
  `, 256, 256),
  earth: svg(`
    <rect width="256" height="256" rx="22" fill="#e0f4d8"/>
    ${cloud(40, 36, 0.8, "#f4ffe8")}
    ${spiritBody("#e0b089", "#3dce86", `<ellipse cx="128" cy="86" rx="34" ry="14" fill="#8a6230"/>`, `<rect x="86" y="188" width="84" height="16" rx="6" fill="#c4a070"/>`)}
  `, 256, 256),
  poverty: svg(`
    <rect width="256" height="256" rx="22" fill="#e8e0f0"/>
    ${cloud(188, 36, 0.75, "#f0e8f8")}
    ${spiritBody("#d4c4e8", "#6a4d88", `<path d="M100 90 q28-24 56 0" fill="#3a2458"/>`, `<circle cx="128" cy="176" r="12" fill="#3a2458"/>`)}
  `, 256, 256),
  badluck: svg(`
    <rect width="256" height="256" rx="22" fill="#ece0ff"/>
    ${cloud(40, 36, 0.8, "#f4ecff")}
    ${spiritBody("#e0d0f0", "#8a4dff", `<path d="M96 86 h64 v16 h-64z" fill="#2a1840"/>`, `<path d="M112 168 l16 20 16-20" fill="#2a1840"/>`)}
  `, 256, 256),
  confusion: svg(`
    <rect width="256" height="256" rx="22" fill="#f0e8ff"/>
    ${cloud(190, 36, 0.75)}
    ${spiritBody("#f0e0ff", "#c9b6ff", `<circle cx="128" cy="82" r="14" fill="#7ec8f8"/>`, `<text x="168" y="108" font-size="28" fill="#6a3a9a">?</text>`)}
  `, 256, 256),
};

export const ART_CARD_IDS = Object.keys(CARD_ART_SVG);
export const ART_BUILDING_IDS = Object.keys(BUILDING_ART_SVG);
export const ART_SPIRIT_IDS = Object.keys(SPIRIT_ART_SVG);

export function cardSvg(id) {
  return CARD_ART_SVG[id] || CARD_ART_SVG.stay;
}

export function buildingSvg(id) {
  return BUILDING_ART_SVG[id] || BUILDING_ART_SVG.temple;
}

export function spiritSvg(id) {
  return SPIRIT_ART_SVG[id] || SPIRIT_ART_SVG.wealth;
}

export function svgDataUrl(markup) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

export function cardArtUrl(id) {
  return svgDataUrl(cardSvg(id));
}

export function buildingArtUrl(id) {
  return svgDataUrl(buildingSvg(id === "park" ? "temple" : id));
}

export function spiritArtUrl(id) {
  return svgDataUrl(spiritSvg(id));
}

export function lotteryTicketSvg(serial, selected = false) {
  const stamp = selected ? `<circle cx="196" cy="58" r="22" fill="#9d2430"/><text x="196" y="64" text-anchor="middle" font-size="16" fill="#fff4c4" font-family="serif">中</text>` : "";
  return svg(`
    <rect width="256" height="148" rx="16" fill="#fff4d0"/>
    <rect x="8" y="8" width="240" height="132" rx="12" fill="none" stroke="#c49212" stroke-width="5"/>
    <rect x="18" y="18" width="70" height="112" rx="8" fill="#9d2430"/>
    <text x="53" y="78" text-anchor="middle" font-size="28" fill="#fff4c4" font-family="serif">彩</text>
    <text x="108" y="58" font-size="18" fill="#8a6230" font-family="sans-serif">江南彩票</text>
    <text x="108" y="92" font-size="26" fill="#9d2430" font-family="sans-serif">${String(serial).padStart(4, "0")}</text>
    <circle cx="214" cy="108" r="18" fill="#f0c14a"/>
    <circle cx="214" cy="108" r="10" fill="#fff4c4"/>
    <ellipse cx="168" cy="36" rx="16" ry="8" fill="#ffe08a"/>
    <path d="M100 118 h70" stroke="#e0b84a" stroke-width="3"/>
    <text x="214" y="114" text-anchor="middle" font-size="14" fill="#8a6230" font-family="serif">印</text>
    ${stamp}
  `, 256, 148);
}

export function lotteryTicketUrl(serial, selected = false) {
  return svgDataUrl(lotteryTicketSvg(serial, selected));
}

export function eventCardSvg(kind, title) {
  const palette = {
    chance: ["#ffe8b0", "#d4a20a", "机"],
    fate: ["#d8f0d8", "#2f8a58", "运"],
    news: ["#e0d8ff", "#5a3aaa", "闻"],
  }[kind] || ["#fff4d0", "#c49212", "事"];
  return svg(`
    <rect width="256" height="320" rx="22" fill="${palette[0]}"/>
    <rect x="10" y="10" width="236" height="300" rx="16" fill="none" stroke="${palette[1]}" stroke-width="6"/>
    ${cloud(48, 48, 0.9)}
    <circle cx="128" cy="118" r="46" fill="${palette[1]}"/>
    <text x="128" y="132" text-anchor="middle" font-size="42" fill="#fff8ec" font-family="serif">${palette[2]}</text>
    <rect x="36" y="188" width="184" height="86" rx="12" fill="#fff8ec"/>
    <text x="128" y="236" text-anchor="middle" font-size="20" fill="#3a250f" font-family="sans-serif">${escapeXml(title || "")}</text>
  `);
}

export function eventCardUrl(kind, title) {
  return svgDataUrl(eventCardSvg(kind, title));
}

function escapeXml(text) {
  return String(text).replace(/[<>&"]/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[ch]));
}

export function artworkLooksIllustrated(markup) {
  if (!markup || typeof markup !== "string") return false;
  if (!markup.includes("<svg")) return false;
  const shapes = (markup.match(/<(circle|ellipse|path|rect|polygon)\b/g) || []).length;
  return shapes >= 8;
}

export const CARD_ART = Object.fromEntries(ART_CARD_IDS.map((id) => [id, cardArtUrl(id)]));
