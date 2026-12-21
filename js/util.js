/** Shared helpers. No DOM. */

export const TILE = 74;
export const GRID = 13;
export const BOARD_PX = TILE * GRID;

export function mod(n, len) {
  return ((n % len) + len) % len;
}

/** Winding canal-city loop. [x, z, lotSide, bridge]. Not a square. */
export const PATH = [
  [-12, 10, 1, 0],
  [-9.24, 11.11, 1, 0],
  [-6.42, 10.34, -1, 0],
  [-3.6, 11, 1, 0],
  [-0.8, 10.39, -1, 0],
  [2.02, 10.77, 1, 0],
  [4.86, 10.54, -1, 0],
  [7.72, 10.66, 1, 0],
  [10.46, 10.22, 1, 0],
  [12.83, 8.5, 1, 0],
  [14.54, 6.15, 1, 0],
  [14.57, 3.35, 1, 0],
  [12.6, 1.26, -1, 1],
  [9.8, 0.73, -1, 1],
  [6.93, 0.92, -1, 1],
  [4.08, 0.56, 1, 1],
  [1.23, 0.79, -1, 1],
  [-1.61, 0.49, 1, 1],
  [-4.4, 0.5, -1, 1],
  [-6.88, -1.08, -1, 0],
  [-8.21, -3.57, -1, 0],
  [-7.62, -6.35, 1, 0],
  [-5.42, -8.16, 1, 0],
  [-2.6, -9.03, 1, 0],
  [0.29, -8.64, 1, 0],
  [2.99, -7.44, 1, 0],
  [5.44, -5.77, -1, 0],
  [7.64, -3.76, -1, 0],
  [9.96, -1.92, -1, 0],
  [12.47, -2.88, -1, 0],
  [14.59, -4.94, 1, 0],
  [14.77, -7.63, 1, 0],
  [12.88, -9.75, 1, 0],
  [10.37, -11.32, 1, 0],
  [7.62, -12.38, 1, 0],
  [4.69, -12.67, 1, 0],
  [1.77, -12.31, 1, 0],
  [-1.11, -12.98, 1, 0],
  [-4.04, -12.43, 1, 0],
  [-6.96, -12.95, 1, 0],
  [-9.71, -11.93, 1, 0],
  [-11.88, -9.92, 1, 0],
  [-13.35, -7.37, 1, 0],
  [-14.04, -4.51, 1, 0],
  [-14.3, -1.55, 1, 0],
  [-14.17, 1.4, 1, 0],
  [-13.63, 4.33, 1, 0],
  [-13.04, 7.24, 1, 0],
];

export function tilePose(index) {
  const n = PATH.length;
  const i = ((index % n) + n) % n;
  const p = PATH[i];
  const prev = PATH[(i - 1 + n) % n];
  const next = PATH[(i + 1) % n];
  const dx = next[0] - prev[0];
  const dz = next[1] - prev[1];
  const len = Math.hypot(dx, dz) || 1;
  const side = p[2] || 1;
  const nx = (-dz / len) * side;
  const nz = (dx / len) * side;
  return {
    x: p[0],
    z: p[1],
    c: p[0],
    r: p[1],
    yaw: Math.atan2(dx, dz),
    lotX: p[0] + nx * 2.75,
    lotZ: p[1] + nz * 2.75,
    bridge: p[3] === 1,
    side,
  };
}

/** Legacy helper. Coordinates are world units on the winding canal loop. */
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
