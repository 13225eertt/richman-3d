/** Original 3D city board. Procedural meshes only — no external models. */

import * as THREE from "three";
import { GROUPS, TILES } from "./data.js";
import { tileXY, wait } from "./util.js";

const SPAN = 2.55;
const LOOKS = {
  shu: { coat: 0xb4333a, pants: 0x2a3140, skin: 0xe2b394, hair: 0x2a1c16, accent: 0xf0d7a2, build: 0.92, hairStyle: "long" },
  fu: { coat: 0x2f7d57, pants: 0x3d4654, skin: 0xd7a57c, hair: 0x1d1a17, accent: 0xd9c7a2, build: 1.08, hairStyle: "cap" },
  qian: { coat: 0xc4892a, pants: 0x2c3344, skin: 0xc9956c, hair: 0x241910, accent: 0xf2e2b8, build: 1.12, hairStyle: "short" },
  lin: { coat: 0x2f5f9a, pants: 0x243044, skin: 0xe0b08c, hair: 0x3a2a22, accent: 0xe7eef8, build: 0.96, hairStyle: "bob" },
};

const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  sphere: new THREE.SphereGeometry(1, 14, 12),
  cone: new THREE.ConeGeometry(1, 1, 10),
  plane: new THREE.PlaneGeometry(1, 1),
};

const matCache = new Map();
function mat(color, extra = {}) {
  const key = `${color}|${extra.roughness ?? 0.72}|${extra.metalness ?? 0.04}|${extra.emissive ?? 0}|${extra.map ? "m" : ""}|${extra.transparent ? 1 : 0}`;
  if (!matCache.has(key)) {
    matCache.set(
      key,
      new THREE.MeshStandardMaterial({
        color,
        roughness: extra.roughness ?? 0.72,
        metalness: extra.metalness ?? 0.04,
        emissive: extra.emissive ?? 0x000000,
        emissiveIntensity: extra.emissiveIntensity ?? 1,
        map: extra.map || null,
        transparent: !!extra.transparent,
        opacity: extra.opacity ?? 1,
      }),
    );
  }
  return matCache.get(key);
}

function mesh(geometry, material, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(geometry, material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function addBox(parent, color, sx, sy, sz, x, y, z, extra) {
  const m = mesh(geo.box, mat(color, extra), sx, sy, sz, x, y, z);
  parent.add(m);
  return m;
}

export function worldOf(index) {
  const { c, r } = tileXY(index);
  return new THREE.Vector3((c - 6) * SPAN, 0, (r - 6) * SPAN);
}

function windowMap() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#cbb89a";
  g.fillRect(0, 0, 64, 128);
  for (let y = 8; y < 120; y += 18) {
    for (let x = 6; x < 58; x += 14) {
      g.fillStyle = "#8eb7cc";
      g.fillRect(x, y, 8, 10);
      g.fillStyle = "rgba(255,255,255,.35)";
      g.fillRect(x, y, 8, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function glassMap() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#6f93a8";
  g.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 124; y += 10) {
    g.fillStyle = "rgba(220,240,255,.55)";
    g.fillRect(0, y, 64, 4);
    g.fillStyle = "rgba(20,40,55,.35)";
    g.fillRect(0, y + 4, 64, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function pipTexture(n) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#f4efe6";
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = "#1c1714";
  const spots = {
    1: [[64, 64]],
    2: [[36, 36], [92, 92]],
    3: [[36, 36], [64, 64], [92, 92]],
    4: [[36, 36], [92, 36], [36, 92], [92, 92]],
    5: [[36, 36], [92, 36], [64, 64], [36, 92], [92, 92]],
    6: [[36, 32], [92, 32], [36, 64], [92, 64], [36, 96], [92, 96]],
  };
  for (const [x, y] of spots[n]) {
    g.beginPath();
    g.arc(x, y, 11, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function labelSprite(text, sub) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 96;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(18, 22, 28, .72)";
  g.fillRect(8, 16, 240, 64);
  g.fillStyle = "#f7f1e6";
  g.font = "600 28px sans-serif";
  g.textAlign = "center";
  g.fillText(text, 128, 46);
  if (sub) {
    g.font = "22px sans-serif";
    g.fillStyle = "#e4d3b0";
    g.fillText(sub, 128, 72);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  spr.scale.set(1.7, 0.64, 1);
  spr.position.y = 1.35;
  return spr;
}

function makeCharacter(lookId, color) {
  const look = LOOKS[lookId] || LOOKS.shu;
  const g = new THREE.Group();
  const skin = mat(look.skin, { roughness: 0.55 });
  const coat = mat(look.coat, { roughness: 0.48 });
  const pants = mat(look.pants, { roughness: 0.7 });
  const hair = mat(look.hair, { roughness: 0.6 });
  const shoe = mat(0x1a1c20, { roughness: 0.4, metalness: 0.15 });
  const w = look.build;
  g.add(mesh(geo.box, pants, 0.16 * w, 0.42, 0.18, -0.12 * w, 0.28, 0));
  g.add(mesh(geo.box, pants, 0.16 * w, 0.42, 0.18, 0.12 * w, 0.28, 0));
  g.add(mesh(geo.box, shoe, 0.18 * w, 0.08, 0.28, -0.12 * w, 0.05, 0.04));
  g.add(mesh(geo.box, shoe, 0.18 * w, 0.08, 0.28, 0.12 * w, 0.05, 0.04));
  g.add(mesh(geo.box, coat, 0.46 * w, 0.52, 0.28, 0, 0.72, 0));
  g.add(mesh(geo.box, coat, 0.12, 0.42, 0.12, -0.3 * w, 0.7, 0));
  g.add(mesh(geo.box, coat, 0.12, 0.42, 0.12, 0.3 * w, 0.7, 0));
  g.add(mesh(geo.sphere, skin, 0.16, 0.18, 0.16, 0, 1.14, 0));
  if (look.hairStyle === "long") {
    g.add(mesh(geo.sphere, hair, 0.18, 0.16, 0.18, 0, 1.22, -0.02));
    g.add(mesh(geo.box, hair, 0.16, 0.34, 0.1, 0, 1.02, -0.12));
  } else if (look.hairStyle === "cap") {
    g.add(mesh(geo.sphere, hair, 0.17, 0.1, 0.17, 0, 1.24, 0));
    g.add(mesh(geo.cyl, mat(look.coat), 0.2, 0.08, 0.2, 0, 1.3, 0));
    g.add(mesh(geo.box, mat(look.coat), 0.22, 0.03, 0.16, 0, 1.26, 0.14));
  } else if (look.hairStyle === "bob") {
    g.add(mesh(geo.sphere, hair, 0.19, 0.16, 0.18, 0, 1.2, -0.01));
    g.add(mesh(geo.box, hair, 0.34, 0.16, 0.12, 0, 1.08, -0.08));
  } else {
    g.add(mesh(geo.sphere, hair, 0.17, 0.12, 0.17, 0, 1.24, -0.01));
    g.add(mesh(geo.box, mat(0x1a1e24, { metalness: 0.6, roughness: 0.2 }), 0.28, 0.06, 0.08, 0, 1.16, 0.14));
  }
  const badge = mesh(geo.cyl, mat(new THREE.Color(color).getHex(), { metalness: 0.35, roughness: 0.35 }), 0.08, 0.03, 0.08, 0.12, 0.86, 0.15);
  g.add(badge);
  g.userData.baseY = 0;
  g.scale.setScalar(1.35);
  return g;
}

function fencePlot(parent, color) {
  const post = mat(0x8a8175, { roughness: 0.8 });
  for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
    parent.add(mesh(geo.box, post, 0.06, 0.42, 0.06, x, 0.28, z));
  }
  parent.add(mesh(geo.box, post, 1.46, 0.04, 0.04, 0, 0.4, -0.7));
  parent.add(mesh(geo.box, post, 1.46, 0.04, 0.04, 0, 0.4, 0.7));
  parent.add(mesh(geo.box, post, 0.04, 0.04, 1.46, -0.7, 0.4, 0));
  parent.add(mesh(geo.box, post, 0.04, 0.04, 1.46, 0.7, 0.4, 0));
  if (color) parent.add(mesh(geo.box, mat(color, { roughness: 0.45 }), 0.28, 0.18, 0.04, 0.42, 0.62, 0.7));
}

function villa(parent, wall, roof) {
  addBox(parent, wall, 1.15, 0.72, 1.05, 0, 0.48, 0, { map: null, roughness: 0.78 });
  const roofMesh = mesh(geo.cone, mat(roof, { roughness: 0.65 }), 0.95, 0.42, 0.95, 0, 1.02, 0);
  roofMesh.rotation.y = Math.PI / 4;
  parent.add(roofMesh);
  addBox(parent, 0x5c4030, 0.22, 0.38, 0.04, 0, 0.32, 0.54);
  addBox(parent, 0x9ec4d6, 0.22, 0.2, 0.03, -0.32, 0.52, 0.54, { roughness: 0.15, metalness: 0.2 });
  addBox(parent, 0x9ec4d6, 0.22, 0.2, 0.03, 0.32, 0.52, 0.54, { roughness: 0.15, metalness: 0.2 });
}

function midrise(parent, wall, win) {
  addBox(parent, wall, 1.2, 1.7, 1.1, 0, 0.95, 0, { roughness: 0.7 });
  for (let row = 0; row < 3; row++) {
    for (let col = -1; col <= 1; col++) {
      addBox(parent, 0x8eb4c6, 0.22, 0.24, 0.03, col * 0.32, 0.45 + row * 0.46, 0.56, { roughness: 0.12, metalness: 0.25 });
    }
    addBox(parent, 0xd5d0c6, 1.05, 0.04, 0.16, 0, 0.28 + row * 0.46, 0.62, { roughness: 0.5 });
  }
  addBox(parent, 0x6d675e, 1.28, 0.08, 1.18, 0, 1.84, 0);
  addBox(parent, 0x8d8880, 0.28, 0.16, 0.22, 0.3, 1.96, -0.2, { metalness: 0.4, roughness: 0.4 });
  void win;
}

function tower(parent, accent) {
  const glass = mat(0x8fb4c8, { roughness: 0.18, metalness: 0.55, map: glassMap() });
  const body = mesh(geo.box, glass, 1.05, 3.3, 1.05, 0, 1.75, 0);
  parent.add(body);
  addBox(parent, 0xd8dde2, 1.12, 0.08, 1.12, 0, 3.44, 0, { metalness: 0.45, roughness: 0.3 });
  addBox(parent, accent, 1.08, 0.1, 1.08, 0, 2.4, 0, { emissive: accent, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.2 });
  addBox(parent, 0xcfd6dc, 0.08, 0.55, 0.08, 0, 3.75, 0, { metalness: 0.7, roughness: 0.25 });
  addBox(parent, accent, 0.42, 0.22, 0.04, 0, 3.15, 0.55, { emissive: accent, emissiveIntensity: 0.45 });
}

function landmark(kind) {
  const g = new THREE.Group();
  if (kind === "start") {
    addBox(g, 0xb9b1a4, 0.28, 1.5, 0.28, -0.7, 0.85, 0);
    addBox(g, 0xb9b1a4, 0.28, 1.5, 0.28, 0.7, 0.85, 0);
    addBox(g, 0x8e2430, 1.7, 0.28, 0.34, 0, 1.62, 0, { roughness: 0.45 });
    addBox(g, 0xe6c98a, 1.2, 0.08, 0.08, 0, 1.62, 0.18, { metalness: 0.4, roughness: 0.3 });
  } else if (kind === "bank") {
    addBox(g, 0xd9d3c7, 1.5, 0.9, 1.15, 0, 0.55, 0);
    addBox(g, 0xcfc6b6, 1.7, 0.12, 1.3, 0, 1.06, 0);
    for (const x of [-0.48, -0.16, 0.16, 0.48]) g.add(mesh(geo.cyl, mat(0xe7e1d6, { roughness: 0.4 }), 0.07, 0.7, 0.07, x, 0.5, 0.62));
    const ped = mesh(geo.cone, mat(0xc4b8a4), 0.7, 0.28, 0.35, 0, 1.26, 0.1);
    ped.rotation.y = Math.PI / 4;
    g.add(ped);
  } else if (kind === "shop") {
    addBox(g, 0xcfc3b2, 1.35, 0.85, 1.05, 0, 0.52, 0);
    addBox(g, 0x6d4c7d, 1.5, 0.08, 0.45, 0, 0.98, 0.4, { roughness: 0.5 });
    addBox(g, 0x8eb4c6, 0.7, 0.4, 0.03, 0, 0.5, 0.54, { roughness: 0.15, metalness: 0.2 });
  } else if (kind === "hospital") {
    addBox(g, 0xe7eef2, 1.3, 1.15, 1.05, 0, 0.68, 0, { roughness: 0.45 });
    addBox(g, 0xc43b4a, 0.16, 0.55, 0.06, 0, 0.85, 0.55);
    addBox(g, 0xc43b4a, 0.5, 0.16, 0.06, 0, 0.85, 0.55);
  } else if (kind === "jail") {
    addBox(g, 0x8d9096, 1.4, 0.9, 1.15, 0, 0.55, 0, { roughness: 0.8 });
    for (let i = -2; i <= 2; i++) g.add(mesh(geo.cyl, mat(0x4d5560, { metalness: 0.55, roughness: 0.35 }), 0.025, 0.7, 0.025, i * 0.18, 0.5, 0.6));
    addBox(g, 0x5c6570, 1.5, 0.08, 1.25, 0, 1.04, 0);
  } else if (kind === "tax") {
    addBox(g, 0xc8c2b6, 1.4, 1.05, 1.1, 0, 0.62, 0);
    addBox(g, 0x5c5348, 1.55, 0.1, 1.22, 0, 1.18, 0);
    addBox(g, 0x8eb4c6, 0.28, 0.4, 0.03, 0, 0.55, 0.56, { roughness: 0.15 });
  } else if (kind === "stock") {
    addBox(g, 0xd5cfc4, 1.35, 1.2, 1.05, 0, 0.7, 0);
    addBox(g, 0x1f6f4a, 0.9, 0.45, 0.04, 0, 0.85, 0.54, { emissive: 0x145c38, emissiveIntensity: 0.25 });
    addBox(g, 0xe7c27a, 0.08, 0.28, 0.05, -0.2, 0.82, 0.57);
    addBox(g, 0xe7c27a, 0.08, 0.4, 0.05, 0.05, 0.9, 0.57);
    addBox(g, 0xe7c27a, 0.08, 0.22, 0.05, 0.28, 0.78, 0.57);
  } else if (kind === "lottery") {
    addBox(g, 0xd7cfc3, 1.1, 0.8, 0.95, 0, 0.5, 0);
    addBox(g, 0xa33b62, 1.25, 0.1, 0.4, 0, 0.95, 0.28);
    g.add(mesh(geo.sphere, mat(0xf0d48a, { metalness: 0.45, roughness: 0.3 }), 0.16, 0.16, 0.16, 0.28, 0.7, 0.4));
  } else if (kind === "park") {
    g.add(mesh(geo.cyl, mat(0x6b4a32), 0.08, 0.45, 0.08, -0.25, 0.3, 0.1));
    g.add(mesh(geo.cone, mat(0x2f6d3c, { roughness: 0.85 }), 0.42, 0.7, 0.42, -0.25, 0.8, 0.1));
    g.add(mesh(geo.cyl, mat(0x6b4a32), 0.07, 0.38, 0.07, 0.35, 0.26, -0.15));
    g.add(mesh(geo.cone, mat(0x3d7d48, { roughness: 0.85 }), 0.34, 0.58, 0.34, 0.35, 0.68, -0.15));
    addBox(g, 0x8a6a45, 0.55, 0.06, 0.18, 0.05, 0.22, 0.45);
  } else if (kind === "fate" || kind === "news") {
    addBox(g, 0xd5d0c6, 1.15, 0.16, 1.15, 0, 0.16, 0);
    addBox(g, kind === "news" ? 0x2c5f8a : 0x1d6b60, 0.7, 0.9, 0.08, 0, 0.7, 0);
    addBox(g, 0xf3efe6, 0.5, 0.55, 0.02, 0, 0.72, 0.05);
  } else {
    addBox(g, 0xcfc6b8, 1.1, 0.7, 1.0, 0, 0.45, 0);
  }
  return g;
}

function makeRoadblock() {
  const g = new THREE.Group();
  addBox(g, 0xd8d2c8, 0.08, 0.55, 0.08, -0.38, 0.32, 0);
  addBox(g, 0xd8d2c8, 0.08, 0.55, 0.08, 0.38, 0.32, 0);
  addBox(g, 0xf2f0ea, 0.95, 0.16, 0.08, 0, 0.48, 0);
  addBox(g, 0xc44536, 0.28, 0.16, 0.09, -0.28, 0.48, 0);
  addBox(g, 0xc44536, 0.28, 0.16, 0.09, 0.28, 0.48, 0);
  return g;
}

function makeMine(bomb) {
  const g = new THREE.Group();
  if (bomb) {
    g.add(mesh(geo.sphere, mat(0x2a2e33, { metalness: 0.65, roughness: 0.28 }), 0.22, 0.22, 0.22, 0, 0.24, 0));
    const light = mesh(geo.sphere, mat(0xff3b30, { emissive: 0xff2a22, emissiveIntensity: 1.4, roughness: 0.3 }), 0.05, 0.05, 0.05, 0, 0.46, 0);
    light.userData.blink = true;
    g.add(light);
  } else {
    g.add(mesh(geo.cyl, mat(0x3e4650, { metalness: 0.7, roughness: 0.3 }), 0.2, 0.08, 0.2, 0, 0.08, 0));
    const light = mesh(geo.sphere, mat(0xffcc4d, { emissive: 0xffb020, emissiveIntensity: 1.2 }), 0.045, 0.045, 0.045, 0, 0.16, 0);
    light.userData.blink = true;
    g.add(light);
  }
  return g;
}

function makeMonster() {
  const g = new THREE.Group();
  g.add(mesh(geo.sphere, mat(0x5b3d78, { roughness: 0.55 }), 0.38, 0.32, 0.34, 0, 0.42, 0));
  g.add(mesh(geo.sphere, mat(0x6d4c8c, { roughness: 0.5 }), 0.22, 0.2, 0.22, 0, 0.78, 0.05));
  g.add(mesh(geo.sphere, mat(0xf2e6a8, { emissive: 0xc8b45a, emissiveIntensity: 0.4 }), 0.05, 0.05, 0.05, -0.08, 0.82, 0.22));
  g.add(mesh(geo.sphere, mat(0xf2e6a8, { emissive: 0xc8b45a, emissiveIntensity: 0.4 }), 0.05, 0.05, 0.05, 0.08, 0.82, 0.22));
  g.add(mesh(geo.box, mat(0x4a3264), 0.12, 0.28, 0.12, -0.22, 0.16, 0.05));
  g.add(mesh(geo.box, mat(0x4a3264), 0.12, 0.28, 0.12, 0.22, 0.16, 0.05));
  return g;
}

export function createCityScene(canvas, hooks = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8eb7d4);
  scene.fog = new THREE.Fog(0x8eb7d4, 46, 92);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 160);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xfff4de, 0x6d8a62, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d2, 2.15);
  sun.position.set(18, 28, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 70;
  sun.shadow.camera.left = -28;
  sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 28;
  sun.shadow.camera.bottom = -28;
  sun.shadow.bias = -0.0008;
  scene.add(sun);

  const winTex = windowMap();
  const glassTex = glassMap();

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), mat(0x6f9458, { roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const roadMat = mat(0x3a3f46, { roughness: 0.88 });
  const lineMat = mat(0xe7e2d6, { roughness: 0.6 });
  const roadR = 6 * SPAN - 1.55;
  const roadW = 1.7;
  const roadLen = roadR * 2 + roadW;
  const roads = [
    [roadLen, 0.06, roadW, 0, 0.03, roadR],
    [roadLen, 0.06, roadW, 0, 0.03, -roadR],
    [roadW, 0.06, roadLen, roadR, 0.03, 0],
    [roadW, 0.06, roadLen, -roadR, 0.03, 0],
  ];
  for (const [sx, sy, sz, x, y, z] of roads) scene.add(mesh(geo.box, roadMat, sx, sy, sz, x, y, z));
  for (let i = -5; i <= 5; i++) {
    scene.add(mesh(geo.box, lineMat, 0.55, 0.02, 0.08, i * 1.7, 0.07, roadR));
    scene.add(mesh(geo.box, lineMat, 0.55, 0.02, 0.08, i * 1.7, 0.07, -roadR));
    scene.add(mesh(geo.box, lineMat, 0.08, 0.02, 0.55, roadR, 0.07, i * 1.7));
    scene.add(mesh(geo.box, lineMat, 0.08, 0.02, 0.55, -roadR, 0.07, i * 1.7));
  }
  for (const [x, z, rot] of [[roadR, roadR, 0], [roadR, -roadR, 0], [-roadR, roadR, 0], [-roadR, -roadR, 0]]) {
    for (let k = -2; k <= 2; k++) {
      const stripe = mesh(geo.box, lineMat, 0.16, 0.025, 1.15, x + k * 0.28, 0.075, z);
      stripe.rotation.y = rot;
      scene.add(stripe);
    }
  }

  const plaza = mesh(geo.cyl, mat(0xcfc6b6, { roughness: 0.7 }), 3.4, 0.08, 3.4, 0, 0.05, 0);
  scene.add(plaza);
  scene.add(mesh(geo.cyl, mat(0x6ea0b5, { roughness: 0.2, metalness: 0.15 }), 1.15, 0.12, 1.15, 0, 0.14, 0));
  scene.add(mesh(geo.cyl, mat(0xd9d3c8, { roughness: 0.4 }), 0.18, 0.7, 0.18, 0, 0.5, 0));
  scene.add(mesh(geo.sphere, mat(0x9fd0e4, { roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }), 0.28, 0.18, 0.28, 0, 0.95, 0));

  const blockColors = [0xcbbba6, 0xb7c0c6, 0xc4b39a, 0xaeb8b0, 0xd0c4b4];
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const rad = 7.4 + (i % 3) * 0.35;
    const h = 0.9 + (i % 4) * 0.28;
    const b = mesh(geo.box, mat(blockColors[i % blockColors.length], { map: winTex, roughness: 0.62 }), 1.5, h, 1.5, Math.cos(ang) * rad, h / 2, Math.sin(ang) * rad);
    scene.add(b);
  }
  for (let i = 0; i < 10; i++) {
    const x = -6 + (i % 5) * 3;
    const z = i < 5 ? -5.2 : 5.2;
    const h = 1.1 + (i % 3) * 0.25;
    scene.add(mesh(geo.box, mat(0xb9c3c8, { map: glassTex, roughness: 0.28, metalness: 0.35 }), 1.3, h, 1.3, x, h / 2, z));
  }

  const trunk = mat(0x6a4a32, { roughness: 0.9 });
  const leaf = mat(0x2f6a3c, { roughness: 0.85 });
  for (let i = 0; i < 28; i++) {
    const t = i / 28;
    const side = Math.floor(t * 4);
    const u = (t * 4) % 1;
    let x = 0;
    let z = 0;
    const edge = 6 * SPAN + 1.35;
    if (side === 0) { x = -edge + u * edge * 2; z = edge; }
    else if (side === 1) { x = edge; z = edge - u * edge * 2; }
    else if (side === 2) { x = edge - u * edge * 2; z = -edge; }
    else { x = -edge; z = -edge + u * edge * 2; }
    scene.add(mesh(geo.cyl, trunk, 0.07, 0.55, 0.07, x, 0.32, z));
    scene.add(mesh(geo.cone, leaf, 0.38, 0.85, 0.38, x, 0.95, z));
  }
  const lampMetal = mat(0x3c424a, { metalness: 0.55, roughness: 0.35 });
  const lampGlow = mat(0xffe2a8, { emissive: 0xffd48a, emissiveIntensity: 0.8, roughness: 0.3 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2;
    const r = 6 * SPAN - 2.5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    scene.add(mesh(geo.cyl, lampMetal, 0.04, 1.3, 0.04, x, 0.7, z));
    scene.add(mesh(geo.sphere, lampGlow, 0.1, 0.1, 0.1, x, 1.4, z));
  }

  const tileRoots = [];
  const pads = [];
  for (const tile of TILES) {
    const root = new THREE.Group();
    const p = worldOf(tile.index);
    root.position.copy(p);
    const groupColor = tile.kind === "property" ? new THREE.Color(GROUPS[tile.group].color).getHex() : 0xd8d0c4;
    const pad = mesh(geo.box, mat(0xe4ddd2, { roughness: 0.78 }), 2.15, 0.12, 2.15, 0, 0.08, 0);
    pad.userData.index = tile.index;
    root.add(pad);
    pads.push(pad);
    if (tile.kind === "property") root.add(mesh(geo.box, mat(groupColor, { roughness: 0.5 }), 2.15, 0.05, 0.18, 0, 0.16, -0.98));
    const curb = mesh(geo.box, mat(0xc8c0b4, { roughness: 0.8 }), 2.28, 0.08, 2.28, 0, 0.02, 0);
    curb.receiveShadow = true;
    root.add(curb);
    const label = labelSprite(tile.city || tile.name, tile.city ? tile.name : "");
    root.add(label);
    const content = new THREE.Group();
    root.add(content);
    scene.add(root);
    tileRoots.push({ root, content, pad, label, key: "" });
  }

  const actors = new THREE.Group();
  scene.add(actors);
  const items = new THREE.Group();
  scene.add(items);
  const fx = new THREE.Group();
  scene.add(fx);

  const diceGroup = new THREE.Group();
  diceGroup.scale.setScalar(1.45);
  camera.add(diceGroup);
  const dice = [];
  const faceOrder = [1, 6, 2, 5, 3, 4];
  for (let d = 0; d < 2; d++) {
    const materials = faceOrder.map((n) => new THREE.MeshStandardMaterial({ map: pipTexture(n), roughness: 0.35, metalness: 0.05 }));
    const die = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), materials);
    die.castShadow = true;
    die.visible = false;
    diceGroup.add(die);
    dice.push(die);
  }

  const cam = { yaw: 0.85, pitch: 0.72, dist: 16, follow: true, tx: 0, ty: 0.4, tz: 0 };
  const pointers = new Map();
  let pinch = null;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pick = null;
  let animLock = false;
  const tokenMap = new Map();
  let monsterMesh = null;
  let lastState = null;
  const bursts = [];

  function resize() {
    const w = canvas.clientWidth || canvas.parentElement.clientWidth;
    const h = canvas.clientHeight || canvas.parentElement.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function applyCamera() {
    const cp = Math.cos(cam.pitch);
    camera.position.set(
      cam.tx + Math.sin(cam.yaw) * cp * cam.dist,
      cam.ty + Math.sin(cam.pitch) * cam.dist,
      cam.tz + Math.cos(cam.yaw) * cp * cam.dist,
    );
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    diceGroup.position.set(0, -0.85, -4.4);
  }

  function focus(index, immediate) {
    const p = worldOf(index);
    if (immediate) {
      cam.tx = p.x;
      cam.tz = p.z;
    } else {
      cam.tx += (p.x - cam.tx) * 0.12;
      cam.tz += (p.z - cam.tz) * 0.12;
    }
    cam.follow = true;
  }

  function setPick(indices) {
    pick = indices ? new Set(indices) : null;
    for (const t of tileRoots) {
      const on = pick && pick.has(t.pad.userData.index);
      t.pad.material = on ? mat(0xb7e0c2, { roughness: 0.45, emissive: 0x1d6b45, emissiveIntensity: 0.25 }) : mat(0xe4ddd2, { roughness: 0.78 });
    }
  }

  function rebuildTile(slot, state, tile) {
    const prop = state.props[tile.index];
    const owner = prop && prop.owner != null ? state.players[prop.owner] : null;
    const key = `${tile.kind}|${prop ? `${prop.owner}:${prop.level}:${prop.mortgaged ? 1 : 0}` : ""}|${owner ? owner.color : ""}`;
    if (slot.key === key) return;
    const prevLevel = slot.level || 0;
    slot.key = key;
    slot.level = prop ? prop.level : 0;
    while (slot.content.children.length) slot.content.remove(slot.content.children[0]);
    const accent = owner ? new THREE.Color(owner.color).getHex() : 0xc8c2b6;
    if (tile.kind === "property") {
      if (!prop || prop.owner == null) fencePlot(slot.content, null);
      else if (prop.mortgaged) {
        fencePlot(slot.content, accent);
        addBox(slot.content, 0x6d675f, 0.5, 0.22, 0.04, 0, 0.7, 0.2);
      } else if (prop.level <= 0) fencePlot(slot.content, accent);
      else if (prop.level === 1) villa(slot.content, 0xd9cfc0, 0x8d4a3a);
      else if (prop.level === 2) midrise(slot.content, 0xd2c6b6);
      else tower(slot.content, accent);
      if (prop && prop.level > prevLevel && prevLevel >= 0 && slot.ready) {
        slot.content.scale.y = 0.15;
        slot.grow = 0.15;
      }
    } else {
      slot.content.add(landmark(tile.kind));
    }
    slot.ready = true;
  }

  function placeToken(player, index, hop) {
    let g = tokenMap.get(player.id);
    if (!g) {
      g = makeCharacter(player.look, player.color);
      tokenMap.set(player.id, g);
      actors.add(g);
    }
    const p = worldOf(index);
    const slot = player.id % 4;
    const ox = (slot % 2 === 0 ? -0.72 : 0.72);
    const oz = (slot < 2 ? -0.7 : 0.7);
    g.position.set(p.x + ox, hop || 0, p.z + oz);
    g.visible = !player.bankrupt;
    return g;
  }

  function syncItems(state) {
    while (items.children.length) items.remove(items.children[0]);
    for (const it of state.items || []) {
      const prop = it.kind === "roadblock" ? makeRoadblock() : makeMine(it.kind === "bomb");
      const p = worldOf(it.tile);
      prop.position.set(p.x + 0.55, 0.16, p.z + 0.55);
      items.add(prop);
    }
    if (state.monster) {
      if (!monsterMesh) {
        monsterMesh = makeMonster();
        scene.add(monsterMesh);
      }
      const p = worldOf(state.monster.pos);
      monsterMesh.position.set(p.x, 0.1, p.z);
      monsterMesh.visible = true;
    } else if (monsterMesh) monsterMesh.visible = false;
  }

  function sync(state) {
    lastState = state;
    for (const tile of TILES) rebuildTile(tileRoots[tile.index], state, tile);
    if (!animLock) {
      for (const player of state.players) placeToken(player, player.pos, 0);
    }
    syncItems(state);
    if (cam.follow && !animLock) {
      const cur = state.players[state.current];
      if (cur) focus(cur.pos, false);
    }
  }

  function burst(index, color) {
    const p = worldOf(index);
    for (let i = 0; i < 14; i++) {
      const m = mesh(geo.sphere, mat(color, { emissive: color, emissiveIntensity: 0.6, roughness: 0.4 }), 0.08, 0.08, 0.08, p.x, 0.4, p.z);
      fx.add(m);
      bursts.push({
        m,
        vx: (Math.random() - 0.5) * 0.12,
        vy: 0.08 + Math.random() * 0.1,
        vz: (Math.random() - 0.5) * 0.12,
        life: 1,
      });
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.32, 24),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(p.x, 0.2, p.z);
    fx.add(ring);
    bursts.push({ m: ring, ring: true, life: 1 });
  }

  async function animateMove(move, fast) {
    if (!move?.path?.length) return;
    animLock = true;
    const player = lastState?.players?.[move.playerId];
    const step = fast ? 70 : 160;
    for (let i = 0; i < move.path.length; i++) {
      const index = move.path[i];
      const g = player ? placeToken(player, index, 0) : null;
      const next = move.path[Math.min(i + 1, move.path.length - 1)];
      if (g && i < move.path.length - 1) {
        const a = worldOf(index);
        const b = worldOf(next);
        g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      }
      const t0 = performance.now();
      while (performance.now() - t0 < step) {
        const u = (performance.now() - t0) / step;
        if (g) g.position.y = Math.sin(u * Math.PI) * 0.38;
        focus(index, false);
        await wait(16);
      }
      if (g) g.position.y = 0;
      const ev = (move.events || []).find((e) => e.at === i);
      if (ev && /炸|雷|爆/.test(ev.text)) burst(index, 0xff7a45);
    }
    if (move.teleport != null && player) {
      placeToken(player, move.teleport, 0);
      burst(move.path[move.path.length - 1], 0xff5533);
      focus(move.teleport, true);
    }
    animLock = false;
    if (lastState) sync(lastState);
  }

  function dieRotation(n) {
    // faceOrder materials: +x 1, -x 6, +y 2, -y 5, +z 3, -z 4
    const e = new THREE.Euler();
    if (n === 2) e.set(0, 0, 0);
    else if (n === 5) e.set(Math.PI, 0, 0);
    else if (n === 1) e.set(0, 0, Math.PI / 2);
    else if (n === 6) e.set(0, 0, -Math.PI / 2);
    else if (n === 3) e.set(-Math.PI / 2, 0, 0);
    else e.set(Math.PI / 2, 0, 0);
    return e;
  }

  async function animateDice(faces, fast) {
    const shown = faces && faces.length ? faces : [1];
    dice.forEach((d, i) => {
      d.visible = i < shown.length;
      d.position.set((i - (shown.length - 1) / 2) * 0.62, 0, 0);
    });
    const ticks = fast ? 8 : 16;
    for (let t = 0; t < ticks; t++) {
      for (const d of dice) {
        if (!d.visible) continue;
        d.rotation.x += 0.45;
        d.rotation.y += 0.32;
        d.position.y = Math.abs(Math.sin(t * 0.7)) * 0.25;
      }
      await wait(fast ? 28 : 42);
    }
    dice.forEach((d, i) => {
      if (!d.visible) return;
      d.rotation.copy(dieRotation(shown[i]));
      d.position.y = 0;
    });
    await wait(fast ? 120 : 380);
    dice.forEach((d) => {
      d.visible = false;
    });
  }

  async function animateMonster(info, fast) {
    if (!info?.path?.length) return;
    if (!monsterMesh) {
      monsterMesh = makeMonster();
      scene.add(monsterMesh);
    }
    monsterMesh.visible = true;
    animLock = true;
    for (const index of info.path) {
      const p = worldOf(index);
      monsterMesh.position.set(p.x, 0.1, p.z);
      burst(index, 0xb388ff);
      focus(index, false);
      await wait(fast ? 50 : 140);
    }
    animLock = false;
  }

  function onPointerDown(e) {
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      pinch = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), yaw: cam.yaw, ang: Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) };
    }
  }
  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      cam.dist = Math.max(8, Math.min(52, cam.dist * (pinch.dist / Math.max(20, dist))));
      cam.yaw = pinch.yaw + (ang - pinch.ang);
      cam.follow = false;
      pinch.dist = dist;
      pinch.ang = ang;
      pinch.yaw = cam.yaw;
      return;
    }
    if (pointers.size === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      if (Math.hypot(dx, dy) < 0.5) return;
      cam.follow = false;
      const pan = cam.dist * 0.0022;
      cam.tx -= Math.cos(cam.yaw) * dx * pan;
      cam.tz += Math.sin(cam.yaw) * dx * pan;
      cam.tx -= Math.sin(cam.yaw) * dy * pan;
      cam.tz -= Math.cos(cam.yaw) * dy * pan;
      canvas.dataset.dragged = "1";
    }
  }
  function onPointerUp(e) {
    const start = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!start) return;
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8 || canvas.dataset.dragged === "1";
    canvas.dataset.dragged = "0";
    if (moved || !hooks.onTile) return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pads, false);
    if (hits[0]) hooks.onTile(hits[0].object.userData.index);
  }
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    cam.dist = Math.max(8, Math.min(52, cam.dist + e.deltaY * 0.01));
  }, { passive: false });

  let raf = 0;
  const startedAt = performance.now();
  function frame() {
    raf = requestAnimationFrame(frame);
    const t = (performance.now() - startedAt) / 1000;
    if (cam.follow && lastState && !animLock) {
      const cur = lastState.players[lastState.current];
      if (cur) focus(cur.pos, false);
    } else if (cam.follow === false) {
      /* manual */
    }
    applyCamera();
    for (const slot of tileRoots) {
      if (slot.grow != null) {
        slot.grow += 0.08;
        slot.content.scale.y = Math.min(1, slot.grow);
        if (slot.grow >= 1) slot.grow = null;
      }
    }
    scene.traverse((obj) => {
      if (obj.userData?.blink && obj.material) obj.material.emissiveIntensity = 0.6 + Math.sin(t * 8) * 0.7;
    });
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life -= 0.03;
      if (b.ring) {
        b.m.scale.multiplyScalar(1.06);
        b.m.material.opacity = Math.max(0, b.life);
      } else {
        b.m.position.x += b.vx;
        b.m.position.y += b.vy;
        b.m.position.z += b.vz;
        b.vy -= 0.006;
      }
      if (b.life <= 0) {
        fx.remove(b.m);
        bursts.splice(i, 1);
      }
    }
    const showLabels = cam.dist < 24;
    for (const slot of tileRoots) slot.label.visible = showLabels;
    renderer.render(scene, camera);
  }

  resize();
  applyCamera();
  frame();
  window.addEventListener("resize", resize);

  return {
    sync,
    animateMove,
    animateDice,
    animateMonster,
    burst,
    setPick,
    recenter(index) {
      cam.dist = 15;
      cam.pitch = 0.72;
      focus(index ?? 0, true);
    },
    overview() {
      cam.follow = false;
      cam.tx = 0;
      cam.tz = 0;
      cam.dist = 46;
      cam.pitch = 0.92;
    },
    resize,
    renderer,
    dispose() {
      cancelAnimationFrame(raf);
      renderer.dispose();
    },
  };
}
