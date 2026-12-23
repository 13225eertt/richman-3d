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
  makeWeepingWillow,
  makeWoodenBoat,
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

export function makeRoadTile(color = 0xff8a9a) {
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
  mesh.position.set(0, 0, 0);
  mesh.scale.setScalar(large ? 0.88 : 0.98);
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
  return makeWeepingWillow(scale);
}

export function makeRoundTree(scale = 1) {
  return makeCartoonTree(0, 0, scale);
}

export function makeBoat() {
  return makeWoodenBoat();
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
  grd.addColorStop(0, "#8ee0ff");
  grd.addColorStop(0.5, "#7ad6fb");
  grd.addColorStop(1, "#6ecff8");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 36; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.28 + (i % 4) * 0.08})`;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo((i * 41) % 256, (i * 67) % 256);
    g.lineTo(((i * 41) % 256) + 28, ((i * 67) % 256) + 6);
    g.stroke();
    g.fillStyle = "rgba(255,255,255,0.7)";
    g.beginPath();
    g.arc((i * 53) % 256, (i * 29) % 256, 1.6, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  return tex;
}

export const waterMaterial = new THREE.MeshPhysicalMaterial({
  color: 0x7ad6fb,
  map: waterCanvas(),
  roughness: 0.12,
  metalness: 0.08,
  clearcoat: 0.88,
  clearcoatRoughness: 0.12,
  emissive: 0x6ecff8,
  emissiveIntensity: 0.28,
});

export { gloss, put, roundedGeom };
