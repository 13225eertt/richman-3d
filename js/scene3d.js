/** Pure 3D stylized cartoon board in the Richman 10 sample-A look. */

import * as THREE from "three";
import { GROUPS, HOSPITAL_EXIT, JAIL_EXIT, LANDMARKS, LINKS, SPIRITS, TILES, isLotAnchor } from "./data.js";
import { forkBranchPath, lotProp } from "./engine.js";
import { LOT_FLOOR_Y, TILE_TOP_Y, placedScenery, tilePose, wait } from "./util.js";
import { applyGuofengTextures, buildProperty, makeArchBridge, makeBoat, makeLantern, makeLotPad, makeLotusPond, makePavilionSilhouette, makeRoadTile, makeRoundTree, makeWillow, mats, waterMaterial } from "./build3d.js";
import { LOOK_ART, SPIRIT_HALO, charUrl, contactShadow, loadGuofeng } from "./guofeng.js";
import { DIE_FACE_ORDER, dieFaceQuaternion, diceBadgeText } from "./dice.js";
import {
  ROAD_COLORS,
  roadColorFor,
  applyPhotoFace,
  makeBanishBeam,
  makeCartoonArrowSign,
  makeCartoonDie,
  makeCartoonDog,
  makeCartoonHospital,
  makeCartoonMine,
  makeCartoonBomb,
  makeCartoonMissile,
  makeCartoonNuke,
  makeCartoonDoll,
  makeCartoonWorker,
  makeCartoonWreckBall,
  makeCartoonPortal,
  makeCartoonZzz,
  makeCartoonShockwave,
  makeCartoonMushroom,
  makeCartoonPrison,
  makeCartoonRoadblock,
  makeCartoonSpirit,
  makeCartoonTurtle,
  makeCartoonVehicle,
  makeChibi,
  makeIslandPad,
  makeWaterSparkles,
} from "./cartoon3d.js";

const SPAN = 2.55;
const LOOKS = {
  shu: {
    coat: 0xc42828, pants: 0x6a1c1c, skin: 0xf0c2a0, hair: 0x2a1a12, accent: 0xf0d48a,
    shoe: 0x3a2218, build: 0.96, hairStyle: "slick", outfit: "qipao",
  },
  fu: {
    coat: 0x2a6a8a, pants: 0x1a3344, skin: 0xe0b089, hair: 0x1a1612, accent: 0xf0d48a,
    shoe: 0x1a1c20, build: 1.04, hairStyle: "slick", outfit: "suit",
  },
  qian: {
    coat: 0x1f8a4a, pants: 0x1d3a28, skin: 0xd4a074, hair: 0x241910, accent: 0xffe08a,
    shoe: 0x2a2218, build: 1.02, hairStyle: "cap", outfit: "jacket",
  },
  lin: {
    coat: 0xa43d78, pants: 0x4a2040, skin: 0xf0c4aa, hair: 0x2a1a22, accent: 0xffe6a8,
    shoe: 0x4a2048, build: 0.94, hairStyle: "bun", outfit: "qipao",
  },
};

const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  sphere: new THREE.SphereGeometry(1, 16, 14),
  cone: new THREE.ConeGeometry(1, 1, 12),
  plane: new THREE.PlaneGeometry(1, 1),
  torus: new THREE.TorusGeometry(1, 0.08, 8, 28),
};

const matCache = new Map();
function mat(color, extra = {}) {
  const key = `${color}|${extra.roughness ?? 0.72}|${extra.metalness ?? 0.04}|${extra.emissive ?? 0}|${extra.emissiveIntensity ?? 1}|${extra.map ? extra.map.uuid : ""}|${extra.transparent ? 1 : 0}|${extra.opacity ?? 1}`;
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
  const p = tilePose(index);
  return new THREE.Vector3(p.x, 0, p.z);
}

export function lotOf(index) {
  const p = tilePose(index);
  return new THREE.Vector3(p.lotX, 0, p.lotZ);
}

function canvasTex(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function windowMap() {
  return canvasTex(64, 128, (g) => {
    g.fillStyle = "#d7c4a4";
    g.fillRect(0, 0, 64, 128);
    for (let y = 8; y < 120; y += 18) {
      for (let x = 6; x < 58; x += 14) {
        g.fillStyle = "#8eb7cc";
        g.fillRect(x, y, 8, 10);
        g.fillStyle = "rgba(255,255,255,.4)";
        g.fillRect(x, y, 8, 3);
      }
    }
  });
}

function glassMap() {
  return canvasTex(64, 128, (g) => {
    g.fillStyle = "#6f93a8";
    g.fillRect(0, 0, 64, 128);
    for (let y = 4; y < 124; y += 10) {
      g.fillStyle = "rgba(220,240,255,.55)";
      g.fillRect(0, y, 64, 4);
      g.fillStyle = "rgba(20,40,55,.35)";
      g.fillRect(0, y + 4, 64, 2);
    }
  });
}

function pipTexture(n) {
  return canvasTex(128, 128, (g) => {
    g.fillStyle = "#fffaf2";
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "#e0b84a";
    g.lineWidth = 10;
    g.strokeRect(6, 6, 116, 116);
    g.fillStyle = n === 1 || n === 4 ? "#d32f2f" : "#1a120c";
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
  });
}

const KIND_FACE = {
  start: { fg: "#c73842", icon: "🚩", title: "起点" },
  bank: { fg: "#8a5a12", icon: "🏦", title: "钱庄" },
  shop: { fg: "#1f8a45", icon: "🏪", title: "商店" },
  fate: { fg: "#1d6dcc", icon: "☯", title: "命运" },
  news: { fg: "#2a6aa8", icon: "✦", title: "新闻" },
  chance: { fg: "#4a2878", icon: "☆", title: "机会" },
  hospital: { fg: "#c43b4a", icon: "✚", title: "医院" },
  jail: { fg: "#2c3340", icon: "牢", title: "监狱" },
  park: { fg: "#2f8a4a", icon: "柳", title: "柳荫" },
  lottery: { fg: "#c49212", icon: "元", title: "元宝" },
  tax: { fg: "#6a5a48", icon: "税", title: "税务" },
  stock: { fg: "#c47a28", icon: "券", title: "证券" },
  bonus: { fg: "#c49212", icon: "¥", title: "加钱" },
  penalty: { fg: "#5c6570", icon: "罚", title: "扣钱" },
  cardtile: { fg: "#1d6dcc", icon: "卡", title: "拾卡" },
  points: { fg: "#c47a28", icon: "券", title: "点券" },
  magic: { fg: "#7a4ea3", icon: "魔", title: "魔法屋" },
  minigame: { fg: "#d45a2a", icon: "玩", title: "小游戏" },
  exit: { fg: "#8a5a12", icon: "出", title: "出口" },
};

function tileFaceMaterial(tex) {
  return new THREE.MeshBasicMaterial({
    map: tex,
    color: 0xffffff,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
}

function paintMark(g, text, x, y, size, fill) {
  g.font = `800 ${size}px "Noto Sans SC", sans-serif`;
  g.lineWidth = Math.max(10, size * 0.16);
  g.strokeStyle = "rgba(255,255,255,0.96)";
  g.strokeText(text, x, y);
  g.fillStyle = fill;
  g.fillText(text, x, y);
}

function tileTexture(tile) {
  const tex = canvasTex(512, 512, (g) => {
    g.clearRect(0, 0, 512, 512);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    const ink = "#241433";
    const marks = {
      start: { icon: "GO", label: "起点 GO", color: "#8a1830" },
      bank: { icon: "$", label: "银行", color: "#6a3a08" },
      lottery: { icon: "$", label: "彩票", color: "#6a3a08" },
      shop: { icon: "商店", label: "商店", color: "#146338" },
      fate: { icon: "♡", label: "命运", color: "#8a2458" },
      news: { icon: "闻", label: "新闻", color: "#2a4a78" },
      chance: { icon: "☆", label: "机会", color: "#4a2878" },
      hospital: { icon: "+", label: "医院", color: "#b42332" },
      jail: { icon: "STOP", label: "监狱", color: "#2c3340" },
      park: { icon: "柳", label: tile.name, color: "#1f6a38" },
      tax: { icon: "税", label: "税务", color: "#6a3a08" },
      stock: { icon: "券", label: "证券", color: "#6a3a08" },
      bonus: { icon: "¥", label: "加钱", color: "#8a5a08" },
      penalty: { icon: "罚", label: "扣钱", color: "#3a4250" },
      cardtile: { icon: "卡", label: "拾卡", color: "#1d4f9a" },
      points: { icon: "券", label: "点券", color: "#8a4a08" },
      magic: { icon: "魔", label: "魔法屋", color: "#5a2a88" },
      minigame: { icon: "玩", label: "小游戏", color: "#a33a18" },
      exit: { icon: "出", label: tile.name, color: "#8a4a08" },
      property: { icon: tile.large ? "◆" : "●", label: tile.large ? "大地" : tile.name, color: ink },
    };
    const mark = marks[tile.kind] || { icon: "?", label: tile.name, color: ink };
    paintMark(g, mark.icon, 256, 188, mark.icon.length > 2 ? 92 : 128, mark.color);
    paintMark(g, mark.label, 256, 348, mark.label.length > 3 ? 58 : 68, mark.color);
  });
  tex.flipY = true;
  tex.needsUpdate = true;
  return tex;
}

function faceTexture(lookId) {
  const look = LOOKS[lookId] || LOOKS.shu;
  return canvasTex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = "#f3c7a6";
    g.beginPath();
    g.ellipse(128, 132, 108, 112, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255,140,140,.35)";
    g.beginPath();
    g.ellipse(78, 158, 18, 10, 0, 0, Math.PI * 2);
    g.ellipse(178, 158, 18, 10, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#2a1c16";
    g.beginPath();
    g.ellipse(92, 118, 16, 22, 0, 0, Math.PI * 2);
    g.ellipse(164, 118, 16, 22, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(98, 110, 6, 0, Math.PI * 2);
    g.arc(170, 110, 6, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#2a1c16";
    g.lineWidth = 6;
    g.beginPath();
    g.arc(128, 150, 28, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
    if (look.outfit === "suit") {
      g.strokeStyle = "#2a3140";
      g.lineWidth = 5;
      g.strokeRect(70, 104, 44, 28);
      g.strokeRect(142, 104, 44, 28);
      g.beginPath();
      g.moveTo(114, 118);
      g.lineTo(142, 118);
      g.stroke();
    }
  });
}

function starTexture(level, color) {
  return canvasTex(256, 96, (g) => {
    g.clearRect(0, 0, 256, 96);
    g.fillStyle = "rgba(12,16,22,.55)";
    roundRect(g, 16, 16, 224, 64, 18);
    g.fill();
    g.fillStyle = color;
    g.font = "700 48px sans-serif";
    g.textAlign = "center";
    g.fillText("★".repeat(Math.max(1, level)), 128, 64);
  });
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function makeSky() {
  const tex = canvasTex(16, 256, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, "#7ec8f8");
    grd.addColorStop(0.42, "#c5ecff");
    grd.addColorStop(1, "#fff4d8");
    g.fillStyle = grd;
    g.fillRect(0, 0, 16, 256);
  });
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(90, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }),
  );
  return sky;
}

function makeCloud() {
  const g = new THREE.Group();
  const cloud = mat(0xffffff, { roughness: 1, transparent: true, opacity: 0.88 });
  g.add(mesh(geo.sphere, cloud, 1.6, 0.7, 1.1, 0, 0, 0));
  g.add(mesh(geo.sphere, cloud, 1.1, 0.55, 0.9, 1.1, -0.05, 0.1));
  g.add(mesh(geo.sphere, cloud, 0.9, 0.5, 0.8, -1.05, -0.04, -0.08));
  return g;
}

function makeTree(x, z, s = 1) {
  const g = new THREE.Group();
  g.add(mesh(geo.cyl, mat(0x6a4a32, { roughness: 0.9 }), 0.08 * s, 0.55 * s, 0.08 * s, 0, 0.28 * s, 0));
  g.add(mesh(geo.sphere, mat(0x2f8a42, { roughness: 0.85 }), 0.42 * s, 0.38 * s, 0.42 * s, 0, 0.72 * s, 0));
  g.add(mesh(geo.sphere, mat(0x3d9a4c, { roughness: 0.85 }), 0.28 * s, 0.26 * s, 0.28 * s, 0.16 * s, 0.86 * s, 0.08 * s));
  g.position.set(x, 0, z);
  return g;
}

function makeFlower(x, z, color) {
  const g = new THREE.Group();
  g.add(mesh(geo.cyl, mat(0x2f7a3a), 0.02, 0.16, 0.02, 0, 0.08, 0));
  g.add(mesh(geo.sphere, mat(color, { roughness: 0.5 }), 0.08, 0.06, 0.08, 0, 0.18, 0));
  g.position.set(x, 0.08, z);
  return g;
}

function makeBench(x, z, rot = 0) {
  const g = new THREE.Group();
  addBox(g, 0x8a5a32, 0.7, 0.06, 0.22, 0, 0.22, 0);
  addBox(g, 0x8a5a32, 0.7, 0.18, 0.05, 0, 0.34, -0.1);
  addBox(g, 0x5a4030, 0.06, 0.2, 0.06, -0.28, 0.1, 0.06);
  addBox(g, 0x5a4030, 0.06, 0.2, 0.06, 0.28, 0.1, 0.06);
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  return g;
}

function makeFerris() {
  const root = new THREE.Group();
  const metal = mat(0xd8dee6, { metalness: 0.45, roughness: 0.3 });
  root.add(mesh(geo.box, mat(0xc45b4a), 0.18, 2.4, 0.18, -0.55, 1.2, 0));
  root.add(mesh(geo.box, mat(0xc45b4a), 0.18, 2.4, 0.18, 0.55, 1.2, 0));
  const wheel = new THREE.Group();
  wheel.position.y = 2.35;
  const rim = new THREE.Mesh(geo.torus, metal);
  rim.scale.set(1.7, 1.7, 1.7);
  wheel.add(rim);
  const colors = [0xff5a6a, 0x4c8dff, 0xffd24a, 0x3dce86, 0xc46dff, 0xff8a3a];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = mesh(geo.box, metal, 0.05, 1.65, 0.05, 0, 0, 0);
    spoke.rotation.z = a;
    wheel.add(spoke);
    const cabin = mesh(geo.box, mat(colors[i % colors.length], { roughness: 0.4 }), 0.28, 0.24, 0.22, Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0);
    cabin.userData.cabin = true;
    wheel.add(cabin);
  }
  root.add(wheel);
  root.userData.wheel = wheel;
  return root;
}

function makeFountain() {
  const g = new THREE.Group();
  g.add(mesh(geo.cyl, mat(0xd9d0c2, { roughness: 0.45 }), 1.35, 0.16, 1.35, 0, 0.12, 0));
  g.add(mesh(geo.cyl, mat(0x6eb4cc, { roughness: 0.18, metalness: 0.12 }), 1.15, 0.1, 1.15, 0, 0.2, 0));
  g.add(mesh(geo.cyl, mat(0xe4ddd2, { roughness: 0.4 }), 0.55, 0.14, 0.55, 0, 0.38, 0));
  g.add(mesh(geo.cyl, mat(0x7ec4d8, { roughness: 0.16 }), 0.42, 0.08, 0.42, 0, 0.46, 0));
  g.add(mesh(geo.cyl, mat(0xd9d3c8, { roughness: 0.35 }), 0.12, 0.7, 0.12, 0, 0.7, 0));
  const spray = mesh(geo.sphere, mat(0xbfe6f4, { roughness: 0.12, transparent: true, opacity: 0.8 }), 0.22, 0.16, 0.22, 0, 1.12, 0);
  spray.userData.spray = true;
  g.add(spray);
  return g;
}

function limb(material, sx, sy, sz) {
  const pivot = new THREE.Group();
  const m = mesh(geo.box, material, sx, sy, sz, 0, -sy / 2, 0);
  pivot.add(m);
  return pivot;
}

function makeMotorcycle(color) {
  return makeCartoonVehicle("moto", color);
}

function makeCar(color) {
  return makeCartoonVehicle("car", color);
}

function makeCharacter(lookId, color) {
  const look = LOOKS[lookId] || LOOKS.shu;
  const root = new THREE.Group();
  const body = new THREE.Group();
  const skin = mat(look.skin, { roughness: 0.55 });
  const coat = mat(look.coat, { roughness: 0.42 });
  const pants = mat(look.pants, { roughness: 0.65 });
  const hair = mat(look.hair, { roughness: 0.55 });
  const shoe = mat(look.shoe, { roughness: 0.4 });
  const w = look.build;

  const legL = limb(pants, 0.16 * w, 0.38, 0.16);
  const legR = limb(pants, 0.16 * w, 0.38, 0.16);
  legL.position.set(-0.12 * w, 0.5, 0);
  legR.position.set(0.12 * w, 0.5, 0);
  legL.add(mesh(geo.box, shoe, 0.18 * w, 0.08, 0.26, 0, -0.4, 0.04));
  legR.add(mesh(geo.box, shoe, 0.18 * w, 0.08, 0.26, 0, -0.4, 0.04));
  body.add(legL, legR);

  body.add(mesh(geo.box, coat, 0.5 * w, 0.46, 0.3, 0, 0.74, 0));
  if (look.outfit === "suit") {
    addBox(body, 0xf4f0e6, 0.16, 0.28, 0.04, 0, 0.78, 0.16);
    addBox(body, 0x8e2430, 0.06, 0.22, 0.03, 0, 0.74, 0.18);
  } else if (look.outfit === "qipao") {
    addBox(body, look.accent, 0.52 * w, 0.08, 0.32, 0, 0.58, 0);
    addBox(body, 0xffe6a8, 0.1, 0.18, 0.04, 0.16, 0.78, 0.16);
  } else if (look.outfit === "hoodie") {
    addBox(body, look.coat, 0.22, 0.16, 0.18, 0, 0.98, -0.08);
  } else {
    addBox(body, 0xfff4ea, 0.18, 0.12, 0.04, 0, 0.9, 0.16);
  }

  const armL = limb(coat, 0.12, 0.36, 0.12);
  const armR = limb(coat, 0.12, 0.36, 0.12);
  armL.position.set(-0.32 * w, 0.92, 0);
  armR.position.set(0.32 * w, 0.92, 0);
  armL.add(mesh(geo.sphere, skin, 0.07, 0.07, 0.07, 0, -0.38, 0));
  armR.add(mesh(geo.sphere, skin, 0.07, 0.07, 0.07, 0, -0.38, 0));
  body.add(armL, armR);

  body.add(mesh(geo.sphere, skin, 0.48, 0.52, 0.46, 0, 1.34, 0));
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.74),
    new THREE.MeshBasicMaterial({ map: faceTexture(lookId), transparent: true }),
  );
  face.position.set(0, 1.34, 0.44);
  body.add(face);

  if (look.hairStyle === "twin") {
    body.add(mesh(geo.sphere, hair, 0.5, 0.28, 0.46, 0, 1.62, -0.02));
    body.add(mesh(geo.sphere, hair, 0.18, 0.22, 0.16, -0.4, 1.36, -0.02));
    body.add(mesh(geo.sphere, hair, 0.18, 0.22, 0.16, 0.4, 1.36, -0.02));
    addBox(body, 0xffd36a, 0.14, 0.1, 0.1, -0.4, 1.52, 0);
    addBox(body, 0xffd36a, 0.14, 0.1, 0.1, 0.4, 1.52, 0);
  } else if (look.hairStyle === "slick") {
    body.add(mesh(geo.sphere, hair, 0.5, 0.22, 0.46, 0, 1.64, -0.02));
  } else if (look.hairStyle === "cap") {
    body.add(mesh(geo.sphere, hair, 0.46, 0.16, 0.42, 0, 1.6, -0.02));
    body.add(mesh(geo.cyl, coat, 0.5, 0.14, 0.5, 0, 1.78, 0));
    addBox(body, look.coat, 0.42, 0.05, 0.28, 0, 1.72, 0.28);
  } else {
    body.add(mesh(geo.sphere, hair, 0.5, 0.26, 0.46, 0, 1.62, -0.02));
    body.add(mesh(geo.sphere, hair, 0.2, 0.2, 0.18, 0, 1.84, -0.1));
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.52, 28),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  root.add(ring);

  const moto = makeMotorcycle(look.coat);
  const car = makeCar(look.coat);
  moto.visible = false;
  car.visible = false;
  root.add(moto, car, body);
  root.userData = { body, legL, legR, armL, armR, moto, car, ring, vehicle: "foot", lookId };
  root.scale.setScalar(0.78);
  return root;
}

function setActorVehicle(actor, vehicle) {
  const kind = vehicle === "car" || vehicle === "moto" ? vehicle : "foot";
  if (actor.userData.vehicle === kind) return;
  if (actor.userData.vehicle && kind !== "foot") actor.userData.summonPop = true;
  actor.userData.vehicle = kind;
  if (actor.userData.moto) actor.userData.moto.visible = kind === "moto";
  if (actor.userData.car) actor.userData.car.visible = kind === "car";
  const body = actor.userData.body;
  if (!body || !actor.userData.legL || !actor.userData.legR || !actor.userData.armL || !actor.userData.armR) return;
  if (kind === "moto") {
    body.position.set(0, 0.42, -0.04);
    body.scale.setScalar(0.92);
    actor.userData.legL.rotation.set(-0.95, 0, 0.42);
    actor.userData.legR.rotation.set(-0.95, 0, -0.42);
    actor.userData.armL.rotation.set(-1.2, 0, 0.18);
    actor.userData.armR.rotation.set(-1.2, 0, -0.18);
  } else if (kind === "car") {
    body.position.set(0, 0.34, -0.08);
    body.scale.setScalar(0.88);
    actor.userData.legL.rotation.set(-1.25, 0, 0.12);
    actor.userData.legR.rotation.set(-1.25, 0, -0.12);
    actor.userData.armL.rotation.set(-1.05, 0, 0.22);
    actor.userData.armR.rotation.set(-1.05, 0, -0.22);
  } else {
    body.position.set(0, 0, 0);
    body.scale.setScalar(1);
    actor.userData.legL.rotation.set(0, 0, 0);
    actor.userData.legR.rotation.set(0, 0, 0);
    actor.userData.armL.rotation.set(0, 0, 0);
    actor.userData.armR.rotation.set(0, 0, 0);
  }
}

function poseWalk(actor, t, moving) {
  if (actor.userData.standee || actor.userData.turtlePawn) return;
  if (!actor.userData.legL || !actor.userData.legR || !actor.userData.armL || !actor.userData.armR) return;
  const kind = actor.userData.vehicle;
  if (kind === "moto" || kind === "car") {
    const ride = kind === "moto" ? actor.userData.moto : actor.userData.car;
    if (ride) {
      ride.position.y = moving ? Math.abs(Math.sin(t * 16)) * 0.035 : Math.sin(t * 3) * 0.01;
      if (moving && ride.userData.wheels) {
        for (const wheel of ride.userData.wheels) wheel.rotation.x += kind === "car" ? 0.42 : 0.5;
      }
    }
    if (actor.userData.body) {
      actor.userData.body.position.y = (kind === "moto" ? 0.42 : 0.34) + (moving ? Math.abs(Math.sin(t * 16)) * 0.03 : 0);
    }
    return;
  }
  const swing = moving ? Math.sin(t * 14) * 0.7 : Math.sin(t * 2.2) * 0.08;
  actor.userData.legL.rotation.x = swing;
  actor.userData.legR.rotation.x = -swing;
  actor.userData.armL.rotation.x = -swing * 0.8;
  actor.userData.armR.rotation.x = swing * 0.8;
  actor.userData.body.position.y = moving ? Math.abs(Math.sin(t * 12)) * 0.08 : Math.sin(t * 2.4) * 0.03;
}

function fencePlot(parent, color) {
  const post = mat(color || 0xc4b49a, { roughness: 0.55 });
  for (const [x, z] of [[-0.78, -0.78], [0.78, -0.78], [-0.78, 0.78], [0.78, 0.78]]) {
    parent.add(mesh(geo.box, post, 0.08, 0.48, 0.08, x, 0.32, z));
  }
  parent.add(mesh(geo.box, post, 1.64, 0.05, 0.05, 0, 0.46, -0.78));
  parent.add(mesh(geo.box, post, 1.64, 0.05, 0.05, 0, 0.46, 0.78));
  parent.add(mesh(geo.box, post, 0.05, 0.05, 1.64, -0.78, 0.46, 0));
  parent.add(mesh(geo.box, post, 0.05, 0.05, 1.64, 0.78, 0.46, 0));
  const sign = canvasTex(256, 96, (g) => {
    g.fillStyle = color ? "#fff8ec" : "#f6e2b0";
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = color || "#9d2430";
    g.font = color ? "700 54px sans-serif" : "800 40px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(color ? "地" : "ON SALE", 128, 50);
  });
  const board = new THREE.Sprite(new THREE.SpriteMaterial({ map: sign, transparent: true }));
  board.scale.set(1.2, 0.48, 1);
  board.position.set(0, 1.2, 0);
  parent.add(board);
}

function villa(parent, wall, roof, accent) {
  addBox(parent, wall, 1.2, 0.78, 1.1, 0, 0.52, 0, { roughness: 0.7 });
  const roofMesh = mesh(geo.cone, mat(roof, { roughness: 0.55 }), 1.02, 0.48, 1.02, 0, 1.12, 0);
  roofMesh.rotation.y = Math.PI / 4;
  parent.add(roofMesh);
  addBox(parent, 0x5c4030, 0.22, 0.4, 0.04, 0, 0.34, 0.56);
  addBox(parent, 0x9ec4d6, 0.22, 0.2, 0.03, -0.34, 0.56, 0.56, { roughness: 0.15, metalness: 0.2 });
  addBox(parent, 0x9ec4d6, 0.22, 0.2, 0.03, 0.34, 0.56, 0.56, { roughness: 0.15, metalness: 0.2 });
  addBox(parent, accent, 1.28, 0.08, 0.28, 0, 0.92, 0.58, { roughness: 0.45 });
  addBox(parent, accent, 0.18, 0.7, 0.04, 0.62, 0.7, 0.2);
}

function midrise(parent, wall, accent) {
  addBox(parent, wall, 1.22, 1.85, 1.12, 0, 1.02, 0, { roughness: 0.62 });
  for (let row = 0; row < 4; row++) {
    for (let col = -1; col <= 1; col++) {
      addBox(parent, 0x8eb4c6, 0.22, 0.22, 0.03, col * 0.32, 0.42 + row * 0.4, 0.57, { roughness: 0.12, metalness: 0.25, emissive: 0x6a90a4, emissiveIntensity: 0.12 });
    }
    addBox(parent, accent, 1.08, 0.04, 0.16, 0, 0.26 + row * 0.4, 0.64, { roughness: 0.45 });
  }
  addBox(parent, 0x6d675e, 1.3, 0.08, 1.2, 0, 1.98, 0);
  addBox(parent, 0x8d8880, 0.28, 0.16, 0.22, 0.32, 2.1, -0.18, { metalness: 0.4, roughness: 0.4 });
  addBox(parent, accent, 0.7, 0.16, 0.04, 0, 1.78, 0.58, { emissive: accent, emissiveIntensity: 0.25 });
}

function tower(parent, accent) {
  const glass = mat(0x8fb4c8, { roughness: 0.16, metalness: 0.55, map: glassMap() });
  parent.add(mesh(geo.box, glass, 1.08, 3.5, 1.08, 0, 1.85, 0));
  addBox(parent, 0xd8dde2, 1.16, 0.08, 1.16, 0, 3.64, 0, { metalness: 0.45, roughness: 0.3 });
  addBox(parent, accent, 1.1, 0.1, 1.1, 0, 2.5, 0, { emissive: accent, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.2 });
  addBox(parent, 0xcfd6dc, 0.08, 0.6, 0.08, 0, 3.98, 0, { metalness: 0.7, roughness: 0.25 });
  addBox(parent, 0x3a424c, 0.7, 0.04, 0.7, 0, 3.7, 0);
  addBox(parent, accent, 0.46, 0.22, 0.04, 0, 3.28, 0.56, { emissive: accent, emissiveIntensity: 0.5 });
}

function landmark(kind) {
  const g = new THREE.Group();
  if (kind === "start") {
    addBox(g, 0xe8dcc8, 0.28, 1.7, 0.28, -0.78, 0.95, 0);
    addBox(g, 0xe8dcc8, 0.28, 1.7, 0.28, 0.78, 0.95, 0);
    addBox(g, 0xc73842, 1.9, 0.32, 0.36, 0, 1.82, 0, { roughness: 0.4 });
    addBox(g, 0xf0d48a, 1.3, 0.08, 0.08, 0, 1.82, 0.2, { metalness: 0.4, roughness: 0.3 });
  } else if (kind === "bank") {
    addBox(g, 0xf0eadc, 1.55, 0.95, 1.2, 0, 0.58, 0);
    addBox(g, 0xe4d8c0, 1.75, 0.12, 1.35, 0, 1.12, 0);
    for (const x of [-0.5, -0.16, 0.16, 0.5]) g.add(mesh(geo.cyl, mat(0xf4efe4, { roughness: 0.35 }), 0.07, 0.75, 0.07, x, 0.52, 0.64));
    g.add(mesh(geo.sphere, mat(0xe0b84a, { metalness: 0.55, roughness: 0.28 }), 0.42, 0.28, 0.42, 0, 1.38, 0));
  } else if (kind === "shop") {
    addBox(g, 0xf0e6d8, 1.4, 0.9, 1.1, 0, 0.55, 0);
    addBox(g, 0x7a4ea3, 1.55, 0.1, 0.5, 0, 1.04, 0.38, { roughness: 0.45 });
    addBox(g, 0xff7ad9, 1.5, 0.06, 0.46, 0, 0.96, 0.4, { emissive: 0xff5ad0, emissiveIntensity: 0.45 });
    addBox(g, 0x8eb4c6, 0.72, 0.42, 0.03, 0, 0.52, 0.56, { roughness: 0.15, metalness: 0.2 });
  } else if (kind === "hospital") {
    addBox(g, 0xf4f8fb, 1.35, 1.25, 1.1, 0, 0.72, 0, { roughness: 0.4 });
    addBox(g, 0xc43b4a, 0.18, 0.62, 0.06, 0, 0.92, 0.57);
    addBox(g, 0xc43b4a, 0.55, 0.18, 0.06, 0, 0.92, 0.57);
    addBox(g, 0xc43b4a, 1.4, 0.08, 1.14, 0, 1.38, 0);
  } else if (kind === "jail") {
    addBox(g, 0x9aa0a8, 1.45, 0.95, 1.18, 0, 0.58, 0, { roughness: 0.75 });
    for (let i = -2; i <= 2; i++) g.add(mesh(geo.cyl, mat(0x4d5560, { metalness: 0.55, roughness: 0.35 }), 0.025, 0.72, 0.025, i * 0.18, 0.52, 0.62));
    addBox(g, 0x5c6570, 1.55, 0.1, 1.28, 0, 1.1, 0);
    addBox(g, 0xf0d48a, 0.3, 0.12, 0.04, 0, 0.85, 0.62);
  } else if (kind === "tax") {
    addBox(g, 0xe4ddd2, 1.45, 1.1, 1.12, 0, 0.65, 0);
    addBox(g, 0x5c5348, 1.6, 0.1, 1.24, 0, 1.24, 0);
    addBox(g, 0x8eb4c6, 0.28, 0.42, 0.03, 0, 0.58, 0.58, { roughness: 0.15 });
  } else if (kind === "stock") {
    addBox(g, 0xefe8dc, 1.4, 1.25, 1.08, 0, 0.72, 0);
    addBox(g, 0x1f6f4a, 0.95, 0.48, 0.04, 0, 0.88, 0.56, { emissive: 0x145c38, emissiveIntensity: 0.35 });
    addBox(g, 0xe7c27a, 0.08, 0.28, 0.05, -0.22, 0.84, 0.59);
    addBox(g, 0xe7c27a, 0.08, 0.42, 0.05, 0.04, 0.92, 0.59);
    addBox(g, 0xe7c27a, 0.08, 0.22, 0.05, 0.28, 0.8, 0.59);
  } else if (kind === "lottery") {
    addBox(g, 0xf3ebe0, 1.15, 0.85, 1.0, 0, 0.52, 0);
    addBox(g, 0xc43b72, 1.3, 0.1, 0.42, 0, 1.0, 0.28);
    g.add(mesh(geo.sphere, mat(0xf0d48a, { metalness: 0.45, roughness: 0.3 }), 0.16, 0.16, 0.16, 0.28, 0.72, 0.42));
  } else if (kind === "park") {
    g.add(makeTree(-0.28, 0.08, 1));
    g.add(makeTree(0.34, -0.12, 0.85));
    addBox(g, 0x8a6a45, 0.55, 0.06, 0.18, 0.05, 0.22, 0.48);
  } else if (kind === "fate" || kind === "news") {
    addBox(g, 0xf0ebe2, 1.2, 0.16, 1.2, 0, 0.16, 0);
    addBox(g, kind === "news" ? 0x2c5f8a : 0x1d6b60, 0.78, 1.0, 0.08, 0, 0.74, 0);
    addBox(g, 0xf7f3ea, 0.56, 0.62, 0.02, 0, 0.76, 0.05);
  } else {
    addBox(g, 0xcfc6b8, 1.1, 0.7, 1.0, 0, 0.45, 0);
  }
  return g;
}

function makeRoadblock() {
  const g = makeCartoonRoadblock();
  g.userData.stripedBarrier = true;
  return g;
}

function makeMine(bomb) {
  return bomb ? makeCartoonBomb() : makeCartoonMine(false);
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

function makeFlag(color) {
  const g = new THREE.Group();
  g.add(mesh(geo.cyl, mat(0xd8d2c8, { metalness: 0.35, roughness: 0.35 }), 0.035, 1.55, 0.035, 0, 0.9, 0));
  const cloth = addBox(g, color, 0.62, 0.38, 0.04, 0.34, 1.48, 0, { roughness: 0.45, emissive: color, emissiveIntensity: 0.18 });
  cloth.userData.flag = true;
  g.position.set(-0.82, 0.12, -0.82);
  return g;
}

const ROAD_FACE = {
  property: { color: 0x6e7c98, text: "" },
  start: { color: 0xf0c14a, text: "2000" },
  bank: { color: 0xf2c14d, text: "$" },
  lottery: { color: 0xf0b429, text: "1000" },
  shop: { color: 0x2ec8d6, text: "SHOP" },
  fate: { color: 0x2ebd6b, text: "命运" },
  park: { color: 0x3dce86, text: "公园" },
  news: { color: 0x9b5cff, text: "★" },
  stock: { color: 0x7a4dff, text: "证券" },
  hospital: { color: 0xff3b3b, text: "BOOM" },
  jail: { color: 0xe23b3b, text: "BOOM" },
  tax: { color: 0xff5a3c, text: "税" },
};

function roadDecal(kind, text) {
  return canvasTex(256, 128, (g) => {
    g.clearRect(0, 0, 256, 128);
    if (kind === "property") {
      g.strokeStyle = "rgba(255,255,255,.95)";
      g.lineWidth = 10;
      g.setLineDash([22, 16]);
      g.beginPath();
      g.moveTo(18, 46);
      g.lineTo(238, 46);
      g.moveTo(18, 82);
      g.lineTo(238, 82);
      g.stroke();
      return;
    }
    g.fillStyle = "#fffdf8";
    g.font = "800 58px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 128, 66);
  });
}

function makeCushion(color) {
  const gloss = { roughness: 0.16, metalness: 0.42 };
  const group = new THREE.Group();
  const body = mesh(geo.sphere, mat(color, gloss), 0.78, 0.32, 1.12, 0, 0.46, 0);
  group.add(body);
  return { group, body };
}

function makeSpirit(id) {
  const g = makeCartoonSpirit(id);
  const good = !["poverty", "badluck", "confusion"].includes(id);
  const name = SPIRITS[id]?.name || (good ? "财神" : "穷神");
  const badgeTex = canvasTex(256, 72, (ctx) => {
    ctx.clearRect(0, 0, 256, 72);
    ctx.fillStyle = good ? "rgba(92, 48, 8, .82)" : "rgba(42, 18, 64, .86)";
    roundRect(ctx, 16, 10, 224, 52, 18);
    ctx.fill();
    ctx.fillStyle = "#fff6d8";
    ctx.font = "800 32px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(name, 128, 38);
  });
  const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthWrite: false }));
  badge.scale.set(0.92, 0.26, 1);
  badge.position.set(0, 1.42, 0);
  g.add(badge);
  void SPIRIT_HALO;
  return g;
}

export function createCityScene(canvas, hooks = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9adfff);
  const boardFog = new THREE.Fog(0xb7e9ff, 280, 560);
  scene.fog = boardFog;
  scene.add(makeSky());

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 720);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xc8e8ff, 0x7cbc88, 0.82);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2b0, 2.85);
  sun.position.set(18, 26, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 70;
  sun.shadow.camera.left = -24;
  sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -24;
  sun.shadow.bias = -0.0008;
  sun.shadow.intensity = 0.78;
  scene.add(sun);
  scene.add(new THREE.AmbientLight(0xffe8cc, 0.2));

  const winTex = windowMap();
  const clouds = [];
  for (let i = 0; i < 7; i++) {
    const cloud = makeCloud();
    cloud.position.set(-18 + i * 6, 11 + (i % 3), -16 + (i % 4) * 3);
    cloud.userData.speed = 0.35 + (i % 3) * 0.12;
    scene.add(cloud);
    clouds.push(cloud);
  }

  const water = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.32;
  scene.add(water);
  const sparkles = makeWaterSparkles();
  scene.add(sparkles);
  let pond = makeLotusPond();
  const centerPond = placedScenery().find((item) => item.id === "center-pond") || { x: 0.15, z: 0.1, scale: 0.72 };
  pond.position.set(centerPond.x, 0.02, centerPond.z);
  pond.scale.setScalar(centerPond.scale || 0.72);
  scene.add(pond);
  const island = makeIslandPad(22.4, 22.4, 0xf2eeff, 0xb48cf2);
  island.position.set(0, -0.08, 0);
  scene.add(island);
  function districtPlatform(indices) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const index of indices) {
      const pose = tilePose(index);
      for (const [x, z] of [[pose.x, pose.z], [pose.lotX, pose.lotZ]]) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
    }
    const pad = 2.35;
    const w = Math.max(6.4, maxX - minX + pad * 2);
    const d = Math.max(6.4, maxZ - minZ + pad * 2);
    const plat = makeIslandPad(w, d, 0xf2eeff, 0xb48cf2);
    plat.position.set((minX + maxX) / 2, -0.1, (minZ + maxZ) / 2);
    scene.add(plat);
  }
  districtPlatform([...TILES.filter((t) => t.index <= 15).map((t) => t.index), ...HOSPITAL_EXIT]);
  districtPlatform(TILES.filter((t) => t.index >= 16 && t.index <= 31).map((t) => t.index));
  districtPlatform([...TILES.filter((t) => t.index >= 32 && t.index <= 47).map((t) => t.index), ...JAIL_EXIT]);
  districtPlatform(TILES.filter((t) => t.index >= 48 && t.index <= 63).map((t) => t.index));
  function exitPlaza(mark, exit) {
    const pts = [[mark.x, mark.z], ...exit.map((index) => {
      const pose = tilePose(index);
      return [pose.x, pose.z];
    }), [tilePose(mark.join).x, tilePose(mark.join).z]];
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of pts) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const pad = 3.1;
    const plat = makeIslandPad(Math.max(7.2, maxX - minX + pad * 2), Math.max(7.2, maxZ - minZ + pad * 2), 0xf4efe4, 0xd7c4a4);
    plat.position.set((minX + maxX) / 2, -0.06, (minZ + maxZ) / 2);
    scene.add(plat);
  }
  exitPlaza(LANDMARKS.hospital, HOSPITAL_EXIT);
  exitPlaza(LANDMARKS.jail, JAIL_EXIT);
  const willowLayer = new THREE.Group();
  scene.add(willowLayer);
  const lanterns = [];
  const waterwheel = new THREE.Group();
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.1, 8, 18), new THREE.MeshStandardMaterial({ color: 0xc48a4a, roughness: 0.4 }));
  waterwheel.add(wheel);
  for (let i = 0; i < 8; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.1, 0.08), new THREE.MeshStandardMaterial({ color: 0xa86b32 }));
    spoke.rotation.z = (i / 8) * Math.PI;
    waterwheel.add(spoke);
  }
  scene.add(waterwheel);
  function plantWillows() {
    while (willowLayer.children.length) willowLayer.remove(willowLayer.children[0]);
    lanterns.length = 0;
    waterwheel.visible = false;
    for (const item of placedScenery()) {
      if (item.kind === "pond" && item.id === "center-pond") continue;
      if (item.kind === "willow") {
        const willow = makeWillow(item.scale || 1);
        willow.position.set(item.x, 0, item.z);
        willowLayer.add(willow);
      } else if (item.kind === "pavilion") {
        const pav = makePavilionSilhouette();
        pav.position.set(item.x, 0, item.z);
        pav.scale.setScalar(item.scale || 1);
        willowLayer.add(pav);
      } else if (item.kind === "tree") {
        const tree = makeRoundTree(item.scale || 1);
        tree.position.set(item.x, 0, item.z);
        willowLayer.add(tree);
      } else if (item.kind === "boat") {
        const boat = makeBoat();
        boat.position.set(item.x, -0.18, item.z);
        boat.rotation.y = item.yaw || 0;
        boat.userData.bobBoat = true;
        willowLayer.add(boat);
      } else if (item.kind === "pond") {
        const bankPond = makeLotusPond();
        bankPond.position.set(item.x, -0.02, item.z);
        bankPond.scale.setScalar(item.scale || 0.42);
        willowLayer.add(bankPond);
      } else if (item.kind === "lantern") {
        const lamp = makeLantern();
        lamp.position.set(item.x, 0.2, item.z);
        willowLayer.add(lamp);
        lanterns.push(lamp);
      } else if (item.kind === "waterwheel") {
        waterwheel.position.set(item.x, 0.7, item.z);
        waterwheel.rotation.y = item.yaw || 0.6;
        waterwheel.visible = true;
      }
    }
  }
  plantWillows();
  const petals = [];
  for (let i = 0; i < 28; i++) {
    const petal = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xff8fb4, transparent: true, opacity: 0.85 }),
    );
    petal.scale.set(1.4, 0.45, 1);
    petal.position.set((Math.random() - 0.5) * 28, 1 + Math.random() * 6, (Math.random() - 0.5) * 28);
    scene.add(petal);
    petals.push(petal);
  }
  function placeForkBridges() {
    const seen = new Set();
        const cross = new Set(["0-64", "16-72", "32-80", "48-88"]);
    for (const tile of TILES) {
      if (!tile.fork) continue;
      for (const nb of LINKS[tile.index] || []) {
        const key = tile.index < nb ? `${tile.index}-${nb}` : `${nb}-${tile.index}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const a = tilePose(tile.index);
        const b = tilePose(nb);
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const span = Math.hypot(dx, dz) || 1;
        const grand = cross.has(key);
        const tileClear = 1.32;
        const gap = span - tileClear * 2;
        if (gap < 1.05) continue;
        const bridge = makeArchBridge();
        bridge.scale.set(gap / 3.15, grand ? 1.02 : 0.86, grand ? 1.02 : 0.88);
        bridge.position.set((a.x + b.x) / 2, grand ? 0.06 : 0.04, (a.z + b.z) / 2);
        bridge.rotation.y = Math.atan2(-dz, dx);
        bridge.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        scene.add(bridge);
      }
    }
  }
  placeForkBridges();
  const hospitalMesh = makeCartoonHospital();
  hospitalMesh.position.set(LANDMARKS.hospital.x, 0, LANDMARKS.hospital.z);
  hospitalMesh.rotation.y = Math.atan2(LANDMARKS.hospital.join === 8 ? 1 : 0, LANDMARKS.hospital.join === 8 ? -1 : 1);
  hospitalMesh.scale.setScalar(1.45);
  scene.add(hospitalMesh);
  const prisonMesh = makeCartoonPrison();
  prisonMesh.position.set(LANDMARKS.jail.x, 0, LANDMARKS.jail.z);
  prisonMesh.rotation.y = Math.atan2(-1, 1);
  prisonMesh.scale.setScalar(1.45);
  scene.add(prisonMesh);
  let dogMesh = null;
  void winTex;

  const tileRoots = [];
  const pads = [];
  for (const tile of TILES) {
    const pose = tilePose(tile.index);
    const root = new THREE.Group();
    root.position.set(pose.x, 0, pose.z);
    const face = ROAD_FACE[tile.kind] || ROAD_FACE.property;
    const roadColor = roadColorFor(tile);
    const cushion = makeRoadTile(roadColor);
    void face;
    void ROAD_COLORS;
    cushion.body.userData.index = tile.index;
    const tileTex = tileTexture(tile);
    cushion.body.material = tileFaceMaterial(tileTex);
    cushion.body.renderOrder = 2;
    root.add(cushion.group);
    pads.push(cushion.body);
    const decal = cushion.body;
    const content = new THREE.Group();
    const mark = new THREE.Group();
    let lotBase = null;
    let lotBorder = null;
    let lotRim = null;
    if (tile.kind === "property" && isLotAnchor(tile.index)) {
      const ox = pose.lotX - pose.x;
      const oz = pose.lotZ - pose.z;
      const lot = makeLotPad(!!tile.large);
      lot.group.position.set(ox, 0, oz);
      lotBase = lot.pad;
      lotBorder = lot.border;
      lotRim = lot.rim;
      root.add(lot.group);
      root.userData.lotCurb = lot.curb;
      root.userData.lotWalls = lot.walls || [];
      root.userData.lotSkirt = lot.skirt || null;
      content.position.set(ox, LOT_FLOOR_Y, oz);
      mark.position.set(ox, 0.22, oz);
    } else {
      content.position.y = 0.22;
    }
    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(0.78, 24),
      new THREE.MeshBasicMaterial({ color: 0xf5a623, transparent: true, opacity: 0.0, depthWrite: false }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.62;
    glow.visible = false;
    const pickRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.78, 0.08, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0x3dff9a, transparent: true, opacity: 0, depthWrite: false }),
    );
    pickRing.rotation.x = Math.PI / 2;
    pickRing.position.y = 0.62;
    pickRing.visible = false;
    pickRing.userData.index = tile.index;
    root.add(glow, pickRing);
    root.add(content, mark);
    scene.add(root);
    tileRoots.push({
      root,
      content,
      mark,
      pad: cushion.body,
      lotBase,
      lotBorder,
      lotRim,
      lotCurb: root.userData.lotCurb || null,
      lotWalls: root.userData.lotWalls || [],
      lotSkirt: root.userData.lotSkirt || null,
      lotPadY: lotBase ? lotBase.position.y : 0,
      glow,
      pickRing,
      decal,
      tileTex,
      road: roadColor,
      bounce: null,
      key: "",
    });
  }

  const actors = new THREE.Group();
  scene.add(actors);
  const items = new THREE.Group();
  scene.add(items);
  const spiritLayer = new THREE.Group();
  scene.add(spiritLayer);
  const placeLayer = new THREE.Group();
  scene.add(placeLayer);
  const fx = new THREE.Group();
  scene.add(fx);
  const cardAnims = [];

  const diceGroup = new THREE.Group();
  diceGroup.scale.setScalar(1.5);
  camera.add(diceGroup);
  const dice = [];
  for (let d = 0; d < 3; d++) {
    const materials = DIE_FACE_ORDER.map((n) => new THREE.MeshBasicMaterial({
      map: pipTexture(n),
      color: 0xffffff,
    }));
    const die = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), materials);
    die.castShadow = true;
    die.visible = false;
    diceGroup.add(die);
    dice.push(die);
  }

  const forkLayer = new THREE.Group();
  scene.add(forkLayer);
  const forkPickables = [];
  let forkChoice = null;

  const cam = { yaw: 0.72, pitch: 0.74, dist: 17.2, follow: true, tx: 0, ty: 0.55, tz: 0 };
  let zoomHome = 17.2;
  let zoomUntil = 0;
  let shakeUntil = 0;
  function zoomPulse() {
    zoomHome = cam.dist;
    cam.dist = Math.max(11, cam.dist * 0.82);
    zoomUntil = performance.now() + 900;
  }
  const pointers = new Map();
  let pinch = null;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pick = null;
  let placeMode = null;
  const boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TILE_TOP_Y);
  const boardHit = new THREE.Vector3();
  let animLock = false;
  const tokenMap = new Map();
  let monsterMesh = null;
  let lastState = null;
  const bursts = [];
  const walkA = new THREE.Vector3();
  const walkB = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  let walkJob = null;
  let lastFrameAt = performance.now();
  const sfx = (name) => hooks.onSfx?.(name);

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
    camera.updateMatrixWorld();
    if (cam.dist >= 48) {
      scene.fog = null;
    } else {
      boardFog.near = 280;
      boardFog.far = 560;
      scene.fog = boardFog;
    }
    diceGroup.position.set(0, -0.08, -4.35);
  }

  function focus(index, immediate, dt = 0.016) {
    const p = worldOf(index);
    if (immediate) {
      cam.tx = p.x;
      cam.tz = p.z;
    } else {
      const k = 1 - Math.exp(-7.2 * dt);
      cam.tx += (p.x - cam.tx) * k;
      cam.tz += (p.z - cam.tz) * k;
    }
    cam.follow = true;
  }

  function slotOffset(playerId, vehicle = "foot") {
    const slot = playerId % 4;
    const ride = vehicle === "moto" || vehicle === "car";
    const span = ride ? 0.12 : 0.26;
    const depth = ride ? 0.1 : 0.24;
    return {
      ox: slot % 2 === 0 ? -span : span,
      oz: slot < 2 ? -depth : depth,
    };
  }

  function standY(hop = 0) {
    return TILE_TOP_Y + Math.max(0, hop);
  }

  function isBridgeStep(from, to) {
    const a = TILES[from];
    const b = TILES[to];
    return !!(a?.fork && b?.fork && Math.abs(from - to) !== 1);
  }

  function driveY(from, to, u, hop) {
    if (!isBridgeStep(from, to)) return standY(hop);
    const arch = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI) * 0.16;
    return standY(hop + arch);
  }

  function shortestAngle(from, to) {
    let d = to - from;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function bounceTile(index) {
    const slot = tileRoots[index];
    if (!slot) return;
    slot.bounce = { t: 0 };
    if (slot.glow) {
      slot.glow.visible = true;
      slot.glow.material.color.set(0xfff1a0);
      slot.glow.material.opacity = 0.55;
      slot.stepGlow = 0.28;
    }
  }

  function arriveWalkTile(job, index, pathIndex) {
    const vehicle = job.vehicle;
    if (pathIndex > 0) {
      sfx(vehicle === "moto" ? "moto" : vehicle === "car" ? "car" : "step");
      if (vehicle !== "moto" && vehicle !== "car") bounceTile(index);
    }
    const ev = (job.events || []).find((e) => e.at === pathIndex);
    if (ev && /炸|雷|爆/.test(ev.text)) {
      burst(index, 0xff7a45);
      sfx("boom");
    }
    if (ev && /路障/.test(ev.text)) sfx("block");
    job.lastArrived = pathIndex;
  }

  function finishWalk(job) {
    const g = job.g;
    if (g) {
      const last = job.path[job.path.length - 1];
      const p = worldOf(last);
      g.position.set(p.x + job.ox, standY(0), p.z + job.oz);
      g.userData.moving = false;
      if (g.userData.body) {
        g.userData.body.scale.set(1, 1, 1);
        g.userData.body.rotation.z = 0;
      }
    }
    if (job.move.teleport != null && job.player) {
      placeToken(job.player, job.move.teleport, 0);
      burst(job.path[job.path.length - 1], 0xff5533);
      sfx("teleport");
      focus(job.move.teleport, true);
    }
    hooks.onEngine?.(null);
    animLock = false;
    walkJob = null;
    job.resolve();
  }

  function stepWalk(dt, now) {
    const job = walkJob;
    if (!job) return;
    const g = job.g;
    if (job.path.length <= 1) {
      job.hold += dt;
      if (g) {
        g.userData.moving = false;
        poseWalk(g, now / 1000, false);
      }
      if (job.hold >= (job.fast ? 0.05 : 0.12)) finishWalk(job);
      return;
    }
    job.u += job.speed * dt;
    while (job.u >= 1 && job.seg < job.path.length - 1) {
      job.u -= 1;
      job.seg += 1;
      arriveWalkTile(job, job.path[job.seg], job.seg);
    }
    if (job.seg >= job.path.length - 1) {
      finishWalk(job);
      return;
    }
    const from = job.path[job.seg];
    const to = job.path[job.seg + 1];
    const a = worldOf(from);
    const b = worldOf(to);
    walkA.set(a.x + job.ox, standY(0), a.z + job.oz);
    walkB.set(b.x + job.ox, standY(0), b.z + job.oz);
    const u = Math.min(1, job.u);
    const hopH = job.vehicle === "foot" ? 0.34 : 0;
    const hop = Math.sin(u * Math.PI) * hopH;
    if (g) {
      g.position.set(
        walkA.x + (walkB.x - walkA.x) * u,
        job.vehicle === "foot" ? standY(hop) : driveY(from, to, u, 0),
        walkA.z + (walkB.z - walkA.z) * u,
      );
      const want = Math.atan2(walkB.x - walkA.x, walkB.z - walkA.z);
      const turn = job.vehicle === "foot" ? 14 : 8;
      g.rotation.y += shortestAngle(g.rotation.y, want) * (1 - Math.exp(-turn * dt));
      g.userData.driveYaw = want;
      g.userData.moving = true;
      g.userData.movedAt = now;
      g.userData.moveDir = g.userData.moveDir || new THREE.Vector3();
      g.userData.moveDir.set(walkB.x - walkA.x, 0, walkB.z - walkA.z).normalize();
      g.userData.fast = job.fastRun;
      poseWalk(g, now / 1000, true);
      if (g.userData.body) {
        const land = u > 0.86 ? 0.86 : 1;
        const squash = job.vehicle === "foot" ? (u < 0.18 ? 0.88 : 1 + Math.sin(u * Math.PI) * 0.12) * land : 1;
        g.userData.body.scale.set(1 / squash, squash, 1 / squash);
        g.userData.body.rotation.z = job.vehicle === "foot" ? 0 : Math.sin(u * Math.PI * 2) * 0.06;
      }
    }
    camTarget.set(walkA.x + (walkB.x - walkA.x) * u, 0, walkA.z + (walkB.z - walkA.z) * u);
    const k = 1 - Math.exp(-6.4 * dt);
    cam.tx += (camTarget.x - cam.tx) * k;
    cam.tz += (camTarget.z - cam.tz) * k;
    cam.follow = true;
  }

  function ownerLotMaterial(ownerHex, lift = 0) {
    return new THREE.MeshStandardMaterial({
      map: mats.stone.map || null,
      color: ownerHex,
      roughness: 0.38,
      metalness: 0.06,
      emissive: ownerHex,
      emissiveIntensity: 0.42,
      polygonOffset: lift > 0,
      polygonOffsetFactor: lift > 0 ? -2 * lift : 0,
      polygonOffsetUnits: lift > 0 ? -2 * lift : 0,
    });
  }

  function paintLot(slot, ownerHex, owned) {
    if (!slot.lotBase) return;
    if (owned) {
      slot.lotBase.material = new THREE.MeshStandardMaterial({
        color: 0x8f8982,
        roughness: 0.48,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      slot.lotBase.position.y = slot.lotPadY || slot.lotBase.position.y;
      const curbMat = new THREE.MeshStandardMaterial({
        color: ownerHex,
        emissive: ownerHex,
        emissiveIntensity: 0.32,
        roughness: 0.22,
        metalness: 0.08,
      });
      if (slot.lotCurb) slot.lotCurb.material = curbMat;
      for (const wall of slot.lotWalls || []) wall.material = curbMat;
      if (slot.lotSkirt) slot.lotSkirt.material = curbMat;
      if (slot.lotRim) {
        slot.lotRim.visible = true;
        slot.lotRim.material = new THREE.MeshStandardMaterial({
          color: ownerHex,
          emissive: ownerHex,
          emissiveIntensity: 0.55,
          roughness: 0.18,
          metalness: 0.22,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        });
      }
    } else {
      slot.lotBase.material = new THREE.MeshStandardMaterial({
        color: 0x9e958b,
        roughness: 0.5,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      slot.lotBase.position.y = slot.lotPadY || slot.lotBase.position.y;
      const curbMat = new THREE.MeshStandardMaterial({
        color: 0xf7f8fc,
        roughness: 0.22,
        metalness: 0.04,
      });
      if (slot.lotCurb) slot.lotCurb.material = curbMat;
      for (const wall of slot.lotWalls || []) wall.material = curbMat;
      if (slot.lotSkirt) {
        slot.lotSkirt.material = new THREE.MeshStandardMaterial({
          color: 0xd5d8e2,
          roughness: 0.38,
          metalness: 0.04,
        });
      }
      if (slot.lotRim) slot.lotRim.visible = false;
    }
  }

  function ownerBadge(name, level, color, mortgaged) {
    const tex = canvasTex(320, 96, (g) => {
      g.clearRect(0, 0, 320, 96);
      g.fillStyle = color;
      roundRect(g, 8, 10, 304, 76, 22);
      g.fill();
      g.strokeStyle = "#fff8e0";
      g.lineWidth = 6;
      roundRect(g, 8, 10, 304, 76, 22);
      g.stroke();
      g.fillStyle = "#fffef6";
      g.font = "800 36px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(mortgaged ? `${name} 抵押` : `${name} Lv.${level}`, 160, 50);
    });
    const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    badge.scale.set(1.55, 0.46, 1);
    badge.position.set(0, 1.18, 0.72);
    return badge;
  }

  function setPick(indices) {
    pick = indices ? new Set(indices) : null;
    for (const t of tileRoots) {
      const on = pick && pick.has(t.pad.userData.index);
      t.pad.material = tileFaceMaterial(t.tileTex);
      if (t.pickRing) {
        t.pickRing.visible = !!on;
        t.pickRing.material.opacity = on ? 0.95 : 0;
        t.pickRing.material.color.set(on ? 0x3dff9a : 0xffffff);
      }
      if (t.glow) {
        t.glow.visible = !!on;
        t.glow.material.color.set(0x7dffb0);
        t.glow.material.opacity = on ? 0.55 : 0;
      }
    }
    if (!pick && lastState) {
      for (const tile of TILES) {
        const slot = tileRoots[tile.index];
        const prop = lotProp(lastState, tile.index);
        const owner = prop && prop.owner != null ? lastState.players[prop.owner] : null;
        paintLot(slot, owner ? new THREE.Color(owner.color).getHex() : 0xaca69e, !!owner);
      }
    }
  }

  function makePlaceGhost(cardId) {
    const g = new THREE.Group();
    if (cardId === "block") g.add(makeRoadblock());
    else if (cardId === "mine") g.add(makeCartoonMine(false));
    else if (cardId === "bomb") g.add(makeCartoonBomb());
    else if (cardId === "missile") {
      g.add(makeCartoonMissile());
      const ring = makeCartoonShockwave();
      g.add(ring);
    } else if (cardId === "nuke") g.add(makeCartoonNuke());
    else if (cardId === "monster") g.add(makeMonster());
    else if (cardId === "doll") g.add(makeCartoonDoll());
    else if (cardId === "worker") g.add(makeCartoonWorker());
    else if (cardId === "wreck") g.add(makeCartoonWreckBall());
    else if (cardId === "teleport") g.add(makeCartoonPortal());
    else if (cardId === "buy") {
      addBox(g, 0xe0b84a, 0.55, 0.04, 0.38, 0, 0.7, 0, { metalness: 0.4, roughness: 0.3 });
    } else g.add(makeCartoonShockwave());
    g.traverse((obj) => {
      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const cloned = mats.map((m) => {
        const next = m.clone();
        next.transparent = true;
        next.opacity = Math.min(next.opacity ?? 1, 0.92);
        next.depthWrite = false;
        return next;
      });
      obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
    });
    g.userData.placeGhost = true;
    g.scale.setScalar(1.35);
    return g;
  }

  function clearPlaceGhost() {
    while (placeLayer.children.length) placeLayer.remove(placeLayer.children[0]);
  }

  function setPlaceTile(tile) {
    if (!placeMode || tile == null || !placeMode.tiles.has(tile)) return;
    placeMode.tile = tile;
    const p = worldOf(tile);
    if (placeMode.ghost) placeMode.ghost.position.set(p.x, TILE_TOP_Y, p.z);
    hooks.onPlaceSelect?.(tile);
  }

  function nearestPlaceTile(e) {
    if (!placeMode) return null;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    if (!raycaster.ray.intersectPlane(boardPlane, boardHit)) return placeMode.tile;
    let best = placeMode.tile;
    let bestD = Infinity;
    for (const id of placeMode.tiles) {
      const p = worldOf(id);
      const d = (p.x - boardHit.x) ** 2 + (p.z - boardHit.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    return best;
  }

  function beginPlaceMode(opts = {}) {
    endPlaceMode();
    const tiles = new Set(opts.tiles || []);
    if (!tiles.size) return;
    const start = tiles.has(opts.tile) ? opts.tile : [...tiles][0];
    placeMode = {
      cardId: opts.cardId || "block",
      tiles,
      tile: start,
      dragging: false,
      ghost: makePlaceGhost(opts.cardId || "block"),
    };
    placeLayer.add(placeMode.ghost);
    setPick([...tiles]);
    setPlaceTile(start);
    canvas.style.touchAction = "none";
  }

  function endPlaceMode() {
    placeMode = null;
    clearPlaceGhost();
    canvas.style.touchAction = "";
  }

  function rebuildTile(slot, state, tile) {
    const prop = lotProp(state, tile.index);
    const owner = prop && prop.owner != null ? state.players[prop.owner] : null;
    const key = `${tile.kind}|${prop ? `${prop.owner}:${prop.level}:${prop.mortgaged ? 1 : 0}:${prop.building || ""}` : ""}|${owner ? owner.color : ""}`;
    if (slot.key === key) return;
    const prevLevel = slot.level || 0;
    slot.key = key;
    slot.level = prop ? prop.level : 0;
    while (slot.content.children.length) slot.content.remove(slot.content.children[0]);
    while (slot.mark.children.length) slot.mark.remove(slot.mark.children[0]);
    const accent = owner ? new THREE.Color(owner.color).getHex() : 0xaca69e;
    paintLot(slot, accent, !!owner);
    if (tile.kind === "property" && isLotAnchor(tile.index)) {
      const pose = tilePose(tile.index);
      slot.content.position.set(pose.lotX - pose.x, LOT_FLOOR_Y, pose.lotZ - pose.z);
      slot.content.scale.setScalar(1);
      slot.grow = null;
      buildProperty(slot.content, prop && prop.owner != null && !prop.mortgaged ? prop.level : 0, accent, !!owner, !!tile.large, prop?.building);
      if (owner) {
        const flag = makeFlag(accent);
        flag.position.set(tile.large ? -1.45 : -0.82, 0.12, tile.large ? -1.45 : -0.82);
        slot.mark.add(flag);
        slot.mark.add(ownerBadge(owner.name, prop.level || 0, owner.color, !!prop.mortgaged));
      }
      if (owner && prop.level > 0) {
        const stars = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(prop.level, owner.color), transparent: true, depthWrite: false }));
        stars.scale.set(1.35, 0.5, 1);
        stars.position.set(0, tile.large ? 3.7 : prop.level >= 3 ? 2.7 : 2.25, 0);
        slot.mark.add(stars);
      }
      if (prop && prop.level > prevLevel && prevLevel >= 0 && slot.ready) {
        slot.content.scale.setScalar(0.18);
        slot.grow = 0.18;
        burst(tile.index, 0xffd76a);
      }
    }
    slot.ready = true;
  }

  const presetSheets = {};
  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }
  function sliceSheet(img, fw, fh, count) {
    const frames = [];
    for (let i = 0; i < count; i++) {
      const c = document.createElement("canvas");
      c.width = fw;
      c.height = fh;
      c.getContext("2d").drawImage(img, i * fw, 0, fw, fh, 0, 0, fw, fh);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      frames.push(tex);
    }
    return frames;
  }
  function ensurePreset() {
    if (!presetSheets.ready) {
      presetSheets.ready = Promise.all([
        loadImage("/assets/preset-char/custom-char-preset.png"),
        loadImage("/assets/preset-char/char-walk-side.png"),
        loadImage("/assets/preset-char/char-walk-back.png"),
        loadImage("/assets/preset-char/char-run-side.png"),
      ]).then(([idle, side, back, run]) => {
        const idleTex = new THREE.Texture(idle);
        idleTex.colorSpace = THREE.SRGBColorSpace;
        idleTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        idleTex.needsUpdate = true;
        presetSheets.idle = idleTex;
        presetSheets.idleAspect = idle.width / idle.height;
        presetSheets.side = sliceSheet(side, 268, 512, 8);
        presetSheets.sideAspect = 268 / 512;
        presetSheets.back = sliceSheet(back, 164, 512, 8);
        presetSheets.backAspect = 164 / 512;
        presetSheets.run = sliceSheet(run, 283, 512, 8);
        presetSheets.runAspect = 283 / 512;
      });
    }
    return presetSheets.ready;
  }
  function makeStandee(player) {
    const root = makeChibi(player.look, player.color || "#ff7a18");
    root.userData.standee = false;
    root.userData.chibi = true;
    const src = player.sprite || (player.look === "chao" ? "/assets/preset-char/custom-char-preset.png" : "");
    if (src) {
      const img = new Image();
      img.onload = () => applyPhotoFace(root, img);
      img.src = src;
    }
    void ensurePreset;
    void charUrl;
    void contactShadow;
    return root;
  }
  function updateStandee(actor, t) {
    const ud = actor.userData;
    const moving = ud.moving && performance.now() - (ud.movedAt || 0) < 220;
    let tex = ud.plane.material.map;
    let aspect = ud.aspect || ud.sheets?.idleAspect || 511 / 1742;
    let flip = 1;
    const camRight = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    camRight.y = 0;
    if (camRight.lengthSq()) camRight.normalize();
    if (moving && ud.moveDir) flip = ud.moveDir.dot(camRight) < 0 ? -1 : 1;
    if (moving && ud.moveDir && ud.sheets?.side) {
      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      camDir.y = 0;
      if (camDir.lengthSq()) camDir.normalize();
      const frame = Math.floor(t * (ud.fast ? 14 : 10)) % 8;
      if (ud.moveDir.dot(camDir) > 0.4) {
        tex = ud.sheets.back[frame];
        aspect = ud.sheets.backAspect;
      } else {
        const sheet = ud.fast ? ud.sheets.run : ud.sheets.side;
        tex = sheet[frame];
        aspect = ud.fast ? ud.sheets.runAspect : ud.sheets.sideAspect;
      }
    } else if (!moving && ud.sheets?.idle) {
      tex = ud.sheets.idle;
      aspect = ud.sheets.idleAspect;
    }
    if (tex && ud.plane.material.map !== tex) {
      ud.plane.material.map = tex;
      ud.plane.material.needsUpdate = true;
    }
    const seated = ud.vehicle !== "foot";
    const h = seated ? 1.42 : 2.05;
    const tossU = ud.toss ? (performance.now() - ud.toss) / 680 : 2;
    const hop = tossU < 1 ? Math.sin(tossU * Math.PI) * 0.48 : moving && !seated ? Math.abs(Math.sin(t * 11)) * 0.12 : Math.sin(t * 2.2) * 0.02;
    const squash = tossU < 0.16 ? 0.82 : tossU < 0.36 ? 1.1 : moving ? 1 : 1 + Math.sin(t * 2.1) * 0.018;
    ud.plane.scale.set(h * aspect * flip * (tossU < 0.16 ? 1.12 : 1), h * squash, 1);
    ud.plane.position.set(0, (seated ? 0.78 : h / 2) + hop, seated ? 0.08 : 0);
    ud.plane.quaternion.copy(camera.quaternion);
    const parentQ = new THREE.Quaternion();
    ud.plane.parent.getWorldQuaternion(parentQ);
    ud.plane.quaternion.premultiply(parentQ.invert());
    ud.plane.rotateZ(moving ? flip * -0.08 : Math.sin(t * 1.6) * 0.02);
    if (ud.shadow) ud.shadow.scale.setScalar(moving ? 0.92 : 1);
  }

  function placeToken(player, index, hop) {
    const sprite = player.sprite || "";
    const turtleOn = Math.max(0, player.turtleTurns || player.turtle || 0) > 0;
    const key = `c:${player.look}:${sprite.length}:${sprite.slice(-18)}:${LOOK_ART[player.look] || ""}:t${turtleOn ? 1 : 0}`;
    let g = tokenMap.get(player.id);
    if (!g || g.userData.key !== key) {
      if (g) actors.remove(g);
      g = turtleOn ? makeCartoonTurtle() : makeStandee(player);
      if (turtleOn) g.scale.setScalar(1.55);
      g.userData.key = key;
      g.userData.turtlePawn = turtleOn;
      tokenMap.set(player.id, g);
      actors.add(g);
    }
    setActorVehicle(g, turtleOn ? "foot" : player.vehicle);
    if (g.userData.summonPop) {
      g.userData.summonPop = false;
      burst(index, 0xffd76a);
      sfx("summon");
    }
    const spiritId = player.spirit || "";
    if (g.userData.spiritId !== spiritId) {
      if (g.userData.spiritMesh) g.remove(g.userData.spiritMesh);
      g.userData.spiritMesh = null;
      g.userData.spiritId = spiritId;
      if (spiritId) {
        const spirit = makeSpirit(spiritId);
        spirit.position.set(0.62, 1.15, 0);
        spirit.scale.setScalar(0.92);
        g.add(spirit);
        g.userData.spiritMesh = spirit;
      }
    }
    const held = player.detained > 0 && (player.detainWhere === "hospital" || player.detainWhere === "jail");
    const mark = held ? LANDMARKS[player.detainWhere] : null;
    const p = mark ? { x: mark.x, z: mark.z + 1.35 } : worldOf(index);
    const off = slotOffset(player.id, player.vehicle);
    g.position.set(p.x + off.ox, standY(hop || 0), p.z + off.oz);
    if ((player.vehicle === "moto" || player.vehicle === "car") && g.userData.driveYaw != null) {
      g.rotation.y = g.userData.driveYaw;
    }
    g.visible = !player.bankrupt;
    if (g.userData.holdBadge) {
      g.remove(g.userData.holdBadge);
      g.userData.holdBadge = null;
    }
    if (player.detained > 0) {
      const badge = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.05, 8, 18),
        new THREE.MeshBasicMaterial({ color: player.detainWhere === "jail" ? 0x3c4654 : 0xc43b4a }),
      );
      badge.rotation.x = Math.PI / 2;
      badge.position.y = 0.08;
      g.add(badge);
      g.userData.holdBadge = badge;
    }
    return g;
  }

  function syncItems(state) {
    while (items.children.length) items.remove(items.children[0]);
    for (const it of state.items || []) {
      const prop = it.kind === "roadblock" ? makeRoadblock() : it.kind === "bomb" ? makeCartoonBomb() : makeMine(false);
      const p = worldOf(it.tile);
      prop.position.set(p.x + 0.28, it.kind === "roadblock" ? TILE_TOP_Y + 1.05 : TILE_TOP_Y, p.z + 0.28);
      if (it.kind === "roadblock") prop.userData.dropIn = true;
      items.add(prop);
    }
    if (state.monster) {
      if (!monsterMesh) {
        monsterMesh = makeMonster();
        scene.add(monsterMesh);
      }
      const p = worldOf(state.monster.pos);
      monsterMesh.position.set(p.x, TILE_TOP_Y, p.z);
      monsterMesh.visible = true;
    } else if (monsterMesh) monsterMesh.visible = false;
    if (state.dog) {
      if (!dogMesh) {
        dogMesh = makeCartoonDog();
        scene.add(dogMesh);
      }
      const p = worldOf(state.dog.pos);
      dogMesh.scale.setScalar(1.55);
      dogMesh.position.set(p.x - 0.28, TILE_TOP_Y, p.z - 0.22);
      dogMesh.visible = true;
      dogMesh.userData.baseY = TILE_TOP_Y;
    } else if (dogMesh) dogMesh.visible = false;
  }

  function sync(state) {
    lastState = state;
    if (state.pending?.type !== "fork") clearForkGuides();
    for (const tile of TILES) rebuildTile(tileRoots[tile.index], state, tile);
    if (!animLock) {
      for (const player of state.players) {
        const pos = state.lastMove && state.lastMove.playerId === player.id && state.lastMove.path?.length
          ? state.lastMove.path[0]
          : player.pos;
        placeToken(player, pos, 0);
      }
    }
    syncItems(state);
    while (spiritLayer.children.length) spiritLayer.remove(spiritLayer.children[0]);
    for (const spirit of state.boardSpirits || []) {
      const fig = makeSpirit(spirit.id);
      const p = worldOf(spirit.tile);
      fig.position.set(p.x, TILE_TOP_Y + 0.04, p.z);
      spiritLayer.add(fig);
    }
    if (cam.follow && !animLock) {
      const cur = state.players[state.current];
      if (cur) focus(cur.pos, false);
    }
  }

  function burst(index, color) {
    const p = worldOf(index);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.035, 8, 24),
      new THREE.MeshBasicMaterial({ color: color || 0xffe7a0, transparent: true, opacity: 0.7, depthWrite: false }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(p.x, 0.62, p.z);
    fx.add(ring);
    bursts.push({ m: ring, vx: 0, vy: 0.02, vz: 0, life: 1, ring: true });
    for (let i = 0; i < 10; i++) {
      const spark = new THREE.Mesh(
        geo.sphere,
        new THREE.MeshBasicMaterial({ color: color || 0xffe7a0, transparent: true, opacity: 0.55, depthWrite: false }),
      );
      spark.scale.setScalar(0.04);
      spark.position.set(p.x, 0.55, p.z);
      fx.add(spark);
      bursts.push({
        m: spark,
        vx: (Math.random() - 0.5) * 0.16,
        vy: 0.1 + Math.random() * 0.12,
        vz: (Math.random() - 0.5) * 0.16,
        life: 1,
      });
    }
  }

  async function animateMove(move, fast) {
    if (!move?.path?.length) return;
    if (walkJob) finishWalk(walkJob);
    animLock = true;
    const player = lastState?.players?.[move.playerId];
    const vehicle = player?.vehicle || "foot";
    if (vehicle === "moto" || vehicle === "car") hooks.onEngine?.(vehicle);
    const g = player ? placeToken(player, move.path[0], 0) : null;
    const off = slotOffset(player?.id ?? move.playerId ?? 0, vehicle);
    if (g && move.path.length > 1) {
      const a = worldOf(move.path[0]);
      const b = worldOf(move.path[1]);
      g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    }
    const speed = fast ? 9.5 : vehicle === "car" ? 4.4 : vehicle === "moto" ? 3.7 : 2.55;
    await new Promise((resolve) => {
      walkJob = {
        move,
        path: move.path,
        events: move.events || [],
        player,
        g,
        vehicle,
        ox: off.ox,
        oz: off.oz,
        fast: !!fast,
        fastRun: !!(fast || (move.faces && move.faces.length >= 2) || vehicle === "car"),
        speed,
        seg: 0,
        u: 0,
        hold: 0,
        lastArrived: 0,
        resolve,
      };
    });
  }

  async function animateDice(faces, fast) {
    const prevLock = animLock;
    animLock = true;
    try {
    zoomPulse();
    const shown = faces && faces.length ? faces : [1];
    dice.forEach((d, i) => {
      d.visible = i < shown.length;
      d.position.set((i - (shown.length - 1) / 2) * 0.62, 0, 0);
      d.quaternion.identity();
    });
    const roller = lastState?.players?.[lastState.current];
    const rollerMesh = roller && tokenMap.get(roller.id);
    if (rollerMesh) {
      rollerMesh.userData.toss = performance.now();
      burst(roller.pos, 0xfff1b0);
    }
    sfx("diceShake");
    const tumbleMs = fast ? 280 : 1100;
    const t0 = performance.now();
    const spin = dice.map(() => new THREE.Vector3(8 + Math.random() * 6, 7 + Math.random() * 5, 5 + Math.random() * 4));
    while (performance.now() - t0 < tumbleMs) {
      const u = (performance.now() - t0) / tumbleMs;
      sfx("diceTumble");
      dice.forEach((d, i) => {
        if (!d.visible) return;
        d.rotateX(spin[i].x * 0.016);
        d.rotateY(spin[i].y * 0.016);
        d.rotateZ(spin[i].z * 0.016);
        const bounce = Math.abs(Math.sin(u * Math.PI * 4));
        d.position.y = bounce * (u < 0.72 ? 0.55 : 0.22);
      });
      await wait(fast ? 16 : 24);
    }
    const targets = shown.map((n) => {
      const q = dieFaceQuaternion(n);
      const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0.06, 0));
      return tilt.multiply(q);
    });
    const starts = dice.map((d) => d.quaternion.clone());
    const settleMs = fast ? 80 : 220;
    const s0 = performance.now();
    while (performance.now() - s0 < settleMs) {
      const u = Math.min(1, (performance.now() - s0) / settleMs);
      const ease = 1 - (1 - u) * (1 - u);
      dice.forEach((d, i) => {
        if (!d.visible) return;
        d.quaternion.slerpQuaternions(starts[i], targets[i], ease);
        d.position.y = 0;
      });
      await wait(16);
    }
    dice.forEach((d, i) => {
      if (!d.visible) return;
      d.quaternion.copy(targets[i]);
      d.position.y = 0;
    });
    sfx("diceLand");
    hooks.onDiceBadge?.(diceBadgeText(shown), true);
    await wait(fast ? 280 : 1400);
    hooks.onDiceBadge?.("", false);
    dice.forEach((d) => {
      d.visible = false;
    });
    } finally {
      animLock = prevLock;
    }
  }

  function clearPathGlow() {
    for (const slot of tileRoots) {
      if (!slot.glow) continue;
      slot.glow.visible = false;
      slot.glow.material.opacity = 0;
    }
  }

  function paintPathGlow(indices, color) {
    for (const index of indices) {
      const slot = tileRoots[index];
      if (!slot?.glow) continue;
      slot.glow.visible = true;
      slot.glow.material.color.set(color);
      slot.glow.material.opacity = 0.72;
    }
  }

  function makeArrowGeometry(outline = 0) {
    const hw = 0.11 + outline;
    const head = 0.24 + outline;
    const shaft = 0.52;
    const tip = 0.38;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, 0);
    shape.lineTo(hw, 0);
    shape.lineTo(hw, shaft);
    shape.lineTo(head, shaft);
    shape.lineTo(0, shaft + tip);
    shape.lineTo(-head, shaft);
    shape.lineTo(-hw, shaft);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    geo.rotateX(Math.PI / 2);
    geo.translate(0, 0.09, 0);
    return geo;
  }

  function makeForkArrow(color) {
    const g = new THREE.Group();
    const rim = new THREE.Mesh(
      makeArrowGeometry(0.055),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    rim.position.y = -0.01;
    const body = new THREE.Mesh(
      makeArrowGeometry(0),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.72,
        roughness: 0.28,
        metalness: 0.06,
      }),
    );
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 14, 10),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    glow.position.set(0, 0.08, 0.46);
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 12, 10),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    hit.position.set(0, 0.12, 0.46);
    hit.userData.forkHit = true;
    g.add(rim, body, glow, hit);
    g.userData.bob = true;
    return g;
  }

  function clearForkGuides() {
    while (forkLayer.children.length) forkLayer.remove(forkLayer.children[0]);
    forkPickables.length = 0;
    forkChoice = null;
    canvas.dataset.forkArrows = "";
    clearPathGlow();
  }

  function projectWorld(x, y, z) {
    camera.updateMatrixWorld();
    const v = new THREE.Vector3(x, y, z).project(camera);
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
  }

  function screenDir(fromIndex, toIndex) {
    const a = worldOf(fromIndex);
    const b = worldOf(toIndex);
    const pa = projectWorld(a.x, 0.4, a.z);
    const pb = projectWorld(b.x, 0.4, b.z);
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? { arrow: "←", word: "往左" } : { arrow: "→", word: "往右" };
    return dy < 0 ? { arrow: "↑", word: "往上" } : { arrow: "↓", word: "往下" };
  }

  function destName(index) {
    const tile = TILES[index];
    if (!tile) return "";
    if (tile.city) return tile.city;
    return GROUPS[tile.group]?.name || tile.name;
  }

  const FORK_COLORS = [0xff8a00, 0x00c2ff, 0xff3d8a];

  function showForkGuides(state) {
    clearForkGuides();
    const pnd = state?.pending;
    if (!pnd || pnd.type !== "fork") return {};
    const player = state.players[pnd.playerId != null ? pnd.playerId : state.current];
    if (!player) return {};
    forkChoice = { options: pnd.options.slice(), playerId: player.id };
    const meta = {};
    pnd.options.forEach((next, i) => {
      const color = FORK_COLORS[i % FORK_COLORS.length];
      const path = forkBranchPath(state, next, 4);
      paintPathGlow(path, color);
      const arrow = makeForkArrow(color);
      const here = worldOf(player.pos);
      const dest = worldOf(next);
      const dx = dest.x - here.x;
      const dz = dest.z - here.z;
      const len = Math.hypot(dx, dz) || 1;
      const lead = Math.min(1.22, Math.max(0.95, len * 0.24));
      arrow.position.set(here.x + (dx / len) * lead, 0.92, here.z + (dz / len) * lead);
      arrow.rotation.y = Math.atan2(dx, dz);
      arrow.scale.setScalar(0.72);
      arrow.userData.baseY = 0.92;
      arrow.userData.forkNext = next;
      arrow.traverse((obj) => {
        obj.userData.forkNext = next;
      });
      forkLayer.add(arrow);
      forkPickables.push(arrow);
      const dir = screenDir(player.pos, next);
      meta[next] = {
        ...dir,
        color: `#${color.toString(16).padStart(6, "0")}`,
        dest: destName(next),
        path,
        screen: projectWorld(arrow.position.x, arrow.position.y, arrow.position.z),
      };
    });
    canvas.dataset.forkArrows = JSON.stringify(
      Object.entries(meta).map(([next, info]) => ({ next: Number(next), x: info.screen.x, y: info.screen.y })),
    );
    return meta;
  }

  function forkChoiceMeta(state) {
    const pnd = state?.pending;
    if (!pnd || pnd.type !== "fork") return {};
    const player = state.players[pnd.playerId != null ? pnd.playerId : state.current];
    if (!player) return {};
    const meta = {};
    pnd.options.forEach((next, i) => {
      const color = FORK_COLORS[i % FORK_COLORS.length];
      const dir = screenDir(player.pos, next);
      meta[next] = {
        ...dir,
        color: `#${color.toString(16).padStart(6, "0")}`,
        dest: destName(next),
      };
    });
    return meta;
  }

  async function animateMonster(info, fast) {
    if (!info?.path?.length) return;
    if (!monsterMesh) {
      monsterMesh = makeMonster();
      scene.add(monsterMesh);
    }
    monsterMesh.visible = true;
    animLock = true;
    sfx("monster");
    for (const index of info.path) {
      const p = worldOf(index);
      monsterMesh.position.set(p.x, TILE_TOP_Y, p.z);
      burst(index, 0xb388ff);
      focus(index, false);
      await wait(fast ? 50 : 140);
    }
    animLock = false;
  }

  let pendingForkHit = null;
  function hitForkArrow(e) {
    if (!forkPickables.length) return null;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const arrowHits = raycaster.intersectObjects(forkPickables, true);
    const next = arrowHits[0]?.object?.userData?.forkNext;
    return next != null ? next : null;
  }
  function onPointerDown(e) {
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pendingForkHit = hitForkArrow(e);
    if (placeMode) {
      placeMode.dragging = true;
      const tile = nearestPlaceTile(e);
      if (tile != null) setPlaceTile(tile);
      canvas.dataset.dragged = "0";
      return;
    }
    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      pinch = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), yaw: cam.yaw, ang: Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) };
    }
  }
  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (placeMode?.dragging) {
      const tile = nearestPlaceTile(e);
      if (tile != null) setPlaceTile(tile);
      canvas.dataset.dragged = "1";
      return;
    }
    if (pointers.size === 2 && pinch) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      cam.dist = Math.max(9, Math.min(160, cam.dist * (pinch.dist / Math.max(20, dist))));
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
    if (placeMode) {
      placeMode.dragging = false;
      const tile = nearestPlaceTile(e);
      if (tile != null) setPlaceTile(tile);
      pendingForkHit = null;
      return;
    }
    if (moved || !hooks.onTile) {
      pendingForkHit = null;
      return;
    }
    const forkHit = pendingForkHit ?? hitForkArrow(e);
    pendingForkHit = null;
    if (forkHit != null) {
      hooks.onTile(forkHit);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const pickables = pick
      ? tileRoots.filter((t) => pick.has(t.pad.userData.index)).flatMap((t) => [t.pad, t.pickRing].filter(Boolean))
      : pads;
    const hits = raycaster.intersectObjects(pickables, false);
    if (hits[0]) {
      const index = hits[0].object.userData.index ?? hits[0].object.parent?.userData?.index;
      if (index != null) hooks.onTile(index);
      return;
    }
    if (pick) {
      const any = raycaster.intersectObjects(pads, false);
      if (any[0]) hooks.onTile(any[0].object.userData.index);
    }
  }
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    cam.dist = Math.max(9, Math.min(160, cam.dist + e.deltaY * 0.01));
  }, { passive: false });

  let raf = 0;
  const startedAt = performance.now();
  function frame() {
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameAt) / 1000));
    lastFrameAt = now;
    const t = (now - startedAt) / 1000;
    if (placeMode?.ghost) {
      placeMode.ghost.position.y = TILE_TOP_Y + Math.sin(now / 220) * 0.06;
      placeMode.ghost.rotation.y += dt * 0.8;
    }
    if (walkJob) stepWalk(dt, now);
    else if (cam.follow && lastState && !animLock) {
      const cur = lastState.players[lastState.current];
      if (cur) focus(cur.pos, false, dt);
    }
    applyCamera();
    for (const cloud of clouds) {
      cloud.position.x += cloud.userData.speed * 0.01;
      if (cloud.position.x > 24) cloud.position.x = -24;
    }
    if (water.material.map) {
      water.material.map.offset.x = (water.material.map.offset.x + 0.0016) % 1;
      water.material.map.offset.y = (water.material.map.offset.y + 0.0009) % 1;
    }
    pond.rotation.y = Math.sin(t * 0.15) * 0.02;
    willowLayer.children.forEach((obj, i) => {
      if (obj.userData?.bobBoat) {
        obj.userData.glide = (obj.userData.glide || 0) + dt * 0.18;
        const a = obj.userData.glide + i;
        obj.position.x += Math.cos(a) * 0.012;
        obj.position.z += Math.sin(a * 0.8) * 0.012;
        obj.position.y = -0.18 + Math.sin(t * 1.6 + i) * 0.05;
        obj.rotation.y += 0.002;
      }
    });
    if (waterwheel) waterwheel.rotation.z = t * 0.7;
    if (dogMesh?.visible) {
      dogMesh.position.y = (dogMesh.userData.baseY ?? TILE_TOP_Y) + Math.abs(Math.sin(t * 4.4)) * 0.07;
      dogMesh.rotation.y = Math.sin(t * 1.6) * 0.18;
    }
    petals.forEach((p, i) => {
      p.position.y -= 0.012;
      p.position.x += Math.sin(t + i) * 0.01;
      if (p.position.y < -0.1) p.position.y = 6 + (i % 5);
    });
    lanterns.forEach((lamp, i) => {
      lamp.rotation.z = Math.sin(t * 1.8 + i) * 0.12;
    });
    if (shakeUntil > performance.now()) {
      camera.position.x += (Math.random() - 0.5) * 0.18;
      camera.position.y += (Math.random() - 0.5) * 0.12;
    }
    if (zoomUntil && performance.now() > zoomUntil) {
      cam.dist += (zoomHome - cam.dist) * 0.08;
      if (Math.abs(cam.dist - zoomHome) < 0.08) zoomUntil = 0;
    }
    for (const actor of tokenMap.values()) {
      if (!actor.userData.moving) {
        const riding = actor.userData.vehicle === "moto" || actor.userData.vehicle === "car";
        actor.position.y = standY(riding ? 0 : Math.max(0, Math.sin(t * 2.2 + actor.position.x) * 0.035));
        if (actor.userData.turtlePawn) {
          actor.position.y = standY(Math.abs(Math.sin(t * 3.4)) * 0.05);
          actor.rotation.z = Math.sin(t * 6.2) * 0.06;
          actor.children.forEach((part, i) => {
            if (i >= 5 && i <= 8 && part.rotation) part.rotation.x = Math.sin(t * 8 + i) * 0.35;
          });
        }
        if (actor.userData.reactUntil && performance.now() < actor.userData.reactUntil) {
          const happy = actor.userData.reactHappy;
          actor.position.y = standY((happy ? 0.22 : 0) + Math.sin(t * 2.2 + actor.position.x) * 0.035);
          if (actor.userData.body) actor.userData.body.rotation.x = happy ? 0 : 0.28;
        } else if (actor.userData.body) actor.userData.body.rotation.x = 0;
      }
      if (actor.userData.emote) {
        actor.userData.emote.position.y = 2.15 + Math.sin(t * 3) * 0.05;
        if (performance.now() > (actor.userData.emoteUntil || 0)) {
          actor.remove(actor.userData.emote);
          actor.userData.emote = null;
        }
      }
    }
    for (const actor of tokenMap.values()) {
      if (!walkJob) poseWalk(actor, t, !!actor.userData.moving);
      if (!actor.userData.moving) {
        const riding = actor.userData.vehicle === "moto" || actor.userData.vehicle === "car";
        if (riding && actor.userData.driveYaw != null) actor.rotation.y = actor.userData.driveYaw;
        else {
          const dx = camera.position.x - actor.position.x;
          const dz = camera.position.z - actor.position.z;
          actor.rotation.y = Math.atan2(dx, dz);
        }
      }
      if (actor.userData.spiritMesh) actor.userData.spiritMesh.position.y = 1.15 + Math.sin(t * 3 + actor.position.x) * 0.1;
    }
    for (let i = cardAnims.length - 1; i >= 0; i--) {
      const anim = cardAnims[i];
      anim.t += dt;
      anim.update?.(anim, dt, t);
      if (anim.t >= anim.life) {
        fx.remove(anim.mesh);
        cardAnims.splice(i, 1);
        if (!cardAnims.length && lastState) {
          cam.follow = true;
          const cur = lastState.players[lastState.current];
          if (cur) focus(cur.pos, false);
        }
      }
    }
    if (sparkles.material) sparkles.material.opacity = 0.45 + Math.abs(Math.sin(t * 2.4)) * 0.4;
    sparkles.rotation.y = t * 0.02;
    spiritLayer.children.forEach((fig, i) => {
      fig.position.y = TILE_TOP_Y + 0.04 + Math.sin(t * 2.4 + i) * 0.08;
      if (fig.userData.halo) fig.userData.halo.rotation.z = t * 0.8;
    });
    forkLayer.children.forEach((arrow, i) => {
      const base = arrow.userData.baseY ?? 0.92;
      arrow.position.y = base + Math.sin(t * 3.2 + i) * 0.08;
      arrow.scale.setScalar(0.72);
    });
    for (const slot of tileRoots) {
      if (slot.bounce) {
        slot.bounce.t += dt;
        const u = slot.bounce.t / 0.42;
        let y = 0;
        if (u < 0.28) y = -0.19 * (u / 0.28);
        else if (u < 1) {
          const v = (u - 0.28) / 0.72;
          y = -0.19 * (1 - v) * (1 - v) + Math.sin(v * Math.PI) * 0.055 * (1 - v);
        }
        slot.root.position.y = y;
        if (u >= 1) {
          slot.root.position.y = 0;
          slot.bounce = null;
        }
      } else if (slot.root.position.y !== 0) {
        slot.root.position.y = 0;
      }
      if (slot.stepGlow != null) {
        slot.stepGlow -= dt;
        if (slot.glow && !pick) {
          slot.glow.visible = slot.stepGlow > 0;
          slot.glow.material.opacity = Math.max(0, slot.stepGlow / 0.28) * 0.55;
        }
        if (slot.stepGlow <= 0) slot.stepGlow = null;
      }
      if (slot.pickRing?.visible) {
        slot.pickRing.material.opacity = 0.62 + Math.sin(t * 5.2) * 0.28;
        slot.pickRing.scale.setScalar(1 + Math.sin(t * 5.2) * 0.06);
      }
      if (slot.glow?.visible && pick) slot.glow.material.opacity = 0.38 + Math.sin(t * 4) * 0.16;
      else if (slot.glow?.visible && slot.stepGlow == null) slot.glow.material.opacity = 0.38 + Math.sin(t * 4) * 0.16;
      if (slot.grow != null) {
        slot.grow += 0.09;
        const bounce = slot.grow < 1 ? slot.grow : 1 + Math.sin((slot.grow - 1) * Math.PI) * 0.08;
        slot.content.scale.setScalar(Math.min(1.08, bounce));
        if (slot.grow >= 1.35) {
          slot.content.scale.setScalar(1);
          slot.content.position.y = LOT_FLOOR_Y;
          slot.grow = null;
        }
      }
      slot.mark.traverse((obj) => {
        if (obj.userData?.flag) obj.rotation.y = Math.sin(t * 2.2) * 0.18;
      });
    }
    scene.traverse((obj) => {
      if (obj.userData?.blink && obj.material) obj.material.emissiveIntensity = 0.6 + Math.sin(t * 8) * 0.7;
      if (obj.userData?.dropIn) obj.position.y += (0.16 - obj.position.y) * 0.2;
      if (obj.userData?.exhaust === true && obj.material) {
        obj.position.y = 0.18 + Math.sin(t * 8) * 0.04;
        obj.material.opacity = 0.18 + Math.abs(Math.sin(t * 6)) * 0.22;
      }
    });
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      if (b.ring) b.m.scale.setScalar(1 + (1 - b.life) * 2.4);
      b.life -= b.fx ? 0.018 : 0.03;
      if (b.fx) {
        if (b.m.userData.spin) b.m.userData.spin.rotation.y += 0.14;
        if (b.m.userData.drop) b.m.position.y += (0.2 - b.m.position.y) * 0.18;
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
    renderer.render(scene, camera);
  }

  loadGuofeng(renderer).then(() => {
    applyGuofengTextures();
    mats.stone.needsUpdate = true;
    waterMaterial.needsUpdate = true;
    scene.remove(pond);
    pond = makeLotusPond();
    const nextPond = placedScenery().find((item) => item.id === "center-pond") || { x: 0.15, z: 0.1, scale: 0.72 };
    pond.position.set(nextPond.x, 0.02, nextPond.z);
    pond.scale.setScalar(nextPond.scale || 0.72);
    scene.add(pond);
    plantWillows();
    for (const slot of tileRoots) slot.key = "";
    for (const g of tokenMap.values()) actors.remove(g);
    tokenMap.clear();
    if (lastState) sync(lastState);
  }).catch((err) => {
    console.warn("guofeng art pack failed to load", err);
  });

  resize();
  applyCamera();
  frame();
  window.addEventListener("resize", resize);

  return {
    sync,
    animateMove,
    animateDice,
    animateMonster,
    actorPose(playerId) {
      const g = tokenMap.get(playerId);
      if (!g) return null;
      return {
        x: g.position.x,
        y: g.position.y,
        z: g.position.z,
        yaw: g.rotation.y,
        vehicle: g.userData.vehicle || "foot",
        moving: !!g.userData.moving,
      };
    },
    actorScreen(playerId) {
      const g = tokenMap.get(playerId);
      if (!g) return null;
      return projectWorld(g.position.x, g.position.y + 2.35, g.position.z);
    },
    burst,
    setPick,
    beginPlaceMode,
    endPlaceMode,
    setPlaceTile,
    placeTile() {
      return placeMode?.tile ?? null;
    },
    showForkGuides,
    clearForkGuides,
    forkChoiceMeta,
    framePick(indices) {
      const ids = [...(indices || [])];
      const cur = lastState?.players?.[lastState.current];
      if (cur) ids.push(cur.pos);
      if (!ids.length) return;
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const id of ids) {
        const p = worldOf(id);
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z);
        maxZ = Math.max(maxZ, p.z);
      }
      cam.follow = false;
      cam.tx = (minX + maxX) / 2;
      cam.tz = (minZ + maxZ) / 2 - 0.8;
      const span = Math.max(maxX - minX, maxZ - minZ, 8);
      cam.dist = Math.max(16, Math.min(36, span * 1.35 + 10));
      cam.pitch = 0.9;
      cam.yaw = 0.22;
      applyCamera();
    },
    frameFork() {
      const pnd = lastState?.pending;
      if (!pnd || pnd.type !== "fork") return;
      const player = lastState.players[pnd.playerId != null ? pnd.playerId : lastState.current];
      if (!player) return;
      const ids = [player.pos, ...(pnd.options || [])];
      let cx = 0;
      let cz = 0;
      for (const id of ids) {
        const p = worldOf(id);
        cx += p.x;
        cz += p.z;
      }
      cam.follow = false;
      cam.tx = cx / ids.length;
      cam.tz = cz / ids.length - 1.6;
      cam.dist = 22.5;
      cam.pitch = 0.92;
      cam.yaw = 0.18;
      applyCamera();
    },
    playSpiritFx(info) {
      const player = lastState?.players?.[info.playerId];
      if (!player) return;
      const colors = { wealth: 0xffd76a, fortune: 0xff6b6b, angel: 0xfff6d8, earth: 0x7dcc6a, poverty: 0x6a4d88, badluck: 0x8a4dff, confusion: 0xc9b6ff };
      burst(player.pos, colors[info.id] || 0xffe08a);
      burst(player.pos, colors[info.id] || 0xffe08a);
    },
    playUpgradeFx(info) {
      burst(info.tile, 0xffd76a);
      burst(info.tile, 0xffe08a);
      const slot = tileRoots[info.tile];
      if (slot) {
        slot.content.scale.setScalar(0.2);
        slot.content.position.y = LOT_FLOOR_Y;
        slot.grow = 0.2;
      }
    },
    playBombFx(info) {
      const tile = info?.tile ?? 0;
      burst(tile, 0x333333);
      burst(tile, 0xff5533);
      shakeUntil = performance.now() + 420;
      zoomPulse();
    },
    zoomPulse,
    reactRent(playerId, happy) {
      const actor = tokenMap.get(playerId);
      if (!actor) return;
      actor.userData.reactHappy = !!happy;
      actor.userData.reactUntil = performance.now() + 700;
    },
    showEmote(playerId, text) {
      const actor = tokenMap.get(playerId);
      if (!actor || !text) return;
      if (actor.userData.emote) actor.remove(actor.userData.emote);
      const line = String(text).slice(0, 16);
      const tex = canvasTex(384, 96, (g) => {
        g.clearRect(0, 0, 384, 96);
        g.fillStyle = "rgba(255,248,236,.96)";
        roundRect(g, 8, 10, 368, 70, 20);
        g.fill();
        g.strokeStyle = "#e4b65a";
        g.lineWidth = 4;
        roundRect(g, 8, 10, 368, 70, 20);
        g.stroke();
        g.fillStyle = "#3a250f";
        g.font = "800 28px sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(line, 192, 46);
      });
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sprite.scale.set(2.35, 0.62, 1);
      sprite.position.set(0, 2.28, 0);
      actor.add(sprite);
      actor.userData.emote = sprite;
      actor.userData.emoteUntil = performance.now() + 3300;
    },
    playBanishFx(playerId) {
      const player = lastState?.players?.[playerId];
      if (player) burst(player.pos, 0xfff1b0);
      this.playCardFx({ id: "banish", playerId });
    },
    playCardFx(info) {
      const player = lastState?.players?.[info.playerId ?? lastState.current];
      if (!player) return;
      const tile = info.tile ?? player.pos;
      const p = worldOf(tile);
      const from = worldOf(player.pos);
      cam.follow = false;
      cam.dist = Math.min(cam.dist, 16);
      focus(tile, true);
      const prop = new THREE.Group();
      prop.position.set(p.x, TILE_TOP_Y, p.z);
      const id = info.id;
      if (id === "remote") {
        const die = makeCartoonDie();
        die.position.y = 1.2;
        prop.add(die);
        prop.userData.spin = die;
      } else if (id === "turtle") {
        const shell = makeCartoonTurtle();
        prop.add(shell);
        const ring = makeCartoonShockwave();
        prop.add(ring);
        cardAnims.push({
          mesh: prop,
          t: 0,
          life: 2.2,
          update: (anim, _dt, t) => {
            shell.position.x = Math.cos(t * 3) * 0.55;
            shell.position.z = Math.sin(t * 3) * 0.55;
            ring.scale.setScalar(1 + Math.sin(t * 4) * 0.12);
          },
        });
        fx.add(prop);
        burst(tile, 0x7ee0b0);
        return;
      } else if (id === "reverse") {
        prop.add(makeCartoonArrowSign());
      } else if (id === "buy") {
        addBox(prop, 0xe0b84a, 0.55, 0.04, 0.38, 0, 0.7, 0, { metalness: 0.4, roughness: 0.3 });
      } else if (id === "bomb") {
        prop.add(makeCartoonBomb());
      } else if (id === "mine") {
        prop.add(makeCartoonMine(false));
      } else if (id === "block") {
        const block = makeRoadblock();
        block.position.y = 0.2;
        prop.add(block);
      } else if (id === "banish" || id === "summon") {
        prop.add(makeBanishBeam());
        if (id === "summon") prop.add(makeCartoonSpirit(player.spirit || "wealth"));
      } else if (id === "moto" || id === "car") {
        prop.add(id === "moto" ? makeMotorcycle(0xc42828) : makeCar(0xc42828));
      } else if (id === "free") {
        prop.add(makeCartoonShockwave());
      } else if (id === "equal" || id === "audit" || id === "repay") {
        addBox(prop, 0xe0b84a, 0.5, 0.08, 0.32, 0, 0.9, 0, { metalness: 0.35 });
      } else if (id === "wreck") {
        const ball = makeCartoonWreckBall();
        prop.add(ball);
        cardAnims.push({
          mesh: prop,
          t: 0,
          life: 1.8,
          update: (anim) => {
            ball.rotation.z = Math.sin(anim.t * 8) * 0.7;
          },
        });
        fx.add(prop);
        burst(tile, 0xc4a070);
        burst(tile, 0x8a5a32);
        return;
      } else if (id === "monster") {
        const monster = makeMonster();
        prop.add(monster);
        cardAnims.push({
          mesh: prop,
          t: 0,
          life: 1.8,
          update: (anim) => {
            monster.position.y = Math.abs(Math.sin(anim.t * 10)) * 0.35;
          },
        });
        fx.add(prop);
        burst(tile, 0xb388ff);
        return;
      } else if (id === "missile") {
        const missile = makeCartoonMissile();
        missile.position.set(from.x, 1.2, from.z);
        fx.add(missile);
        cardAnims.push({
          mesh: missile,
          t: 0,
          life: 1.6,
          update: (anim) => {
            const u = Math.min(1, anim.t / 1.1);
            missile.position.x = from.x + (p.x - from.x) * u;
            missile.position.z = from.z + (p.z - from.z) * u;
            missile.position.y = 1.2 + Math.sin(u * Math.PI) * 3.2;
            missile.lookAt(p.x, 0.6, p.z);
            if (Math.random() < 0.4) burst(tile, 0xd8c4a0);
            if (u >= 1 && !anim.boomed) {
              anim.boomed = true;
              burst(tile, 0xff5533);
              shakeUntil = performance.now() + 360;
            }
          },
        });
        return;
      } else if (id === "nuke") {
        const warhead = makeCartoonNuke();
        warhead.position.set(p.x, 6.5, p.z);
        fx.add(warhead);
        const wave = makeCartoonShockwave();
        wave.position.set(p.x, TILE_TOP_Y, p.z);
        fx.add(wave);
        const cloud = makeCartoonMushroom();
        cloud.position.set(p.x, TILE_TOP_Y, p.z);
        cloud.visible = false;
        fx.add(cloud);
        cardAnims.push({
          mesh: warhead,
          t: 0,
          life: 2.2,
          update: (anim) => {
            const u = Math.min(1, anim.t / 0.9);
            warhead.position.y = 6.5 - u * 5.8;
            wave.scale.setScalar(1 + anim.t * 3.4);
            if (u >= 1) {
              warhead.visible = false;
              cloud.visible = true;
              cloud.scale.setScalar(0.6 + (anim.t - 0.9) * 0.8);
            }
          },
        });
        cardAnims.push({ mesh: wave, t: 0, life: 2.2 });
        cardAnims.push({ mesh: cloud, t: 0, life: 2.2 });
        shakeUntil = performance.now() + 520;
        return;
      } else if (id === "doll") {
        const doll = makeCartoonDoll();
        prop.add(doll);
        cardAnims.push({
          mesh: prop,
          t: 0,
          life: 2.2,
          update: (anim) => {
            doll.position.x = Math.sin(anim.t * 6) * 0.2;
            doll.rotation.y += 0.08;
            if (Math.random() < 0.2) burst(tile, 0xffe08a);
          },
        });
        fx.add(prop);
        return;
      } else if (id === "worker") {
        const bot = makeCartoonWorker();
        prop.add(bot);
        cardAnims.push({
          mesh: prop,
          t: 0,
          life: 1.8,
          update: () => {
            if (Math.random() < 0.35) burst(tile, 0xffe08a);
          },
        });
        fx.add(prop);
        return;
      } else if (id === "teleport") {
        const portalA = makeCartoonPortal();
        const portalB = makeCartoonPortal();
        portalA.position.set(from.x, TILE_TOP_Y, from.z);
        portalB.position.set(p.x, TILE_TOP_Y, p.z);
        fx.add(portalA);
        fx.add(portalB);
        cardAnims.push({ mesh: portalA, t: 0, life: 1.8, update: (_a, _dt, t) => { portalA.rotation.y = t * 2; } });
        cardAnims.push({ mesh: portalB, t: 0, life: 1.8, update: (_a, _dt, t) => { portalB.rotation.y = -t * 2; } });
        return;
      } else if (id === "sleep" || id === "sleepwalk") {
        const zzz = makeCartoonZzz();
        prop.add(zzz);
        const swirl = makeCartoonShockwave();
        prop.add(swirl);
        cardAnims.push({
          mesh: prop,
          t: 0,
          life: 2.2,
          update: (anim, _dt, t) => {
            zzz.position.y = Math.sin(t * 3) * 0.12;
            swirl.rotation.z = t * 2;
          },
        });
        fx.add(prop);
        return;
      } else if (id === "stay") {
        addBox(prop, 0xe23b3b, 0.08, 0.7, 0.08, 0, 0.5, 0);
        addBox(prop, 0xffe08a, 0.28, 0.18, 0.04, 0.12, 0.78, 0);
      } else {
        addBox(prop, 0xe0b84a, 0.36, 0.08, 0.24, 0, 0.8, 0);
      }
      fx.add(prop);
      cardAnims.push({ mesh: prop, t: 0, life: 1.8, update: (anim) => { if (prop.userData.spin) prop.userData.spin.rotation.y += 0.12; } });
      burst(tile, 0xffe7a0);
    },
    cardFxState() {
      return { count: cardAnims.length, follow: cam.follow, tx: cam.tx, tz: cam.tz };
    },
    recenter(index) {
      cam.dist = 17.2;
      cam.pitch = 0.74;
      cam.yaw = 0.72;
      focus(index ?? 0, true);
    },
    overview() {
      cam.follow = false;
      cam.tx = 0;
      cam.tz = 0;
      cam.dist = 168;
      cam.pitch = 1.1;
      cam.yaw = 0.16;
      applyCamera();
    },
    showcaseProps() {
      cam.follow = false;
      const p = worldOf(0);
      cam.tx = p.x;
      cam.tz = p.z - 0.2;
      cam.dist = 13.8;
      cam.pitch = 0.86;
      cam.yaw = 0.42;
    },
    placeShowcaseProps() {
      while (items.children.length) items.remove(items.children[0]);
      const specs = [
        { make: () => makeMotorcycle(0xf0c14a), ox: -1.7, oz: -1.5, s: 1.7 },
        { make: () => makeCar(0x4a8ad8), ox: 1.8, oz: -1.35, s: 1.45 },
        { make: () => makeRoadblock(), ox: -2.1, oz: 0.4, s: 1.6 },
        { make: () => makeMine(true), ox: -0.7, oz: 1.5, s: 1.9 },
        { make: () => makeCartoonDie(), ox: 0.8, oz: 1.55, s: 1.35 },
        { make: () => makeCartoonTurtle(), ox: 2.1, oz: 0.35, s: 1.45 },
        { make: () => makeCartoonArrowSign(), ox: 0.1, oz: -2.0, s: 1.35 },
      ];
      const p = worldOf(0);
      for (const spec of specs) {
        const mesh = spec.make();
        mesh.position.set(p.x + spec.ox, 0.5, p.z + spec.oz);
        mesh.scale.setScalar(spec.s);
        items.add(mesh);
      }
    },
    frameOwned() {
      cam.follow = false;
      const a = tilePose(1);
      const b = tilePose(10);
      cam.tx = -15.4;
      cam.tz = 13.8;
      cam.dist = 22;
      cam.pitch = 0.7;
      cam.yaw = 0.18;
    },
    frameLandmarks() {
      cam.follow = false;
      cam.tx = 0;
      cam.tz = 0;
      cam.dist = 152;
      cam.pitch = 1.12;
      cam.yaw = 0.12;
    },
    lookAt(x, z, dist = 18) {
      cam.follow = false;
      cam.tx = x;
      cam.tz = z;
      cam.dist = dist;
      cam.pitch = 0.82;
      cam.yaw = 0.4;
    },
    frameSpecials() {
      cam.follow = false;
      const a = tilePose(6);
      const b = tilePose(12);
      cam.tx = (a.x + b.x) / 2;
      cam.tz = (a.z + b.z) / 2;
      cam.dist = 26;
      cam.pitch = 0.94;
      cam.yaw = 0.32;
    },
    pose() {
      return { dist: cam.dist, follow: cam.follow, tx: cam.tx, tz: cam.tz };
    },
    inspectBuildings() {
      const out = [];
      for (const tile of TILES) {
        if (tile.kind !== "property") continue;
        const slot = tileRoots[tile.index];
        const mesh = slot?.content?.userData?.buildingMesh;
        if (!mesh) continue;
        const world = new THREE.Vector3();
        mesh.getWorldPosition(world);
        const pose = tilePose(tile.index);
        out.push({
          index: tile.index,
          large: !!tile.large,
          x: world.x,
          y: world.y,
          z: world.z,
          lotX: pose.lotX,
          lotZ: pose.lotZ,
          lotFloorY: LOT_FLOOR_Y,
          roadX: pose.x,
          roadZ: pose.z,
        });
      }
      return out;
    },
    landmarks() {
      return {
        hospital: { x: hospitalMesh.position.x, z: hospitalMesh.position.z },
        jail: { x: prisonMesh.position.x, z: prisonMesh.position.z },
      };
    },
    resize,
    renderer,
    dispose() {
      cancelAnimationFrame(raf);
      renderer.dispose();
    },
  };
}
