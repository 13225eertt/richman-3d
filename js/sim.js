/** Headless rules check. Run: node js/sim.js */
import fs from "node:fs";
import { CHARACTERS, GROUPS, LANDMARKS, SALARY, TILES, LINKS } from "./data.js";
import { keyOut } from "./chroma.js";
import { INNER_START, OUTER_LEN, PATH, tileXY } from "./util.js";
import {
  applyDecision,
  createGame,
  diceRange,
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
  assert(TILES.length >= 80 && TILES.length <= 120, `格子数是 ${TILES.length}`);
  assert(PATH.length === TILES.length, "路径和格子数量不一致");
  const forks = TILES.filter((t) => t.fork);
  assert(forks.length >= 4, "应该有岔路口");
  const larges = TILES.filter((t) => t.large && t.index === t.lotId);
  assert(larges.length === 4, `大地数量是 ${larges.length}`);
  const smalls = TILES.filter((t) => t.kind === "property" && !t.large);
  assert(smalls.length >= 48 && smalls.length <= 50, `小地数量是 ${smalls.length}`);
  assert(!TILES.some((t) => t.kind === "property" && (t.index === 8 || t.index === 24 || t.index === 40 || t.index === 56 || t.index === 68 || t.index === 76 || t.index === 84 || t.index === 92)), "转角不应有地产");
  const propertyTiles = TILES.filter((t) => t.index < 96 && t.kind === "property");
  const ratio = propertyTiles.length / 96;
  assert(ratio >= 0.58 && ratio <= 0.62, `地产占比是 ${ratio}`);
  assert(TILES.filter((t) => t.kind === "exit").length === 6, "医院和监狱应各有 3 格出口");
  const districts = new Set(TILES.map((t) => t.group));
  assert(districts.size === 4, "应该有四个街区");
  for (let i = 0; i < TILES.length; i++) {
    assert((LINKS[i] || []).length >= (TILES[i].kind === "exit" && (LINKS[i] || []).length === 1 ? 1 : 2), `格子 ${i} 没有连上`);
    const { c, r } = tileXY(i);
    assert(Number.isFinite(c) && Number.isFinite(r), "坐标无效");
  }
  const props = TILES.filter((t) => t.kind === "property");
  assert(props.length >= 20, "地产太少");
  assert(!TILES.some((t) => t.kind === "jail" || t.kind === "hospital"), "医院和监狱不应再占路面格子");
  assert(LANDMARKS.hospital && LANDMARKS.jail, "缺少医院或监狱地标");
  for (const kind of ["bonus", "penalty", "cardtile", "points", "magic", "minigame", "chance", "news", "shop", "bank", "lottery"]) {
    assert(TILES.some((t) => t.kind === kind), `缺少${kind}格子`);
  }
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
  for (let i = 0; i < state.props.length; i++) {
    const prop = state.props[i];
    if (!prop || prop.owner == null) continue;
    assert(state.players[prop.owner], "地主不存在");
    const cap = TILES[i]?.large ? 5 : 4;
    assert(prop.level >= 0 && prop.level <= cap, "等级异常");
  }
  JSON.parse(JSON.stringify(state));
}

function resolveForks(state) {
  let guard = 0;
  while (state.pending?.type === "fork" && guard++ < 8) {
    applyDecision(state, { act: "fork", next: state.pending.options[0] });
  }
}

function scripted() {
  const state = make(7, 8, 2);
  state.players[0].pos = OUTER_LEN - 1;
  state.players[0].from = OUTER_LEN - 2;
  state.beganTurn = true;
  const beforeCash = state.players[0].cash;
  const beforeDep = state.players[0].deposit;
  rollAndMove(state, 1);
  resolveForks(state);
  assert(state.players[0].pos === 0, `没有停在起点，停在 ${state.players[0].pos}`);
  assert(state.players[0].cash === beforeCash, "薪水不应进入现金");
  assert(state.players[0].deposit === beforeDep + SALARY, "经过起点没有把薪水存进银行");

  const state2 = make(3, 8, 2);
  state2.players[0].pos = 1;
  state2.players[0].from = 0;
  state2.items.push({ tile: 4, kind: "roadblock", ownerId: 1 });
  state2.beganTurn = true;
  rollAndMove(state2, 6);
  resolveForks(state2);
  assert(state2.players[0].pos === 4, `路障没有拦住，停在 ${state2.players[0].pos}`);
  assert(!state2.items.some((it) => it.kind === "roadblock"), "路障没有消失");

  const state3 = make(9, 8, 2);
  startTurn(state3);
  state3.players[0].pos = 1;
  state3.needLanding = true;
  settleLanding(state3);
  assert(state3.pending?.type === "buy", "空地应该可以买");
  const price = state3.pending.price;
  const cashBeforeBuy = state3.players[0].cash;
  applyDecision(state3, { act: "yes" });
  assert(state3.props[1].owner === 0, "购买失败");
  assert(state3.players[0].cash === cashBeforeBuy - price, "买地扣款不对");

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
  const payerCash = state3.players[1].cash;
  const ownerDep = state3.players[0].deposit;
  applyDecision(state3, { act: "pay" });
  assert(state3.players[1].cash === payerCash - due, "过路费没扣");
  assert(state3.players[0].deposit === ownerDep + due, "过路费应进入地主存款");

  const large = make(12, 6, 2);
  const largeTile = TILES.findIndex((t) => t.large);
  large.players[0].pos = largeTile;
  large.beganTurn = true;
  large.needLanding = true;
  settleLanding(large);
  assert(large.pending?.type === "buyLarge", "大地应该弹出购买");
  applyDecision(large, { act: "yes", building: "lab" });
  assert(large.props[largeTile].owner === 0 && large.props[largeTile].building === "lab", "大地建筑没有选上");
  large.players[1].pos = largeTile;
  large.current = 1;
  large.beganTurn = true;
  large.needLanding = true;
  large.pending = null;
  settleLanding(large);
  assert(large.pending?.type === "info", "大地不该收过路费");
  assert(tollOf(large, largeTile) === 0, "大地过路费必须是 0");

  const fork = make(5, 6, 2);
  fork.players[0].pos = 0;
  fork.players[0].from = OUTER_LEN - 1;
  fork.beganTurn = true;
  rollAndMove(fork, 1);
  assert(fork.pending?.type === "fork" || fork.players[0].pos !== 0, "起点岔路应该能走出去");
  if (fork.pending?.type === "fork") {
    const pick = fork.pending.options.includes(INNER_START) ? INNER_START : fork.pending.options[0];
    applyDecision(fork, { act: "fork", next: pick });
    assert(fork.players[0].pos === pick, "岔路选择没有生效");
  }

  const jail = make(6, 6, 2);
  jail.beganTurn = true;
  jail.players[0].cards = [{ uid: "walk", id: "sleepwalk" }];
  jail.players[0].pos = 3;
  jail.players[1].pos = 4;
  assert(useCard(jail, "walk", 1).ok, "梦游卡应能对身边其他玩家使用");
  jail.players[1].sleepwalk = 0;
  jail.players[0].cards = [{ uid: "sum", id: "summon" }];
  jail.cardsUsed = 0;
  jail.boardSpirits = [{ id: "angel", tile: 4 }];
  assert(useCard(jail, "sum", null).ok && jail.players[0].spirit === "angel", "请神卡应召来好神仙");

  const hosp = make(8, 6, 2);
  hosp.beganTurn = true;
  hosp.players[0].pos = 5;
  hosp.players[0].from = 4;
  hosp.players[0].vehicle = "car";
  hosp.items = [{ tile: 5, kind: "bomb", ownerId: 1 }];
  hosp.needLanding = false;
  hosp.hasRolled = true;
  hosp.moveState = null;
  hosp.players[0].pos = 4;
  hosp.dog = { pos: 20, dir: 1 };
  rollAndMove(hosp, 1);
  resolveForks(hosp);
  assert(hosp.players[0].detainWhere === "hospital" && hosp.players[0].detained > 0, "踩炸弹应进医院");
  assert(hosp.players[0].vehicle === "foot", "炸弹应毁掉载具");
  assert(hosp.players[0].pos === LANDMARKS.hospital.entry, "住院应回到医院入口格");
  assert(hosp.cutin?.kind === "hospital", "住院应触发一次休息切入");
  const hospCutAt = hosp.cutin.at;
  hosp.beganTurn = false;
  hosp.pending = null;
  startTurn(hosp);
  assert(hosp.pending?.type === "detain", "住院回合应进入休息决策");
  assert(hosp.cutin?.at === hospCutAt, "在医院休息时不应反复刷新切入");

  const state4 = make(11, 6, 2);
  state4.players[0].cards.push({ uid: "t1", id: "equal" });
  state4.players[0].cash = 1000;
  state4.players[1].cash = 9000;
  state4.beganTurn = true;
  const used = useCard(state4, "t1", null);
  assert(used.ok, used.reason);
  assert(state4.players[0].cash + state4.players[1].cash === 10000, "均富后总额变了");

  const ride = make(21, 6, 2);
  assert(ride.players[0].vehicle === "foot", "开局应该步行");
  assert(diceRange(ride, ride.players[0]).dice === 1, "步行只能 1 颗骰子");
  ride.beganTurn = true;
  ride.players[0].cards = [{ uid: "moto-card", id: "moto" }];
  const playedMoto = useCard(ride, "moto-card", null);
  assert(playedMoto.ok, playedMoto.reason);
  assert(ride.players[0].vehicle === "moto", "打出机车卡后才召唤摩托车");
  assert(setDicePick(ride, ride.players[0], 2).ok, "摩托车应能选 2 颗");

  const gods = make(15, 8, 2);
  gods.boardSpirits = [{ id: "angel", tile: 4 }];
  gods.players[0].pos = 1;
  gods.players[0].from = 0;
  gods.props[4] = { owner: 0, level: 0, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
  gods.beganTurn = true;
  rollAndMove(gods, 3);
  resolveForks(gods);
  assert(gods.players[0].pos === 4, "应该正好停在小天使格子");
  assert(gods.players[0].spirit === "angel", "正好停在小天使格子应该附身");
  assert(!gods.boardSpirits.some((s) => s.tile === 4), "停在格子上后神明应离开棋盘");

  const passGod = make(16, 8, 2);
  passGod.boardSpirits = [{ id: "wealth", tile: 3 }];
  passGod.players[0].pos = 1;
  passGod.players[0].from = 0;
  passGod.beganTurn = true;
  rollAndMove(passGod, 4);
  resolveForks(passGod);
  assert(passGod.players[0].pos === 5, `路过神明后应停在 5，停在 ${passGod.players[0].pos}`);
  assert(passGod.players[0].spirit == null, "路过神明格子不能附身");
  assert(passGod.boardSpirits.some((s) => s.id === "wealth" && s.tile === 3), "路过时神明应留在原格");

  const luck = make(19, 8, 2);
  luck.players[0].spirit = "fortune";
  luck.props[1] = { owner: 0, level: 0, mortgaged: false, loan: 0, building: null };
  luck.current = 0;
  luck.beganTurn = true;
  luck.players[0].pos = 1;
  luck.needLanding = true;
  settleLanding(luck);
  assert(luck.pending?.type === "upgrade", "自己的空地应提示升级");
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
  while (!state6.over && guard++ < 40) aiFullTurn(state6);
  assert(state6.over?.type === "rich", "一日局应该按资产结束");
  checkInvariants(state6);
}

function playMany() {
  const stats = { games: 0, rich: 0, last: 0, turns: 0 };
  for (let seed = 1; seed <= 12; seed++) {
    const n = 2 + (seed % 3);
    const days = 6 + (seed % 4);
    const state = make(seed * 17 + 3, days, n);
    let guard = 0;
    while (!state.over && guard++ < 4000) {
      aiFullTurn(state);
      checkInvariants(state);
      stats.turns += 1;
    }
    assert(state.over, `种子 ${seed} 没有分出胜负`);
    stats.games += 1;
    stats[state.over.type] += 1;
    const assets = state.players.map((p) => totalAssets(state, p));
    assert(assets.every((n) => Number.isFinite(n) && n >= 0), "总资产异常");
  }
  console.log(`模拟通过：${stats.games} 局，资产获胜 ${stats.rich}，破产获胜 ${stats.last}，总回合 ${stats.turns}`);
}

function checkPreset() {
  const chao = CHARACTERS.find((c) => c.id === "chao");
  assert(chao?.preset, "缺少潮酷少年预设");
  const idle = fs.readFileSync("assets/preset-char/custom-char-preset.png");
  assert(idle.readUInt32BE(16) === 511 && idle.readUInt32BE(20) === 1742, "预设立绘被缩小了");
  const px = new Uint8ClampedArray([0, 180, 0, 255, 200, 40, 40, 255]);
  keyOut(px, 2, 1);
  assert(px[3] < 40, "绿幕应该被抠掉");
}

checkBoard();
checkPreset();
scripted();
playMany();
console.log("全部规则检查通过");
void GROUPS;
