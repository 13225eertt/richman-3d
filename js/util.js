/** Shared helpers. No DOM. */

import { LANDMARKS, LINKS, MAIN_BOARD_LEN, TILES, exitBack, exitForward, isExitTile } from "./data.js";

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

const EXIT_STEP = CELL_PITCH / Math.SQRT2;
function exitLine(joinX, joinZ, sx, sz) {
  return [3, 2, 1].map((n) => [joinX + sx * EXIT_STEP * n, joinZ + sz * EXIT_STEP * n]);
}

/** Outer square loop (0-63), inner square island (64-95), then hospital/prison exit branches. [x, z] */
export const PATH = [
  ...squareLoop(OUTER_LEN, OUTER_HALF),
  ...squareLoop(INNER_LEN, INNER_HALF),
  ...exitLine(-OUTER_HALF, OUTER_HALF, -1, 1),
  ...exitLine(OUTER_HALF, -OUTER_HALF, 1, -1),
];

const BRIDGES = new Set([0, 16, 32, 48, 64, 72, 80, 88]);

export function isInner(index) {
  return index >= INNER_START && index < INNER_START + INNER_LEN;
}

export function isCornerTile(index) {
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= MAIN_BOARD_LEN) return false;
  if (i < OUTER_LEN) return i % (OUTER_LEN / 4) === OUTER_LEN / 8;
  const inner = i - INNER_START;
  return inner % (INNER_LEN / 4) === INNER_LEN / 8;
}

export function tilePose(index) {
  const n = PATH.length;
  const i = ((index % n) + n) % n;
  const p = PATH[i];
  const links = LINKS[i] || [];
  const next = isExitTile(i)
    ? (exitForward(i) ?? i)
    : (links.find((nb) => (i < OUTER_LEN ? nb === (i + 1) % OUTER_LEN : nb === INNER_START + ((i - INNER_START + 1) % INNER_LEN))) ?? links[0] ?? i);
  const prev = isExitTile(i)
    ? (exitBack(i) ?? i)
    : (links.find((nb) => (i < OUTER_LEN ? nb === (i + OUTER_LEN - 1) % OUTER_LEN : nb === INNER_START + ((i - INNER_START + INNER_LEN - 1) % INNER_LEN))) ?? links[0] ?? i);
  const a = PATH[prev] || p;
  const b = PATH[next] || p;
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const tlen = Math.hypot(dx, dz) || 1;
  let nx = -dz / tlen;
  let nz = dx / tlen;
  const inner = isInner(i);
  const away = nx * p[0] + nz * p[1];
  if (away < 0) {
    nx = -nx;
    nz = -nz;
  }
  const large = !!TILES[i]?.large;
  const corner = isCornerTile(i);
  const dist = large ? LARGE_LOT_DIST : (corner ? CORNER_SMALL_LOT_DIST : SMALL_LOT_DIST);
  const hasLot = TILES[i]?.kind === "property" && !BRIDGES.has(i) && !isCornerTile(i) && !isExitTile(i);
  let lotX = hasLot ? p[0] + nx * dist : p[0];
  let lotZ = hasLot ? p[1] + nz * dist : p[1];
  if (hasLot && large && TILES[i]?.lotPair) {
    const [ia, ib] = TILES[i].lotPair;
    const pa = PATH[ia];
    const pb = PATH[ib];
    const mx = (pa[0] + pb[0]) / 2;
    const mz = (pa[1] + pb[1]) / 2;
    let lnx = -(pb[1] - pa[1]);
    let lnz = pb[0] - pa[0];
    const llen = Math.hypot(lnx, lnz) || 1;
    lnx /= llen;
    lnz /= llen;
    if (lnx * mx + lnz * mz < 0) {
      lnx = -lnx;
      lnz = -lnz;
    }
    lotX = mx + lnx * dist;
    lotZ = mz + lnz * dist;
    nx = lnx;
    nz = lnz;
  }
  return {
    x: p[0],
    z: p[1],
    c: p[0],
    r: p[1],
    yaw: Math.atan2(dx, dz),
    lotX,
    lotZ,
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
  const tile = TILES[index];
  if (tile?.large && tile.lotId !== tile.index) return null;
  const pose = tilePose(index);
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

export const SCENERY_CLEAR_GAP = 0.32;
export const LANDMARK_FOOTPRINT = 4.4;

const SCENERY_RADIUS = {
  willow: 0.78,
  tree: 0.62,
  pavilion: 1.2,
  lantern: 0.32,
  boat: 0.95,
  pond: 3.45,
  waterwheel: 1.4,
};

/** Preferred decorative placements. Runtime relocates or skips anything that would touch roads, lots, or bridges. */
export const SCENERY_CANDIDATES = [
  { kind: "pond", id: "center-pond", x: 0.15, z: 0.1, scale: 0.72 },
  { kind: "pond", id: "bank-pond", x: -8.6, z: 8.4, scale: 0.42 },
  { kind: "willow", x: -17.2, z: 9.4, scale: 1.2 },
  { kind: "willow", x: -16.4, z: -5.2, scale: 1.08 },
  { kind: "willow", x: -9.2, z: -16.4, scale: 1.12 },
  { kind: "willow", x: 8.6, z: -16.6, scale: 1.05 },
  { kind: "willow", x: 17.1, z: -6.4, scale: 1.12 },
  { kind: "willow", x: 16.6, z: 8.8, scale: 1.08 },
  { kind: "willow", x: -10.4, z: 16.6, scale: 1 },
  { kind: "willow", x: 10.2, z: 16.4, scale: 1.05 },
  { kind: "willow", x: -6.8, z: 10.8, scale: 0.92 },
  { kind: "willow", x: 6.4, z: 11.2, scale: 0.9 },
  { kind: "pavilion", x: -18.5, z: 2, scale: 0.95 },
  { kind: "pavilion", x: 18.8, z: 1.2, scale: 1 },
  { kind: "pavilion", x: -3.5, z: -18.2, scale: 0.92 },
  { kind: "pavilion", x: 4.2, z: 18.4, scale: 0.94 },
  { kind: "pavilion", x: -2.4, z: 2.6, scale: 0.88 },
  { kind: "pavilion", x: 2.6, z: -2.4, scale: 0.82 },
  { kind: "tree", x: -3.2, z: -2.8, scale: 0.95 },
  { kind: "tree", x: 3.4, z: 2.6, scale: 0.9 },
  { kind: "tree", x: -2.8, z: 3.1, scale: 0.82 },
  { kind: "tree", x: 3.1, z: -3.2, scale: 0.86 },
  { kind: "tree", x: -15.4, z: 4.2, scale: 1 },
  { kind: "tree", x: 15.6, z: -3.8, scale: 1.02 },
  { kind: "tree", x: -8.2, z: 15.4, scale: 0.92 },
  { kind: "tree", x: 9.4, z: -15.2, scale: 0.94 },
  { kind: "boat", x: -19.4, z: -1.6, yaw: 0.4 },
  { kind: "boat", x: 19.6, z: 4.2, yaw: -0.6 },
  { kind: "boat", x: -6.2, z: -19.2, yaw: 1.2 },
  { kind: "boat", x: 7.4, z: 19.1, yaw: -1.1 },
  { kind: "boat", x: 12.8, z: 14.6, yaw: 0.3 },
  { kind: "lantern", x: -12, z: 10 },
  { kind: "lantern", x: -13, z: 0 },
  { kind: "lantern", x: -8, z: -12 },
  { kind: "lantern", x: 0, z: -15 },
  { kind: "lantern", x: 12, z: -8 },
  { kind: "lantern", x: 14, z: 2 },
  { kind: "lantern", x: 8, z: 12 },
  { kind: "lantern", x: -2, z: 15 },
  { kind: "lantern", x: 3.6, z: 3.6 },
  { kind: "lantern", x: -3.6, z: -3.6 },
  { kind: "lantern", x: 3.6, z: -3.6 },
  { kind: "lantern", x: -3.6, z: 3.6 },
  { kind: "waterwheel", x: -18.4, z: 17.6, yaw: 0.6 },
];

export function sceneryRadius(item) {
  const base = SCENERY_RADIUS[item?.kind] || 0.6;
  if (item?.kind === "lantern" || item?.kind === "boat" || item?.kind === "waterwheel") return base;
  return base * (item?.scale || 1);
}

export function sceneryFootprint(item) {
  const radius = sceneryRadius(item);
  return { ...item, radius, box: xzBox(item.x, item.z, radius * 2) };
}

export function boardOccupancyBoxes() {
  const boxes = [];
  for (const tile of TILES) {
    boxes.push(roadFootprint(tile.index).box);
    const lot = lotFootprint(tile.index);
    if (lot) boxes.push(lot.box);
  }
  for (const bridge of bridgeFootprints()) boxes.push(bridge.box);
  boxes.push(xzBox(LANDMARKS.hospital.x, LANDMARKS.hospital.z, LANDMARK_FOOTPRINT));
  boxes.push(xzBox(LANDMARKS.jail.x, LANDMARKS.jail.z, LANDMARK_FOOTPRINT));
  return boxes;
}

function sceneryFits(item, occupied, gap = SCENERY_CLEAR_GAP) {
  if (Math.abs(item.x) > 23.6 || Math.abs(item.z) > 23.6) return false;
  const box = sceneryFootprint(item).box;
  return occupied.every((other) => !boxesOverlap(box, other, gap));
}

function relocateScenery(item, occupied) {
  if (sceneryFits(item, occupied)) return { ...item };
  const step = 0.35;
  for (let ring = 1; ring <= 32; ring++) {
    const rad = ring * step;
    const n = Math.max(8, Math.round(rad * 12));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + ring * 0.19;
      const next = { ...item, x: item.x + Math.cos(a) * rad, z: item.z + Math.sin(a) * rad };
      if (sceneryFits(next, occupied)) return next;
    }
  }
  return null;
}

let sceneryCache = null;

export function placedScenery() {
  if (sceneryCache) return sceneryCache;
  const occupied = boardOccupancyBoxes();
  const out = [];
  for (const candidate of SCENERY_CANDIDATES) {
    const placed = relocateScenery(candidate, occupied);
    if (!placed) continue;
    out.push(placed);
    occupied.push(sceneryFootprint(placed).box);
  }
  sceneryCache = out;
  return out;
}
