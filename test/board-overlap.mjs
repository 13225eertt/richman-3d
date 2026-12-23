/** Geometric zero-overlap check for lots, roads, bridges, and scenery. */
import { CHARACTERS, HOSPITAL_EXIT, JAIL_EXIT, LANDMARKS, LARGE_LOT_PAIRS, LINKS, MAIN_BOARD_LEN, TILES, isExitTile, isLotAnchor, largeLotGroups, lotIndexOf } from "../js/data.js";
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
import { applyDecision, createGame, listTargets, lotProp, rollAndMove, settleLanding, startTurn } from "../js/engine.js";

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
const mainTiles = TILES.filter((t) => t.index < MAIN_BOARD_LEN);
const propertyTiles = mainTiles.filter((t) => t.kind === "property");
const nonProperty = mainTiles.filter((t) => t.kind !== "property");
const propertyRatio = propertyTiles.length / MAIN_BOARD_LEN;

assert(MAIN_BOARD_LEN === 96, "主环应是 96 格");
assert(TILES.length === 102, `棋盘应含 6 格出口，实际 ${TILES.length}`);
assert(small.length >= 48 && small.length <= 50, `小地数量应在 48–50，实际 ${small.length}`);
assert(largeLots.length === 4, `大地数量应是 4，实际 ${largeLots.length}`);
assert(largeTiles.length === 8, `大地应对应 8 个路面格，实际 ${largeTiles.length}`);
assert(propertyTiles.length >= 56 && propertyTiles.length <= 58, `地产路面格应在 56–58，实际 ${propertyTiles.length}`);
assert(nonProperty.length >= 38 && nonProperty.length <= 40, `非地产格应在 38–40，实际 ${nonProperty.length}`);
assert(propertyRatio >= 0.58 && propertyRatio <= 0.61, `主环地产占比应接近 3:2，实际 ${(propertyRatio * 100).toFixed(2)}%`);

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

for (const tile of TILES) {
  if (!isCornerTile(tile.index)) continue;
  assert(tile.kind !== "property", `转角格 ${tile.index} 不应是地产`);
  assert(!lotFootprint(tile.index), `转角格 ${tile.index} 不应生成地块`);
}

const ISLAND_LIMIT = 22.8;
for (const lot of lots) {
  assert(!isCornerTile(lot.index), `地块 ${lot.index} 不应挂在转角`);
  const pose = tilePose(lot.index);
  const tile = TILES[lot.index];
  if (tile.large && tile.lotPair) {
    const a = tilePose(tile.lotPair[0]);
    const b = tilePose(tile.lotPair[1]);
    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2;
    const axisAligned = Math.abs(lot.x - midX) < 0.05 || Math.abs(lot.z - midZ) < 0.05;
    assert(axisAligned, `大地 ${lot.index} 应正交贴在直路边`);
    assert(Math.abs(a.x - b.x) < 0.05 || Math.abs(a.z - b.z) < 0.05, `大地 ${lot.index} 应贴在直路段上`);
  } else {
    const axisAligned = Math.abs(pose.lotX - pose.x) < 0.05 || Math.abs(pose.lotZ - pose.z) < 0.05;
    assert(axisAligned, `地块 ${lot.index} 应正交贴在直路边，而不是斜出转角`);
    const straight = Math.abs(Math.abs(pose.x) - 16) < 0.05 || Math.abs(Math.abs(pose.z) - 16) < 0.05 || Math.abs(Math.abs(pose.x) - 8) < 0.05 || Math.abs(Math.abs(pose.z) - 8) < 0.05;
    assert(straight, `地块 ${lot.index} 应贴在直路段上`);
  }
  assert(lot.box.maxX <= ISLAND_LIMIT && lot.box.minX >= -ISLAND_LIMIT && lot.box.maxZ <= ISLAND_LIMIT && lot.box.minZ >= -ISLAND_LIMIT, `地块 ${lot.index} 超出岛屿边界`);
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
owned.players[0].pos = LARGE_LOT_PAIRS[1][0];
owned.players[0].from = LARGE_LOT_PAIRS[1][0] - 1;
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

function assertExitBranch(exit, join, label) {
  assert(exit.length >= 2 && exit.length <= 3, `${label} 出口应有 2–3 格`);
  for (let i = 0; i < exit.length; i++) {
    const tile = TILES[exit[i]];
    assert(tile?.kind === "exit", `${label} 出口格 ${exit[i]} 类型不对`);
    assert(isExitTile(exit[i]), `${label} 出口格 ${exit[i]} 未被识别`);
    const next = i === exit.length - 1 ? join : exit[i + 1];
    assert((LINKS[exit[i]] || []).includes(next), `${label} ${exit[i]} 应连到 ${next}`);
    const a = tilePose(exit[i]);
    const b = tilePose(next);
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    assert(dist > 1.6 && dist < 2.4, `${label} 出口格间距异常 ${dist.toFixed(2)}`);
  }
  const first = tilePose(exit[0]);
  const last = tilePose(exit[exit.length - 1]);
  const gate = tilePose(join);
  const cross = (last.x - first.x) * (gate.z - first.z) - (last.z - first.z) * (gate.x - first.x);
  assert(Math.abs(cross) < 0.2, `${label} 出口应排成直线通向主干道`);
}

assertExitBranch(HOSPITAL_EXIT, LANDMARKS.hospital.join, "医院");
assertExitBranch(JAIL_EXIT, LANDMARKS.jail.join, "监狱");

const fromRoad = make(8);
fromRoad.beganTurn = true;
fromRoad.players[0].pos = 7;
fromRoad.players[0].from = 6;
fromRoad.players[0].dir = 1;
fromRoad.dog = { pos: 40, dir: 1 };
rollAndMove(fromRoad, 1);
assert(fromRoad.players[0].pos === 8, "主干道走到医院转角不应拐进出口");
assert(fromRoad.pending?.type !== "fork", "主干道经过医院转角不应出现岔路");

const leave = make(9);
leave.players[0].pos = LANDMARKS.hospital.entry;
leave.players[0].from = LANDMARKS.hospital.entry;
leave.players[0].dir = 1;
leave.players[0].detained = 1;
leave.players[0].detainWhere = "hospital";
leave.players[0].holdReturn = LANDMARKS.hospital.entry;
leave.beganTurn = false;
startTurn(leave);
assert(leave.pending?.type === "detain", "住院回合应先休息");
applyDecision(leave, { act: "stay" });
assert(leave.players[0].detained === 0, "住满天数后应出院");
assert(leave.players[0].pos === HOSPITAL_EXIT[0], "出院后应站在医院出口第 1 格");
leave.current = 0;
leave.beganTurn = true;
leave.pending = null;
leave.hasRolled = false;
leave.needLanding = false;
leave.lastMove = null;
leave.moveState = null;
leave.dog = { pos: 40, dir: 1 };
const walkOut = rollAndMove(leave, 4);
assert(walkOut.path[0] === HOSPITAL_EXIT[0], "出院后应从出口第 1 格起步");
assert(walkOut.path.includes(HOSPITAL_EXIT[1]) && walkOut.path.includes(HOSPITAL_EXIT[2]) && walkOut.path.includes(8), `出院路线应经过出口并回到主干道，实际 ${walkOut.path}`);
assert(leave.pending?.type !== "fork", "从医院出口回到主干道不应卡在岔路");
assert(!isExitTile(leave.players[0].pos), "走完出口后应回到主干道");

const leaveJail = make(10);
leaveJail.players[0].pos = LANDMARKS.jail.entry;
leaveJail.players[0].dir = -1;
leaveJail.players[0].detained = 1;
leaveJail.players[0].detainWhere = "jail";
leaveJail.players[0].holdReturn = LANDMARKS.jail.entry;
leaveJail.beganTurn = false;
startTurn(leaveJail);
applyDecision(leaveJail, { act: "stay" });
assert(leaveJail.players[0].pos === JAIL_EXIT[0], "出狱后应站在监狱出口第 1 格");

console.log(
  `零重叠检查通过：小地 ${small.length}，大地 ${largeLots.length}（路面 ${largeTiles.length}），主环地产 ${propertyTiles.length}/${MAIN_BOARD_LEN}（${(propertyRatio * 100).toFixed(2)}%），装饰 ${scenery.length}，出口 ${HOSPITAL_EXIT.length}+${JAIL_EXIT.length}`,
);
