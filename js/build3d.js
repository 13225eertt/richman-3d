/** Guofeng canal-town architecture: carved stone, ivory roads, HD building sprites. */

import * as THREE from "three";
import { LARGE_BLD, SMALL_BLD, contactShadow, getTex, spriteFrom } from "./guofeng.js";

const geoms = new Map();

function canvasTex(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function roundedShape(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  const rad = Math.max(0.02, Math.min(r, w / 2 - 0.01, d / 2 - 0.01));
  s.moveTo(x + rad, y);
  s.lineTo(x + w - rad, y);
  s.absarc(x + w - rad, y + rad, rad, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + d - rad);
  s.absarc(x + w - rad, y + d - rad, rad, 0, Math.PI / 2, false);
  s.lineTo(x + rad, y + d);
  s.absarc(x + rad, y + d - rad, rad, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + rad);
  s.absarc(x + rad, y + rad, rad, Math.PI, Math.PI * 1.5, false);
  return s;
}

export function roundedGeom(w, d, height, radius) {
  const key = `${w}|${d}|${height}|${radius}`;
  if (geoms.has(key)) return geoms.get(key);
  const geo = new THREE.ExtrudeGeometry(roundedShape(w, d, radius), {
    depth: height,
    bevelEnabled: true,
    bevelThickness: Math.min(0.06, height * 0.22),
    bevelSize: Math.min(0.05, radius * 0.55),
    bevelSegments: 3,
    curveSegments: 6,
  });
  geo.rotateX(Math.PI / 2);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  geoms.set(key, geo);
  return geo;
}

const fallbackStone = canvasTex(128, 128, (g) => {
  g.fillStyle = "#e6d3b0";
  g.fillRect(0, 0, 128, 128);
  for (let y = 4; y < 128; y += 22) {
    for (let x = (y / 22) % 2 ? 0 : 16; x < 128; x += 32) {
      g.strokeStyle = "rgba(120,100,80,.35)";
      g.strokeRect(x + 1, y, 28, 18);
    }
  }
});
const slateTex = canvasTex(128, 128, (g) => {
  g.fillStyle = "#3d4650";
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 48; i++) {
    g.fillStyle = `rgba(255,255,255,${0.03 + (i % 5) * 0.012})`;
    g.fillRect((i * 17) % 128, (i * 29) % 128, 18, 10);
  }
});

function pbr(color, maps = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    map: maps.map || null,
    roughness: maps.roughness ?? 0.55,
    metalness: maps.metalness ?? 0.04,
    emissive: maps.emissive || 0x000000,
    emissiveIntensity: maps.emissiveIntensity ?? 0.2,
    transparent: !!maps.transparent,
    opacity: maps.opacity ?? 1,
  });
}

export const mats = {
  stone: pbr(0xffffff, { map: fallbackStone, roughness: 0.82 }),
  slate: pbr(0xffffff, { map: slateTex, roughness: 0.78 }),
  ivory: pbr(0xf7f0e2, { roughness: 0.48 }),
  wood: pbr(0x8a3a28, { roughness: 0.7 }),
  gold: pbr(0xe0b84a, { roughness: 0.32, metalness: 0.55 }),
  red: pbr(0xb4332a, { roughness: 0.5 }),
};

export function applyGuofengTextures() {
  const stone = getTex("tex-stone.jpg");
  const water = getTex("tex-water.jpg");
  if (stone) {
    stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
    stone.repeat.set(2.4, 2.4);
    mats.stone.map = stone;
    mats.stone.color.set(0xffffff);
    mats.stone.needsUpdate = true;
  }
  if (water) {
    water.wrapS = water.wrapT = THREE.RepeatWrapping;
    water.repeat.set(16, 16);
    waterMaterial.map = water;
    waterMaterial.color.set(0xffffff);
    waterMaterial.emissive.set(0x1a6a72);
    waterMaterial.emissiveIntensity = 0.08;
    waterMaterial.roughness = 0.12;
    waterMaterial.metalness = 0.18;
    waterMaterial.needsUpdate = true;
  }
}

function put(parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geometry, material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function makeRoadTile() {
  const group = new THREE.Group();
  const bed = put(group, roundedGeom(2.08, 2.08, 0.18, 0.3), mats.stone, 0, 0, 0);
  const top = put(group, roundedGeom(1.94, 1.94, 0.09, 0.28), mats.ivory, 0, 0.16, 0);
  bed.receiveShadow = true;
  return { group, body: top };
}

export function makeLotPad(large = false) {
  const s = large ? 4.2 : 2.16;
  const group = new THREE.Group();
  const curb = put(group, roundedGeom(s + 0.34, s + 0.34, 0.22, 0.26), mats.stone, 0, 0, 0);
  const pad = put(group, roundedGeom(s - 0.18, s - 0.18, 0.06, 0.16), mats.slate, 0, 0.08, 0);
  const rim = put(group, roundedGeom(s + 0.42, s + 0.42, 0.08, 0.24), mats.stone.clone(), 0, 0.18, 0);
  rim.material = mats.stone.clone();
  return { group, curb, pad, border: rim, size: s };
}

export function salePlaque(large = false) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#2c333c";
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = "#c4b49a";
  g.lineWidth = 14;
  g.strokeRect(18, 18, 476, 220);
  g.fillStyle = "#f4efe4";
  g.font = "800 92px serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("待售", 256, 108);
  g.font = "700 42px sans-serif";
  g.fillStyle = "#e8d7b0";
  g.fillText("ON SALE", 256, 178);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const w = large ? 2.35 : 1.22;
  const h = large ? 1.18 : 0.62;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: false }),
  );
  board.rotation.x = -Math.PI / 2;
  board.position.set(0, 0.2, 0);
  board.receiveShadow = true;
  return board;
}

function buildingFile(level, large, building) {
  if (large) return LARGE_BLD[building] || LARGE_BLD.hotel;
  return SMALL_BLD[Math.max(1, Math.min(4, level))] || SMALL_BLD[1];
}

export function buildProperty(parent, level, accent, owned, large, building) {
  if (!owned || level <= 0 || (large && !building)) {
    parent.add(salePlaque(!!large));
    return;
  }
  const file = buildingFile(level, large, building);
  const height = large ? 3.55 : level >= 3 ? 2.55 : 2.15;
  const sprite = spriteFrom(file, height, { centerY: 0.02 });
  if (sprite) {
    sprite.position.y = 0.18;
    parent.add(contactShadow(large ? 1.35 : 0.78));
    parent.add(sprite);
    parent.userData.buildingSprite = sprite;
  } else {
    parent.add(salePlaque(!!large));
  }
  void accent;
}

export function buildLandmark() {
  return new THREE.Group();
}

export function makeLotusPond() {
  const g = new THREE.Group();
  const sprite = spriteFrom("prop-lotus-pond.png", 6.4, { centerY: 0.12 });
  if (sprite) {
    sprite.position.y = 0.05;
    g.add(contactShadow(2.6));
    g.add(sprite);
    g.userData.sprite = sprite;
  } else {
    put(g, new THREE.CylinderGeometry(3.15, 3.35, 0.22, 28), mats.stone, 0, 0.08, 0);
  }
  return g;
}

export function makeWillow(scale = 1) {
  const g = new THREE.Group();
  const sprite = spriteFrom("prop-willow.png", 3.4 * scale, { centerY: 0.02 });
  if (sprite) {
    g.add(contactShadow(0.55 * scale));
    g.add(sprite);
    g.userData.sprite = sprite;
  } else {
    put(g, new THREE.CylinderGeometry(0.08 * scale, 0.12 * scale, 1.3 * scale, 8), mats.wood, 0, 0.65 * scale, 0);
  }
  return g;
}

export function makeLantern() {
  const g = new THREE.Group();
  put(g, new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6), mats.wood, 0, 0.78, 0);
  const lamp = put(g, new THREE.SphereGeometry(0.13, 10, 8), pbr(0xff4a3a, { emissive: 0xff3a22, emissiveIntensity: 0.95, roughness: 0.35 }), 0, 0.5, 0);
  lamp.scale.set(1, 1.28, 1);
  put(g, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), mats.gold, 0, 0.68, 0);
  return g;
}

export function makeArchBridge() {
  const g = new THREE.Group();
  put(g, roundedGeom(2.5, 1.15, 0.18, 0.12), mats.stone, 0, 0.18, 0);
  const arch = put(g, new THREE.TorusGeometry(0.72, 0.11, 8, 16, Math.PI), mats.stone, 0, 0.18, 0);
  arch.rotation.y = Math.PI / 2;
  arch.rotation.z = Math.PI;
  put(g, roundedGeom(2.6, 0.1, 0.3, 0.04), mats.stone, 0, 0.44, 0.5);
  put(g, roundedGeom(2.6, 0.1, 0.3, 0.04), mats.stone, 0, 0.44, -0.5);
  return g;
}

export const brickMaterial = mats.stone;
export const waterMaterial = pbr(0x3ec8c0, {
  map: canvasTex(128, 64, (g) => {
    const grd = g.createLinearGradient(0, 0, 128, 0);
    grd.addColorStop(0, "#1fb8b4");
    grd.addColorStop(0.5, "#7eefe4");
    grd.addColorStop(1, "#1fb8b4");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 64);
  }),
  roughness: 0.1,
  metalness: 0.2,
  emissive: 0x146a72,
  emissiveIntensity: 0.12,
});
