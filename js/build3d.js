/** Glossy stylized 3D cartoon board pieces. */

import * as THREE from "three";
import {
  cartoonMats,
  gloss,
  makeCartoonBridge,
  makeCartoonLantern,
  makeCartoonLotusPond,
  makeCartoonLotPad,
  makeCartoonPavilion,
  makeCartoonRoadTile,
  makeCartoonTree,
  makeLargeBuilding,
  makeSaleSign,
  makeSmallBuilding,
  put,
  roundedGeom,
} from "./cartoon3d.js";

export const mats = {
  stone: cartoonMats.cream,
  slate: cartoonMats.slate,
  moss: cartoonMats.leaf,
  ivory: cartoonMats.ivory,
  wood: cartoonMats.wood,
  gold: cartoonMats.gold,
  red: cartoonMats.coral,
  wet: cartoonMats.lavender,
};

export function applyGuofengTextures() {
  // Pure 3D cartoon board: no painted 2D texture packs.
}

export function makeRoadTile(color = 0xfff6ea) {
  return makeCartoonRoadTile(color);
}

export function makeLotPad(large = false) {
  return makeCartoonLotPad(large);
}

export function salePlaque(large = false) {
  return makeSaleSign(large);
}

export function buildProperty(parent, level, accent, owned, large, building) {
  if (!owned) {
    parent.add(makeSaleSign(!!large));
    return;
  }
  if (level <= 0 || (large && !building)) {
    return;
  }
  const mesh = large ? makeLargeBuilding(building || "hotel", level) : makeSmallBuilding(level, accent);
  mesh.position.y = 0.08;
  mesh.scale.setScalar(large ? 1.18 : 1.55);
  parent.add(mesh);
  parent.userData.buildingMesh = mesh;
}

export function buildLandmark() {
  return new THREE.Group();
}

export function makeLotusPond() {
  return makeCartoonLotusPond();
}

export function makeWillow(scale = 1) {
  return makeCartoonTree(0, 0, scale);
}

export function makeLantern() {
  return makeCartoonLantern();
}

export function makeArchBridge() {
  return makeCartoonBridge();
}

export function makePavilionSilhouette() {
  return makeCartoonPavilion();
}

export const brickMaterial = mats.stone;

function waterCanvas() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 256, 256);
  grd.addColorStop(0, "#4ec8ee");
  grd.addColorStop(0.45, "#7adcf8");
  grd.addColorStop(1, "#3bb8e0");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(255,255,255,${0.08 + (i % 5) * 0.03})`;
    g.beginPath();
    g.ellipse((i * 47) % 256, (i * 73) % 256, 18 + (i % 7), 6, 0.4, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  return tex;
}

export const waterMaterial = new THREE.MeshPhysicalMaterial({
  color: 0x6ad4f4,
  map: waterCanvas(),
  roughness: 0.12,
  metalness: 0.16,
  clearcoat: 0.85,
  clearcoatRoughness: 0.12,
  emissive: 0x2aa8d0,
  emissiveIntensity: 0.18,
});

export { gloss, put, roundedGeom };
