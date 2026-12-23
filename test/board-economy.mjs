/** Square streets, bridge clearance, contiguous rent, and weekly price index. */
import { CHARACTERS, TILES, LINKS } from "../js/data.js";
import {
  PATH,
  tilePose,
  SMALL_LOT_SIZE,
  LARGE_LOT_SIZE,
  CELL_PITCH,
  LOT_CLEAR_GAP,
  lotFootprint,
  roadFootprint,
  bridgeFootprints,
  boxesOverlap,
} from "../js/util.js";
import { chainInfo, computeToll, createGame, endTurn, streetMembers } from "../js/engine.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function make(seed = 21) {
  const players = CHARACTERS.slice(0, 2).map((c, i) => ({ ...c, human: i === 0 }));
  return createGame({ seed, maxDays: 30, players });
}

const larges = TILES.filter((t) => t.large && t.index === t.lotId);
assert(larges.length === 4, `大地数量应是 4，实际 ${larges.length}`);
const smallLots = TILES.filter((t) => t.kind === "property" && !t.large);
assert(smallLots.length >= 48 && smallLots.length <= 50, `小地数量应在 48–50，实际 ${smallLots.length}`);
for (const tile of TILES) {
  if (tile.kind === "property") {
    const corner = tile.index === 8 || tile.index === 24 || tile.index === 40 || tile.index === 56 || tile.index === 68 || tile.index === 76 || tile.index === 84 || tile.index === 92;
    assert(!corner, `转角格 ${tile.index} 不应带地产`);
  }
}
const need = { start: 1, bank: 1, shop: 4, fate: 2, news: 2, chance: 2, lottery: 2, tax: 1, stock: 1, bonus: 1, penalty: 1, cardtile: 1, points: 1, magic: 1, minigame: 1 };
for (const [kind, count] of Object.entries(need)) {
  const got = TILES.filter((t) => t.kind === kind).length;
  assert(got >= count, `${kind} 特殊格少了：${got} < ${count}`);
}

const bridges = TILES.filter((t) => t.fork).map((t) => t.index);
assert(bridges.length >= 4, "应有桥梁岔路");
for (const index of bridges) {
  assert(TILES[index].kind !== "property", `桥梁格 ${index} 不应带地产`);
}

const bridgesSpans = [];
for (const tile of TILES) {
  if (!tile.fork) continue;
  for (const nb of LINKS[tile.index] || []) {
    if (Math.abs(tile.index - nb) === 1) continue;
    const a = tilePose(tile.index);
    const b = tilePose(nb);
    bridgesSpans.push({ a, b });
  }
}

function distToSegment(px, pz, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz || 1;
  let t = ((px - a.x) * dx + (pz - a.z) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t));
}

for (const tile of TILES) {
  if (tile.kind !== "property") continue;
  const pose = tilePose(tile.index);
  const size = tile.large ? LARGE_LOT_SIZE : SMALL_LOT_SIZE;
  for (const span of bridgesSpans) {
    const dist = distToSegment(pose.lotX, pose.lotZ, span.a, span.b);
    assert(dist > size / 2 + 0.35, `${tile.name} 的地块压到了桥面，距离 ${dist.toFixed(2)}`);
  }
}

let runs = 0;
for (let i = 0; i < TILES.length; i++) {
  if (TILES[i].kind !== "property" || TILES[i].large) continue;
  const street = streetMembers(i);
  if (street[0] !== i) continue;
  if (street.length >= 3) runs += 1;
}
assert(runs >= 4, `连续小地街道太少：${runs}`);
const longRuns = [];
for (let i = 0; i < TILES.length; i++) {
  if (TILES[i].kind !== "property" || TILES[i].large) continue;
  const run = streetMembers(i);
  if (run[0] === i && run.length >= 3) longRuns.push(run.length);
}
assert(longRuns.length >= 4, `3 格以上的连续街道太少：${longRuns.length}`);
assert(longRuns.some((n) => n >= 3 && n <= 4), "应有 3 到 4 连的小地街");

const street = streetMembers(1);
assert(street.length >= 3, "起点旁应有连续小地");
const rent = make(4);
const base = computeToll(rent, street[0], 1, 0);
rent.props[street[0]] = { owner: 0, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
rent.props[street[1]] = { owner: 0, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
const chained = computeToll(rent, street[0], 1, 0);
assert(chained === Math.round(base * 1.2), `相邻两块应连锁加租 20%，基础 ${base} 实际 ${chained}`);
assert(chainInfo(rent, street[0], 0).chain, "相邻持有应显示连锁加租");
for (const index of street) {
  rent.props[index] = { owner: 0, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
}
const mono = computeToll(rent, street[0], 1, 0);
assert(mono === base * 2, `整街买齐应翻倍，基础 ${base} 实际 ${mono}`);
assert(chainInfo(rent, street[0], 0).mono, "整街买齐应标记整街翻倍");

const week = make(8);
assert(week.priceIndex === 1, "开局物价应为 ×1");
const toll1 = computeToll(week, 1, 1, 0);
function finishDay(state) {
  for (let i = 0; i < state.players.length; i++) {
    state.current = i;
    state.beganTurn = true;
    state.hasRolled = true;
    state.pending = null;
    endTurn(state);
  }
}
for (let d = 0; d < 15; d++) finishDay(week);
assert(week.day === 16, `第 15 天结束后应进入第 16 日，实际 ${week.day}`);
assert(week.priceIndex === 2, `第 16 日物价应为 ×2，实际 ${week.priceIndex}`);
assert(/物价指数上涨至 ×2/.test(week.log.map((x) => x.text).join("\n")), "满 15 日应公告物价上涨");
const toll2 = computeToll(week, 1, 1, 0);
assert(toll2 === toll1 * 2, `物价 ×2 应让过路费翻倍，${toll1} -> ${toll2}`);

let minPitch = Infinity;
for (let i = 0; i < 64; i++) {
  const a = PATH[i];
  const b = PATH[(i + 1) % 64];
  minPitch = Math.min(minPitch, Math.hypot(b[0] - a[0], b[1] - a[1]));
}
assert(minPitch >= CELL_PITCH - 0.01, `直街格子间距应约为 ${CELL_PITCH}，实际最小 ${minPitch}`);

const lots = TILES.filter((t) => t.kind === "property").map((t) => lotFootprint(t.index)).filter(Boolean);
const roads = TILES.map((t) => roadFootprint(t.index));
const bridgeBoxes = bridgeFootprints();
assert(lots.length === smallLots.length + larges.length, "大地配对格不应重复生成地块足迹");
for (let i = 0; i < lots.length; i++) {
  for (let j = i + 1; j < lots.length; j++) {
    assert(!boxesOverlap(lots[i].box, lots[j].box, LOT_CLEAR_GAP), `地块 ${lots[i].index} 与 ${lots[j].index} 重叠或间隙不足`);
  }
  for (const road of roads) {
    assert(!boxesOverlap(lots[i].box, road.box, 0.02), `地块 ${lots[i].index} 压到路面 ${road.index}`);
  }
  for (const bridge of bridgeBoxes) {
    assert(!boxesOverlap(lots[i].box, bridge.box, 0.02), `地块 ${lots[i].index} 压到桥梁 ${bridge.a}-${bridge.b}`);
  }
}

console.log("直街地块、桥梁净空、连锁翻倍、零重叠和物价检查通过");
