/** Dice face-to-camera mapping. */
import * as THREE from "three";
import { DIE_FACE_ORDER, dieFaceQuaternion, facingFace, diceBadgeText } from "../js/dice.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

assert(DIE_FACE_ORDER.length === 6, "骰子应有 6 个面");
assert(new Set(DIE_FACE_ORDER).size === 6, "骰子六个面不能重复");
for (let i = 0; i < 6; i += 2) {
  assert(DIE_FACE_ORDER[i] + DIE_FACE_ORDER[i + 1] === 7, "对面点数应合计为 7");
}

for (let n = 1; n <= 6; n++) {
  const q = dieFaceQuaternion(n);
  const hit = facingFace(q);
  assert(hit.face === n, `点数 ${n} 停下后朝向镜头的应是 ${n}，实际是 ${hit.face}`);
  assert(hit.alignment > 0.98, `点数 ${n} 应正面朝向镜头，对齐度 ${hit.alignment}`);
  const tilted = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0.06, 0)).multiply(q);
  const tiltedHit = facingFace(tilted);
  assert(tiltedHit.face === n, `点数 ${n} 轻微倾斜后仍应正面朝向镜头`);
  assert(tiltedHit.alignment > 0.98, `点数 ${n} 倾斜后对齐度 ${tiltedHit.alignment}`);
}

assert(diceBadgeText([5]) === "🎲 5", "单骰结果徽章不对");
assert(diceBadgeText([3, 4]) === "🎲 3 + 4 = 7", "双骰结果徽章不对");
console.log("骰子朝向检查通过");
