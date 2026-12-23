/** Fork traversal: no backward exits, no oscillation, no replayed segments. */
import { CHARACTERS, LINKS, TILES, neighborsOf } from "../js/data.js";
import { applyDecision, createGame, rollAndMove, useCard } from "../js/engine.js";
import { decide } from "../js/ai.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function make(seed = 5) {
  const players = CHARACTERS.slice(0, 2).map((c, i) => ({ ...c, human: i === 0 }));
  return createGame({
    seed,
    maxDays: 8,
    diceCount: 1,
    players,
    setup: { opponents: 1, maxDays: 8, diceCount: 1, humanIndex: 0 },
  });
}

function isNeighbor(a, b) {
  return (LINKS[a] || []).includes(b);
}

function assertWalk(path, label) {
  assert(path?.length, `${label}: 路径是空的`);
  for (let i = 1; i < path.length; i++) {
    assert(isNeighbor(path[i - 1], path[i]), `${label}: ${path[i - 1]} 到 ${path[i]} 不相邻`);
    if (i >= 2) {
      assert(path[i] !== path[i - 2], `${label}: 在 ${path[i - 1]} 来回走了 ${path.join("→")}`);
    }
  }
}

function resolveForks(state, pickFn) {
  const seen = [];
  let guard = 0;
  while (state.pending?.type === "fork" && guard++ < 8) {
    const from = state.players[state.pending.playerId ?? state.current].from;
    const pos = state.players[state.pending.playerId ?? state.current].pos;
    const opts = state.pending.options;
    assert(opts.length >= 1, "岔路没有选项");
    if (neighborsOf(pos).length > 1) {
      assert(!opts.includes(from) || opts.length === 1, `岔路 ${pos} 把来路 ${from} 算进了选项 ${opts}`);
    }
    const next = pickFn(state, opts);
    assert(opts.includes(next), `选择了不在选项里的 ${next}`);
    const before = state.lastMove?.path?.slice() || [];
    applyDecision(state, { act: "fork", next });
    const after = state.lastMove?.path || [];
    if (before.length && after.length) {
      assert(after[0] === before[before.length - 1], `选路后重播了旧路段 ${before} then ${after}`);
      assert(!after.slice(1).includes(before[0]) || after.length === 1, `选路后走回了起点 ${after}`);
    }
    assertWalk(after, `fork-resume ${pos}`);
    seen.push({ pos, next, after });
  }
  return seen;
}

function approachOf(fork) {
  const nbs = neighborsOf(fork);
  return nbs.find((n) => (fork < 64 ? n < 64 || n >= 64 : true) && n !== fork) ?? nbs[0];
}

function prevOnLoop(fork) {
  if (fork < 64) return (fork + 63) % 64;
  return 64 + ((fork - 64 + 31) % 32);
}

const FORKS = TILES.filter((t) => t.fork).map((t) => t.index);
assert(FORKS.length === 8, `岔路数量是 ${FORKS.length}`);

for (const fork of FORKS) {
  const prev = prevOnLoop(fork);
  for (const branch of neighborsOf(fork).filter((n) => n !== prev)) {
    const state = make(11 + fork);
    const player = state.players[0];
    player.pos = prev;
    player.from = prevOnLoop(prev);
    player.dir = 1;
    state.beganTurn = true;
    const first = rollAndMove(state, 4);
    assertWalk(first.path, `approach ${prev}->${fork}`);
    assert(state.pending?.type === "fork", `从 ${prev} 走到 ${fork} 应该遇到岔路，pending=${state.pending?.type} pos=${player.pos}`);
    assert(player.pos === fork, `应该停在岔路 ${fork}，实际 ${player.pos}`);
    assert(!state.pending.options.includes(prev), `岔路 ${fork} 选项含来路 ${prev}: ${state.pending.options}`);
    assert(state.pending.options.includes(branch), `岔路 ${fork} 缺少分支 ${branch}`);
    const hops = resolveForks(state, (_s, opts) => (opts.includes(branch) ? branch : opts[0]));
    assert(hops[0].next === branch, `没有走上分支 ${branch}`);
    assert(player.pos !== prev, `选路后回到了来路 ${prev}`);
    const trail = [prev, fork, ...hops.flatMap((h) => h.after.slice(1))];
    assertWalk(trail, `full ${fork}/${branch}`);
  }
}

{
  const state = make(3);
  state.players[0].pos = 10;
  state.players[0].from = 9;
  state.players[0].vehicle = "car";
  state.players[0].dicePick = 3;
  state.beganTurn = true;
  const mv = rollAndMove(state, 8);
  assertWalk(mv.path, "car-cross");
  resolveForks(state, (_s, opts) => opts[0]);
  assertWalk(state.lastMove.path, "car-after");
}

{
  const state = make(4);
  state.players[0].pos = 5;
  state.players[0].from = 4;
  state.players[0].dir = 1;
  state.players[0].cards = [{ uid: "rev", id: "reverse" }];
  state.beganTurn = true;
  assert(useCard(state, "rev", 0).ok, "转向卡失败");
  const mv = rollAndMove(state, 4);
  assertWalk(mv.path, "reverse");
  assert(mv.path.join(",") === "5,4,3,2,1", `转向后应一直后退，实际 ${mv.path}`);
}

{
  const state = make(8);
  state.players[0].pos = 15;
  state.players[0].from = 14;
  state.beganTurn = true;
  rollAndMove(state, 2);
  assert(state.pending?.type === "fork", "西桥岔路应该选路");
  assert(!state.pending.options.includes(9) || state.pending.options.length === 2, `岔路不应只剩回头路: ${state.pending.options}`);
  assert(state.pending.options.length === 2, `岔路应只有两条出路，实际 ${state.pending.options}`);
}

{
  const state = make(9);
  state.players[0].pos = 21;
  state.players[0].from = 20;
  state.players[0].cards = [{ uid: "remote", id: "remote" }];
  state.beganTurn = true;
  assert(useCard(state, "remote", 6).ok, "遥控骰子失败");
  const mv = rollAndMove(state, state.forcedRoll);
  assertWalk(mv.path, "remote");
  resolveForks(state, (s) => decide(s).next);
  if (state.lastMove?.path) assertWalk(state.lastMove.path, "remote-after");
}

for (const fork of FORKS) {
  const prev = prevOnLoop(fork);
  const state = make(20 + fork);
  state.players[0].human = false;
  state.players[0].pos = prev;
  state.players[0].from = prevOnLoop(prev);
  state.beganTurn = true;
  rollAndMove(state, 5);
  resolveForks(state, (s) => decide(s).next);
  assert(state.players[0].pos !== prev, `电脑在岔路 ${fork} 走回了来路`);
}

{
  const state = make(6);
  state.players[0].pos = 1;
  state.players[0].from = 0;
  state.players[0].dir = -1;
  state.beganTurn = true;
  const mv = rollAndMove(state, 3);
  assertWalk(mv.path, "reverse-into-fork");
  assert(mv.path[1] === 0, `逆行第一步应回到 0，实际 ${mv.path}`);
}

console.log(`岔路检查通过：${FORKS.length} 个路口，双向分支，载具/遥控/转向/电脑选路均无回头`);
void approachOf;
