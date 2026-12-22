/** Dice face mapping. Camera-local +Z faces the player, so the rolled face is squared to the view. */

import * as THREE from "three";

/** BoxGeometry material order: +X, -X, +Y, -Y, +Z, -Z. Opposite faces sum to 7. */
export const DIE_FACE_ORDER = [3, 4, 1, 6, 2, 5];

export const DIE_FACE_NORMAL = {
  1: new THREE.Vector3(0, 1, 0),
  2: new THREE.Vector3(0, 0, 1),
  3: new THREE.Vector3(1, 0, 0),
  4: new THREE.Vector3(-1, 0, 0),
  5: new THREE.Vector3(0, 0, -1),
  6: new THREE.Vector3(0, -1, 0),
};

const CAMERA_FORWARD = new THREE.Vector3(0, 0, 1);

export function dieFaceQuaternion(n) {
  const face = Math.max(1, Math.min(6, n | 0));
  const euler = new THREE.Euler();
  if (face === 2) euler.set(0, 0, 0);
  else if (face === 5) euler.set(0, Math.PI, 0);
  else if (face === 1) euler.set(Math.PI / 2, 0, 0);
  else if (face === 6) euler.set(-Math.PI / 2, 0, 0);
  else if (face === 3) euler.set(0, -Math.PI / 2, 0);
  else euler.set(0, Math.PI / 2, 0);
  return new THREE.Quaternion().setFromEuler(euler);
}

export function facingFace(quaternion) {
  let best = 1;
  let bestDot = -Infinity;
  const q = quaternion instanceof THREE.Quaternion ? quaternion : new THREE.Quaternion();
  for (let n = 1; n <= 6; n++) {
    const world = DIE_FACE_NORMAL[n].clone().applyQuaternion(q);
    const dot = world.dot(CAMERA_FORWARD);
    if (dot > bestDot) {
      bestDot = dot;
      best = n;
    }
  }
  return { face: best, alignment: bestDot };
}

export function diceBadgeText(faces) {
  const list = Array.isArray(faces) && faces.length ? faces : [1];
  const total = list.reduce((a, b) => a + b, 0);
  if (list.length === 1) return `🎲 ${list[0]}`;
  return `🎲 ${list.join(" + ")} = ${total}`;
}
