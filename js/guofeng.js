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
    new THREE.MeshBasicMaterial({ color: 0x1a120c, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  return shadow;
}
