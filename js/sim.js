/** Headless rules check. Run: node js/sim.js */
import fs from "node:fs";
import { CHARACTERS, GROUPS, SALARY, TILES } from "./data.js";
import { keyOut } from "./chroma.js";
import { tileXY } from "./util.js";
import {
  applyDecision,
  createGame,
  diceRange,
  grantVehicle,
  rollAndMove,
  setDicePick,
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
  let minC = Infinity;
  let edge = 0;
  const pts = [];
  for (let i = 0; i < TILES.length; i++) {
    const { c, r, bridge } = tileXY(i);
    const key = `${c},${r}`;
    assert(!seen.has(key), `坐标重复 ${key}`);
    seen.add(key);
    pts.push([c, r]);
    const next = tileXY((i + 1) % TILES.length);
    const d = Math.hypot(next.c - c, next.r - r);
    minC = Math.min(minC, d);
    if (bridge) edge += 1;
  }
  assert(minC > 2.2, "相邻格子太挤");
  assert(edge >= 4, "运河上应该有桥");
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  const onBox = pts.filter((p) => Math.abs(p[0] - minX) < 0.4 || Math.abs(p[0] - maxX) < 0.4 || Math.abs(p[1] - minZ) < 0.4 || Math.abs(p[1] - maxZ) < 0.4).length;
  assert(onBox < 20, "棋盘不应该是方框");
  const radii = pts.map(([x, z]) => Math.hypot(x, z));
  const mean = radii.reduce((a, b) => a + b, 0) / radii.length;
  const vari = radii.reduce((a, b) => a + (b - mean) ** 2, 0) / radii.length;
  assert(vari > 4, "路线弯得不够");
  const props = TILES.filter((t) => t.kind === "property");
  assert(props.length >= 20, "地产太少");
  for (const t of props) assert(t.city && t.name && Number.isInteger(t.group), "地产数据不完整");
}

function make(seed, days = 12, n = 4) {
  const players = CHARACTERS.slice(0, n).map((c, i) => ({ ...c, human: i === 0 }));
  return createGame({
    seed,
    maxDays: days,
    diceCount: 1,
    players,
    setup: { opponents: n - 1, maxDays: days, diceCount: 1, humanIndex: 0 },
  });
}

function checkInvariants(state) {
  for (const p of state.players) {
    assert(Number.isFinite(p.cash) && Number.isFinite(p.deposit), `${p.name} 金钱异常`);
    assert(p.cash >= 0 && p.deposit >= 0 && p.points >= 0, `${p.name} 出现负数`);
    assert(p.pos >= 0 && p.pos < TILES.length, "位置越界");
    if (p.spirit) assert(p.spiritLeft > 0, "神明回合数异常");
    assert(["foot", "moto", "car"].includes(p.vehicle || "foot"), "载具损坏");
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

  const ride = make(21, 6, 2);
  assert(ride.players[0].vehicle === "foot", "开局应该步行");
  assert(diceRange(ride, ride.players[0]).dice === 1, "步行只能 1 颗骰子");
  const footPick = setDicePick(ride, ride.players[0], 2);
  assert(!footPick.ok, "步行不能选 2 颗骰子");
  ride.beganTurn = true;
  rollAndMove(ride);
  assert(ride.diceFaces.length === 1, "步行掷骰应只有 1 颗");

  ride.pending = null;
  ride.cardsUsed = 0;
  ride.players[0].cards = [{ uid: "moto-card", id: "moto" }];
  const playedMoto = useCard(ride, "moto-card", null);
  assert(playedMoto.ok, playedMoto.reason);
  assert(ride.players[0].vehicle === "moto", "打出机车卡后才召唤摩托车");
  assert(!ride.players[0].cards.some((c) => c.id === "moto"), "机车卡打出后应离开手牌");
  assert(setDicePick(ride, ride.players[0], 2).ok, "摩托车应能选 2 颗");
  assert(!setDicePick(ride, ride.players[0], 3).ok, "摩托车不能选 3 颗");
  ride.hasRolled = false;
  ride.players[0].dicePick = 2;
  rollAndMove(ride);
  assert(ride.diceFaces.length === 2, "摩托车选 2 骰时应掷出 2 颗");

  ride.pending = null;
  ride.cardsUsed = 0;
  ride.hasRolled = false;
  ride.players[0].cards = [{ uid: "car-card", id: "car" }];
  const playedCar = useCard(ride, "car-card", null);
  assert(playedCar.ok, playedCar.reason);
  assert(ride.players[0].vehicle === "car", "打出汽车卡后才召唤轿车");
  assert(setDicePick(ride, ride.players[0], 3).ok, "轿车应能选 3 颗");
  ride.hasRolled = false;
  ride.players[0].dicePick = 3;
  rollAndMove(ride, 9);
  assert(ride.diceFaces.length === 3, "轿车选 3 骰时应掷出 3 颗");
  assert(ride.diceFaces.reduce((a, b) => a + b, 0) === 9, "遥控点数应拆成 3 颗骰子");

  ride.players[0].turtle = 1;
  ride.players[0].dicePick = 3;
  assert(diceRange(ride, ride.players[0]).dice === 1, "乌龟卡应锁成 1 颗");

  const shop = make(8, 6, 2);
  shop.beganTurn = true;
  shop.pending = { type: "shop" };
  shop.shop = [
    { id: "moto", sold: false },
    { id: "car", sold: false },
  ];
  shop.players[0].points = 80;
  applyDecision(shop, { act: "buy", cardId: "moto" });
  assert(shop.players[0].vehicle === "foot", "买到机车卡时仍应步行");
  assert(shop.players[0].cards.some((c) => c.id === "moto"), "道具店应卖出机车卡");
  shop.pending = null;
  shop.cardsUsed = 0;
  useCard(shop, shop.players[0].cards.find((c) => c.id === "moto").uid, null);
  assert(shop.players[0].vehicle === "moto", "打出刚买的机车卡才召唤");

  const gods = make(15, 8, 2);
  gods.boardSpirits = [{ id: "angel", tile: 2 }];
  gods.players[0].pos = 1;
  gods.props[2] = { owner: 0, level: 0, mortgaged: false, loan: 0 };
  gods.beganTurn = true;
  rollAndMove(gods, 1);
  assert(gods.players[0].spirit === "angel", "踩到小天使应该附身");
  assert(gods.props[2].level === 1, "小天使应免费升级自己的地");
  assert(!gods.boardSpirits.some((s) => s.tile === 2), "被附身的神明应离开格子");

  const rich = make(16, 8, 2);
  rich.players[0].spirit = "wealth";
  rich.players[1].spirit = "wealth";
  rich.props[1] = { owner: 1, level: 1, mortgaged: false, loan: 0 };
  rich.current = 0;
  rich.beganTurn = true;
  rich.players[0].pos = 1;
  rich.needLanding = true;
  settleLanding(rich);
  assert(rich.pending?.type === "info" && rich.pending.title === "财神", "财神应免过路费");

  const poor = make(17, 8, 2);
  poor.players[0].spirit = "poverty";
  poor.props[1] = { owner: 1, level: 1, mortgaged: false, loan: 0 };
  poor.current = 0;
  poor.beganTurn = true;
  poor.players[0].pos = 1;
  poor.needLanding = true;
  const base = tollOf(poor, 1);
  settleLanding(poor);
  assert(poor.pending?.type === "toll", "穷神仍要付过路费");
  assert(poor.pending.amount === base * 2, "穷神应付双倍过路费");

  const earth = make(18, 8, 2);
  earth.players[0].spirit = "earth";
  earth.props[1] = { owner: 1, level: 1, mortgaged: false, loan: 0 };
  earth.current = 0;
  earth.beganTurn = true;
  earth.players[0].pos = 1;
  earth.needLanding = true;
  settleLanding(earth);
  assert(earth.props[1].owner === 0, "土地公应收下一级地");

  const luck = make(19, 8, 2);
  assert((luck.boardSpirits || []).length >= 2, "开局应有神明待在路上");
  luck.players[0].spirit = "fortune";
  luck.props[1] = { owner: 0, level: 0, mortgaged: false, loan: 0 };
  luck.current = 0;
  luck.beganTurn = true;
  luck.players[0].pos = 1;
  luck.needLanding = true;
  settleLanding(luck);
  assert(luck.pending?.type === "upgrade", "自己的空地应提示升级");
  assert(luck.pending.cost === Math.round(GROUPS[TILES[1].group].up[0] * 0.5), "福神买地升级应半价");
  luck.pending = null;
  luck.cardsUsed = 0;
  luck.players[0].cards = [{ uid: "ban", id: "banish" }];
  luck.players[0].spirit = "poverty";
  luck.players[0].spiritLeft = 3;
  const sent = useCard(luck, "ban", 0);
  assert(sent.ok, sent.reason);
  assert(luck.players[0].spirit == null, "送神卡应送走穷神");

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

function checkPreset() {
  const chao = CHARACTERS.find((c) => c.id === "chao");
  assert(chao?.preset, "缺少潮酷少年预设");
  const idle = fs.readFileSync("assets/preset-char/custom-char-preset.png");
  assert(idle.readUInt32BE(16) === 511 && idle.readUInt32BE(20) === 1742, "预设立绘被缩小了");
  const side = fs.readFileSync("assets/preset-char/char-walk-side.png");
  assert(side.readUInt32BE(16) === 2144 && side.readUInt32BE(20) === 512, "侧走图被缩小了");
  const back = fs.readFileSync("assets/preset-char/char-walk-back.png");
  assert(back.readUInt32BE(16) === 1312 && back.readUInt32BE(20) === 512, "背走图被缩小了");
  const run = fs.readFileSync("assets/preset-char/char-run-side.png");
  assert(run.readUInt32BE(16) === 2264 && run.readUInt32BE(20) === 512, "跑步图被缩小了");
  const px = new Uint8ClampedArray([0, 180, 0, 255, 200, 40, 40, 255]);
  keyOut(px, 2, 1);
  assert(px[3] < 40, "绿幕应该被抠掉");
  assert(px[7] === 255, "非绿像素应保留");
  const cut = new Uint8ClampedArray(16);
  cut[3] = 0;
  cut[7] = 0;
  cut[11] = 255;
  cut[15] = 255;
  const before = cut[11];
  keyOut(cut, 2, 2);
  assert(cut[11] === before, "已经透明的图不应再抠");
}

checkBoard();
checkPreset();
scripted();
playMany();
console.log("全部规则检查通过");
