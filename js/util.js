/** Shared helpers. No DOM. */

import { LINKS, TILES } from "./data.js";

export const TILE = 74;
export const GRID = 13;
export const BOARD_PX = TILE * GRID;

export function mod(n, len) {
  return ((n % len) + len) % len;
}

/** Outer canal loop (0-43) then inner treasure island (44-59). [x, z] */
export const PATH = [
  [0.0, 13.4], [-1.994, 13.59], [-3.987, 13.78], [-5.965, 13.506], [-7.94, 13.177],
  [-9.611, 12.154], [-11.189, 10.921], [-12.23, 9.26], [-13.083, 7.448], [-13.381, 5.481],
  [-13.591, 3.49], [-13.363, 1.502], [-13.114, -0.485], [-12.775, -2.459], [-12.43, -4.431],
  [-11.821, -6.337], [-11.172, -8.228], [-9.756, -9.644], [-8.324, -11.036], [-6.514, -11.894],
  [-4.704, -12.751], [-2.733, -13.08], [-0.753, -13.377], [1.244, -13.268], [3.241, -13.126],
  [5.162, -12.592], [7.067, -11.973], [8.719, -10.891], [10.274, -9.628], [11.443, -8.042],
  [12.416, -6.292], [13.038, -4.412], [13.43, -2.448], [13.519, -0.465], [13.376, 1.532],
  [13.053, 3.499], [12.522, 5.43], [11.745, 7.244], [10.59, 8.881], [9.274, 10.351],
  [7.608, 11.462], [5.899, 12.48], [3.963, 12.992], [2.001, 13.329],
  [0.0, 5.35], [2.03, 4.9], [3.783, 3.783], [4.9, 2.03], [5.35, 0.0],
  [4.9, -2.03], [3.783, -3.783], [2.03, -4.9], [0.0, -5.35], [-2.03, -4.9],
  [-3.783, -3.783], [-4.9, -2.03], [-5.35, 0.0], [-4.9, 2.03], [-3.783, 3.783], [-2.03, 4.9],
];

const BRIDGES = new Set([0, 12, 22, 33, 44, 48, 52, 56]);

export function isInner(index) {
  return index >= 44;
}

export function tilePose(index) {
  const n = PATH.length;
  const i = ((index % n) + n) % n;
  const p = PATH[i];
  const links = LINKS[i] || [];
  const next = links.find((nb) => (i < 44 ? nb === (i + 1) % 44 : nb === 44 + ((i - 44 + 1) % 16))) ?? links[0] ?? i;
  const prev = links.find((nb) => (i < 44 ? nb === (i + 43) % 44 : nb === 44 + ((i - 44 + 15) % 16))) ?? links[0] ?? i;
  const a = PATH[prev] || p;
  const b = PATH[next] || p;
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(p[0], p[1]) || 1;
  const outward = i < 44 ? 1 : 1;
  const nx = (p[0] / len) * outward;
  const nz = (p[1] / len) * outward;
  const large = !!TILES[i]?.large;
  const dist = large ? 3.55 : 2.48;
  return {
    x: p[0],
    z: p[1],
    c: p[0],
    r: p[1],
    yaw: Math.atan2(dx, dz),
    lotX: p[0] + nx * dist,
    lotZ: p[1] + nz * dist,
    bridge: BRIDGES.has(i),
    inner: i >= 44,
    side: 1,
    large,
  };
}

export function tileXY(index) {
  const pose = tilePose(index);
  return { c: pose.c, r: pose.r, x: pose.x * TILE, y: pose.z * TILE, ...pose };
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
