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
    bevelThickness: Math.min(0.07, height * 0.22),
    bevelSize: Math.min(0.06, radius * 0.55),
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
  g.fillStyle = "#3f464b";
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 56; i++) {
    g.fillStyle = `rgba(255,255,255,${0.035 + (i % 5) * 0.012})`;
    g.fillRect((i * 17) % 128, (i * 29) % 128, 18, 10);
  }
});
const mossTex = canvasTex(128, 128, (g) => {
  g.fillStyle = "#4d6a45";
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = i % 2 ? "rgba(90,130,70,.35)" : "rgba(40,70,38,.28)";
    g.fillRect((i * 19) % 128, (i * 31) % 128, 16, 12);
  }
});

function pbr(color, maps = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    map: maps.map || null,
    roughness: maps.roughness ?? 0.55,
    metalness: maps.metalness ?? 0.04,
    emissive: maps.emissive || 0x000000,
    emissiveIntensity: maps.emissiveIntensity ?? 0.16,
    transparent: !!maps.transparent,
    opacity: maps.opacity ?? 1,
  });
}

export const mats = {
  stone: pbr(0xfff6ea, { map: fallbackStone, roughness: 0.68 }),
  slate: pbr(0xffffff, { map: slateTex, roughness: 0.8 }),
  moss: pbr(0xffffff, { map: mossTex, roughness: 0.86 }),
  ivory: new THREE.MeshBasicMaterial({ color: 0xfffaf0 }),
  wood: pbr(0x8a3a28, { roughness: 0.7 }),
  gold: pbr(0xe0b84a, { roughness: 0.28, metalness: 0.55 }),
  red: pbr(0xb4332a, { roughness: 0.5 }),
  wet: pbr(0x8aa090, { roughness: 0.35, metalness: 0.08 }),
};

export function applyGuofengTextures() {
  const stone = getTex("tex-stone.jpg");
  const water = getTex("tex-water.jpg");
  if (stone) {
    stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
    stone.repeat.set(2.2, 2.2);
    mats.stone.map = stone;
    mats.stone.color.set(0xffffff);
    mats.stone.emissive.set(0x3a2c18);
    mats.stone.emissiveIntensity = 0.12;
    mats.stone.needsUpdate = true;
  }
  if (water) {
    water.wrapS = water.wrapT = THREE.RepeatWrapping;
    water.repeat.set(14, 14);
    waterMaterial.map = water;
    waterMaterial.color.set(0xf2fffc);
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
  const wet = put(group, roundedGeom(2.36, 2.36, 0.12, 0.34), mats.wet, 0, -0.68, 0);
  const bed = put(group, roundedGeom(2.24, 2.24, 0.82, 0.3), mats.stone, 0, -0.58, 0);
  const top = put(group, roundedGeom(1.88, 1.88, 0.14, 0.26), mats.ivory, 0, 0.22, 0);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(1.72, 1.72),
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }),
  );
  face.rotation.x = -Math.PI / 2;
  face.position.y = 0.5;
  group.add(face);
  wet.receiveShadow = true;
  bed.receiveShadow = true;
  return { group, body: face, top, bed };
}

export function makeLotPad(large = false) {
  const s = large ? 4.2 : 2.16;
  const group = new THREE.Group();
  put(group, roundedGeom(s + 0.72, s + 0.72, 0.12, 0.28), mats.wet, 0, -0.62, 0);
  const plinth = put(group, roundedGeom(s + 0.58, s + 0.58, 0.78, 0.28), mats.stone, 0, -0.52, 0);
  const curb = put(group, roundedGeom(s + 0.42, s + 0.42, 0.14, 0.24), mats.stone, 0, 0.16, 0);
  const pad = put(group, roundedGeom(s + 0.12, s + 0.12, 0.08, 0.16), mats.slate, 0, 0.30, 0);
  const rim = put(group, roundedGeom(s + 0.28, s + 0.28, 0.05, 0.18), mats.gold, 0, 0.36, 0);
  rim.visible = false;
  return { group, curb, pad, border: rim, plinth, rim, size: s };
}

export function salePlaque(large = false) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#5a3b26";
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = "#e0b84a";
  g.lineWidth = 10;
  g.strokeRect(16, 16, 480, 224);
  g.strokeStyle = "#8a6230";
  g.lineWidth = 4;
  g.strokeRect(28, 28, 456, 200);
  g.fillStyle = "#fff8ec";
  g.font = "800 92px serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("待售", 256, 108);
  g.font = "700 42px sans-serif";
  g.fillStyle = "#f0d48a";
  g.fillText("ON SALE", 256, 178);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const w = large ? 2.2 : 1.18;
  const h = large ? 1.1 : 0.6;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex }),
  );
  board.rotation.x = -Math.PI / 2;
  board.position.set(0, 0.36, 0);
  board.receiveShadow = true;
  return board;
}

function buildingFile(level, large, building) {
  if (large) return LARGE_BLD[building] || LARGE_BLD.hotel;
  return SMALL_BLD[Math.max(1, Math.min(4, level))] || SMALL_BLD[1];
}

export function buildProperty(parent, level, accent, owned, large, building) {
  if (!owned) {
    parent.add(salePlaque(!!large));
    return;
  }
  if (level <= 0 || (large && !building)) {
    return;
  }
  const file = buildingFile(level, large, building);
  const height = (large ? 3.55 : level >= 3 ? 2.55 : 2.15) * 1.7;
  const sprite = spriteFrom(file, height, { centerY: 0.02 });
  if (sprite) {
    sprite.position.y = 0.36;
    parent.add(contactShadow(large ? 1.7 : 1.05));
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
  put(g, new THREE.CylinderGeometry(3.55, 3.75, 0.42, 32), mats.stone, 0, 0.08, 0);
  put(g, new THREE.CylinderGeometry(3.15, 3.15, 0.1, 32), mats.wet, 0, 0.28, 0);
  const sprite = spriteFrom("prop-lotus-pond.png", 6.6, { centerY: 0.12 });
  if (sprite) {
    sprite.position.y = 0.22;
    g.add(sprite);
    g.userData.sprite = sprite;
  }
  const lampL = makeLantern();
  const lampR = makeLantern();
  lampL.position.set(-2.7, 0.2, 1.6);
  lampR.position.set(2.7, 0.2, 1.6);
  g.add(lampL, lampR);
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
  const lamp = put(g, new THREE.SphereGeometry(0.13, 10, 8), pbr(0xff4a3a, { emissive: 0xff3a22, emissiveIntensity: 1.05, roughness: 0.32 }), 0, 0.5, 0);
  lamp.scale.set(1, 1.28, 1);
  put(g, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), mats.gold, 0, 0.68, 0);
  return g;
}

export function makeArchBridge() {
  const g = new THREE.Group();
  put(g, roundedGeom(2.8, 1.35, 0.28, 0.12), mats.stone, 0, 0.22, 0);
  const arch = put(g, new THREE.TorusGeometry(0.82, 0.14, 10, 18, Math.PI), mats.stone, 0, 0.18, 0);
  arch.rotation.y = Math.PI / 2;
  arch.rotation.z = Math.PI;
  put(g, roundedGeom(2.9, 0.12, 0.36, 0.04), mats.stone, 0, 0.52, 0.58);
  put(g, roundedGeom(2.9, 0.12, 0.36, 0.04), mats.stone, 0, 0.52, -0.58);
  const lampL = makeLantern();
  const lampR = makeLantern();
  lampL.position.set(-1.15, 0.42, 0.58);
  lampR.position.set(1.15, 0.42, 0.58);
  g.add(lampL, lampR);
  return g;
}

export function makePavilionSilhouette() {
  const g = new THREE.Group();
  put(g, roundedGeom(1.6, 1.3, 0.7, 0.08), mats.stone, 0, 0.1, 0);
  put(g, new THREE.ConeGeometry(1.15, 0.55, 4), mats.red, 0, 1.05, 0);
  g.children[g.children.length - 1].rotation.y = Math.PI / 4;
  return g;
}

export const brickMaterial = mats.stone;
export const waterMaterial = new THREE.MeshStandardMaterial({
  color: 0xf2fffc,
  map: canvasTex(128, 64, (g) => {
    const grd = g.createLinearGradient(0, 0, 128, 0);
    grd.addColorStop(0, "#2ad4cc");
    grd.addColorStop(0.5, "#9af8ee");
    grd.addColorStop(1, "#2ad4cc");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 64);
  }),
  roughness: 0.08,
  metalness: 0.28,
  emissive: 0x2ec8c0,
  emissiveIntensity: 0.28,
});
