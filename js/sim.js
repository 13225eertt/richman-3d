/** Headless rules check. Run: node js/sim.js */
import { CHARACTERS, SALARY, TILES } from "./data.js";
import { tileXY } from "./util.js";
import {
  applyDecision,
  createGame,
  rollAndMove,
  settleLanding,
  startTurn,
  tollOf,
  totalAssets,
  useCard,
} from "./engine.js";
import { aiFullTurn } from "./ai.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function checkBoard() {
  assert(TILES.length === 48, `格子数是 ${TILES.length}`);
  const seen = new Set();
  for (let i = 0; i < TILES.length; i++) {
    const { c, r } = tileXY(i);
    const key = `${c},${r}`;
    assert(!seen.has(key), `坐标重复 ${key}`);
    seen.add(key);
    assert(c >= 0 && c <= 12 && r >= 0 && r <= 12, "坐标越界");
    assert(c === 0 || c === 12 || r === 0 || r === 12, "格子不在外圈");
  }
  const props = TILES.filter((t) => t.kind === "property");
  assert(props.length >= 20, "地产太少");
  for (const t of props) assert(t.city && t.name && Number.isInteger(t.group), "地产数据不完整");
}

function make(seed, days = 12, n = 4) {
  const players = CHARACTERS.slice(0, n).map((c, i) => ({ ...c, human: i === 0 }));
  return createGame({
    seed,
    maxDays: days,
    diceCount: 2,
    players,
    setup: { opponents: n - 1, maxDays: days, diceCount: 2, humanIndex: 0 },
  });
}

function checkInvariants(state) {
  for (const p of state.players) {
    assert(Number.isFinite(p.cash) && Number.isFinite(p.deposit), `${p.name} 金钱异常`);
    assert(p.cash >= 0 && p.deposit >= 0 && p.points >= 0, `${p.name} 出现负数`);
    assert(p.pos >= 0 && p.pos < 48, "位置越界");
    for (const card of p.cards) assert(card.uid && card.id, "卡牌损坏");
  }
  for (const prop of state.props) {
    if (!prop || prop.owner == null) continue;
    assert(state.players[prop.owner], "地主不存在");
    assert(prop.level >= 0 && prop.level <= 3, "等级异常");
  }
  JSON.parse(JSON.stringify(state));
}

function scripted() {
  const state = make(7, 8, 2);
  state.players[0].pos = 46;
  state.beganTurn = true;
  const before = state.players[0].cash;
  rollAndMove(state, 2);
  assert(state.players[0].pos === 0, "没有停在起点");
  assert(state.players[0].cash === before + SALARY, "经过起点没有发薪水");

  const state2 = make(3, 8, 2);
  state2.players[0].pos = 1;
  state2.items.push({ tile: 4, kind: "roadblock", ownerId: 1 });
  state2.beganTurn = true;
  rollAndMove(state2, 6);
  assert(state2.players[0].pos === 4, `路障没有拦住，停在 ${state2.players[0].pos}`);
  assert(!state2.items.some((it) => it.kind === "roadblock"), "路障没有消失");

  const state3 = make(9, 8, 2);
  startTurn(state3);
  state3.players[0].pos = 1;
  state3.needLanding = true;
  settleLanding(state3);
  assert(state3.pending?.type === "buy", "空地应该可以买");
  const price = state3.pending.price;
  applyDecision(state3, { act: "yes" });
  assert(state3.props[1].owner === 0, "购买失败");
  assert(state3.players[0].cash === 18000 - price, "买地扣款不对");

  state3.props[1].level = 1;
  state3.players[1].pos = 1;
  state3.current = 1;
  state3.beganTurn = true;
  state3.hasRolled = true;
  state3.pending = null;
  state3.needLanding = true;
  settleLanding(state3);
  assert(state3.pending?.type === "toll", "应该收过路费");
  const due = state3.pending.amount;
  assert(due === tollOf(state3, 1), "过路费计算不一致");
  applyDecision(state3, { act: "pay" });
  assert(state3.players[1].cash === 18000 - due, "过路费没扣");
  assert(state3.players[0].cash === 18000 - price + due, "过路费没进账");

  const state4 = make(11, 6, 2);
  state4.players[0].cards.push({ uid: "t1", id: "equal" });
  state4.players[0].cash = 1000;
  state4.players[1].cash = 9000;
  state4.beganTurn = true;
  const used = useCard(state4, "t1", 1);
  assert(used.ok, used.reason);
  assert(state4.players[0].cash + state4.players[1].cash === 10000, "均富后总额变了");
  assert(state4.players[0].cash === 5000, "均富没有平分");

  const state5 = make(4, 5, 2);
  state5.players[0].cash = 100;
  state5.players[0].deposit = 0;
  state5.props[1] = { owner: 1, level: 2, mortgaged: false, loan: 0 };
  state5.current = 0;
  state5.beganTurn = true;
  state5.pending = { type: "toll", tile: 1, amount: 8000, to: 1 };
  applyDecision(state5, { act: "pay" });
  assert(state5.pending?.type === "raise", "现金不足时应该进入筹钱");
  applyDecision(state5, { act: "bankrupt" });
  assert(state5.players[0].bankrupt, "没有破产");
  assert(state5.over, "只剩一人时应该结束");
  assert(state5.over.winners.includes(1), "赢家不对");

  const state6 = make(2, 1, 2);
  let guard = 0;
  while (!state6.over && guard++ < 20) aiFullTurn(state6);
  assert(state6.over?.type === "rich", "一日局应该按资产结束");
  checkInvariants(state6);
}

function playMany() {
  const stats = { games: 0, rich: 0, last: 0, turns: 0 };
  for (let seed = 1; seed <= 20; seed++) {
    const n = 2 + (seed % 3);
    const days = 8 + (seed % 5);
    const state = make(seed * 17 + 3, days, n);
    let guard = 0;
    while (!state.over && guard++ < 4000) {
      aiFullTurn(state);
      checkInvariants(state);
      stats.turns += 1;
    }
    assert(state.over, `种子 ${seed} 没有分出胜负`);
    assert(state.over.winners.length >= 1, "没有赢家");
    stats.games += 1;
    stats[state.over.type] += 1;
    const assets = state.players.map((p) => totalAssets(state, p));
    assert(assets.every((n) => Number.isFinite(n) && n >= 0), "总资产异常");
  }
  console.log(
    `模拟通过：${stats.games} 局，资产获胜 ${stats.rich}，破产获胜 ${stats.last}，总回合 ${stats.turns}`,
  );
}

checkBoard();
scripted();
playMany();
console.log("全部规则检查通过");
