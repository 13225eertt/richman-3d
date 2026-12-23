/** Shared helpers. No DOM. */

import { LINKS, TILES } from "./data.js";

export const TILE = 74;
export const GRID = 13;
export const BOARD_PX = TILE * GRID;

export function mod(n, len) {
  return ((n % len) + len) % len;
}

export const CELL_PITCH = 2;
export const TILE_TOP_Y = 0.57;
export const LOT_PAD_Y = 0.3;
export const LOT_FLOOR_Y = 0.34;
export const OUTER_HALF = 16;
export const INNER_HALF = 8;
export const OUTER_LEN = 64;
export const INNER_LEN = 32;
export const INNER_START = 64;
export const SMALL_LOT_SIZE = 1.88;
export const LARGE_LOT_SIZE = 3.76;
export const SMALL_LOT_DIST = 1.92;
export const LARGE_LOT_DIST = 2.86;
export const CORNER_LARGE_LOT_DIST = 4.05;
export const CORNER_SMALL_LOT_DIST = 2.62;
export const ROAD_TILE_SIZE = 1.46;
export const BRIDGE_WIDTH = 1.42;
export const LOT_CLEAR_GAP = 0.08;

function pointOnSquare(s, half) {
  const peri = half * 8;
  let d = ((s % peri) + peri) % peri;
  if (d < half) return [-d, half];
  d -= half;
  if (d < half * 2) return [-half, half - d];
  d -= half * 2;
  if (d < half * 2) return [-half + d, -half];
  d -= half * 2;
  if (d < half * 2) return [half, -half + d];
  d -= half * 2;
  return [half - d, half];
}

function squareLoop(count, half) {
  const step = (half * 8) / count;
  const pts = [];
  for (let i = 0; i < count; i++) pts.push(pointOnSquare(i * step, half));
  return pts;
}

/** Outer square loop (0-63) then inner square island (64-95). [x, z] */
export const PATH = [...squareLoop(OUTER_LEN, OUTER_HALF), ...squareLoop(INNER_LEN, INNER_HALF)];

const BRIDGES = new Set([0, 16, 32, 48, 64, 72, 80, 88]);

export function isInner(index) {
  return index >= INNER_START;
}

export function isCornerTile(index) {
  const i = ((index % PATH.length) + PATH.length) % PATH.length;
  if (i < OUTER_LEN) return i % (OUTER_LEN / 4) === OUTER_LEN / 8;
  const inner = i - INNER_START;
  return inner % (INNER_LEN / 4) === INNER_LEN / 8;
}

export function tilePose(index) {
  const n = PATH.length;
  const i = ((index % n) + n) % n;
  const p = PATH[i];
  const links = LINKS[i] || [];
  const next = links.find((nb) => (i < OUTER_LEN ? nb === (i + 1) % OUTER_LEN : nb === INNER_START + ((i - INNER_START + 1) % INNER_LEN))) ?? links[0] ?? i;
  const prev = links.find((nb) => (i < OUTER_LEN ? nb === (i + OUTER_LEN - 1) % OUTER_LEN : nb === INNER_START + ((i - INNER_START + INNER_LEN - 1) % INNER_LEN))) ?? links[0] ?? i;
  const a = PATH[prev] || p;
  const b = PATH[next] || p;
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const tlen = Math.hypot(dx, dz) || 1;
  let nx = -dz / tlen;
  let nz = dx / tlen;
  const inner = i >= INNER_START;
  const away = nx * p[0] + nz * p[1];
  if (away < 0) {
    nx = -nx;
    nz = -nz;
  }
  const large = !!TILES[i]?.large;
  const corner = isCornerTile(i);
  const dist = large ? (corner ? CORNER_LARGE_LOT_DIST : LARGE_LOT_DIST) : (corner ? CORNER_SMALL_LOT_DIST : SMALL_LOT_DIST);
  const hasLot = TILES[i]?.kind === "property" && !BRIDGES.has(i);
  return {
    x: p[0],
    z: p[1],
    c: p[0],
    r: p[1],
    yaw: Math.atan2(dx, dz),
    lotX: hasLot ? p[0] + nx * dist : p[0],
    lotZ: hasLot ? p[1] + nz * dist : p[1],
    lotFloorY: LOT_FLOOR_Y,
    nx,
    nz,
    bridge: BRIDGES.has(i),
    inner,
    side: 1,
    large,
    hasLot,
  };
}

export function xzBox(cx, cz, sizeX, sizeZ = sizeX) {
  return {
    minX: cx - sizeX / 2,
    maxX: cx + sizeX / 2,
    minZ: cz - sizeZ / 2,
    maxZ: cz + sizeZ / 2,
  };
}

export function boxesOverlap(a, b, gap = 0) {
  return a.minX < b.maxX + gap && a.maxX + gap > b.minX && a.minZ < b.maxZ + gap && a.maxZ + gap > b.minZ;
}

export function lotFootprint(index) {
  const pose = tilePose(index);
  const tile = TILES[index];
  if (!pose.hasLot) return null;
  const size = tile?.large ? LARGE_LOT_SIZE : SMALL_LOT_SIZE;
  return { index, large: !!tile?.large, x: pose.lotX, z: pose.lotZ, size, box: xzBox(pose.lotX, pose.lotZ, size) };
}

export function roadFootprint(index) {
  const pose = tilePose(index);
  return { index, x: pose.x, z: pose.z, size: ROAD_TILE_SIZE, box: xzBox(pose.x, pose.z, ROAD_TILE_SIZE) };
}

const BRIDGE_LINKS = [[0, 64], [16, 72], [32, 80], [48, 88]];

export function bridgeFootprints() {
  return BRIDGE_LINKS.map(([ia, ib]) => {
    const a = tilePose(ia);
    const b = tilePose(ib);
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const minZ = Math.min(a.z, b.z);
    const maxZ = Math.max(a.z, b.z);
    const horizontal = Math.abs(a.z - b.z) < 0.01;
    return {
      a: ia,
      b: ib,
      box: horizontal
        ? { minX, maxX, minZ: a.z - BRIDGE_WIDTH / 2, maxZ: a.z + BRIDGE_WIDTH / 2 }
        : { minX: a.x - BRIDGE_WIDTH / 2, maxX: a.x + BRIDGE_WIDTH / 2, minZ, maxZ },
    };
  });
}

export function buildingAnchor(index) {
  const pose = tilePose(index);
  return { x: pose.lotX, y: LOT_FLOOR_Y, z: pose.lotZ, lotX: pose.lotX, lotZ: pose.lotZ, lotFloorY: LOT_FLOOR_Y };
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
