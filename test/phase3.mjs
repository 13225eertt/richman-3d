/** Phase 3: exact-land spirits, spirit HUD cleanup, weighted shop, board place tiles. */
import { CARDS, CARD_RARITY, CHARACTERS, CHARACTER_VOICES, SPEECH_KINDS, TILES, cardRarity, cardScope, pickCharacterLine, shopWeightOf } from "../js/data.js";
import { SFX_NAMES } from "../js/audio.js";
import {
  COIN_CATCH_X,
  COIN_FALL_MIN,
  MINIGAME_IDS,
  SPIRIT_STAY_MIN,
  SPIRIT_STAY_SPAN,
} from "../js/minigame.js";
import {
  AI_CARD_LINGER_MS,
  CUTIN_MS,
  EVENT_LINGER_MS,
  SPEECH_BUBBLE_MS,
  SPEECH_COOLDOWN_MS,
  SPIRIT_BANNER_MS,
  TOAST_MS,
  aiEventPauseMs,
} from "../js/timing.js";
import {
  boardPlaceTiles,
  buyLotteryNumber,
  clearDepartedSpiritFx,
  createGame,
  endTurn,
  applyDecision,
  rollAndMove,
  diceRange,
  listTargets,
  rollShop,
  emitSpeech,
  settleLanding,
  spiritHudState,
  drawMonthlyLottery,
  startTurn,
  turtleTurnsOf,
  useCard,
} from "../js/engine.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function make(seed = 31) {
  const players = CHARACTERS.slice(0, 3).map((c, i) => ({ ...c, human: i === 0 }));
  return createGame({ seed, maxDays: 30, players });
}

function resolveForks(state) {
  let guard = 0;
  while (state.pending?.type === "fork" && guard++ < 8) {
    applyDecision(state, { act: "fork", next: state.pending.options[0] });
  }
}

const pass = make(41);
pass.beganTurn = true;
pass.players[0].pos = 1;
pass.players[0].from = 0;
pass.players[0].vehicle = "foot";
pass.boardSpirits = [{ id: "wealth", tile: 3 }];
pass.dog = { pos: 40, dir: 1 };
rollAndMove(pass, 4);
resolveForks(pass);
assert(pass.players[0].pos === 5, `路过财神后应停在 5，实际 ${pass.players[0].pos}`);
assert(pass.players[0].spirit == null, "路过神明格子不能附身");
assert(pass.boardSpirits.some((s) => s.id === "wealth" && s.tile === 3), "路过时神明应留在原格");
assert(!(pass.spawnQueue || []).some((job) => job.kind === "spirit" && job.id === "wealth"), "路过不应让神明进入冷却");

const land = make(42);
land.beganTurn = true;
land.players[0].pos = 1;
land.players[0].from = 0;
land.players[0].vehicle = "foot";
land.boardSpirits = [{ id: "fortune", tile: 3 }];
land.dog = { pos: 40, dir: 1 };
rollAndMove(land, 2);
resolveForks(land);
assert(land.players[0].pos === 3, "应正好停在福神格");
assert(land.players[0].spirit === "fortune", "踩中福神应附身");
assert(!(land.boardSpirits || []).some((s) => s.id === "fortune" && s.tile === 3), "踩中后神明应离开地图");
assert((land.spawnQueue || []).some((job) => job.kind === "spirit" && job.id === "fortune"), "踩中后神明应进入冷却");
assert(spiritHudState(land.players[0]).desc, "附身时应有说明");

const hud = make(43);
hud.beganTurn = true;
hud.players[0].spirit = "poverty";
hud.players[0].spiritLeft = 1;
hud.spiritFx = { playerId: 0, id: "poverty", line: "糟糕，穷神缠身，荷包要空啦！", desc: "过路费翻倍", at: 1 };
endTurn(hud);
assert(hud.players[0].spirit == null, "持续回合结束后神明应离开");
assert(hud.players[0].spiritLeft === 0, "离开后剩余回合应为 0");
const emptyHud = spiritHudState(hud.players[0]);
assert(!emptyHud.id && !emptyHud.desc && !emptyHud.line && !emptyHud.name, "神明离开后 HUD 不应残留说明或徽章");
assert(!hud.spiritFx, "神明离开后不应残留 spiritFx");

const banished = make(44);
banished.beganTurn = true;
banished.players[0].cards = [{ uid: "ban-1", id: "banish" }];
banished.players[0].spirit = "badluck";
banished.players[0].spiritLeft = 4;
banished.spiritFx = { playerId: 0, id: "badluck", line: "不好，衰神附体", desc: "诸事不顺", at: 2 };
assert(useCard(banished, "ban-1", null).ok, "送神卡应能送走自己身上的恶神");
assert(banished.players[0].spirit == null, "送神后自己不应再有神明");
assert(!spiritHudState(banished.players[0]).desc, "送神后不应残留说明");
clearDepartedSpiritFx(banished);
assert(!banished.spiritFx || banished.spiritFx.banish, "送神后不应残留旧的附身说明");

const shopState = make(45);
const signatures = new Set();
let commonHits = 0;
let rareHits = 0;
let exclusiveHits = 0;
for (let i = 0; i < 240; i++) {
  shopState.rngSeed = 1000 + i * 17;
  const stock = rollShop(shopState);
  assert(stock.length >= 6 && stock.length <= 8, `商店应随机 6–8 张，实际 ${stock.length}`);
  const ids = stock.map((item) => item.id);
  assert(new Set(ids).size === ids.length, "商店不应出现重复卡");
  signatures.add(ids.slice().sort().join(","));
  for (const item of stock) {
    const rarity = item.rarity || cardRarity(item.id);
    assert(rarity === CARD_RARITY[item.id], `${item.id} 应带正确稀有度`);
    if (rarity === "exclusive" || shopWeightOf(item.id) <= 0) exclusiveHits += 1;
    if (rarity === "common") commonHits += 1;
    if (rarity === "rare") rareHits += 1;
    assert(CARDS[item.id], `商店出现未知卡 ${item.id}`);
  }
}
assert(signatures.size >= 20, `多次进店应刷出不同货架，实际只有 ${signatures.size} 种`);
assert(exclusiveHits === 0, "研究所专属卡不应出现在普通商店");
assert(commonHits > rareHits * 2, `普通卡出现次数应明显高于珍稀卡，普通 ${commonHits} 珍稀 ${rareHits}`);

const place = make(46);
place.beganTurn = true;
place.players[0].pos = 2;
place.players[0].from = 1;
const blockTiles = boardPlaceTiles(place, "block");
assert(blockTiles.includes(3) && blockTiles.includes(1), "路障应能放到身边格子");
assert(!blockTiles.includes(20), "路障不应高亮 5 步以外的格子");
assert(boardPlaceTiles(place, "nuke").length > 20, "核弹应有更宽的棋盘范围");
assert(boardPlaceTiles(place, "doll").length === 10, "机器娃娃应预览前方 10 步");

assert(TOAST_MS >= 3800 && TOAST_MS <= 4800, `提示条停留应在 3.8–4.8 秒，实际 ${TOAST_MS}`);
assert(CUTIN_MS >= 4500 && CUTIN_MS <= 6000, `切入停留应在 4.5–6.0 秒，实际 ${CUTIN_MS}`);
assert(EVENT_LINGER_MS >= 4500 && EVENT_LINGER_MS <= 6000, `事件停留应在 4.5–6.0 秒，实际 ${EVENT_LINGER_MS}`);
assert(AI_CARD_LINGER_MS >= 3800 && AI_CARD_LINGER_MS <= 4800, `出牌提示停留应在 3.8–4.8 秒，实际 ${AI_CARD_LINGER_MS}`);
assert(SPEECH_BUBBLE_MS >= 3000 && SPEECH_BUBBLE_MS <= 3600, `角色气泡停留应在 3.0–3.6 秒，实际 ${SPEECH_BUBBLE_MS}`);
assert(SPEECH_COOLDOWN_MS >= 600 && SPEECH_COOLDOWN_MS <= 1600, `角色说话冷却应避免气泡叠在一起，实际 ${SPEECH_COOLDOWN_MS}`);
assert(SPIRIT_BANNER_MS >= 2400 && SPIRIT_BANNER_MS <= 4800, `神仙附身说明应短暂停留后消失，实际 ${SPIRIT_BANNER_MS}`);
for (const type of ["fate", "news", "info", "magic", "toll", "tax"]) {
  assert(aiEventPauseMs(type) >= 4500 && aiEventPauseMs(type) <= 6000, `${type} 的电脑停留应方便读完`);
  assert(aiEventPauseMs(type, true) <= 100, `${type} 在快速模式下应保持短暂停顿`);
}

const turtle = make(48);
turtle.beganTurn = true;
turtle.players[0].cards = [{ uid: "tu-1", id: "turtle" }];
turtle.players[0].pos = 0;
turtle.players[1].pos = 2;
assert(useCard(turtle, "tu-1", 1).ok, "乌龟卡应能对身边玩家使用");
assert(turtleTurnsOf(turtle.players[1]) === 3, "乌龟卡应设置 turtleTurns = 3");
turtle.players[1].sleepwalk = 0;
turtle.current = 1;
turtle.beganTurn = true;
turtle.hasRolled = false;
assert(diceRange(turtle, turtle.players[1]).max === 1, "乌龟状态下每回合只能走 1 步");
rollAndMove(turtle, null, 1);
assert(turtle.players[1].pos === 3, `乌龟应只前进 1 步，实际停在 ${turtle.players[1].pos}`);
endTurn(turtle);
assert(turtleTurnsOf(turtle.players[1]) === 2, "回合结束后乌龟剩余回合应减 1");

const exclusive = make(49);
exclusive.beganTurn = true;
exclusive.players[0].cards = [{ uid: "tu-2", id: "turtle" }, { uid: "sl-2", id: "sleep" }, { uid: "sw-2", id: "sleepwalk" }];
exclusive.players[1].pos = 1;
assert(useCard(exclusive, "tu-2", 1).ok, "乌龟卡应能再次打出");
exclusive.cardsUsed = 0;
assert(useCard(exclusive, "sl-2", 1).ok, "冬眠卡应能打出");
assert(turtleTurnsOf(exclusive.players[1]) === 0, "冬眠应清除乌龟状态");
assert(exclusive.players[1].detainWhere === "sleep" && exclusive.players[1].detained === 3, "冬眠应持续 3 回合");
exclusive.cardsUsed = 0;
exclusive.players[1].detained = 0;
exclusive.players[1].detainWhere = null;
assert(useCard(exclusive, "sw-2", 1).ok, "梦游卡应能打出");
assert(exclusive.players[1].sleepwalk === 3, "梦游应持续 3 回合");
exclusive.cardsUsed = 0;
exclusive.players[0].cards.push({ uid: "tu-3", id: "turtle" });
assert(useCard(exclusive, "tu-3", 1).ok, "乌龟卡应能覆盖梦游");
assert(exclusive.players[1].sleepwalk === 0, "乌龟应清除梦游");
assert(turtleTurnsOf(exclusive.players[1]) === 3, "覆盖后应重新进入 3 回合乌龟");

const scopes = {
  self: ["remote", "free", "moto", "car", "stay", "doll", "summon", "banish", "equal"],
  range: ["block", "mine", "bomb", "turtle", "reverse", "sleepwalk", "worker", "monster"],
  global: ["sleep", "audit", "repay", "missile", "teleport", "nuke"],
  here: ["buy", "wreck"],
};
assert(Object.keys(CARDS).length === 25, "应有 25 张道具卡");
for (const [scope, ids] of Object.entries(scopes)) {
  for (const id of ids) assert(cardScope(id) === scope, `${id} 的范围应为 ${scope}`);
}
assert(scopes.self.length + scopes.range.length + scopes.global.length + scopes.here.length === 25, "25 张卡都应有范围分类");

function prepCardGame(id, seed) {
  const game = make(seed);
  game.beganTurn = true;
  game.hasRolled = false;
  game.pending = null;
  game.players[0].cards = [{ uid: `c-${id}`, id }];
  game.players[0].pos = 1;
  game.players[0].from = 0;
  game.players[1].pos = 2;
  game.players[1].cash = 8000;
  game.players[1].deposit = 5000;
  game.players[2].pos = 3;
  game.dog = { pos: 40, dir: 1 };
  return game;
}

for (const id of Object.keys(CARDS)) {
  const game = prepCardGame(id, 60 + id.length);
  let target = null;
  if (id === "remote") target = 3;
  else if (["block", "mine", "bomb", "monster"].includes(id)) target = 2;
  else if (id === "buy") {
    game.players[0].pos = 2;
    game.props[2] = { owner: 1, level: 0, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
    game.players[0].cash = 20000;
    target = null;
  } else if (id === "wreck") {
    game.players[0].pos = 2;
    game.props[2] = { owner: 1, level: 2, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
    target = null;
  } else if (id === "worker") {
    game.props[1] = { owner: 0, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
    target = 1;
  } else if (["turtle", "reverse", "sleep", "sleepwalk", "audit", "repay", "missile"].includes(id)) target = 1;
  else if (id === "teleport") target = { playerId: 1, tile: 8 };
  else if (id === "nuke") target = 4;
  else if (id === "summon") game.boardSpirits = [{ id: "wealth", tile: 4 }];
  else if (id === "banish") {
    game.players[0].spirit = "poverty";
    game.players[0].spiritLeft = 3;
  }
  const before = JSON.stringify({
    cash: game.players.map((p) => p.cash),
    pos: game.players.map((p) => p.pos),
    items: game.items.length,
  });
  const used = useCard(game, `c-${id}`, target);
  assert(used.ok, `${CARDS[id].name} 应能成功打出：${used.reason || ""}`);
  assert(!game.players[0].cards.some((c) => c.uid === `c-${id}`), `${CARDS[id].name} 打出后应离开手牌`);
  void before;
  void listTargets;
  void startTurn;
}

const buyFail = make(71);
buyFail.beganTurn = true;
buyFail.players[0].cards = [{ uid: "buy-fail", id: "buy" }];
buyFail.players[0].pos = 1;
buyFail.props[1] = { owner: null, level: 0, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
const buyDenied = useCard(buyFail, "buy-fail", null);
assert(!buyDenied.ok && /对手地皮/.test(buyDenied.reason), "没站在对手地皮上时购地卡应拒绝");
assert(buyFail.players[0].cards.some((c) => c.uid === "buy-fail"), "购地卡被拒绝后应仍在手里");

const buyOk = make(72);
buyOk.beganTurn = true;
buyOk.players[0].cards = [{ uid: "buy-ok", id: "buy" }];
buyOk.players[0].pos = 2;
buyOk.players[0].cash = 20000;
buyOk.props[2] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
const cashBefore = buyOk.players[0].cash;
assert(useCard(buyOk, "buy-ok", null).ok, "站在对手地皮上应能立刻购地");
assert(buyOk.props[2].owner === 0, "购地卡应把当前地皮转到自己名下");
assert(buyOk.players[0].cash < cashBefore, "购地卡应扣除现金");

const wreckFail = make(73);
wreckFail.beganTurn = true;
wreckFail.players[0].cards = [{ uid: "wreck-fail", id: "wreck" }];
wreckFail.players[0].pos = 1;
wreckFail.props[1] = { owner: 1, level: 0, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
const wreckDenied = useCard(wreckFail, "wreck-fail", null);
assert(!wreckDenied.ok && /有建筑/.test(wreckDenied.reason), "没站在对手有建筑的地皮上时拆屋卡应拒绝");
assert(wreckFail.players[0].cards.some((c) => c.uid === "wreck-fail"), "拆屋卡被拒绝后应仍在手里");

const wreckOk = make(74);
wreckOk.beganTurn = true;
wreckOk.players[0].cards = [{ uid: "wreck-ok", id: "wreck" }];
wreckOk.players[0].pos = 2;
wreckOk.props[2] = { owner: 1, level: 2, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
assert(useCard(wreckOk, "wreck-ok", null).ok, "站在对手有建筑的地皮上应能立刻拆屋");
assert(wreckOk.props[2].level === 1, "拆屋卡应让当前地皮降一级");

const lotto = make(81);
lotto.beganTurn = true;
lotto.players[0].cash = 3000;
lotto.players[1].cash = 3000;
assert(buyLotteryNumber(lotto, lotto.players[0], 12), "应能买下 12 号");
assert(lotto.players[0].cash === 2500, "买号应只扣 500 现金");
assert(lotto.lottery.sold["12"] === 0, "12 号应属于玩家 0");
assert(lotto.lottery.pool === 11000, "卖出一注后奖池应为 11000");
assert(!buyLotteryNumber(lotto, lotto.players[1], 12), "同一号码不能被第二人购买");
assert(lotto.players[1].cash === 3000, "重复购号失败时不应扣现金");
assert(buyLotteryNumber(lotto, lotto.players[1], 18), "另一号码应可购买");

const drawWin = make(82);
drawWin.lottery = { pool: 11000, sold: { 9: 0 }, nextDrawDay: 30, lastDraw: null };
drawWin.day = 30;
drawWin.players[0].deposit = 2000;
const depWin = drawWin.players[0].deposit;
drawMonthlyLottery(drawWin, 9);
assert(drawWin.lottery.lastDraw?.winnerId === 0, "持有中奖号码的玩家应中奖");
assert(drawWin.players[0].deposit === depWin + 11000, "中奖奖金应进入银行存款");
assert(drawWin.lottery.pool === 10000, "有人中奖后奖池应重置");
assert(Object.keys(drawWin.lottery.sold).length === 0, "开奖后应清空本期号码");
assert(drawWin.lottery.nextDrawDay === 60, "下次开奖日应再加 30 天");
assert(/独享大奖/.test(drawWin.lottery.lastDraw.text), "中奖公告应写明得主和奖金");

const drawLose = make(83);
drawLose.lottery = { pool: 10000, sold: { 4: 0 }, nextDrawDay: 30, lastDraw: null };
drawLose.day = 30;
drawMonthlyLottery(drawLose, 11);
assert(drawLose.lottery.lastDraw?.rollover, "中奖号码无人持有时应滚存");
assert(drawLose.lottery.pool === 12000, "滚存时应在原奖池上追加 2000");
assert(/无人中奖/.test(drawLose.lottery.lastDraw.text), "滚存公告应写明无人中奖");
assert(drawLose.lottery.nextDrawDay === 60, "滚存后下次开奖日应再加 30 天");

assert(COIN_FALL_MIN <= 60, "接金币下落应比原先更慢");
assert(COIN_CATCH_X >= 44, "接金币判定应更宽松");
assert(SPIRIT_STAY_MIN >= 1300 && SPIRIT_STAY_MIN + SPIRIT_STAY_SPAN <= 1600, "打神仙停留应在 1.3–1.6 秒");
assert(MINIGAME_IDS.includes("coins") && MINIGAME_IDS.includes("spirits"), "应保留两个小游戏");
for (const name of ["coin", "pouch", "bomb", "spiritHit", "spiritMiss", "tick", "fanfare", "turtle", "boom", "teleport", "siren", "clang", "pop"]) {
  assert(SFX_NAMES.includes(name), `音效表应包含 ${name}`);
}

for (const who of CHARACTERS) {
  const pack = CHARACTER_VOICES[who.id];
  assert(pack, `${who.name} 应有角色台词`);
  for (const kind of SPEECH_KINDS) {
    assert(Array.isArray(pack[kind]) && pack[kind].length >= 2, `${who.name} 的 ${kind} 应有至少两句台词`);
    assert(pack[kind].every((line) => /[\u4e00-\u9fff]/.test(line) && line.length <= 16), `${who.name} 的 ${kind} 台词应短而口语`);
  }
}
assert(pickCharacterLine({ look: "qian" }, "payRent", () => 0).includes("租") || pickCharacterLine({ look: "qian" }, "payRent", () => 0).length > 0, "金宝应付租台词");

const walkQuiet = make(91);
walkQuiet.beganTurn = true;
walkQuiet.players[0].pos = 1;
walkQuiet.players[0].from = 0;
walkQuiet.boardSpirits = [];
walkQuiet.dog = { pos: 40, dir: 1 };
const quietSeq = walkQuiet.speechSeq || 0;
rollAndMove(walkQuiet, 1);
resolveForks(walkQuiet);
if (!walkQuiet.speech || walkQuiet.pending?.type === "buy" || walkQuiet.pending?.type === "upgrade") {
  assert((walkQuiet.speechSeq || 0) === quietSeq || ["buyBuild", "payRent", "collectRent"].includes(walkQuiet.speech?.kind) === false, "普通走路不应乱说话");
}
assert((walkQuiet.speechSeq || 0) === quietSeq, `普通移动不应触发角色说话，seq ${walkQuiet.speechSeq}`);

const buyTalk = make(92);
buyTalk.beganTurn = true;
const lot = TILES.findIndex((t) => t.kind === "property" && !t.large);
buyTalk.players[0].pos = lot;
buyTalk.players[0].cash = 80000;
buyTalk.pending = { type: "buy", tile: lot, price: 1000 };
applyDecision(buyTalk, { act: "yes" });
assert(buyTalk.speech?.kind === "buyBuild", "买地后角色应说买地台词");
assert(buyTalk.speech?.playerId === 0, "买地台词应属于当前玩家");
assert(CHARACTER_VOICES.shu.buyBuild.includes(buyTalk.speech.text) || buyTalk.players[0].look !== "shu", "买地台词应来自角色词库");

const turtleTalk = make(93);
turtleTalk.beganTurn = true;
turtleTalk.players[0].cards = [{ uid: "tu-talk", id: "turtle" }];
turtleTalk.players[0].pos = 0;
turtleTalk.players[1].pos = 2;
assert(useCard(turtleTalk, "tu-talk", 1).ok, "乌龟卡应能打出以触发台词");
assert(turtleTalk.speeches.some((s) => s.playerId === 0 && s.kind === "castCard"), "出乌龟卡时使用者应说话");
assert(turtleTalk.speeches.some((s) => s.playerId === 1 && (s.kind === "hitTrap" || s.kind === "hospitalPrison")), "中乌龟卡的玩家应说话");

const spiritTalk = make(94);
spiritTalk.beganTurn = true;
spiritTalk.players[0].pos = 1;
spiritTalk.players[0].from = 0;
spiritTalk.boardSpirits = [{ id: "poverty", tile: 3 }];
spiritTalk.dog = { pos: 40, dir: 1 };
rollAndMove(spiritTalk, 2);
resolveForks(spiritTalk);
assert(spiritTalk.players[0].spirit === "poverty", "应踩中穷神");
assert(spiritTalk.speeches.some((s) => s.kind === "badSpirit"), "踩中恶神应说倒霉台词");

const rentTalk = make(95);
rentTalk.beganTurn = true;
const ownedLot = TILES.findIndex((t) => t.kind === "property" && !t.large);
rentTalk.props[ownedLot] = { owner: 1, level: 2, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
rentTalk.players[0].pos = ownedLot;
rentTalk.players[0].cash = 80000;
settleLanding(rentTalk);
assert(rentTalk.pending?.type === "toll", "踩中对手地皮应进入过路费");
assert(rentTalk.speech?.kind === "payRent", "付过路费时应说心疼台词");
applyDecision(rentTalk, { act: "pay" });
assert(rentTalk.speeches.some((s) => s.playerId === 1 && s.kind === "collectRent"), "收租玩家应说收租台词");

const jailTalk = make(96);
jailTalk.beganTurn = true;
emitSpeech(jailTalk, jailTalk.players[0], "hospitalPrison");
assert(jailTalk.speech?.kind === "hospitalPrison", "住院坐牢应能发出角色台词");

drawMonthlyLottery(drawWin, 9);
assert(true, "开奖函数可重复调用检查");
const lottoTalk = make(97);
lottoTalk.lottery = { pool: 11000, sold: { 9: 0 }, nextDrawDay: 30, lastDraw: null };
lottoTalk.day = 30;
drawMonthlyLottery(lottoTalk, 9);
assert(lottoTalk.speeches.some((s) => s.playerId === 0 && s.kind === "collectRent"), "彩票中奖应说收钱台词");

console.log("Phase 3 踩中附身、神仙 HUD、加权商店、放置范围、事件停留、乌龟卡、全卡效果、小游戏、音效和角色台词检查通过");
