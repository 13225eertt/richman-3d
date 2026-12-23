/** 5-step placement range, useCard rejection, and spirit descriptions. */
import { CHARACTERS, LINKS, SPIRITS, TILES, neighborsOf } from "../js/data.js";
import { createGame, listTargets, tilesWithinSteps, useCard } from "../js/engine.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function make(seed = 7) {
  const players = CHARACTERS.slice(0, 2).map((c, i) => ({ ...c, human: i === 0 }));
  return createGame({
    seed,
    maxDays: 8,
    players,
    setup: { opponents: 1, maxDays: 8, humanIndex: 0 },
  });
}

function bfs(from, maxSteps) {
  const dist = new Map([[from, 0]]);
  const q = [from];
  for (let i = 0; i < q.length; i++) {
    const cur = q[i];
    const d = dist.get(cur);
    if (d >= maxSteps) continue;
    for (const nb of neighborsOf(cur)) {
      if (dist.has(nb)) continue;
      dist.set(nb, d + 1);
      q.push(nb);
    }
  }
  return q;
}

const fromStart = tilesWithinSteps(0, 5);
assert(fromStart.includes(0), "起点应算在 0 步内");
assert(fromStart.includes(5), "起点向前 5 步应能走到街尾");
assert(!fromStart.includes(6), "起点向前 6 步不应进入范围");
assert(fromStart.includes(64), "岔路应能走进内岛");
assert(fromStart.includes(63), "起点向后也应能走 1 步");
assert(JSON.stringify(fromStart.slice().sort((a, b) => a - b)) === JSON.stringify(bfs(0, 5).slice().sort((a, b) => a - b)), "BFS 结果应与独立实现一致");

const fromFork = tilesWithinSteps(16, 5);
assert(fromFork.includes(72), "从西桥岔路应能走到内岛 72");
assert(LINKS[16].includes(72), "16 应连着 72");
assert(fromFork.includes(15) && fromFork.includes(17), "岔路前后都应计入步数");

for (const id of ["angel", "wealth", "fortune", "earth", "poverty", "badluck", "confusion"]) {
  const spec = SPIRITS[id];
  assert(spec?.desc && spec.desc.length >= 8, `${id} 缺少效果说明`);
  assert(spec.desc.includes("回合"), `${id} 的说明应写明持续回合`);
}

const state = make(3);
state.beganTurn = true;
state.players[0].pos = 0;
state.players[0].from = 63;
state.players[0].cards = [
  { uid: "bomb-1", id: "bomb" },
  { uid: "mine-1", id: "mine" },
  { uid: "block-1", id: "block" },
];

for (const cardId of ["bomb", "mine", "block"]) {
  const targets = listTargets(state, cardId).map((t) => t.value);
  assert(targets.length > 0, `${cardId} 应有可放置格子`);
  assert(!targets.includes(0), `${cardId} 不能放在起点`);
  for (const tile of targets) {
    assert(fromStart.includes(tile), `${cardId} 目标 ${tile} 超出 5 步`);
    assert(TILES[tile].kind !== "start", `${cardId} 不应列出起点`);
  }
  assert(!targets.includes(6), `${cardId} 不应包含 6 步外的格子`);
}

const far = useCard(state, "bomb-1", 6);
assert(!far.ok, "超出 5 步的炸弹应被拒绝");
assert(/5 步/.test(far.reason), `拒绝原因应提到 5 步，实际是 ${far.reason}`);
assert(state.players[0].cards.some((c) => c.uid === "bomb-1"), "被拒绝后炸弹应仍在手里");

const near = useCard(state, "bomb-1", 5);
assert(near.ok, near.reason);
assert(state.items.some((it) => it.tile === 5 && it.kind === "bomb"), "5 步内应能放下炸弹");

state.cardsUsed = 0;
const mineFar = useCard(state, "mine-1", 20);
assert(!mineFar.ok, "远处地雷应被拒绝");
const blockOk = useCard(state, "block-1", 1);
assert(blockOk.ok, blockOk.reason);

state.players[0].pos = 16;
state.players[0].cards = [{ uid: "mine-2", id: "mine" }];
state.cardsUsed = 0;
const inner = listTargets(state, "mine").map((t) => t.value);
assert(inner.includes(72), "站在岔路时应能把地雷放到内岛入口");
const placed = useCard(state, "mine-2", 72);
assert(placed.ok, placed.reason);

console.log("5 步放置范围、越界拒绝和神仙说明检查通过");
