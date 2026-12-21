/** Sculpted miniature architecture. Shared extrusions, not stacked cubes. */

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
    bevelThickness: Math.min(0.07, height * 0.22),
    bevelSize: Math.min(0.06, radius * 0.55),
    bevelSegments: 4,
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
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  geoms.set(key, geo);
  return geo;
}

function domeGeom() {
  if (geoms.has("dome")) return geoms.get("dome");
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 0.5;
    pts.push(new THREE.Vector2(Math.cos(a) * 0.5, Math.sin(a) * 0.42));
  }
  const geo = new THREE.LatheGeometry(pts, 20);
  geoms.set("dome", geo);
  return geo;
}

const plaster = canvasTex(128, 256, (g) => {
  g.fillStyle = "#f3e6d2";
  g.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 4) {
    g.fillStyle = y % 8 === 0 ? "rgba(120,80,40,.08)" : "rgba(255,255,255,.04)";
    g.fillRect(0, y, 128, 2);
  }
});
const plasterBump = canvasTex(64, 64, (g) => {
  g.fillStyle = "#808080";
  g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 80; i++) {
    g.fillStyle = `rgb(${90 + (i % 40)},${90 + (i % 40)},${90 + (i % 40)})`;
    g.fillRect((i * 17) % 64, (i * 29) % 64, 2, 2);
  }
});
const roofTex = canvasTex(128, 64, (g) => {
  g.fillStyle = "#b5523a";
  g.fillRect(0, 0, 128, 64);
  for (let y = 0; y < 64; y += 8) {
    g.fillStyle = y % 16 === 0 ? "#8d3b28" : "#c46248";
    g.fillRect(0, y, 128, 4);
  }
});
const stoneTex = canvasTex(128, 128, (g) => {
  g.fillStyle = "#d9d0c2";
  g.fillRect(0, 0, 128, 128);
  for (let y = 4; y < 128; y += 22) {
    for (let x = (y / 22) % 2 ? 0 : 16; x < 128; x += 32) {
      g.strokeStyle = "rgba(90,70,50,.45)";
      g.strokeRect(x + 1, y, 28, 18);
      g.fillStyle = "rgba(255,255,255,.18)";
      g.fillRect(x + 2, y + 1, 26, 4);
    }
  }
});
const brickTex = canvasTex(128, 64, (g) => {
  g.fillStyle = "#a24a38";
  g.fillRect(0, 0, 128, 64);
  for (let y = 0; y < 64; y += 10) {
    const off = y % 20 === 0 ? 0 : 16;
    for (let x = -16; x < 128; x += 32) {
      g.fillStyle = "#c4624e";
      g.fillRect(x + off, y, 28, 8);
      g.fillStyle = "#7d382c";
      g.fillRect(x + off, y + 8, 32, 2);
    }
  }
});
const glassTex = canvasTex(64, 128, (g) => {
  g.fillStyle = "#8eb8cc";
  g.fillRect(0, 0, 64, 128);
  for (let y = 6; y < 120; y += 16) {
    g.fillStyle = "rgba(255,236,180,.85)";
    g.fillRect(8, y, 18, 10);
    g.fillRect(36, y, 18, 10);
    g.fillStyle = "rgba(255,255,255,.35)";
    g.fillRect(8, y, 18, 3);
    g.fillRect(36, y, 18, 3);
  }
});

function pbr(color, maps = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    map: maps.map || null,
    bumpMap: maps.bump || plasterBump,
    bumpScale: 0.04,
    roughnessMap: maps.rough || null,
    roughness: maps.roughness ?? 0.55,
    metalness: maps.metalness ?? 0.04,
    emissive: maps.emissive || 0x000000,
    emissiveMap: maps.emissiveMap || null,
    emissiveIntensity: maps.emissiveIntensity ?? 0.35,
    transparent: !!maps.transparent,
    opacity: maps.opacity ?? 1,
  });
}

const mats = {
  plaster: pbr(0xffffff, { map: plaster, roughness: 0.72 }),
  roof: pbr(0xffffff, { map: roofTex, roughness: 0.62 }),
  stone: pbr(0xffffff, { map: stoneTex, roughness: 0.8 }),
  brick: pbr(0xffffff, { map: brickTex, roughness: 0.78 }),
  glass: pbr(0xffffff, { map: glassTex, emissiveMap: glassTex, emissive: 0xffe0b0, emissiveIntensity: 0.55, roughness: 0.18, metalness: 0.35 }),
  wood: pbr(0x8a5a32, { roughness: 0.7 }),
  gold: pbr(0xe0b84a, { roughness: 0.32, metalness: 0.55 }),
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
  put(parent, new THREE.CylinderGeometry(r, r * 1.08, h, 10), mats.stone, x, h / 2, z);
  put(parent, new THREE.CylinderGeometry(r * 1.5, r * 1.5, 0.04, 8), mats.stone, x, h, z);
}

export function makeRoadTile(color) {
  const group = new THREE.Group();
  const bed = put(group, roundedGeom(1.92, 1.92, 0.1, 0.16), mats.stone, 0, 0, 0);
  const gloss = pbr(color, { roughness: 0.22, metalness: 0.38 });
  const top = put(group, roundedGeom(1.58, 1.58, 0.2, 0.2), gloss, 0, 0.1, 0);
  bed.receiveShadow = true;
  return { group, body: top };
}

export function roadRim(color) {
  return pbr(color, { roughness: 0.28, metalness: 0.45 });
}

function saleSign(parent, ownedColor) {
  const post = put(parent, new THREE.CylinderGeometry(0.035, 0.04, 0.7, 8), mats.wood, 0, 0.45, 0.15);
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 96;
  const g = c.getContext("2d");
  g.fillStyle = ownedColor ? "#fff8ec" : "#f4d48a";
  g.fillRect(0, 0, 256, 96);
  g.fillStyle = ownedColor || "#9d2430";
  g.font = ownedColor ? "700 54px sans-serif" : "800 42px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(ownedColor ? "地" : "ON SALE", 128, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(roundedGeom(0.7, 0.06, 0.32, 0.04), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
  board.position.set(0, 0.86, 0.15);
  parent.add(board);
  void post;
}

export function buildProperty(parent, level, accent, owned) {
  const tint = new THREE.Color(accent);
  const accentMat = pbr(tint, { roughness: 0.4, metalness: 0.12, emissive: tint, emissiveIntensity: owned ? 0.18 : 0 });
  if (level <= 0) {
    put(parent, roundedGeom(1.7, 1.7, 0.08, 0.12), owned ? accentMat : mats.stone, 0, 0, 0);
    for (const [x, z] of [[-0.72, -0.72], [0.72, -0.72], [-0.72, 0.72], [0.72, 0.72]]) column(parent, x, z, 0.42, 0.045);
    put(parent, new THREE.CylinderGeometry(0.02, 0.02, 1.4, 6), mats.wood, 0, 0.5, -0.72);
    put(parent, new THREE.CylinderGeometry(0.02, 0.02, 1.4, 6), mats.wood, 0, 0.5, 0.72);
    saleSign(parent, owned ? accent : null);
    put(parent, new THREE.SphereGeometry(0.12, 8, 6), pbr(0x3d9a4c, { roughness: 0.8 }), -0.4, 0.16, 0.35);
    return;
  }
  const floors = level === 1 ? 1 : level === 2 ? 3 : 5;
  const h = 0.55 + floors * 0.42;
  put(parent, roundedGeom(1.25, 1.15, h, 0.08), mats.plaster, 0, 0, 0);
  put(parent, roundedGeom(1.32, 1.22, 0.08, 0.06), accentMat, 0, h, 0);
  if (level === 1) {
    const roof = put(parent, gableGeom(1.55, 1.35, 0.62), mats.roof, 0, h + 0.02, 0);
    roof.castShadow = true;
    put(parent, roundedGeom(0.86, 0.36, 0.06, 0.04), accentMat, 0, 0.62, 0.66);
    put(parent, new THREE.CylinderGeometry(0.05, 0.06, 0.28, 6), mats.brick, 0.42, h + 0.2, -0.2);
  } else if (level === 2) {
    for (const x of [-0.38, 0, 0.38]) column(parent, x, 0.62, 0.7, 0.05);
    put(parent, roundedGeom(1.2, 0.18, 0.06, 0.03), mats.stone, 0, 0.72, 0.66);
    put(parent, gableGeom(1.4, 1.3, 0.36), mats.roof, 0, h + 0.02, 0);
  } else {
    put(parent, roundedGeom(0.9, 0.85, 0.7, 0.06), mats.glass, 0, h, 0);
    const dome = put(parent, domeGeom(), mats.gold, 0, h + 0.75, 0);
    dome.scale.setScalar(0.7);
    for (const x of [-0.4, 0.4]) column(parent, x, 0.62, 0.9, 0.055);
    put(parent, roundedGeom(0.8, 0.2, 0.08, 0.03), accentMat, 0, 0.95, 0.62);
  }
  const glow = put(parent, new THREE.PlaneGeometry(0.9, h * 0.72), mats.glass, 0, h * 0.48, 0.6);
  glow.castShadow = false;
}

export function buildLandmark(kind) {
  const g = new THREE.Group();
  if (kind === "bank") {
    put(g, roundedGeom(1.5, 1.15, 0.85, 0.08), mats.plaster, 0, 0, 0);
    for (const x of [-0.48, -0.16, 0.16, 0.48]) column(g, x, 0.62, 0.8, 0.055);
    const dome = put(g, domeGeom(), mats.gold, 0, 0.9, 0);
    dome.scale.set(1.1, 1, 1.1);
  } else if (kind === "hospital") {
    put(g, roundedGeom(1.4, 1.15, 1.05, 0.1), pbr(0xf7fbff, { roughness: 0.45 }), 0, 0, 0);
    put(g, roundedGeom(0.7, 0.35, 0.5, 0.12), pbr(0xf7fbff, { roughness: 0.4 }), 0, 0.2, 0.7);
    put(g, new THREE.BoxGeometry(0.12, 0.42, 0.04), pbr(0xc43b4a, { roughness: 0.4, emissive: 0xc43b4a, emissiveIntensity: 0.4 }), 0, 0.85, 0.9);
    put(g, new THREE.BoxGeometry(0.42, 0.12, 0.04), pbr(0xc43b4a, { roughness: 0.4, emissive: 0xc43b4a, emissiveIntensity: 0.4 }), 0, 0.85, 0.9);
  } else if (kind === "jail") {
    put(g, roundedGeom(1.35, 1.15, 0.9, 0.06), mats.brick, 0, 0, 0);
    for (const x of [-0.55, 0.55]) column(g, x, 0.4, 1.15, 0.09);
    for (let i = -2; i <= 2; i++) put(g, new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), pbr(0x333840, { metalness: 0.6, roughness: 0.35 }), i * 0.16, 0.5, 0.6);
  } else if (kind === "shop") {
    put(g, roundedGeom(1.35, 1.05, 0.8, 0.08), mats.plaster, 0, 0, 0);
    put(g, roundedGeom(1.5, 0.42, 0.08, 0.04), pbr(0x7a4ea3, { roughness: 0.45, emissive: 0xff5ad0, emissiveIntensity: 0.35 }), 0, 0.82, 0.45);
    put(g, new THREE.PlaneGeometry(0.7, 0.36), mats.glass, 0, 0.45, 0.55);
  } else if (kind === "start") {
    column(g, -0.7, 0, 1.5, 0.1);
    column(g, 0.7, 0, 1.5, 0.1);
    put(g, roundedGeom(1.7, 0.28, 0.22, 0.06), pbr(0xc73842, { roughness: 0.4 }), 0, 1.45, 0);
  } else if (kind === "stock") {
    put(g, roundedGeom(1.3, 1.05, 1.15, 0.06), mats.plaster, 0, 0, 0);
    put(g, new THREE.PlaneGeometry(0.9, 0.4), pbr(0x145c38, { emissive: 0x39e08a, emissiveIntensity: 0.6, roughness: 0.3 }), 0, 0.8, 0.55);
  } else if (kind === "tax") {
    put(g, roundedGeom(1.35, 1.1, 1.0, 0.06), mats.stone, 0, 0, 0);
    for (const x of [-0.4, 0, 0.4]) column(g, x, 0.58, 0.85, 0.05);
  } else if (kind === "park") {
    put(g, new THREE.ConeGeometry(0.38, 0.7, 8), pbr(0x2f8a42, { roughness: 0.85 }), -0.25, 0.7, 0);
    put(g, new THREE.CylinderGeometry(0.06, 0.07, 0.4, 6), mats.wood, -0.25, 0.25, 0);
  } else {
    put(g, roundedGeom(1.15, 1.05, 0.7, 0.08), mats.plaster, 0, 0, 0);
  }
  return g;
}

export function makeSculptedFountain() {
  const g = new THREE.Group();
  put(g, new THREE.CylinderGeometry(1.15, 1.25, 0.18, 20), mats.stone, 0, 0.12, 0);
  put(g, new THREE.CylinderGeometry(0.85, 0.9, 0.1, 20), pbr(0x7ed4e4, { roughness: 0.12, metalness: 0.2, emissive: 0x146a72, emissiveIntensity: 0.2 }), 0, 0.22, 0);
  put(g, new THREE.CylinderGeometry(0.45, 0.5, 0.16, 16), mats.stone, 0, 0.36, 0);
  put(g, new THREE.CylinderGeometry(0.1, 0.12, 0.55, 10), mats.stone, 0, 0.65, 0);
  const arcMat = pbr(0xd7f6ff, { roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.75, emissive: 0x9ad7ea, emissiveIntensity: 0.3 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const jet = put(g, new THREE.TorusGeometry(0.28, 0.025, 6, 16, Math.PI), arcMat, Math.cos(a) * 0.15, 0.85, Math.sin(a) * 0.15);
    jet.rotation.y = -a;
    jet.rotation.z = Math.PI / 2;
    jet.userData.jet = true;
  }
  return g;
}

export const brickMaterial = mats.brick;
export const waterMaterial = pbr(0xffffff, {
  map: canvasTex(128, 64, (g) => {
    const grd = g.createLinearGradient(0, 0, 128, 0);
    grd.addColorStop(0, "#2eb8c0");
    grd.addColorStop(0.5, "#7eefe8");
    grd.addColorStop(1, "#2eb8c0");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 64);
    g.strokeStyle = "rgba(255,255,255,.45)";
    g.beginPath();
    for (let y = 8; y < 64; y += 14) {
      g.moveTo(0, y);
      g.bezierCurveTo(32, y - 6, 64, y + 6, 128, y);
    }
    g.stroke();
  }),
  roughness: 0.08,
  metalness: 0.25,
  emissive: 0x146a72,
  emissiveIntensity: 0.15,
});
