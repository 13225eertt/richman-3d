/** Geometric zero-overlap check for lots, roads, bridges, and scenery. */
import { CHARACTERS, LARGE_LOT_PAIRS, TILES, isLotAnchor, largeLotGroups, lotIndexOf } from "../js/data.js";
import {
  LOT_CLEAR_GAP,
  SCENERY_CLEAR_GAP,
  boxesOverlap,
  bridgeFootprints,
  isCornerTile,
  lotFootprint,
  placedScenery,
  roadFootprint,
  sceneryFootprint,
  tilePose,
} from "../js/util.js";
import { applyDecision, createGame, listTargets, lotProp, settleLanding } from "../js/engine.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function make(seed = 21) {
  const players = CHARACTERS.slice(0, 2).map((c, i) => ({ ...c, human: i === 0 }));
  return createGame({ seed, maxDays: 30, players });
}

const small = TILES.filter((t) => t.kind === "property" && !t.large);
const largeTiles = TILES.filter((t) => t.large);
const largeLots = TILES.filter((t) => t.large && isLotAnchor(t.index));
const propertyTiles = TILES.filter((t) => t.kind === "property");
const nonProperty = TILES.filter((t) => t.kind !== "property");
const propertyRatio = propertyTiles.length / TILES.length;

assert(TILES.length === 96, `棋盘应是 96 格，实际 ${TILES.length}`);
assert(small.length >= 48 && small.length <= 50, `小地数量应在 48–50，实际 ${small.length}`);
assert(largeLots.length === 4, `大地数量应是 4，实际 ${largeLots.length}`);
assert(largeTiles.length === 8, `大地应对应 8 个路面格，实际 ${largeTiles.length}`);
assert(propertyTiles.length >= 56 && propertyTiles.length <= 58, `地产路面格应在 56–58，实际 ${propertyTiles.length}`);
assert(nonProperty.length >= 38 && nonProperty.length <= 40, `非地产格应在 38–40，实际 ${nonProperty.length}`);
assert(propertyRatio >= 0.58 && propertyRatio <= 0.62, `地产占比应接近 3:2，实际 ${(propertyRatio * 100).toFixed(2)}%`);

const lots = TILES.map((t) => lotFootprint(t.index)).filter(Boolean);
const roads = TILES.map((t) => roadFootprint(t.index));
const bridges = bridgeFootprints();
assert(lots.length === small.length + largeLots.length, "大地配对格不应重复生成地块足迹");
assert(lots.every((lot) => lot && lot.box), "地块足迹缺失");
assert(roads.length === TILES.length, "路面足迹数量不对");
assert(bridges.length === 4, `桥梁数量应是 4，实际 ${bridges.length}`);

for (let i = 0; i < lots.length; i++) {
  for (let j = i + 1; j < lots.length; j++) {
    assert(
      !boxesOverlap(lots[i].box, lots[j].box, LOT_CLEAR_GAP),
      `地块 ${lots[i].index} 与 ${lots[j].index} 重叠或间隙不足`,
    );
  }
  for (const road of roads) {
    assert(!boxesOverlap(lots[i].box, road.box, 0.02), `地块 ${lots[i].index} 压到路面 ${road.index}`);
  }
  for (const bridge of bridges) {
    assert(!boxesOverlap(lots[i].box, bridge.box, 0.02), `地块 ${lots[i].index} 压到桥梁 ${bridge.a}-${bridge.b}`);
  }
}

for (const tile of TILES.filter((t) => t.fork)) {
  assert(tile.kind !== "property", `桥梁格 ${tile.index} 不应带地产`);
}

assert(LARGE_LOT_PAIRS.length === 4, "应有 4 组大地配对");
assert(largeLotGroups().length === 4, "大地分组数量不对");
for (const [a, b] of LARGE_LOT_PAIRS) {
  assert(Math.abs(a - b) === 1, `大地配对 ${a}-${b} 必须是相邻两格`);
  assert(!isCornerTile(a) && !isCornerTile(b), `大地 ${a}-${b} 不应放在转角`);
  assert(TILES[a].lotId === TILES[b].lotId && TILES[a].lotId === Math.min(a, b), `大地 ${a}-${b} 应共享 lotId`);
  assert(isLotAnchor(a) && !isLotAnchor(b), `大地 ${a}-${b} 应只有较小索引作为锚点`);
  const poseA = tilePose(a);
  const poseB = tilePose(b);
  assert(Math.hypot(poseA.lotX - poseB.lotX, poseA.lotZ - poseB.lotZ) < 1e-6, `大地 ${a}-${b} 应共用同一地块中心`);
  const sameLine = Math.abs(poseA.x - poseB.x) < 0.01 || Math.abs(poseA.z - poseB.z) < 0.01;
  assert(sameLine, `大地 ${a}-${b} 应落在同一段直路上`);
}

const buyA = make(3);
buyA.beganTurn = true;
buyA.players[0].cash = 20000;
buyA.players[0].pos = LARGE_LOT_PAIRS[0][0];
buyA.needLanding = true;
settleLanding(buyA);
assert(buyA.pending?.type === "buyLarge", "踩大地第一格应可买");
applyDecision(buyA, { act: "yes", building: "mall" });
assert(lotProp(buyA, LARGE_LOT_PAIRS[0][0])?.owner === 0, "买下大地后第一格应归属买家");
assert(lotProp(buyA, LARGE_LOT_PAIRS[0][1]) === lotProp(buyA, LARGE_LOT_PAIRS[0][0]), "两格大地应共享同一地产状态");
assert(buyA.props[lotIndexOf(LARGE_LOT_PAIRS[0][1])].building === "mall", "大地建筑应写在共享地产上");
assert(buyA.props[LARGE_LOT_PAIRS[0][1]] == null, "大地第二格不应另存一份地产");

const buyB = make(4);
buyB.beganTurn = true;
buyB.players[0].cash = 20000;
buyB.players[0].pos = LARGE_LOT_PAIRS[0][1];
buyB.needLanding = true;
settleLanding(buyB);
assert(buyB.pending?.type === "buyLarge", "踩大地第二格也应可买同一块地");
applyDecision(buyB, { act: "yes", building: "hotel" });
assert(lotProp(buyB, LARGE_LOT_PAIRS[0][0]).owner === 0 && lotProp(buyB, LARGE_LOT_PAIRS[0][0]).building === "hotel", "从第二格买入应写入同一大地");

const owned = make(5);
owned.beganTurn = true;
owned.props[LARGE_LOT_PAIRS[1][0]] = { owner: 0, level: 1, mortgaged: false, loan: 0, building: "lab", researchLeft: 6 };
owned.players[0].cards = [{ uid: "w", id: "worker" }];
const workerTargets = listTargets(owned, "worker").map((t) => t.value);
assert(workerTargets.includes(LARGE_LOT_PAIRS[1][0]), "机器工人应能选大地锚点");
assert(!workerTargets.includes(LARGE_LOT_PAIRS[1][1]), "机器工人不应把大地第二格当成另一块地");

const scenery = placedScenery().map((item) => sceneryFootprint(item));
assert(scenery.length >= 12, `清场后仍应保留一批装饰，实际 ${scenery.length}`);
for (const prop of scenery) {
  for (const road of roads) {
    assert(!boxesOverlap(prop.box, road.box, SCENERY_CLEAR_GAP), `${prop.kind} (${prop.x.toFixed(2)},${prop.z.toFixed(2)}) 压到路面 ${road.index}`);
  }
  for (const lot of lots) {
    assert(!boxesOverlap(prop.box, lot.box, SCENERY_CLEAR_GAP), `${prop.kind} (${prop.x.toFixed(2)},${prop.z.toFixed(2)}) 压到地块 ${lot.index}`);
  }
  for (const bridge of bridges) {
    assert(!boxesOverlap(prop.box, bridge.box, SCENERY_CLEAR_GAP), `${prop.kind} (${prop.x.toFixed(2)},${prop.z.toFixed(2)}) 压到桥梁 ${bridge.a}-${bridge.b}`);
  }
}

console.log(
  `零重叠检查通过：小地 ${small.length}，大地 ${largeLots.length}（路面 ${largeTiles.length}），地产 ${propertyTiles.length}/${TILES.length}（${(propertyRatio * 100).toFixed(2)}%），装饰 ${scenery.length}`,
);
