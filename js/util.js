/** Shared helpers. No DOM. */

export const TILE = 74;
export const GRID = 13;
export const BOARD_PX = TILE * GRID;

export function mod(n, len) {
  return ((n % len) + len) % len;
}

/** Clockwise loop: bottom → right → top → left. Index 0 is the bottom-left corner. */
export function tileXY(index) {
  const side = GRID - 1;
  const s = Math.floor(index / side);
  const k = index % side;
  let c;
  let r;
  if (s === 0) {
    c = k;
    r = side;
  } else if (s === 1) {
    c = side;
    r = side - k;
  } else if (s === 2) {
    c = side - k;
    r = 0;
  } else {
    c = 0;
    r = k;
  }
  return { c, r, x: c * TILE, y: r * TILE };
}

export function formatMoney(n) {
  const v = Math.round(Number(n) || 0);
  const sign = v < 0 ? "-" : "";
  return sign + Math.abs(v).toLocaleString("zh-CN");
}

export function formatCompact(n) {
  const v = Math.round(Number(n) || 0);
  const sign = v < 0 ? "-" : "";
  const a = Math.abs(v);
  if (a >= 10000) {
    const w = a / 10000;
    let s;
    if (w >= 100) s = w.toFixed(0);
    else if (w >= 10) s = w.toFixed(1);
    else s = w.toFixed(2);
    s = s.replace(/\.0+$/, "").replace(/(\.\d)0$/, "$1");
    return sign + s + "万";
  }
  return sign + a.toLocaleString("zh-CN");
}

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

export function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function rand(state) {
  let a = state.rngSeed | 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  state.rngSeed = a;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(state, n) {
  if (n <= 0) return 0;
  return Math.floor(rand(state) * n);
}

export function pick(state, arr) {
  return arr[randInt(state, arr.length)];
}
