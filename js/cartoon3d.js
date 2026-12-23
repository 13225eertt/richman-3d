/** Glossy stylized 3D cartoon meshes for the Richman-style board. */

import * as THREE from "three";

const geoms = new Map();
const mats = new Map();

export function gloss(color, extra = {}) {
  const key = [
    color,
    extra.roughness ?? 0.26,
    extra.metalness ?? 0.05,
    extra.clearcoat ?? 0.78,
    extra.emissive ?? 0,
    extra.emissiveIntensity ?? 0,
    extra.transparent ? 1 : 0,
    extra.opacity ?? 1,
    extra.map ? extra.map.uuid : "",
  ].join("|");
  if (!mats.has(key)) {
    mats.set(
      key,
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: extra.roughness ?? 0.26,
        metalness: extra.metalness ?? 0.05,
        clearcoat: extra.clearcoat ?? 0.78,
        clearcoatRoughness: extra.clearcoatRoughness ?? 0.18,
        emissive: extra.emissive ?? 0x000000,
        emissiveIntensity: extra.emissiveIntensity ?? 0,
        map: extra.map || null,
        transparent: !!extra.transparent,
        opacity: extra.opacity ?? 1,
      }),
    );
  }
  return mats.get(key);
}

function canvasTex(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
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
    bevelThickness: Math.min(0.08, height * 0.28),
    bevelSize: Math.min(0.07, radius * 0.55),
    bevelSegments: 4,
    curveSegments: 8,
  });
  geo.rotateX(Math.PI / 2);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  geoms.set(key, geo);
  return geo;
}

export function put(parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geometry, material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

const SPHERE = new THREE.SphereGeometry(1, 22, 16);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 18);
const CONE = new THREE.ConeGeometry(1, 1, 16);
const TORUS = new THREE.TorusGeometry(1, 0.12, 10, 28);
const BOX = new THREE.BoxGeometry(1, 1, 1);

export const cartoonMats = {
  cream: gloss(0xfff6ea, { roughness: 0.32 }),
  ivory: gloss(0xfffaf2, { roughness: 0.28 }),
  lavender: gloss(0xd9c8f2, { roughness: 0.34 }),
  stone: gloss(0xf4efe6, { roughness: 0.4 }),
  slate: gloss(0x8b93a0, { roughness: 0.55, clearcoat: 0.2 }),
  wood: gloss(0xc48a4a, { roughness: 0.48, clearcoat: 0.25 }),
  gold: gloss(0xf0c14a, { roughness: 0.22, metalness: 0.42, emissive: 0xc49212, emissiveIntensity: 0.18 }),
  water: gloss(0x1aa8d4, { roughness: 0.12, metalness: 0.18, emissive: 0x0a6a98, emissiveIntensity: 0.22 }),
  leaf: gloss(0x5dce78, { roughness: 0.38 }),
  leafDark: gloss(0x3aaa58, { roughness: 0.4 }),
  pink: gloss(0xff8fb4, { roughness: 0.3 }),
  coral: gloss(0xff8a7a, { roughness: 0.3 }),
  mint: gloss(0x7ee0b0, { roughness: 0.3 }),
  sky: gloss(0x7ec8f8, { roughness: 0.28 }),
  amber: gloss(0xf0b45a, { roughness: 0.3 }),
  purple: gloss(0xc4a0f0, { roughness: 0.3 }),
  white: gloss(0xffffff, { roughness: 0.22 }),
  window: gloss(0xffe08a, { roughness: 0.18, emissive: 0xffd36a, emissiveIntensity: 0.42 }),
  door: gloss(0xff6b6b, { roughness: 0.32 }),
};

function addWindow(parent, x, y, z, s = 1) {
  put(parent, roundedGeom(0.28 * s, 0.08, 0.28 * s, 0.08 * s), cartoonMats.window, x, y, z);
}

function addDoor(parent, x, y, z, s = 1) {
  put(parent, roundedGeom(0.28 * s, 0.08, 0.42 * s, 0.1 * s), cartoonMats.door, x, y, z);
}

function addBush(parent, x, z, s = 1) {
  put(parent, SPHERE, gloss(0x7ee0a0, { roughness: 0.28, clearcoat: 0.55 }), x, 0.16 * s, z, 0.17 * s, 0.16 * s, 0.17 * s);
  put(parent, SPHERE, gloss(0x5dce78, { roughness: 0.3, clearcoat: 0.5 }), x + 0.1 * s, 0.2 * s, z + 0.05 * s, 0.11 * s, 0.1 * s, 0.11 * s);
  put(parent, SPHERE, gloss(0xa8f0cf, { roughness: 0.28, clearcoat: 0.5 }), x - 0.08 * s, 0.18 * s, z - 0.04 * s, 0.09 * s, 0.08 * s, 0.09 * s);
}

function addLantern(parent, x, y, z) {
  put(parent, CYL, cartoonMats.gold, x, y + 0.12, z, 0.015, 0.16, 0.015);
  const lamp = put(parent, SPHERE, gloss(0xff6a4a, { emissive: 0xff4a28, emissiveIntensity: 0.85, roughness: 0.28 }), x, y, z, 0.09, 0.12, 0.09);
  return lamp;
}

function roofSlab(parent, w, d, y, color) {
  put(parent, roundedGeom(w, d, 0.18, 0.28), gloss(color, { roughness: 0.2, clearcoat: 0.86 }), 0, y, 0);
  put(parent, roundedGeom(w + 0.1, d + 0.1, 0.05, 0.22), cartoonMats.gold, 0, y + 0.15, 0);
  put(parent, SPHERE, cartoonMats.gold, 0, y + 0.28, 0, 0.07, 0.07, 0.07);
}

export function makeSaleSign(large = false) {
  const g = new THREE.Group();
  const scale = large ? 1.05 : 0.88;
  put(g, CYL, cartoonMats.wood, 0, 0.2 * scale, 0, 0.025 * scale, 0.4 * scale, 0.025 * scale);
  const tex = canvasTex(256, 128, (ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = "#d4a017";
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = "#d62828";
    ctx.font = "800 48px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("待售", 128, 50);
    ctx.fillStyle = "#b8860b";
    ctx.font = "800 24px sans-serif";
    ctx.fillText("ON SALE", 128, 92);
  });
  const plaque = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  plaque.scale.set(0.92 * scale, 0.46 * scale, 1);
  plaque.position.set(0, 0.58 * scale, 0);
  g.add(plaque);
  g.position.set(0, 0.42, 0);
  return g;
}

function addRedPillars(parent, spots, h = 0.72) {
  const red = gloss(0xd4453a, { roughness: 0.28, clearcoat: 0.55 });
  for (const [x, z] of spots) put(parent, CYL, red, x, h / 2 + 0.08, z, 0.055, h, 0.055);
}

export function makeSmallBuilding(level, accent = 0xff8a7a) {
  const g = new THREE.Group();
  const lv = Math.max(1, Math.min(4, level || 1));
  const wall = gloss(0xfffdf8, { roughness: 0.28, clearcoat: 0.7 });
  const roofBlue = 0x7ec8f8;
  const roofTeal = 0x6eb8f0;
  put(g, roundedGeom(1.48, 1.36, 0.12, 0.18), gloss(0xff8a7a, { roughness: 0.3, clearcoat: 0.55 }), 0, 0.02, 0);
  if (lv === 1) {
    put(g, roundedGeom(1.15, 1.05, 0.72, 0.16), wall, 0, 0.12, 0);
    roofSlab(g, 1.32, 1.22, 0.82, roofBlue);
    addRedPillars(g, [[-0.48, 0.5], [0.48, 0.5]], 0.7);
    addDoor(g, 0, 0.16, 0.54);
    addWindow(g, -0.34, 0.42, 0.54);
    addWindow(g, 0.34, 0.42, 0.54);
    addBush(g, -0.52, 0.42);
    addBush(g, 0.52, 0.38, 0.85);
    addLantern(g, 0.48, 0.66, 0.5);
  } else if (lv === 2) {
    put(g, roundedGeom(1.22, 1.12, 0.7, 0.16), wall, 0, 0.12, 0);
    roofSlab(g, 1.4, 1.28, 0.8, roofBlue);
    put(g, roundedGeom(0.92, 0.86, 0.62, 0.14), wall, 0, 0.96, 0);
    roofSlab(g, 1.12, 1.04, 1.56, roofTeal);
    put(g, SPHERE, cartoonMats.gold, 0, 1.86, 0, 0.1, 0.1, 0.1);
    addRedPillars(g, [[-0.5, 0.54], [0.5, 0.54]], 0.72);
    addDoor(g, 0, 0.16, 0.58);
    addWindow(g, -0.36, 0.42, 0.58);
    addWindow(g, 0.36, 0.42, 0.58);
    addWindow(g, -0.22, 1.2, 0.46);
    addWindow(g, 0.22, 1.2, 0.46);
    addLantern(g, -0.5, 0.74, 0.5);
    addLantern(g, 0.5, 0.74, 0.5);
    addBush(g, -0.58, 0.4);
    addBush(g, 0.56, 0.42, 0.9);
  } else if (lv === 3) {
    put(g, roundedGeom(1.28, 1.16, 0.62, 0.16), wall, 0, 0.12, 0);
    roofSlab(g, 1.44, 1.32, 0.72, roofBlue);
    put(g, roundedGeom(1.08, 0.98, 0.58, 0.14), wall, 0, 0.9, 0);
    roofSlab(g, 1.24, 1.14, 1.46, roofTeal);
    put(g, roundedGeom(0.86, 0.78, 0.54, 0.12), wall, 0, 1.64, 0);
    roofSlab(g, 1.02, 0.94, 2.16, 0x3a92c8);
    put(g, CYL, cartoonMats.gold, 0, 2.46, 0, 0.05, 0.22, 0.05);
    put(g, SPHERE, cartoonMats.gold, 0, 2.62, 0, 0.1, 0.1, 0.1);
    addRedPillars(g, [[-0.52, 0.56], [0.52, 0.56]], 0.68);
    addDoor(g, 0, 0.16, 0.6);
    addWindow(g, -0.36, 0.38, 0.6);
    addWindow(g, 0.36, 0.38, 0.6);
    addWindow(g, 0, 1.14, 0.52);
    addWindow(g, 0, 1.86, 0.42);
    addLantern(g, -0.52, 0.66, 0.52);
    addLantern(g, 0.52, 0.66, 0.52);
  } else {
    put(g, roundedGeom(1.42, 1.28, 0.7, 0.18), wall, 0, 0.12, 0);
    roofSlab(g, 1.58, 1.44, 0.8, roofBlue);
    put(g, roundedGeom(1.12, 1.02, 0.62, 0.16), wall, 0, 1.0, 0);
    roofSlab(g, 1.28, 1.18, 1.6, roofTeal);
    put(g, CYL, wall, 0, 1.96, 0, 0.42, 0.36, 0.42);
    const dome = put(g, SPHERE, gloss(0x3aa0d8, { roughness: 0.22, clearcoat: 0.8 }), 0, 2.32, 0, 0.5, 0.38, 0.5);
    dome.castShadow = true;
    put(g, SPHERE, cartoonMats.gold, 0, 2.72, 0, 0.1, 0.12, 0.1);
    addRedPillars(g, [[-0.52, 0.6], [0.52, 0.6]], 0.74);
    addDoor(g, 0, 0.16, 0.66);
    addWindow(g, -0.28, 1.22, 0.54);
    addWindow(g, 0.28, 1.22, 0.54);
    addLantern(g, -0.62, 0.74, 0.55);
    addLantern(g, 0.62, 0.74, 0.55);
    addBush(g, -0.64, 0.48);
    addBush(g, 0.64, 0.46);
  }
  put(g, roundedGeom(0.22, 0.08, 0.08, 0.03), gloss(accent, { roughness: 0.3 }), 0, lv >= 3 ? 2.26 : 0.96, 0.62);
  return g;
}

export function makeLargeBuilding(kind, level = 1) {
  const g = new THREE.Group();
  const lv = Math.max(1, Math.min(5, level || 1));
  g.scale.setScalar(0.92 + lv * 0.04);
  if (kind === "mall") {
    put(g, roundedGeom(2.5, 2.2, 0.7 + lv * 0.08, 0.2), gloss(0xffd0dc, { roughness: 0.28 }), 0, 0.08, 0);
    roofSlab(g, 2.68, 2.36, 0.78 + lv * 0.08, 0xff8fb4);
    put(g, roundedGeom(1.8, 1.6, 0.55, 0.16), cartoonMats.cream, 0, 0.9 + lv * 0.06, 0);
    roofSlab(g, 1.98, 1.76, 1.42 + lv * 0.06, 0x7ec8f8);
    addDoor(g, 0, 0.12, 1.12, 1.3);
    addWindow(g, -0.55, 0.42, 1.12, 1.15);
    addWindow(g, 0.55, 0.42, 1.12, 1.15);
    addLantern(g, -1.05, 0.8, 0.95);
    addLantern(g, 1.05, 0.8, 0.95);
  } else if (kind === "temple" || kind === "park") {
    put(g, roundedGeom(2.3, 2.1, 0.22, 0.16), gloss(0xc43b32, { roughness: 0.34 }), 0, 0.06, 0);
    put(g, roundedGeom(1.7, 1.5, 0.7, 0.14), gloss(0xfff1d8, { roughness: 0.3 }), 0, 0.2, 0);
    roofSlab(g, 1.95, 1.72, 0.88, 0x3aa0d8);
    put(g, CONE, gloss(0x2eb8b0, { roughness: 0.22 }), 0, 1.28, 0, 0.7, 0.42, 0.7);
    addLantern(g, -0.7, 0.7, 0.7);
    addLantern(g, 0.7, 0.7, 0.7);
  } else if (kind === "securities") {
    put(g, roundedGeom(2.4, 2.15, 0.75, 0.2), gloss(0xd8ecff, { roughness: 0.26 }), 0, 0.08, 0);
    roofSlab(g, 2.56, 2.3, 0.82, 0x3aa0d8);
    put(g, roundedGeom(1.5, 0.12, 0.7, 0.06), gloss(0x1d6dcc, { emissive: 0x1d6dcc, emissiveIntensity: 0.25 }), 0, 0.7, 1.05);
    addDoor(g, 0, 0.12, 1.1, 1.2);
    addWindow(g, -0.6, 0.4, 1.1, 1.1);
    addWindow(g, 0.6, 0.4, 1.1, 1.1);
  } else if (kind === "lab") {
    put(g, roundedGeom(2.3, 2.1, 0.7, 0.22), cartoonMats.ivory, 0, 0.08, 0);
    put(g, CYL, cartoonMats.cream, 0, 0.95, 0, 0.85, 0.7, 0.85);
    put(g, SPHERE, gloss(0x9ad8ff, { roughness: 0.16, metalness: 0.2, emissive: 0x4aa8e0, emissiveIntensity: 0.25 }), 0, 1.55, 0, 0.95, 0.72, 0.95);
    const radar = new THREE.Group();
    put(radar, CYL, cartoonMats.gold, 0, 0.18, 0, 0.05, 0.36, 0.05);
    const dish = put(radar, SPHERE, cartoonMats.white, 0, 0.42, 0, 0.38, 0.08, 0.38);
    dish.rotation.x = 0.6;
    radar.position.set(0.85, 0.78, 0.55);
    radar.userData.spin = true;
    g.add(radar);
    const crystal = put(g, new THREE.OctahedronGeometry(0.22, 0), gloss(0x7ef0ff, { emissive: 0x4ad8ff, emissiveIntensity: 0.7, roughness: 0.12 }), -0.8, 1.05, 0.6);
    crystal.userData.bob = true;
    addWindow(g, -0.55, 0.42, 1.08, 1.2);
    addWindow(g, 0.55, 0.42, 1.08, 1.2);
    addDoor(g, 0, 0.12, 1.08, 1.2);
  } else if (kind === "oil") {
    put(g, roundedGeom(2.4, 2.15, 0.28, 0.2), cartoonMats.stone, 0, 0.06, 0);
    put(g, CYL, gloss(0xf0c14a, { roughness: 0.28 }), -0.7, 0.7, 0.35, 0.42, 1.15, 0.42);
    put(g, CYL, gloss(0xff8a4a, { roughness: 0.28 }), 0.15, 0.62, -0.45, 0.36, 1.0, 0.36);
    put(g, CYL, cartoonMats.gold, -0.7, 1.32, 0.35, 0.44, 0.08, 0.44);
    put(g, CYL, cartoonMats.gold, 0.15, 1.16, -0.45, 0.38, 0.08, 0.38);
    put(g, CYL, cartoonMats.wood, 0.75, 1.15, 0.4, 0.08, 2.1, 0.08);
    put(g, roundedGeom(0.7, 0.12, 0.12, 0.04), cartoonMats.wood, 0.75, 2.05, 0.4);
    put(g, CONE, gloss(0xff6b4a), 0.75, 2.28, 0.4, 0.16, 0.28, 0.16);
    addBush(g, -1.05, 0.85);
    addLantern(g, 1.0, 0.55, -0.7);
  } else if (kind === "hotel") {
    put(g, roundedGeom(2.45, 2.2, 0.85, 0.22), gloss(0xffd0dc, { roughness: 0.3 }), 0, 0.08, 0);
    roofSlab(g, 2.62, 2.36, 0.9, 0xff8fb4);
    put(g, roundedGeom(1.9, 1.7, 0.78, 0.18), cartoonMats.cream, 0, 1.08, 0);
    roofSlab(g, 2.08, 1.88, 1.84, 0x7ec8f8);
    put(g, roundedGeom(1.3, 1.15, 0.7, 0.16), cartoonMats.ivory, 0, 2.02, 0);
    roofSlab(g, 1.48, 1.32, 2.7, 0xf0c14a);
    put(g, SPHERE, cartoonMats.gold, 0, 3.05, 0, 0.14, 0.14, 0.14);
    for (const y of [0.42, 1.4, 2.28]) {
      addWindow(g, -0.55, y, 1.12, 1.15);
      addWindow(g, 0.55, y, 1.12, 1.15);
    }
    addDoor(g, 0, 0.12, 1.12, 1.3);
    addLantern(g, -1.05, 0.85, 0.95);
    addLantern(g, 1.05, 0.85, 0.95);
    addBush(g, -1.1, 0.9, 1.2);
    addBush(g, 1.1, 0.88, 1.15);
  } else {
    put(g, roundedGeom(2.5, 2.3, 0.18, 0.28), cartoonMats.leaf, 0, 0.06, 0);
    put(g, CYL, cartoonMats.stone, 0, 0.22, 0, 0.7, 0.18, 0.7);
    put(g, CYL, cartoonMats.water, 0, 0.32, 0, 0.55, 0.08, 0.55);
    put(g, CYL, cartoonMats.ivory, 0, 0.55, 0, 0.08, 0.42, 0.08);
    put(g, SPHERE, gloss(0xbfefff, { transparent: true, opacity: 0.85, roughness: 0.1 }), 0, 0.82, 0, 0.16, 0.12, 0.16);
    put(g, CYL, cartoonMats.wood, -0.85, 0.42, -0.55, 0.06, 0.7, 0.06);
    put(g, CONE, gloss(0xff8fb4), -0.85, 0.92, -0.55, 0.55, 0.42, 0.55);
    g.add(makeCartoonTree(0.95, 0.7, 1.05));
    g.add(makeCartoonTree(-0.95, 0.75, 0.9));
    g.add(makeCartoonTree(0.7, -0.85, 0.8));
    addBush(g, 0.2, 0.95, 1.1);
  }
  void lv;
  return g;
}

export function makeCartoonTree(x = 0, z = 0, s = 1) {
  const g = new THREE.Group();
  put(g, CYL, cartoonMats.wood, 0, 0.38 * s, 0, 0.08 * s, 0.76 * s, 0.08 * s);
  put(g, SPHERE, cartoonMats.leaf, 0, 0.95 * s, 0, 0.42 * s, 0.38 * s, 0.42 * s);
  put(g, SPHERE, cartoonMats.leafDark, 0.18 * s, 1.12 * s, 0.08 * s, 0.26 * s, 0.24 * s, 0.26 * s);
  put(g, SPHERE, gloss(0x7ee08a, { roughness: 0.36 }), -0.16 * s, 1.08 * s, -0.06 * s, 0.22 * s, 0.2 * s, 0.22 * s);
  g.position.set(x, 0, z);
  return g;
}

export function makeCartoonBush(s = 1) {
  const g = new THREE.Group();
  put(g, SPHERE, cartoonMats.leaf, 0, 0.18 * s, 0, 0.22 * s, 0.18 * s, 0.22 * s);
  put(g, SPHERE, cartoonMats.leafDark, 0.12 * s, 0.2 * s, 0.06 * s, 0.14 * s, 0.12 * s, 0.14 * s);
  return g;
}

export function makeCartoonLotusPond() {
  const g = new THREE.Group();
  put(g, CYL, gloss(0xc9b0ea, { roughness: 0.32 }), 0, 0.12, 0, 3.35, 0.28, 3.35);
  put(g, CYL, gloss(0x7ad4d0, { roughness: 0.3 }), 0, 0.28, 0, 3.15, 0.1, 3.15);
  put(g, CYL, gloss(0x1aa8d0, { roughness: 0.12, metalness: 0.18, emissive: 0x0a6a98, emissiveIntensity: 0.22 }), 0, 0.34, 0, 2.85, 0.08, 2.85);
  put(g, CYL, cartoonMats.ivory, 0, 0.52, 0, 0.55, 0.28, 0.55);
  put(g, CYL, cartoonMats.water, 0, 0.68, 0, 0.38, 0.08, 0.38);
  put(g, CYL, cartoonMats.gold, 0, 0.92, 0, 0.08, 0.42, 0.08);
  const spray = put(g, SPHERE, gloss(0xd8f6ff, { transparent: true, opacity: 0.82, roughness: 0.08 }), 0, 1.18, 0, 0.2, 0.16, 0.2);
  spray.userData.spray = true;
  for (const [x, z, s] of [[-1.4, 0.8, 1], [1.2, -0.9, 0.9], [0.6, 1.5, 0.8], [-0.9, -1.4, 0.85], [1.6, 0.7, 0.7], [-1.7, -0.4, 0.75], [0.2, -1.7, 0.82]]) {
    put(g, CYL, cartoonMats.leaf, x, 0.4, z, 0.38 * s, 0.04, 0.32 * s);
    put(g, SPHERE, gloss(0xff7eae, { roughness: 0.28 }), x, 0.52, z, 0.18 * s, 0.13 * s, 0.18 * s);
    put(g, SPHERE, gloss(0xffd0e4), x, 0.62, z, 0.09 * s, 0.09 * s, 0.09 * s);
  }
  return g;
}

export function makeCartoonLantern() {
  const g = new THREE.Group();
  put(g, CYL, cartoonMats.wood, 0, 0.55, 0, 0.035, 1.1, 0.035);
  put(g, SPHERE, gloss(0xff6a4a, { emissive: 0xff4a28, emissiveIntensity: 0.9, roughness: 0.28 }), 0, 1.12, 0, 0.14, 0.18, 0.14);
  put(g, CYL, cartoonMats.gold, 0, 1.3, 0, 0.06, 0.05, 0.06);
  return g;
}

export function makeCartoonBridge() {
  const g = new THREE.Group();
  put(g, roundedGeom(3.05, 1.45, 0.28, 0.16), gloss(0xf0d2a8, { roughness: 0.34 }), 0, 0.22, 0);
  const arch = put(g, TORUS, gloss(0xc9b0ea, { roughness: 0.3 }), 0, 0.18, 0, 0.92, 0.92, 0.92);
  arch.rotation.y = Math.PI / 2;
  arch.rotation.z = Math.PI;
  const rail = gloss(0xd4453a, { roughness: 0.28, clearcoat: 0.5 });
  put(g, roundedGeom(3.15, 0.14, 0.38, 0.06), rail, 0, 0.54, 0.62);
  put(g, roundedGeom(3.15, 0.14, 0.38, 0.06), rail, 0, 0.54, -0.62);
  const lampL = makeCartoonLantern();
  const lampR = makeCartoonLantern();
  lampL.position.set(-1.2, 0.42, 0.62);
  lampR.position.set(1.2, 0.42, 0.62);
  lampL.scale.setScalar(0.7);
  lampR.scale.setScalar(0.7);
  g.add(lampL, lampR);
  return g;
}

export function makeCartoonPavilion() {
  const g = new THREE.Group();
  put(g, roundedGeom(1.7, 1.4, 0.22, 0.12), gloss(0xc43b32, { roughness: 0.34 }), 0, 0.08, 0);
  for (const [x, z] of [[-0.55, -0.42], [0.55, -0.42], [-0.55, 0.42], [0.55, 0.42]]) {
    put(g, CYL, gloss(0xd4453a, { roughness: 0.28 }), x, 0.55, z, 0.07, 0.8, 0.07);
  }
  put(g, roundedGeom(1.85, 1.55, 0.12, 0.16), gloss(0x3aa0d8, { roughness: 0.22, clearcoat: 0.82 }), 0, 0.98, 0);
  put(g, CONE, gloss(0x2eb8b0, { roughness: 0.22, clearcoat: 0.8 }), 0, 1.28, 0, 1.05, 0.48, 1.05);
  put(g, SPHERE, cartoonMats.gold, 0, 1.58, 0, 0.1, 0.1, 0.1);
  addLantern(g, -0.62, 0.78, 0.48);
  addLantern(g, 0.62, 0.78, 0.48);
  return g;
}

export function makeWeepingWillow(s = 1) {
  const g = new THREE.Group();
  put(g, CYL, cartoonMats.wood, 0, 0.55 * s, 0, 0.09 * s, 1.1 * s, 0.09 * s);
  put(g, SPHERE, cartoonMats.leaf, 0, 1.22 * s, 0, 0.38 * s, 0.28 * s, 0.38 * s);
  const hang = gloss(0x6dcc78, { roughness: 0.4 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const strand = put(g, CYL, hang, Math.cos(a) * 0.28 * s, 0.78 * s, Math.sin(a) * 0.28 * s, 0.035 * s, 0.72 * s, 0.035 * s);
    strand.rotation.z = Math.cos(a) * 0.18;
    strand.rotation.x = Math.sin(a) * 0.18;
  }
  return g;
}

export function makeWoodenBoat() {
  const g = new THREE.Group();
  put(g, roundedGeom(1.55, 0.52, 0.18, 0.16), cartoonMats.wood, 0, 0.08, 0);
  put(g, roundedGeom(0.72, 0.38, 0.22, 0.1), gloss(0xf0d2a8, { roughness: 0.36 }), 0.12, 0.26, 0);
  put(g, CONE, gloss(0x3aa0d8, { roughness: 0.24 }), 0.12, 0.5, 0, 0.42, 0.22, 0.28);
  put(g, CYL, cartoonMats.wood, -0.55, 0.42, 0, 0.025, 0.7, 0.025);
  g.userData.bob = true;
  return g;
}

export function makeIslandPad(w, d, deck = 0xf2eeff, rim = 0xb48cf2) {
  const g = new THREE.Group();
  const radius = Math.min(1.35, Math.max(0.7, Math.min(w, d) * 0.18));
  put(g, roundedGeom(w, d, 0.72, radius), gloss(rim, { roughness: 0.26, clearcoat: 0.7 }), 0, -0.52, 0);
  put(g, roundedGeom(w - 0.28, d - 0.28, 0.14, Math.max(0.5, radius - 0.12)), gloss(deck, { roughness: 0.3, clearcoat: 0.5 }), 0, 0.16, 0);
  const studs = [0xffe08a, 0xa8f0cf, 0xffc4d6, 0xffe08a];
  const inset = Math.min(0.55, Math.min(w, d) * 0.12);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
    put(g, SPHERE, gloss(studs[i], { roughness: 0.22, clearcoat: 0.8 }), sx * (w / 2 - inset), 0.34, sz * (d / 2 - inset), 0.22, 0.2, 0.22);
  });
  return g;
}

function roadGeom(w, d, height, radius) {
  const key = `road|${w}|${d}|${height}|${radius}`;
  if (geoms.has(key)) return geoms.get(key);
  const geo = new THREE.ExtrudeGeometry(roundedShape(w, d, radius), {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.rotateX(Math.PI / 2);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  geoms.set(key, geo);
  return geo;
}

export function makeCartoonRoadTile(color) {
  const group = new THREE.Group();
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 20),
    new THREE.MeshBasicMaterial({ color: 0x6a5a88, transparent: true, opacity: 0.2, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.2;
  group.add(shadow);
  const rim = new THREE.Color(color).offsetHSL(0, 0.02, -0.08).getHex();
  put(group, roadGeom(1.46, 1.46, 0.32, 0.34), gloss(rim, { roughness: 0.22, clearcoat: 0.82 }), 0, 0.18, 0);
  const top = put(group, roadGeom(1.32, 1.32, 0.08, 0.3), gloss(color, { roughness: 0.16, clearcoat: 0.94 }), 0, 0.46, 0);
  const topY = 0.46 + 0.08 + 0.025;
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 1.12),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  face.rotation.x = -Math.PI / 2;
  face.position.y = topY + 0.02;
  face.renderOrder = 3;
  group.add(face);
  return { group, body: face, top };
}

export function makeCartoonLotPad(large = false) {
  const s = large ? 3.76 : 1.88;
  const group = new THREE.Group();
  const skirt = put(group, roundedGeom(s + 0.1, s + 0.1, 0.08, large ? 0.32 : 0.24), gloss(0xcfd3de, { roughness: 0.4, clearcoat: 0.22 }), 0, 0.16, 0);
  const curb = put(group, roundedGeom(s, s, 0.08, large ? 0.3 : 0.24), gloss(0xf7f8fc, { roughness: 0.22, clearcoat: 0.7 }), 0, 0.22, 0);
  const wall = 0.16;
  const wallH = 0.22;
  const wallMat = gloss(0xf7f8fc, { roughness: 0.22, clearcoat: 0.7 });
  const wallY = 0.28;
  const walls = [
    put(group, roundedGeom(s, wall, wallH, 0.06), wallMat, 0, wallY, (s - wall) / 2),
    put(group, roundedGeom(s, wall, wallH, 0.06), wallMat, 0, wallY, -(s - wall) / 2),
    put(group, roundedGeom(wall, s - wall * 2, wallH, 0.06), wallMat, (s - wall) / 2, wallY, 0),
    put(group, roundedGeom(wall, s - wall * 2, wallH, 0.06), wallMat, -(s - wall) / 2, wallY, 0),
  ];
  const padY = 0.3;
  const pad = put(group, roundedGeom(s - wall * 2 - 0.04, s - wall * 2 - 0.04, 0.04, large ? 0.16 : 0.12), gloss(0x9e958b, { roughness: 0.56, clearcoat: 0.06 }), 0, padY, 0);
  const curbTop = wallY + wallH;
  const rim = put(group, roundedGeom(s - 0.04, s - 0.04, 0.02, large ? 0.26 : 0.2), cartoonMats.gold, 0, curbTop - 0.01, 0);
  skirt.material = skirt.material.clone();
  curb.material = curb.material.clone();
  for (const w of walls) w.material = w.material.clone();
  pad.material = pad.material.clone();
  pad.material.polygonOffset = true;
  pad.material.polygonOffsetFactor = -2;
  pad.material.polygonOffsetUnits = -2;
  rim.material = cartoonMats.gold.clone();
  rim.visible = false;
  group.userData.walls = walls;
  group.userData.skirt = skirt;
  group.userData.curbTop = curbTop;
  group.userData.padY = padY;
  return { group, curb, pad, border: rim, plinth: curb, rim, size: s, walls, skirt };
}

const LOOKS = {
  shu: { skin: 0xf6c8a8, hair: 0x3a2418, coat: 0xe24b4b, pants: 0x3a4a8a, shoe: 0x2a2a38, hairStyle: "short", accent: 0xf0c14a },
  fu: { skin: 0xf0c2a4, hair: 0x2a2438, coat: 0x4a8ad8, pants: 0xf4f0ea, shoe: 0x3a4a6a, hairStyle: "bob", accent: 0xd8ecff },
  qian: { skin: 0xe8b48a, hair: 0x2a1c12, coat: 0xf0b429, pants: 0xc43b2a, shoe: 0x3a2418, hairStyle: "cap", accent: 0xffe08a },
  lin: { skin: 0xf2c8ae, hair: 0x1d3a28, coat: 0x3cb86a, pants: 0x2a6a48, shoe: 0x24382c, hairStyle: "bun", accent: 0xd8ffe8 },
  custom: { skin: 0xf0c2a0, hair: 0x3a2a22, coat: 0xff7a18, pants: 0x3a4a6a, shoe: 0x2a2a38, hairStyle: "short", accent: 0xffe08a },
  chao: { skin: 0xe8b892, hair: 0x2a2218, coat: 0xff7a18, pants: 0x2a3344, shoe: 0x1a1c20, hairStyle: "short", accent: 0xffe08a },
};

function faceTexture(lookId, photo) {
  return canvasTex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    if (photo) {
      g.save();
      g.beginPath();
      g.arc(128, 128, 118, 0, Math.PI * 2);
      g.clip();
      g.drawImage(photo, 0, 0, 256, 256);
      g.restore();
      return;
    }
    g.fillStyle = "#f6c8a8";
    g.beginPath();
    g.arc(128, 128, 112, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#2a1c18";
    g.beginPath();
    g.ellipse(90, 108, 20, 26, 0, 0, Math.PI * 2);
    g.ellipse(166, 108, 20, 26, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(98, 98, 8, 0, Math.PI * 2);
    g.arc(174, 98, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.85)";
    g.beginPath();
    g.arc(84, 116, 4, 0, Math.PI * 2);
    g.arc(160, 116, 4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255, 118, 138, .72)";
    g.beginPath();
    g.ellipse(72, 138, 20, 12, 0, 0, Math.PI * 2);
    g.ellipse(184, 138, 20, 12, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#d4535d";
    g.lineWidth = 7;
    g.lineCap = "round";
    g.beginPath();
    g.arc(128, 142, 30, 0.18 * Math.PI, 0.82 * Math.PI);
    g.stroke();
    void lookId;
  });
}

function limb(material, sx, sy, sz) {
  const pivot = new THREE.Group();
  const m = new THREE.Mesh(CYL, material);
  m.scale.set(sx, sy, sz);
  m.position.set(0, -sy / 2, 0);
  m.castShadow = true;
  pivot.add(m);
  return pivot;
}

function addSpinWheel(parent, x, y, z, radius = 0.14) {
  const wheel = new THREE.Group();
  const tire = put(wheel, CYL, gloss(0x2a2e38, { roughness: 0.42, clearcoat: 0.2 }), 0, 0, 0, radius, 0.08, radius);
  tire.rotation.z = Math.PI / 2;
  const hub = put(wheel, CYL, cartoonMats.gold, 0, 0, 0, radius * 0.42, 0.09, radius * 0.42);
  hub.rotation.z = Math.PI / 2;
  wheel.position.set(x, y, z);
  wheel.userData.wheel = true;
  parent.add(wheel);
  return wheel;
}

export function makeCartoonVehicle(kind, color) {
  const g = new THREE.Group();
  const body = gloss(color, { roughness: 0.24 });
  const wheels = [];
  if (kind === "moto") {
    put(g, roundedGeom(0.34, 1.15, 0.18, 0.1), body, 0, 0.32, 0.02);
    put(g, roundedGeom(0.28, 0.34, 0.1, 0.06), cartoonMats.ivory, 0, 0.5, -0.1);
    put(g, SPHERE, cartoonMats.gold, 0, 0.54, 0.28, 0.12, 0.1, 0.12);
    put(g, CYL, cartoonMats.ivory, 0, 0.58, 0.46, 0.03, 0.28, 0.03);
    put(g, roundedGeom(0.46, 0.08, 0.06, 0.02), cartoonMats.gold, 0, 0.72, 0.46);
    put(g, SPHERE, gloss(0xfff1b0, { emissive: 0xffe08a, emissiveIntensity: 0.45 }), 0, 0.46, 0.56, 0.08, 0.07, 0.07);
    wheels.push(addSpinWheel(g, 0, 0.18, 0.48, 0.18));
    wheels.push(addSpinWheel(g, 0, 0.18, -0.46, 0.18));
    g.userData.seatY = 0.42;
  } else {
    put(g, roundedGeom(1.02, 1.62, 0.24, 0.18), body, 0, 0.2, 0);
    put(g, roundedGeom(0.92, 0.48, 0.18, 0.12), body, 0, 0.4, 0.5);
    put(g, roundedGeom(0.72, 0.08, 0.22, 0.04), gloss(0xd8f4ff, { roughness: 0.1, metalness: 0.12, transparent: true, opacity: 0.55 }), 0, 0.52, 0.28);
    put(g, roundedGeom(0.7, 0.55, 0.08, 0.08), cartoonMats.ivory, 0, 0.4, -0.08);
    put(g, roundedGeom(0.22, 0.18, 0.16, 0.06), gloss(0xff8fb4), -0.18, 0.46, -0.12);
    put(g, roundedGeom(0.22, 0.18, 0.16, 0.06), gloss(0xff8fb4), 0.18, 0.46, -0.12);
    put(g, SPHERE, gloss(0xfff1b0, { emissive: 0xffe08a, emissiveIntensity: 0.45 }), -0.26, 0.28, 0.66, 0.08, 0.06, 0.06);
    put(g, SPHERE, gloss(0xfff1b0, { emissive: 0xffe08a, emissiveIntensity: 0.45 }), 0.26, 0.28, 0.66, 0.08, 0.06, 0.06);
    wheels.push(addSpinWheel(g, -0.42, 0.14, 0.42, 0.14));
    wheels.push(addSpinWheel(g, 0.42, 0.14, 0.42, 0.14));
    wheels.push(addSpinWheel(g, -0.42, 0.14, -0.42, 0.14));
    wheels.push(addSpinWheel(g, 0.42, 0.14, -0.42, 0.14));
    g.userData.seatY = 0.38;
  }
  const puff = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color: 0xf4efe4, transparent: true, opacity: 0.35, depthWrite: false }));
  puff.scale.setScalar(0.08);
  puff.position.set(kind === "moto" ? 0 : -0.22, 0.2, kind === "moto" ? -0.48 : -0.7);
  puff.userData.exhaust = true;
  g.add(puff);
  g.userData.wheels = wheels;
  return g;
}

export function makeChibi(lookId, color, photo) {
  const look = LOOKS[lookId] || LOOKS.custom;
  const root = new THREE.Group();
  const body = new THREE.Group();
  const skin = gloss(look.skin, { roughness: 0.38, clearcoat: 0.45 });
  const coat = gloss(look.coat, { roughness: 0.3 });
  const pants = gloss(look.pants, { roughness: 0.36 });
  const hair = gloss(look.hair, { roughness: 0.42, clearcoat: 0.35 });
  const shoe = gloss(look.shoe, { roughness: 0.32 });

  const legL = limb(pants, 0.11, 0.32, 0.11);
  const legR = limb(pants, 0.11, 0.32, 0.11);
  legL.position.set(-0.12, 0.42, 0);
  legR.position.set(0.12, 0.42, 0);
  const bootL = put(legL, SPHERE, shoe, 0, -0.34, 0.04, 0.12, 0.08, 0.16);
  const bootR = put(legR, SPHERE, shoe, 0, -0.34, 0.04, 0.12, 0.08, 0.16);
  void bootL;
  void bootR;
  body.add(legL, legR);

  put(body, SPHERE, coat, 0, 0.62, 0, 0.28, 0.26, 0.24);
  put(body, roundedGeom(0.42, 0.28, 0.12, 0.08), gloss(look.accent), 0, 0.5, 0);

  const armL = limb(coat, 0.08, 0.28, 0.08);
  const armR = limb(coat, 0.08, 0.28, 0.08);
  armL.position.set(-0.3, 0.74, 0);
  armR.position.set(0.3, 0.74, 0);
  put(armL, SPHERE, skin, 0, -0.3, 0, 0.08, 0.08, 0.08);
  put(armR, SPHERE, skin, 0, -0.3, 0, 0.08, 0.08, 0.08);
  body.add(armL, armR);

  put(body, SPHERE, skin, 0, 1.12, 0, 0.42, 0.4, 0.4);
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, 28),
    new THREE.MeshBasicMaterial({ map: faceTexture(lookId, photo), transparent: true, depthWrite: false }),
  );
  face.position.set(0, 1.24, 0.43);
  face.rotation.x = -0.38;
  face.renderOrder = 3;
  body.add(face);

  if (look.hairStyle === "bob") {
    put(body, SPHERE, hair, 0, 1.32, -0.04, 0.44, 0.28, 0.42);
    put(body, SPHERE, hair, -0.34, 1.08, -0.02, 0.16, 0.22, 0.16);
    put(body, SPHERE, hair, 0.34, 1.08, -0.02, 0.16, 0.22, 0.16);
  } else if (look.hairStyle === "cap") {
    put(body, SPHERE, hair, 0, 1.3, -0.02, 0.4, 0.18, 0.38);
    put(body, CYL, coat, 0, 1.48, 0, 0.4, 0.12, 0.4);
    put(body, roundedGeom(0.42, 0.28, 0.05, 0.08), coat, 0, 1.42, 0.28);
  } else if (look.hairStyle === "bun") {
    put(body, SPHERE, hair, 0, 1.32, -0.02, 0.43, 0.24, 0.4);
    put(body, SPHERE, hair, 0, 1.54, -0.12, 0.16, 0.16, 0.16);
    put(body, SPHERE, gloss(look.accent), 0.18, 1.42, 0.18, 0.07, 0.07, 0.07);
  } else {
    put(body, SPHERE, hair, 0, 1.34, -0.04, 0.44, 0.26, 0.42);
    put(body, SPHERE, hair, -0.18, 1.46, 0.08, 0.16, 0.14, 0.16);
    put(body, SPHERE, hair, 0.16, 1.48, 0.04, 0.14, 0.13, 0.14);
    put(body, SPHERE, hair, 0.02, 1.52, -0.08, 0.18, 0.14, 0.16);
  }

  if (photo) {
    const badge = new THREE.Mesh(
      new THREE.CircleGeometry(0.16, 20),
      new THREE.MeshBasicMaterial({ map: faceTexture(lookId, photo), transparent: true }),
    );
    badge.position.set(0.38, 1.48, 0.1);
    body.add(badge);
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.48, 28),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  root.add(ring);

  const moto = makeCartoonVehicle("moto", look.coat);
  const car = makeCartoonVehicle("car", look.coat);
  moto.scale.setScalar(1.35);
  car.scale.setScalar(1.28);
  moto.visible = false;
  car.visible = false;
  root.add(moto, car, body);
  root.userData = { body, legL, legR, armL, armR, moto, car, ring, vehicle: "foot", lookId, face, chibi: true };
  root.scale.setScalar(0.92);
  return root;
}

export function applyPhotoFace(actor, img) {
  if (!actor?.userData?.face || !img) return;
  const tex = faceTexture(actor.userData.lookId, img);
  actor.userData.face.material.map = tex;
  actor.userData.face.material.needsUpdate = true;
}

const SPIRIT_LOOK = {
  wealth: { robe: 0xf0c14a, skin: 0xf6c8a8, good: true, hat: 0xffe08a },
  fortune: { robe: 0xff6b6b, skin: 0xf6c8a8, good: true, hat: 0xffd0d0 },
  angel: { robe: 0xfff6e8, skin: 0xf8d8c0, good: true, hat: 0xffffff },
  earth: { robe: 0x3dce86, skin: 0xe8b48a, good: true, hat: 0xc48a4a },
  poverty: { robe: 0x5a3d78, skin: 0xd8c8e8, good: false, hat: 0x3a2458 },
  badluck: { robe: 0x6a4dff, skin: 0xd0c4f0, good: false, hat: 0x3a2a68 },
  confusion: { robe: 0xc9b6ff, skin: 0xe8dcff, good: false, hat: 0x8a78c8 },
};

export function makeCartoonSpirit(id) {
  const look = SPIRIT_LOOK[id] || SPIRIT_LOOK.wealth;
  const g = new THREE.Group();
  const auraColor = look.good ? 0xffe08a : 0xb388ff;
  const aura = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.42, 28),
    new THREE.MeshBasicMaterial({ color: auraColor, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
  );
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.04;
  g.add(aura);
  if (look.good) {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.03, 8, 28), gloss(0xffe08a, { emissive: 0xffd24a, emissiveIntensity: 0.7 }));
    halo.rotation.x = Math.PI / 2.3;
    halo.position.y = 1.18;
    g.add(halo);
    g.userData.halo = halo;
  } else {
    put(g, SPHERE, gloss(0x3a2a58, { transparent: true, opacity: 0.55, roughness: 0.6 }), 0, 0.22, 0, 0.42, 0.18, 0.42);
  }
  put(g, SPHERE, gloss(look.robe, { roughness: 0.32 }), 0, 0.42, 0, 0.28, 0.26, 0.24);
  put(g, SPHERE, gloss(look.skin, { roughness: 0.38 }), 0, 0.82, 0, 0.3, 0.28, 0.28);
  put(g, SPHERE, gloss(look.hat), 0, 1.02, -0.02, 0.28, 0.16, 0.26);
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.26, 22),
    new THREE.MeshBasicMaterial({ map: faceTexture(id), transparent: true, depthWrite: false }),
  );
  face.position.set(0, 0.9, 0.3);
  face.rotation.x = -0.38;
  face.renderOrder = 3;
  g.add(face);
  g.userData.spirit = id;
  return g;
}

export function makeCartoonRoadblock() {
  const g = new THREE.Group();
  put(g, roundedGeom(0.92, 0.18, 0.08, 0.04), gloss(0x3a3a44), 0, 0.04, 0);
  put(g, CYL, gloss(0xf4efe6), -0.32, 0.42, 0, 0.05, 0.72, 0.05);
  put(g, CYL, gloss(0xf4efe6), 0.32, 0.42, 0, 0.05, 0.72, 0.05);
  put(g, BOX, gloss(0xff6b4a), 0, 0.62, 0, 0.78, 0.16, 0.08);
  put(g, BOX, gloss(0xfff8ec), -0.22, 0.62, 0.01, 0.16, 0.16, 0.09);
  put(g, BOX, gloss(0xfff8ec), 0.22, 0.62, 0.01, 0.16, 0.16, 0.09);
  put(g, BOX, gloss(0xff6b4a), 0, 0.38, 0, 0.78, 0.16, 0.08);
  put(g, BOX, gloss(0xfff8ec), 0, 0.38, 0.01, 0.16, 0.16, 0.09);
  const lamp = put(g, SPHERE, gloss(0xff4a3a, { emissive: 0xff3a22, emissiveIntensity: 0.9 }), 0, 0.82, 0, 0.07, 0.07, 0.07);
  lamp.userData.blink = true;
  g.userData.drop = true;
  g.userData.stripedBarrier = true;
  return g;
}

export function makeCartoonMine(bomb) {
  if (bomb) return makeCartoonBomb();
  const g = new THREE.Group();
  put(g, CYL, gloss(0x6a7380, { metalness: 0.72, roughness: 0.22 }), 0, 0.08, 0, 0.24, 0.09, 0.24);
  put(g, CYL, gloss(0x8b95a3, { metalness: 0.65, roughness: 0.2 }), 0, 0.14, 0, 0.18, 0.05, 0.18);
  const light = put(g, SPHERE, gloss(0xff3b30, { emissive: 0xff2a22, emissiveIntensity: 1.4 }), 0, 0.2, 0, 0.05, 0.05, 0.05);
  light.userData.blink = true;
  g.userData.kind = "mine";
  return g;
}

export function makeCartoonBomb() {
  const g = new THREE.Group();
  put(g, SPHERE, gloss(0x2a2e38, { metalness: 0.35, roughness: 0.28 }), 0, 0.26, 0, 0.26, 0.26, 0.26);
  put(g, CYL, cartoonMats.gold, 0, 0.5, 0, 0.045, 0.12, 0.045);
  const fuse = put(g, CYL, gloss(0xf0c14a, { emissive: 0xff9a3a, emissiveIntensity: 0.8 }), 0.08, 0.62, 0, 0.02, 0.16, 0.02);
  fuse.rotation.z = -0.7;
  const spark = put(g, SPHERE, gloss(0xff9a3a, { emissive: 0xff6a22, emissiveIntensity: 1.5 }), 0.16, 0.72, 0, 0.045, 0.045, 0.045);
  spark.userData.blink = true;
  g.userData.kind = "bomb";
  return g;
}

export function makeCartoonMissile() {
  const g = new THREE.Group();
  put(g, CYL, gloss(0xf4efe6, { roughness: 0.28 }), 0, 0.42, 0, 0.08, 0.55, 0.08);
  put(g, CONE, gloss(0xe23b3b), 0, 0.78, 0, 0.09, 0.18, 0.09);
  put(g, BOX, gloss(0x3a78b0), 0, 0.28, 0, 0.18, 0.06, 0.04);
  g.userData.kind = "missile";
  return g;
}

export function makeCartoonNuke() {
  const g = new THREE.Group();
  put(g, CYL, gloss(0xc5ced8, { metalness: 0.4 }), 0, 0.4, 0, 0.12, 0.5, 0.12);
  put(g, CONE, gloss(0x8b93a0), 0, 0.74, 0, 0.13, 0.2, 0.13);
  put(g, SPHERE, gloss(0xf0c14a, { emissive: 0xf0c14a, emissiveIntensity: 0.4 }), 0, 0.4, 0, 0.08, 0.08, 0.08);
  return g;
}

export function makeCartoonDoll() {
  const g = new THREE.Group();
  put(g, SPHERE, gloss(0xffe0b0), 0, 0.62, 0, 0.16, 0.16, 0.16);
  put(g, roundedGeom(0.28, 0.22, 0.28, 0.08), gloss(0x7ec8f8), 0, 0.38, 0);
  put(g, SPHERE, gloss(0xf0c14a, { emissive: 0xf0c14a, emissiveIntensity: 0.4 }), 0, 0.8, 0, 0.05, 0.05, 0.05);
  put(g, CYL, gloss(0x7ec8f8), -0.2, 0.4, 0, 0.05, 0.18, 0.05);
  put(g, CYL, gloss(0x7ec8f8), 0.2, 0.4, 0, 0.05, 0.18, 0.05);
  g.userData.kind = "doll";
  return g;
}

export function makeCartoonWorker() {
  const g = new THREE.Group();
  put(g, SPHERE, gloss(0xffe0b0), 0, 0.58, 0, 0.14, 0.14, 0.14);
  put(g, roundedGeom(0.26, 0.2, 0.26, 0.07), gloss(0xf0c14a), 0, 0.36, 0);
  put(g, BOX, gloss(0x3a78b0), 0, 0.7, 0, 0.22, 0.06, 0.18);
  put(g, CYL, cartoonMats.wood, 0.22, 0.7, 0, 0.03, 0.55, 0.03);
  put(g, BOX, gloss(0xc5ced8, { metalness: 0.4 }), 0.34, 0.96, 0, 0.22, 0.06, 0.08);
  g.userData.kind = "worker";
  return g;
}

export function makeCartoonWreckBall() {
  const g = new THREE.Group();
  put(g, CYL, cartoonMats.wood, 0, 0.7, 0, 0.04, 1.1, 0.04);
  put(g, SPHERE, gloss(0x8b93a0, { metalness: 0.55, roughness: 0.25 }), 0.28, 0.28, 0, 0.2, 0.2, 0.2);
  g.userData.kind = "wreck";
  return g;
}

export function makeCartoonPortal() {
  const g = new THREE.Group();
  const ring = put(g, TORUS, gloss(0x7ec8f8, { emissive: 0x3aa0e0, emissiveIntensity: 0.7, transparent: true, opacity: 0.85 }), 0, 0.7, 0, 0.42, 0.42, 0.42);
  ring.rotation.x = Math.PI / 2;
  const inner = put(g, TORUS, gloss(0xff9ec4, { emissive: 0xff6ba8, emissiveIntensity: 0.6, transparent: true, opacity: 0.8 }), 0, 0.7, 0, 0.28, 0.28, 0.28);
  inner.rotation.x = Math.PI / 2;
  g.userData.spin = true;
  return g;
}

export function makeCartoonZzz() {
  const g = new THREE.Group();
  put(g, SPHERE, gloss(0xd8e4ff, { transparent: true, opacity: 0.75, emissive: 0xa0b8ff, emissiveIntensity: 0.35 }), 0.18, 1.35, 0, 0.12, 0.12, 0.12);
  put(g, SPHERE, gloss(0xffe08a, { transparent: true, opacity: 0.7 }), 0.34, 1.58, 0.04, 0.08, 0.08, 0.08);
  put(g, SPHERE, gloss(0xffd0e8, { transparent: true, opacity: 0.7 }), 0.46, 1.76, 0.02, 0.06, 0.06, 0.06);
  g.userData.kind = "zzz";
  return g;
}

export function makeCartoonShockwave() {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.4, 0.05, 8, 28),
    gloss(0xffe08a, { emissive: 0xffc14a, emissiveIntensity: 0.8, transparent: true, opacity: 0.8 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.12;
  return ring;
}

export function makeCartoonMushroom() {
  const g = new THREE.Group();
  put(g, CYL, gloss(0xf0c14a, { transparent: true, opacity: 0.7 }), 0, 0.7, 0, 0.12, 1.1, 0.12);
  put(g, SPHERE, gloss(0xff9a3a, { transparent: true, opacity: 0.78, emissive: 0xff6a22, emissiveIntensity: 0.35 }), 0, 1.4, 0, 0.55, 0.32, 0.55);
  put(g, SPHERE, gloss(0xffe08a, { transparent: true, opacity: 0.7 }), 0, 1.62, 0, 0.32, 0.22, 0.32);
  return g;
}

export function makeCartoonTurtle() {
  const g = new THREE.Group();
  put(g, SPHERE, gloss(0x2f9a58, { roughness: 0.34 }), 0, 0.34, 0, 0.52, 0.28, 0.44);
  put(g, SPHERE, gloss(0x7ee0b0, { roughness: 0.28 }), 0, 0.4, 0, 0.34, 0.16, 0.28);
  put(g, SPHERE, gloss(0x49c878), 0.46, 0.3, 0.08, 0.16, 0.13, 0.14);
  put(g, SPHERE, gloss(0x1f6b3c), 0.56, 0.32, 0.14, 0.035, 0.035, 0.035);
  put(g, SPHERE, gloss(0x1f6b3c), 0.56, 0.32, 0.02, 0.035, 0.035, 0.035);
  put(g, SPHERE, gloss(0x3dce86), -0.34, 0.16, 0.28, 0.16, 0.07, 0.1);
  put(g, SPHERE, gloss(0x3dce86), -0.34, 0.16, -0.28, 0.16, 0.07, 0.1);
  put(g, SPHERE, gloss(0x3dce86), 0.28, 0.16, 0.3, 0.16, 0.07, 0.1);
  put(g, SPHERE, gloss(0x3dce86), 0.28, 0.16, -0.3, 0.16, 0.07, 0.1);
  put(g, SPHERE, gloss(0x2f9a58), -0.5, 0.22, 0, 0.1, 0.06, 0.06);
  g.userData.kind = "turtle";
  g.userData.turtlePawn = true;
  return g;
}

export function makeCartoonArrowSign() {
  const g = new THREE.Group();
  put(g, CYL, cartoonMats.wood, 0, 0.45, 0, 0.04, 0.9, 0.04);
  put(g, roundedGeom(0.62, 0.08, 0.28, 0.06), cartoonMats.gold, 0.18, 0.82, 0);
  return g;
}

export function makeCartoonDie() {
  const g = new THREE.Group();
  put(g, roundedGeom(0.42, 0.42, 0.42, 0.08), gloss(0xffe08a, { emissive: 0xf0c14a, emissiveIntensity: 0.45, roughness: 0.2 }), 0, 0.3, 0);
  return g;
}

export function makeBanishBeam() {
  const g = new THREE.Group();
  put(g, CYL, gloss(0xffe08a, { emissive: 0xffd76a, emissiveIntensity: 0.85, transparent: true, opacity: 0.55 }), 0, 1.4, 0, 0.12, 2.2, 0.12);
  put(g, SPHERE, cartoonMats.gold, 0, 2.5, 0, 0.18, 0.18, 0.18);
  return g;
}

export function makeWaterSparkles() {
  const count = 180;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 70;
    positions[i * 3 + 1] = -0.18;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 70;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.18,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.userData.sparkle = true;
  return points;
}

export const MACARON = {
  sky: 0xbde8ff,
  butter: 0xffea94,
  mint: 0xa8f0cf,
  coral: 0xffc4d6,
  lavender: 0xdac4ff,
  peach: 0xf8dfba,
};

const DISTRICT_MACARON = [MACARON.coral, MACARON.sky, MACARON.butter, MACARON.mint];

export function makeCartoonHospital() {
  const g = new THREE.Group();
  put(g, roundedGeom(3.4, 3.1, 0.16, 0.28), gloss(0xe8f6ef, { roughness: 0.34 }), 0, 0.02, 0);
  put(g, roundedGeom(2.5, 2.2, 1.35, 0.22), gloss(0xf7fffb, { roughness: 0.24, clearcoat: 0.8 }), 0, 0.12, 0);
  put(g, roundedGeom(2.7, 2.4, 0.16, 0.18), gloss(0x7ed0b8, { roughness: 0.28 }), 0, 1.46, 0);
  put(g, roundedGeom(0.22, 0.08, 0.9, 0.04), gloss(0xe23b4a, { roughness: 0.28 }), 0, 0.78, 1.12);
  put(g, roundedGeom(0.9, 0.08, 0.22, 0.04), gloss(0xe23b4a, { roughness: 0.28 }), 0, 1.12, 1.12);
  put(g, roundedGeom(0.7, 0.08, 0.7, 0.08), gloss(0xffffff), 0, 1.72, 0);
  put(g, roundedGeom(0.16, 0.06, 0.5, 0.03), gloss(0xe23b4a), 0, 1.78, 0.04);
  put(g, roundedGeom(0.5, 0.06, 0.16, 0.03), gloss(0xe23b4a), 0, 1.95, 0.04);
  put(g, roundedGeom(0.7, 0.08, 0.9, 0.08), gloss(0x8fd4c4), 0, 0.18, 1.18);
  return g;
}

export function makeCartoonPrison() {
  const g = new THREE.Group();
  put(g, roundedGeom(3.4, 3.1, 0.16, 0.28), gloss(0x8b9098, { roughness: 0.5 }), 0, 0.02, 0);
  put(g, roundedGeom(2.45, 2.15, 1.28, 0.18), gloss(0x6d7380, { roughness: 0.46, clearcoat: 0.25 }), 0, 0.12, 0);
  put(g, roundedGeom(2.65, 2.35, 0.14, 0.16), gloss(0x4d5560, { roughness: 0.4 }), 0, 1.4, 0);
  for (let i = -3; i <= 3; i++) {
    put(g, CYL, gloss(0x2c3340, { metalness: 0.55, roughness: 0.32 }), i * 0.28, 0.72, 1.12, 0.035, 1.05, 0.035);
  }
  put(g, roundedGeom(2.1, 0.08, 0.08, 0.03), gloss(0x2c3340, { metalness: 0.5 }), 0, 1.18, 1.12);
  put(g, roundedGeom(0.55, 0.08, 0.7, 0.06), gloss(0x3a424c), 0, 0.18, 1.16);
  return g;
}

export function makeCartoonDog() {
  const g = new THREE.Group();
  const fur = gloss(0xc9844a, { roughness: 0.4, clearcoat: 0.35 });
  put(g, SPHERE, fur, 0, 0.28, 0, 0.28, 0.22, 0.38);
  put(g, SPHERE, fur, 0, 0.42, 0.28, 0.2, 0.18, 0.2);
  put(g, SPHERE, gloss(0x2a1c16), 0.08, 0.46, 0.42, 0.035, 0.04, 0.03);
  put(g, SPHERE, gloss(0x2a1c16), -0.08, 0.46, 0.42, 0.035, 0.04, 0.03);
  put(g, SPHERE, gloss(0x3a2418), 0, 0.38, 0.46, 0.05, 0.04, 0.05);
  put(g, CONE, fur, 0.1, 0.58, 0.22, 0.07, 0.12, 0.05);
  put(g, CONE, fur, -0.1, 0.58, 0.22, 0.07, 0.12, 0.05);
  put(g, CYL, fur, 0.12, 0.12, 0.16, 0.05, 0.22, 0.05);
  put(g, CYL, fur, -0.12, 0.12, 0.16, 0.05, 0.22, 0.05);
  put(g, CYL, fur, 0.12, 0.12, -0.16, 0.05, 0.22, 0.05);
  put(g, CYL, fur, -0.12, 0.12, -0.16, 0.05, 0.22, 0.05);
  put(g, CYL, fur, 0, 0.34, -0.38, 0.04, 0.22, 0.04);
  g.userData.bob = true;
  return g;
}

export function roadColorFor(tile) {
  if (!tile) return MACARON.peach;
  if (tile.kind === "start") return MACARON.coral;
  if (tile.kind === "bank" || tile.kind === "lottery" || tile.kind === "bonus") return MACARON.butter;
  if (tile.kind === "shop" || tile.kind === "park" || tile.kind === "points") return MACARON.mint;
  if (tile.kind === "fate" || tile.kind === "news" || tile.kind === "chance" || tile.kind === "magic") return MACARON.lavender;
  if (tile.kind === "penalty") return 0xc5c9d1;
  if (tile.kind === "cardtile") return 0x9ec4f5;
  if (tile.kind === "minigame") return 0xffc4a8;
  if (tile.kind === "hospital" || tile.kind === "jail" || tile.kind === "exit") return MACARON.peach;
  if (tile.kind === "tax" || tile.kind === "stock") return MACARON.sky;
  return DISTRICT_MACARON[tile.district] || MACARON.peach;
}

export const ROAD_COLORS = {
  property: MACARON.coral,
  start: MACARON.coral,
  bank: MACARON.butter,
  lottery: MACARON.butter,
  shop: MACARON.mint,
  fate: MACARON.lavender,
  news: MACARON.lavender,
  chance: MACARON.lavender,
  park: MACARON.mint,
  hospital: MACARON.peach,
  jail: MACARON.peach,
  tax: MACARON.sky,
  stock: MACARON.sky,
};
