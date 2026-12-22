/** Sculpted Guofeng miniature architecture for the canal town. */

import * as THREE from "three";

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

function gableGeom(width, depth, rise) {
  const key = `gable|${width}|${depth}|${rise}`;
  if (geoms.has(key)) return geoms.get(key);
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, rise);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  geo.translate(0, 0, -depth / 2);
  geoms.set(key, geo);
  return geo;
}

const plaster = canvasTex(128, 256, (g) => {
  g.fillStyle = "#f6ead6";
  g.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 4) {
    g.fillStyle = y % 8 === 0 ? "rgba(120,80,40,.08)" : "rgba(255,255,255,.04)";
    g.fillRect(0, y, 128, 2);
  }
});
const roofTex = canvasTex(128, 64, (g) => {
  g.fillStyle = "#b4332a";
  g.fillRect(0, 0, 128, 64);
  for (let y = 0; y < 64; y += 8) {
    g.fillStyle = y % 16 === 0 ? "#8d241c" : "#d24a38";
    g.fillRect(0, y, 128, 4);
  }
});
const goldRoof = canvasTex(128, 64, (g) => {
  g.fillStyle = "#e0b84a";
  g.fillRect(0, 0, 128, 64);
  for (let y = 0; y < 64; y += 8) {
    g.fillStyle = y % 16 === 0 ? "#c4922a" : "#f0d48a";
    g.fillRect(0, y, 128, 4);
  }
});
const stoneTex = canvasTex(128, 128, (g) => {
  g.fillStyle = "#efe6d6";
  g.fillRect(0, 0, 128, 128);
  for (let y = 4; y < 128; y += 22) {
    for (let x = (y / 22) % 2 ? 0 : 16; x < 128; x += 32) {
      g.strokeStyle = "rgba(120,100,80,.35)";
      g.strokeRect(x + 1, y, 28, 18);
      g.fillStyle = "rgba(255,255,255,.22)";
      g.fillRect(x + 2, y + 1, 26, 4);
    }
  }
});
const slateTex = canvasTex(128, 128, (g) => {
  g.fillStyle = "#4a5560";
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(255,255,255,${0.03 + (i % 5) * 0.01})`;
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
    emissiveIntensity: maps.emissiveIntensity ?? 0.35,
    transparent: !!maps.transparent,
    opacity: maps.opacity ?? 1,
  });
}

const mats = {
  plaster: pbr(0xffffff, { map: plaster, roughness: 0.72 }),
  roof: pbr(0xffffff, { map: roofTex, roughness: 0.62 }),
  goldRoof: pbr(0xffffff, { map: goldRoof, roughness: 0.38, metalness: 0.28 }),
  stone: pbr(0xffffff, { map: stoneTex, roughness: 0.8 }),
  slate: pbr(0xffffff, { map: slateTex, roughness: 0.7 }),
  wood: pbr(0x8a3a28, { roughness: 0.7 }),
  gold: pbr(0xe0b84a, { roughness: 0.32, metalness: 0.55 }),
  red: pbr(0xb4332a, { roughness: 0.5 }),
  ivory: pbr(0xf4ecdc, { roughness: 0.62 }),
};

function put(parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geometry, material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function column(parent, x, z, h, r = 0.06) {
  put(parent, new THREE.CylinderGeometry(r, r * 1.08, h, 10), mats.red, x, h / 2, z);
}

function roofTier(parent, y, w, gold = false) {
  put(parent, gableGeom(w, w * 0.92, 0.28), gold ? mats.goldRoof : mats.roof, 0, y, 0);
  put(parent, roundedGeom(w * 0.92, 0.12, 0.05, 0.03), mats.gold, 0, y + 0.02, w * 0.42);
}

export function makeRoadTile() {
  const group = new THREE.Group();
  const bed = put(group, roundedGeom(2.06, 2.06, 0.16, 0.28), mats.stone, 0, 0, 0);
  const top = put(group, roundedGeom(1.92, 1.92, 0.08, 0.26), mats.ivory, 0, 0.14, 0);
  bed.receiveShadow = true;
  return { group, body: top };
}

export function makeLotPad(large = false) {
  const s = large ? 4.15 : 2.12;
  const group = new THREE.Group();
  const curb = put(group, roundedGeom(s + 0.22, s + 0.22, 0.16, 0.22), mats.stone, 0, 0, 0);
  const pad = put(group, roundedGeom(s, s, 0.08, 0.16), mats.slate, 0, 0.1, 0);
  const border = put(group, roundedGeom(s + 0.28, s + 0.28, 0.06, 0.2), mats.stone, 0, 0.16, 0);
  return { group, curb, pad, border, size: s };
}

export function salePlaque() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#f4efe4";
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = "#8a6a48";
  g.lineWidth = 10;
  g.strokeRect(8, 8, 240, 112);
  g.fillStyle = "#5a4636";
  g.font = "800 42px serif";
  g.textAlign = "center";
  g.fillText("待售", 128, 58);
  g.font = "700 22px sans-serif";
  g.fillText("ON SALE", 128, 96);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(roundedGeom(0.95, 0.08, 0.48, 0.04), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
  board.position.set(0, 0.55, 0);
  board.scale.setScalar(1.35);
  return board;
}

function shopHouse(parent, level) {
  put(parent, roundedGeom(1.15, 1.05, 0.62, 0.08), mats.plaster, 0, 0.12, 0);
  column(parent, -0.42, 0.5, 0.62, 0.045);
  column(parent, 0.42, 0.5, 0.62, 0.045);
  roofTier(parent, 0.74, 1.45);
  if (level >= 2) {
    put(parent, roundedGeom(1.05, 0.95, 0.5, 0.07), mats.plaster, 0, 0.78, 0);
    roofTier(parent, 1.28, 1.35);
  }
}

function pagoda(parent, goldTop) {
  put(parent, roundedGeom(1.05, 1.05, 0.28, 0.08), mats.stone, 0, 0.1, 0);
  for (let i = 0; i < 3; i++) {
    const w = 1.15 - i * 0.16;
    put(parent, roundedGeom(w * 0.72, w * 0.72, 0.38, 0.06), mats.red, 0, 0.38 + i * 0.42, 0);
    roofTier(parent, 0.74 + i * 0.42, w + 0.28, goldTop && i === 2);
  }
  put(parent, new THREE.ConeGeometry(0.08, 0.28, 8), mats.gold, 0, 2.05, 0);
}

function treasureHall(parent) {
  put(parent, roundedGeom(1.35, 1.2, 0.7, 0.08), mats.plaster, 0, 0.12, 0);
  column(parent, -0.5, 0.58, 0.7, 0.05);
  column(parent, 0.5, 0.58, 0.7, 0.05);
  roofTier(parent, 0.84, 1.7, true);
  put(parent, roundedGeom(0.95, 0.85, 0.42, 0.06), mats.red, 0, 0.9, 0);
  roofTier(parent, 1.34, 1.35, true);
  put(parent, new THREE.SphereGeometry(0.12, 10, 8), mats.gold, 0, 1.72, 0);
}

export function buildProperty(parent, level, accent, owned, large, building) {
  if (large) {
    if (!owned || !building || level <= 0) {
      parent.add(salePlaque());
      return;
    }
    if (building === "lab") {
      put(parent, roundedGeom(1.8, 1.5, 0.7 + level * 0.18, 0.08), mats.plaster, 0, 0.12, 0);
      roofTier(parent, 0.86 + level * 0.18, 2.2);
      put(parent, new THREE.CylinderGeometry(0.18, 0.22, 0.5 + level * 0.12, 10), mats.gold, 0.55, 1.2, -0.2);
    } else if (building === "oil") {
      put(parent, roundedGeom(1.7, 1.4, 0.55, 0.08), mats.stone, 0, 0.12, 0);
      for (const x of [-0.45, 0.15, 0.6]) put(parent, new THREE.CylinderGeometry(0.22, 0.24, 0.7 + level * 0.16, 12), mats.red, x, 0.7, 0.1);
      roofTier(parent, 1.15, 2.0);
    } else if (building === "hotel") {
      put(parent, roundedGeom(1.9, 1.55, 0.7 + level * 0.22, 0.08), mats.plaster, 0, 0.12, 0);
      roofTier(parent, 0.86 + level * 0.22, 2.3, level >= 3);
      column(parent, -0.7, 0.75, 0.8, 0.05);
      column(parent, 0.7, 0.75, 0.8, 0.05);
    } else {
      put(parent, new THREE.CylinderGeometry(1.15, 1.25, 0.12, 20), mats.stone, 0, 0.16, 0);
      put(parent, new THREE.CylinderGeometry(0.95, 0.95, 0.06, 20), pbr(0x3aa0a8, { roughness: 0.2 }), 0, 0.24, 0);
      for (let i = 0; i < 5 + level; i++) {
        const a = (i / (5 + level)) * Math.PI * 2;
        put(parent, new THREE.SphereGeometry(0.12, 8, 6), pbr(0xff8ab0, { roughness: 0.45 }), Math.cos(a) * 0.55, 0.32, Math.sin(a) * 0.55);
      }
    }
    return;
  }
  if (!owned || level <= 0) {
    parent.add(salePlaque());
    return;
  }
  if (level === 1) shopHouse(parent, 1);
  else if (level === 2) shopHouse(parent, 2);
  else if (level === 3) pagoda(parent, false);
  else treasureHall(parent);
  void accent;
}

export function buildLandmark(kind) {
  const g = new THREE.Group();
  if (kind === "bank") {
    put(g, roundedGeom(1.45, 1.15, 0.8, 0.08), mats.plaster, 0, 0.1, 0);
    roofTier(g, 0.92, 1.7, true);
    put(g, new THREE.SphereGeometry(0.18, 10, 8), mats.gold, 0, 1.28, 0);
  } else if (kind === "hospital") {
    put(g, roundedGeom(1.35, 1.1, 0.85, 0.08), mats.plaster, 0, 0.1, 0);
    roofTier(g, 0.98, 1.6);
    put(g, new THREE.BoxGeometry(0.12, 0.42, 0.04), mats.red, 0, 0.7, 0.58);
    put(g, new THREE.BoxGeometry(0.42, 0.12, 0.04), mats.red, 0, 0.7, 0.58);
  } else if (kind === "jail") {
    put(g, roundedGeom(1.35, 1.15, 0.9, 0.06), mats.stone, 0, 0.1, 0);
    roofTier(g, 1.02, 1.6);
    for (let i = -2; i <= 2; i++) put(g, new THREE.CylinderGeometry(0.025, 0.025, 0.7, 6), pbr(0x333840, { metalness: 0.6, roughness: 0.35 }), i * 0.16, 0.5, 0.6);
  } else if (kind === "shop") {
    put(g, roundedGeom(1.3, 1.05, 0.75, 0.08), mats.plaster, 0, 0.1, 0);
    roofTier(g, 0.88, 1.55);
    put(g, roundedGeom(1.4, 0.28, 0.08, 0.04), mats.red, 0, 0.7, 0.5);
  } else if (kind === "start") {
    column(g, -0.55, 0, 1.2, 0.08);
    column(g, 0.55, 0, 1.2, 0.08);
    put(g, roundedGeom(1.4, 0.22, 0.18, 0.05), mats.red, 0, 1.2, 0);
  } else if (kind === "park") {
    put(g, new THREE.CylinderGeometry(0.08, 0.1, 0.5, 6), mats.wood, -0.25, 0.3, 0);
    put(g, new THREE.SphereGeometry(0.38, 8, 6), pbr(0x3d9a4c, { roughness: 0.85 }), -0.25, 0.7, 0);
  } else {
    put(g, roundedGeom(1.15, 1.05, 0.7, 0.08), mats.plaster, 0, 0.1, 0);
    roofTier(g, 0.82, 1.4);
  }
  return g;
}

export function makeLotusPond() {
  const g = new THREE.Group();
  put(g, new THREE.CylinderGeometry(3.15, 3.35, 0.22, 28), mats.stone, 0, 0.08, 0);
  put(g, new THREE.CylinderGeometry(2.85, 2.85, 0.08, 28), pbr(0x3cb8b0, { roughness: 0.12, metalness: 0.18, emissive: 0x146a72, emissiveIntensity: 0.18 }), 0, 0.18, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = 0.7 + (i % 3) * 0.55;
    put(g, new THREE.CylinderGeometry(0.28, 0.3, 0.03, 10), pbr(0x3d9a4c, { roughness: 0.7 }), Math.cos(a) * r, 0.24, Math.sin(a) * r);
    if (i % 2 === 0) put(g, new THREE.SphereGeometry(0.12, 8, 6), pbr(0xff8ab8, { roughness: 0.4 }), Math.cos(a) * r, 0.34, Math.sin(a) * r);
  }
  return g;
}

export function makeWillow(scale = 1) {
  const g = new THREE.Group();
  put(g, new THREE.CylinderGeometry(0.08 * scale, 0.12 * scale, 1.3 * scale, 8), mats.wood, 0, 0.65 * scale, 0);
  put(g, new THREE.SphereGeometry(0.55 * scale, 10, 8), pbr(0x6fbf62, { roughness: 0.85 }), 0, 1.45 * scale, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const strand = put(g, new THREE.CylinderGeometry(0.015, 0.01, 0.9 * scale, 5), pbr(0x7dcc6a, { roughness: 0.8 }), Math.cos(a) * 0.35 * scale, 1.05 * scale, Math.sin(a) * 0.35 * scale);
    strand.rotation.z = Math.cos(a) * 0.25;
  }
  return g;
}

export function makeLantern() {
  const g = new THREE.Group();
  put(g, new THREE.CylinderGeometry(0.015, 0.015, 0.35, 6), mats.wood, 0, 0.7, 0);
  const lamp = put(g, new THREE.SphereGeometry(0.12, 10, 8), pbr(0xff4a3a, { emissive: 0xff3a22, emissiveIntensity: 0.85, roughness: 0.4 }), 0, 0.48, 0);
  lamp.scale.set(1, 1.25, 1);
  return g;
}

export function makeArchBridge() {
  const g = new THREE.Group();
  put(g, roundedGeom(2.4, 1.1, 0.16, 0.12), mats.stone, 0, 0.18, 0);
  const arch = put(g, new THREE.TorusGeometry(0.7, 0.1, 8, 16, Math.PI), mats.stone, 0, 0.18, 0);
  arch.rotation.y = Math.PI / 2;
  arch.rotation.z = Math.PI;
  put(g, roundedGeom(2.5, 0.08, 0.28, 0.04), mats.stone, 0, 0.42, 0.48);
  put(g, roundedGeom(2.5, 0.08, 0.28, 0.04), mats.stone, 0, 0.42, -0.48);
  return g;
}

export const brickMaterial = mats.stone;
export const waterMaterial = pbr(0xffffff, {
  map: canvasTex(128, 64, (g) => {
    const grd = g.createLinearGradient(0, 0, 128, 0);
    grd.addColorStop(0, "#2aa8a4");
    grd.addColorStop(0.5, "#7ee0d4");
    grd.addColorStop(1, "#2aa8a4");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 64);
    g.strokeStyle = "rgba(255,255,255,.4)";
    g.beginPath();
    for (let y = 8; y < 64; y += 14) {
      g.moveTo(0, y);
      g.bezierCurveTo(32, y - 6, 64, y + 6, 128, y);
    }
    g.stroke();
  }),
  roughness: 0.08,
  metalness: 0.22,
  emissive: 0x146a72,
  emissiveIntensity: 0.16,
});
