/** Concept C Guofeng art pack loader. */

import * as THREE from "three";

export const GUOFENG_BASE = "/assets/guofeng/";

export const LOOK_ART = {
  shu: "aning",
  fu: "qingyan",
  qian: "jinbao",
  lin: "cuizhu",
};

export const SMALL_BLD = ["", "bld-small-1.png", "bld-small-2.png", "bld-small-3.png", "bld-small-4.png"];
export const LARGE_BLD = {
  lab: "bld-large-research.png",
  oil: "bld-large-oil.png",
  hotel: "bld-large-hotel.png",
  park: "bld-large-park.png",
};

export const CARD_ART = {
  moto: `${GUOFENG_BASE}card-moto.png`,
  car: `${GUOFENG_BASE}card-car.png`,
  banish: `${GUOFENG_BASE}spirit-caishen.png`,
};

const CARD_LOOK = {
  remote: { bg: ["#3a2a12", "#8a6230"], ink: "#ffe7a0", mark: "骰" },
  block: { bg: ["#4a2418", "#a33b2a"], ink: "#ffe0c8", mark: "障" },
  mine: { bg: ["#2a2418", "#6a5430"], ink: "#f0d48a", mark: "雷" },
  bomb: { bg: ["#3a1414", "#8a2424"], ink: "#ffd0c8", mark: "炸" },
  equal: { bg: ["#1d3a32", "#2f7a62"], ink: "#d8ffe8", mark: "均" },
  free: { bg: ["#1d3348", "#2f6a9a"], ink: "#d8ecff", mark: "免" },
  audit: { bg: ["#2a2418", "#6a5a30"], ink: "#ffe7a0", mark: "税" },
  buy: { bg: ["#3a2a12", "#b8860b"], ink: "#fff4c8", mark: "契" },
  wreck: { bg: ["#3a2418", "#8a4a28"], ink: "#ffe0c0", mark: "拆" },
  turtle: { bg: ["#1d3a28", "#2f7a4a"], ink: "#d8ffd8", mark: "龟" },
  reverse: { bg: ["#2a1d3a", "#6a3a8a"], ink: "#f0d8ff", mark: "转" },
  monster: { bg: ["#24142a", "#5a2d6a"], ink: "#f0d8ff", mark: "兽" },
};

const cardArtCache = new Map();

export function cardArtUrl(id) {
  if (CARD_ART[id]) return CARD_ART[id];
  if (cardArtCache.has(id)) return cardArtCache.get(id);
  const look = CARD_LOOK[id] || { bg: ["#2a2418", "#6a5430"], ink: "#ffe7a0", mark: "卡" };
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 320;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, 320);
  grd.addColorStop(0, look.bg[1]);
  grd.addColorStop(1, look.bg[0]);
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 320);
  g.strokeStyle = "#f0d48a";
  g.lineWidth = 10;
  g.strokeRect(10, 10, 236, 300);
  g.strokeStyle = "rgba(255,236,190,.45)";
  g.lineWidth = 3;
  g.strokeRect(22, 22, 212, 276);
  g.fillStyle = look.ink;
  g.font = "800 92px serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(look.mark, 128, 150);
  g.font = "700 28px serif";
  g.fillText("古镇", 128, 250);
  const url = c.toDataURL("image/png");
  cardArtCache.set(id, url);
  return url;
}

export const SPIRIT_HALO = {
  wealth: 0xffd24a,
  fortune: 0xff4a4a,
  angel: 0xfff6e8,
  earth: 0x3dce86,
  poverty: 0x3a2458,
  badluck: 0x8a4dff,
  confusion: 0xc9b6ff,
};

const FILES = [
  "bld-small-1.png", "bld-small-2.png", "bld-small-3.png", "bld-small-4.png",
  "bld-large-research.png", "bld-large-oil.png", "bld-large-hotel.png", "bld-large-park.png",
  "char-aning.png", "char-qingyan.png", "char-jinbao.png", "char-cuizhu.png",
  "avatar-aning.png", "avatar-qingyan.png", "avatar-jinbao.png", "avatar-cuizhu.png",
  "spirit-caishen.png", "spirit-bad.png",
  "card-moto.png", "card-car.png",
  "prop-willow.png", "prop-lotus-pond.png",
  "tex-water.jpg", "tex-stone.jpg",
];

const cache = new Map();
let loading = null;

function configure(tex, renderer, { repeat = false, srgb = true } = {}) {
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() || 8;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export function artUrl(file) {
  return `${GUOFENG_BASE}${file}`;
}

export function avatarUrl(look) {
  const art = LOOK_ART[look];
  return art ? artUrl(`avatar-${art}.png`) : "";
}

export function charUrl(look) {
  const art = LOOK_ART[look];
  return art ? artUrl(`char-${art}.png`) : "";
}

export function getTex(file) {
  return cache.get(file) || null;
}

export function loadGuofeng(renderer) {
  if (loading) return loading;
  const loader = new THREE.TextureLoader();
  loading = Promise.all(
    FILES.map(
      (file) =>
        new Promise((resolve, reject) => {
          loader.load(
            artUrl(file),
            (tex) => {
              const repeat = file.startsWith("tex-");
              configure(tex, renderer, { repeat, srgb: true });
              cache.set(file, tex);
              resolve(tex);
            },
            undefined,
            () => reject(new Error(`missing ${file}`)),
          );
        }),
    ),
  ).then(() => cache);
  return loading;
}

export function spriteFrom(file, height, extra = {}) {
  const tex = getTex(file);
  if (!tex) return null;
  const img = tex.image || {};
  const aspect = (img.width || 1) / (img.height || 1);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    alphaTest: extra.alphaTest ?? 0.08,
    depthWrite: extra.depthWrite ?? false,
    color: extra.color ?? 0xffffff,
    opacity: extra.opacity ?? 1,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(height * aspect, height, 1);
  sprite.center.set(0.5, extra.centerY ?? 0.08);
  sprite.userData.art = file;
  sprite.userData.aspect = aspect;
  sprite.userData.baseH = height;
  return sprite;
}

export function contactShadow(radius = 0.72) {
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({ color: 0x3a2a18, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  return shadow;
}
