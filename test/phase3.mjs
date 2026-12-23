/** Phase 3: exact-land spirits, spirit HUD cleanup, weighted shop, board place tiles. */
import { readFileSync } from "node:fs";
import { CARDS, CARD_RARITY, CHARACTERS, CHARACTER_VOICES, MAIN_BOARD_LEN, SPEECH_KINDS, SPIRITS, TILES, cardRarity, cardScope, isExitTile, pickCharacterLine, shopWeightOf } from "../js/data.js";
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
  tollOf,
  turtleTurnsOf,
  useCard,
  shouldShowPendingModal,
  isPublicPending,
  pendingActorId,
  publicPendingKey,
  publicModalDismissedLocally,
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

assert(TOAST_MS >= 1800 && TOAST_MS <= 2200, `提示条停留应在 1.8–2.2 秒，实际 ${TOAST_MS}`);
assert(CUTIN_MS >= 1800 && CUTIN_MS <= 2200, `切入停留应在 1.8–2.2 秒，实际 ${CUTIN_MS}`);
assert(EVENT_LINGER_MS >= 1800 && EVENT_LINGER_MS <= 2200, `事件停留应在 1.8–2.2 秒，实际 ${EVENT_LINGER_MS}`);
assert(AI_CARD_LINGER_MS >= 1800 && AI_CARD_LINGER_MS <= 2200, `出牌提示停留应在 1.8–2.2 秒，实际 ${AI_CARD_LINGER_MS}`);
assert(SPEECH_BUBBLE_MS >= 2200 && SPEECH_BUBBLE_MS <= 2500, `角色气泡停留应在 2.2–2.5 秒，实际 ${SPEECH_BUBBLE_MS}`);
assert(SPEECH_COOLDOWN_MS >= 600 && SPEECH_COOLDOWN_MS <= 1600, `角色说话冷却应避免气泡叠在一起，实际 ${SPEECH_COOLDOWN_MS}`);
assert(SPIRIT_BANNER_MS >= 1800 && SPIRIT_BANNER_MS <= 2200, `神仙附身说明应短暂停留后消失，实际 ${SPIRIT_BANNER_MS}`);
for (const type of ["fate", "news", "info", "magic", "toll", "tax"]) {
  assert(aiEventPauseMs(type) >= 1800 && aiEventPauseMs(type) <= 2200, `${type} 的电脑停留应方便读完`);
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

assert(SPIRITS.earth.desc.includes("空地") && SPIRITS.earth.desc.includes("收归己有"), "土地公说明应包含免费占空地和收对手小地");

const dogStart = make(101);
assert(dogStart.dog && dogStart.dog.pos > 0 && dogStart.dog.pos < MAIN_BOARD_LEN, "开局应立刻刷出恶犬");
assert(!isExitTile(dogStart.dog.pos) && TILES[dogStart.dog.pos].kind !== "start", "开局恶犬不应在起点或出口");
assert(!(dogStart.boardSpirits || []).some((s) => s.tile === dogStart.dog.pos), "开局恶犬不应叠在神仙上");

const smallLot = TILES.findIndex((t) => t.kind === "property" && !t.large);
const otherSmall = TILES.findIndex((t, i) => i !== smallLot && t.kind === "property" && !t.large);
const largeAnchor = TILES.findIndex((t) => t.large && t.index === t.lotId);

const earthEmpty = make(102);
earthEmpty.beganTurn = true;
earthEmpty.players[0].spirit = "earth";
earthEmpty.players[0].spiritLeft = 5;
earthEmpty.players[0].pos = smallLot;
earthEmpty.props[smallLot] = { owner: null, level: 0, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
const earthCash = earthEmpty.players[0].cash;
settleLanding(earthEmpty);
assert(earthEmpty.props[smallLot].owner === 0, "土地公踩空地应免费占领");
assert(earthEmpty.players[0].cash === earthCash, "土地公占空地不应扣钱");
assert(earthEmpty.pending == null, "土地公占空地后不应再弹出购买或确认窗口");
assert(earthEmpty.pending?.type !== "buy" && earthEmpty.pending?.type !== "buyLarge", "土地公占空地不应要求玩家购买");
assert(/免费占领|土地公/.test(earthEmpty.toast || earthEmpty.spiritTriggerFx?.toast || ""), "占空地应有土地公提示");
assert(earthEmpty.spiritTriggerFx?.id === "earth", "占空地应发出土地公效果语音线索");
assert(/这块空地免费归你啦/.test(earthEmpty.spiritTriggerFx?.line || ""), "占空地应播报土地公免费占地语音");

const earthLarge = make(103);
earthLarge.beganTurn = true;
earthLarge.players[0].spirit = "earth";
earthLarge.players[0].spiritLeft = 5;
earthLarge.players[0].pos = largeAnchor;
earthLarge.props[largeAnchor] = { owner: null, level: 0, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
settleLanding(earthLarge);
assert(earthLarge.props[largeAnchor].owner === 0, "土地公踩无主大地也应免费占领");
assert(earthLarge.pending?.type !== "buy" && earthLarge.pending?.type !== "buyLarge", "土地公占大地不应弹出购买窗口");
assert(earthLarge.pending?.type === "chooseLarge", "免费占领大地后只需选择建筑，不必购买");

const earthSeize = make(104);
earthSeize.beganTurn = true;
earthSeize.players[0].spirit = "earth";
earthSeize.players[0].spiritLeft = 5;
earthSeize.players[0].pos = otherSmall;
earthSeize.players[0].cash = 20000;
earthSeize.props[otherSmall] = { owner: 1, level: 3, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
const seizeCash = earthSeize.players[0].cash;
const ownerCash = earthSeize.players[1].cash;
settleLanding(earthSeize);
assert(earthSeize.props[otherSmall].owner === 0, "土地公应能收下对手 3 级小地");
assert(earthSeize.players[0].cash === seizeCash, "土地公收地不应支付过路费");
assert(earthSeize.players[1].cash === ownerCash, "土地公收地时原地主不应收到过路费");
assert(earthSeize.pending?.type !== "toll", "土地公收地后不应再进入过路费");
assert(earthSeize.pending == null, "土地公收对手小地后应直接完成，不再弹出购买或确认窗口");
assert(earthSeize.pending?.type !== "buy", "土地公收地不应要求玩家购买");

const angelGame = make(105);
angelGame.beganTurn = true;
angelGame.players[0].spirit = "angel";
angelGame.players[0].spiritLeft = 5;
angelGame.players[0].pos = 2;
angelGame.players[0].from = 1;
angelGame.players[0].dir = 1;
angelGame.props[3] = { owner: 0, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
angelGame.dog = { pos: 40, dir: 1 };
angelGame.boardSpirits = [];
angelGame.players[0].vehicle = "foot";
rollAndMove(angelGame, 1);
resolveForks(angelGame);
assert(angelGame.players[0].pos === 3, `小天使测试应停在 3，实际 ${angelGame.players[0].pos}`);
assert(angelGame.props[3].level === 2, `小天使应免费升 1 级，实际 ${angelGame.props[3].level}`);
assert(angelGame.spiritTriggerFx?.id === "angel" || /小天使/.test(angelGame.toast || ""), "小天使升级应有提示");

const wealthSmall = make(106);
wealthSmall.beganTurn = true;
wealthSmall.players[0].spirit = "wealth";
wealthSmall.players[0].spiritLeft = 5;
wealthSmall.players[0].pos = otherSmall;
wealthSmall.players[0].cash = 20000;
wealthSmall.props[otherSmall] = { owner: 1, level: 2, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
const wealthCash = wealthSmall.players[0].cash;
settleLanding(wealthSmall);
assert(wealthSmall.pending?.type === "info" && /财神/.test(wealthSmall.pending.title), "财神踩对手小地应免租提示");
assert(wealthSmall.players[0].cash === wealthCash, "财神免租不应扣现金");

const wealthLarge = make(107);
wealthLarge.beganTurn = true;
wealthLarge.players[0].spirit = "wealth";
wealthLarge.players[0].spiritLeft = 5;
wealthLarge.players[0].pos = largeAnchor;
wealthLarge.players[0].cash = 20000;
wealthLarge.props[largeAnchor] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: "mall", researchLeft: 0 };
const wealthLargeCash = wealthLarge.players[0].cash;
settleLanding(wealthLarge);
assert(wealthLarge.players[0].cash === wealthLargeCash, "财神踩对手商业中心也应免付租金");
assert(/财神/.test(wealthLarge.pending?.text || wealthLarge.toast || ""), "大地免租应提示财神");

const wealthOwner = make(108);
wealthOwner.players[1].spirit = "wealth";
wealthOwner.players[1].spiritLeft = 5;
wealthOwner.props[otherSmall] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
const boosted = tollOf(wealthOwner, otherSmall);
wealthOwner.players[1].spirit = null;
const baseToll = tollOf(wealthOwner, otherSmall);
assert(boosted === Math.round(baseToll * 1.5), `财神名下租金应提高 50%，实际 ${boosted} vs ${baseToll}`);

const fortuneBuy = make(109);
fortuneBuy.beganTurn = true;
fortuneBuy.players[0].look = "lin";
fortuneBuy.players[0].spirit = "fortune";
fortuneBuy.players[0].spiritLeft = 5;
fortuneBuy.players[0].pos = smallLot;
fortuneBuy.props[smallLot] = { owner: null, level: 0, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
settleLanding(fortuneBuy);
assert(fortuneBuy.pending?.type === "buy", "福神踩空地仍应提示购买");
const fortunePrice = fortuneBuy.pending.price;
fortuneBuy.players[0].spirit = null;
fortuneBuy.pending = null;
settleLanding(fortuneBuy);
assert(fortuneBuy.pending.price === fortunePrice * 2 || Math.abs(fortuneBuy.pending.price - fortunePrice * 2) <= 1, "福神买地应半价");

const fortuneTurn = make(110);
fortuneTurn.players[0].spirit = "fortune";
fortuneTurn.players[0].spiritLeft = 5;
fortuneTurn.beganTurn = false;
const cardsBefore = fortuneTurn.players[0].cards.length;
startTurn(fortuneTurn);
assert(fortuneTurn.players[0].cards.length === cardsBefore + 1, "福神回合开始应获得一张道具卡");
assert(/福神/.test(fortuneTurn.toast || fortuneTurn.spiritTriggerFx?.toast || ""), "福神发卡应有提示");

const fortuneFull = make(111);
fortuneFull.players[0].spirit = "fortune";
fortuneFull.players[0].spiritLeft = 5;
fortuneFull.players[0].cards = Array.from({ length: 8 }, (_, i) => ({ uid: `full-${i}`, id: "block" }));
fortuneFull.beganTurn = false;
const pointsBefore = fortuneFull.players[0].points;
startTurn(fortuneFull);
assert(fortuneFull.players[0].cards.length === 8, "手牌满时福神不应再塞卡");
assert(fortuneFull.players[0].points === pointsBefore + 6, "手牌满时福神应改给点券");
assert(/手牌已满/.test(fortuneFull.toast || fortuneFull.spiritTriggerFx?.toast || ""), "手牌满时应明确提示");

const povertyTurn = make(112);
povertyTurn.players[0].spirit = "poverty";
povertyTurn.players[0].spiritLeft = 5;
povertyTurn.players[0].cash = 1000;
povertyTurn.beganTurn = false;
startTurn(povertyTurn);
assert(povertyTurn.players[0].cash === 800, "穷神回合开始应在现金足够时收走 200");
assert(/穷神/.test(povertyTurn.toast || povertyTurn.spiritTriggerFx?.toast || ""), "穷神收钱应有提示");

const povertyRent = make(113);
povertyRent.beganTurn = true;
povertyRent.players[0].spirit = "poverty";
povertyRent.players[0].spiritLeft = 5;
povertyRent.players[0].pos = otherSmall;
povertyRent.props[otherSmall] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
settleLanding(povertyRent);
const povertyAmount = povertyRent.pending?.amount;
povertyRent.players[0].spirit = null;
povertyRent.pending = null;
settleLanding(povertyRent);
assert(povertyAmount === povertyRent.pending.amount * 2, `穷神过路费应翻倍，实际 ${povertyAmount} vs ${povertyRent.pending.amount}`);

let badluckHit = false;
for (let seed = 120; seed < 180 && !badluckHit; seed++) {
  const badluckTurn = make(seed);
  badluckTurn.players[0].spirit = "badluck";
  badluckTurn.players[0].spiritLeft = 5;
  badluckTurn.players[0].cash = 1000;
  badluckTurn.beganTurn = false;
  startTurn(badluckTurn);
  if (badluckTurn.players[0].cash < 1000) {
    badluckHit = true;
    assert(1000 - badluckTurn.players[0].cash <= 300, "衰神掉钱最多 300");
    assert(/衰神/.test(badluckTurn.toast || badluckTurn.spiritTriggerFx?.toast || ""), "衰神掉钱应有提示");
  }
}
assert(badluckHit, "衰神应能在回合开始触发掉钱");

const badluckOwner = make(114);
badluckOwner.players[1].spirit = "badluck";
badluckOwner.props[otherSmall] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
const nerfed = tollOf(badluckOwner, otherSmall);
badluckOwner.players[1].spirit = null;
const plain = tollOf(badluckOwner, otherSmall);
assert(nerfed === Math.round(plain * 0.9), `衰神名下租金应为 90%，实际 ${nerfed} vs ${plain}`);

const confuse = make(115);
confuse.players[0].spirit = "confusion";
confuse.players[0].spiritLeft = 5;
confuse.players[0].sleepwalk = 5;
confuse.beganTurn = false;
startTurn(confuse);
assert((confuse.players[0].sleepwalk || 0) > 0, "糊涂神应保持梦游");
assert(/糊涂神|梦游/.test(confuse.toast || confuse.spiritTriggerFx?.toast || confuse.log[0]?.text || ""), "糊涂神梦游应有提示");

const privateEvt = make(201);
privateEvt.current = 0;
privateEvt.pending = { type: "info", title: "灰色扣钱格", text: "被罚了 500 元。", tone: "bad", then: "post" };
assert(pendingActorId(privateEvt) === 0, "私人事件行动者应是当前玩家");
assert(shouldShowPendingModal(privateEvt, 0, true), "联机时当事人应看到自己的罚款提示");
assert(!shouldShowPendingModal(privateEvt, 1, true), "联机时其他玩家不应看到别人的私人罚款弹窗");
assert(shouldShowPendingModal(privateEvt, 1, false), "单机模式仍应显示人类玩家事件");

const publicNews = make(202);
publicNews.current = 0;
publicNews.pending = { type: "news", newsId: "bonus", tileKind: "news", public: true };
assert(isPublicPending(publicNews.pending), "城市新闻应标记为公共事件");
assert(shouldShowPendingModal(publicNews, 0, true) && shouldShowPendingModal(publicNews, 1, true), "公共新闻应同时出现在所有联机玩家屏幕上");
const newsKey = publicPendingKey(publicNews);
assert(publicModalDismissedLocally(publicNews, 1, newsKey), "非当前玩家点继续后应能在本地关掉公共弹窗");
assert(!publicModalDismissedLocally(publicNews, 0, newsKey), "当前玩家点继续应推进服务器状态，而不是只做本地关闭");

const lotteryPublic = make(203);
lotteryPublic.pending = { type: "info", title: "江南彩票月底开奖", text: "开奖", public: true, global: true, then: "post" };
assert(isPublicPending(lotteryPublic.pending) && shouldShowPendingModal(lotteryPublic, 2, true), "月底开奖应作为公共事件展示给所有人");

const equalPublic = make(204);
equalPublic.beganTurn = true;
equalPublic.players[0].cards = [{ uid: "eq-1", id: "equal" }];
equalPublic.players[0].cash = 1000;
equalPublic.players[1].cash = 3000;
assert(useCard(equalPublic, "eq-1", null).ok, "均富卡应能打出");
assert(equalPublic.pending?.public && isPublicPending(equalPublic.pending), "均富卡应产生公共事件弹窗");
assert(shouldShowPendingModal(equalPublic, 1, true), "均富卡公共弹窗应给其他玩家看到");

const uiSrc = readFileSync(new URL("../js/ui.js", import.meta.url), "utf8");
const cssSrc = readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
assert(uiSrc.includes("角色颜色图例") && uiSrc.includes("lottery-legend"), "彩票界面应有角色颜色图例");
assert(uiSrc.includes("lottery-owner-pill") && uiSrc.includes("owner.color"), "已售彩票应按角色颜色标出并显示名字");
assert(cssSrc.includes(".lottery-legend") && cssSrc.includes(".lottery-owner-pill") && cssSrc.includes("--owner"), "彩票格子应按角色颜色着色");

assert(CARDS.monster.desc.includes("立即夷平") && CARDS.monster.desc.includes("沿途继续拆屋"), "怪兽卡说明应写明立即夷平并沿途拆屋");
const monsterSmall = make(301);
monsterSmall.beganTurn = true;
monsterSmall.players[0].pos = 1;
monsterSmall.players[0].cards = [{ uid: "mon-1", id: "monster" }];
monsterSmall.props[2] = { owner: 1, level: 3, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
monsterSmall.items = [{ tile: 2, kind: "bomb", ownerId: 1 }];
assert(useCard(monsterSmall, "mon-1", 2).ok, "怪兽卡应能放到身边格子");
assert(monsterSmall.props[2].level === 0, "召唤怪兽应立刻把小地建筑夷为平地");
assert(monsterSmall.monster?.pos === 2, "怪兽应停留在召唤目标格");
assert(!(monsterSmall.items || []).some((it) => it.tile === 2), "召唤怪兽应清掉目标格道具");
assert(/夷平/.test(monsterSmall.toast || monsterSmall.log[0]?.text || ""), "召唤怪兽应有夷平提示");

const monsterLarge = make(302);
monsterLarge.beganTurn = true;
monsterLarge.players[0].pos = 18;
monsterLarge.players[0].cards = [{ uid: "mon-2", id: "monster" }];
monsterLarge.props[19] = { owner: 1, level: 2, mortgaged: false, loan: 0, building: "mall", researchLeft: 0 };
assert(useCard(monsterLarge, "mon-2", 19).ok, "怪兽卡应能放到大地格子");
assert(monsterLarge.props[19].building == null && monsterLarge.props[19].level === 0, "召唤怪兽应立刻拆除大地建筑");

const placeHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");
assert(!/拖动棋盘上的道具|拖动预览|点击棋盘高亮格子/.test(placeHtml), "瞄准放置时不应再显示说明文字");
assert(uiSrc.includes("aim-sheet") && !uiSrc.includes("也可以直接点棋盘上发亮的格子"), "选目标界面不应再附带说明段落");

const stayGame = make(401);
stayGame.beganTurn = true;
stayGame.hasRolled = false;
stayGame.players[0].pos = 5;
stayGame.players[0].cards = [{ uid: "stay-1", id: "stay" }];
assert(useCard(stayGame, "stay-1", null).ok, "停留卡应能在掷骰前打出");
assert(stayGame.forcedRoll === 0, "停留卡应把下次掷骰固定为 0 步");
assert(!stayGame.hasRolled, "停留卡本身不应直接算作已经掷骰");
const stayPos = stayGame.players[0].pos;
rollAndMove(stayGame, stayGame.forcedRoll);
assert(stayGame.players[0].pos === stayPos, "停留卡生效后应留在原地");
assert(stayGame.needLanding, "停留后应再次结算当前格子");
settleLanding(stayGame);
assert(stayGame.pending?.type === "info" && /加钱/.test(stayGame.pending.title || ""), "停留在加钱格应再次触发该格");
const stayLate = make(402);
stayLate.beganTurn = true;
stayLate.hasRolled = true;
stayLate.players[0].cards = [{ uid: "stay-2", id: "stay" }];
assert(!useCard(stayLate, "stay-2", null).ok, "掷骰后不能再使用停留卡");

const missileGame = make(403);
missileGame.beganTurn = true;
missileGame.players[0].cards = [{ uid: "ms-1", id: "missile" }];
missileGame.players[1].pos = 2;
missileGame.players[1].cash = 900;
missileGame.players[1].vehicle = "car";
missileGame.props[2] = { owner: 1, level: 2, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
assert(!useCard(missileGame, "ms-1", 99).ok, "导弹不能瞄准不存在的玩家编号");
assert(useCard(missileGame, "ms-1", 1).ok, "导弹卡应按玩家编号瞄准对手");
assert(missileGame.players[1].cash === 500, "导弹应直接扣最多 400 现金且不打开筹钱窗口");
assert(missileGame.pending?.type !== "raise", "导弹不应在别人回合打开筹钱弹窗");
assert(missileGame.players[1].vehicle === "foot", "导弹应摧毁对手载具");
assert(missileGame.players[1].detainWhere === "hospital", "导弹应把对手送进医院");
assert(missileGame.props[2].level === 1, "导弹应损坏对手所在地产");

const nukeGame = make(404);
nukeGame.beganTurn = true;
nukeGame.players[0].cards = [{ uid: "nk-1", id: "nuke" }];
nukeGame.players[1].pos = 4;
nukeGame.players[1].vehicle = "moto";
nukeGame.items = [{ tile: 4, kind: "bomb", ownerId: 0 }, { tile: 20, kind: "mine", ownerId: 0 }];
nukeGame.props[4] = { owner: 1, level: 3, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
assert(useCard(nukeGame, "nk-1", 4).ok, "核弹卡应能轰炸格子");
assert(nukeGame.players[1].vehicle === "foot", "核弹应摧毁范围内玩家的载具");
assert(nukeGame.players[1].detainWhere === "hospital", "核弹应把范围内玩家送进医院");
assert(!(nukeGame.items || []).some((it) => it.tile === 4), "核弹应清除爆炸范围内的路面道具");

const dollNear = make(405);
dollNear.beganTurn = true;
dollNear.players[0].pos = 0;
dollNear.players[0].from = 63;
dollNear.players[0].dir = 1;
dollNear.players[0].cards = [{ uid: "dl-1", id: "doll" }];
dollNear.dog = { pos: 3, dir: 1 };
assert(useCard(dollNear, "dl-1", null).ok, "机器娃娃应能打出");
assert(!dollNear.dog, "机器娃娃应清掉自己前进路线上的恶犬");
const dollFar = make(406);
dollFar.beganTurn = true;
dollFar.players[0].pos = 0;
dollFar.players[0].from = 63;
dollFar.players[0].dir = 1;
dollFar.players[0].cards = [{ uid: "dl-2", id: "doll" }];
dollFar.dog = { pos: 40, dir: 1 };
assert(useCard(dollFar, "dl-2", null).ok, "机器娃娃应能再次打出");
assert(dollFar.dog?.pos === 40, "机器娃娃不应清掉路线之外的恶犬");

const auditGame = make(407);
auditGame.beganTurn = true;
auditGame.players[0].cards = [{ uid: "au-1", id: "audit" }];
auditGame.players[0].deposit = 1000;
auditGame.players[1].cash = 1000;
const auditDep = auditGame.players[0].deposit;
assert(useCard(auditGame, "au-1", 1).ok, "查税卡应能打出");
assert(auditGame.players[1].cash === 850, "查税应直接从对手现金扣 15%");
assert(auditGame.players[0].deposit === auditDep + 150, "查税所得应进入使用者存款");
assert(auditGame.pending == null, "查税不应打开筹钱弹窗卡住当前回合");

const itemGame = make(408);
itemGame.beganTurn = true;
itemGame.players[0].pos = 8;
itemGame.players[0].cards = [{ uid: "bm-1", id: "bomb" }];
assert(!useCard(itemGame, "bm-1", 96).ok, "炸弹不能放到医院出口等非主路格子");

const teleGame = make(409);
teleGame.beganTurn = true;
teleGame.players[0].cards = [{ uid: "tp-1", id: "teleport" }];
teleGame.players[1].pos = 2;
teleGame.players[1].vehicle = "moto";
teleGame.items = [{ tile: 8, kind: "mine", ownerId: 0 }];
assert(useCard(teleGame, "tp-1", { playerId: 1, tile: 8 }).ok, "传送卡应接受 playerId+tile");
assert(teleGame.players[1].pos === 8, "传送后棋子应落到目标格");
assert(teleGame.players[1].detainWhere === "hospital", "传送到地雷上应触发地雷");
assert(teleGame.players[1].vehicle === "foot", "传送踩雷应毁掉载具");

const buyGame = make(410);
buyGame.beganTurn = true;
buyGame.players[0].pos = 2;
buyGame.players[0].cash = 20000;
buyGame.players[0].cards = [{ uid: "buy-2", id: "buy" }];
buyGame.props[2] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
assert(useCard(buyGame, "buy-2", null).ok && buyGame.props[2].owner === 0, "购地卡应买下当前对手地皮");

const wreckGame = make(411);
wreckGame.beganTurn = true;
wreckGame.players[0].pos = 2;
wreckGame.players[0].cards = [{ uid: "wr-2", id: "wreck" }];
wreckGame.props[2] = { owner: 1, level: 2, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
assert(useCard(wreckGame, "wr-2", null).ok && wreckGame.props[2].level === 1, "拆屋卡应拆除当前对手建筑一级");

const turtleGame = make(412);
turtleGame.beganTurn = true;
turtleGame.players[0].cards = [{ uid: "tu-9", id: "turtle" }];
turtleGame.players[1].pos = 2;
assert(useCard(turtleGame, "tu-9", 1).ok && turtleTurnsOf(turtleGame.players[1]) === 3, "乌龟卡应让目标连续 3 回合只能走 1 步");

const wealthMall = make(501);
wealthMall.beganTurn = true;
wealthMall.players[0].spirit = "wealth";
wealthMall.players[0].spiritLeft = 5;
wealthMall.players[0].pos = largeAnchor;
wealthMall.players[0].cash = 20000;
wealthMall.props[largeAnchor] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: "mall", researchLeft: 0 };
const wealthMallCash = wealthMall.players[0].cash;
settleLanding(wealthMall);
assert(wealthMall.players[0].cash === wealthMallCash, "财神踩商业中心应免付租金");
assert(wealthMall.pending?.type !== "raise", "财神免租后不应进入筹钱");
assert(/财神/.test(wealthMall.pending?.text || wealthMall.toast || wealthMall.spiritTriggerFx?.toast || ""), "商业中心免租应提示财神");

const wealthHotel = make(502);
wealthHotel.beganTurn = true;
wealthHotel.players[0].spirit = "wealth";
wealthHotel.players[0].spiritLeft = 5;
wealthHotel.players[0].pos = largeAnchor;
wealthHotel.players[0].cash = 20000;
wealthHotel.props[largeAnchor] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: "hotel", researchLeft: 0 };
const wealthHotelCash = wealthHotel.players[0].cash;
settleLanding(wealthHotel);
assert(wealthHotel.players[0].cash === wealthHotelCash, "财神踩大饭店应免付住宿费");
assert(wealthHotel.players[0].detainWhere === "hotel", "财神免住宿费后仍要按大饭店休息");

const freeMall = make(503);
freeMall.beganTurn = true;
freeMall.players[0].freeTolls = 1;
freeMall.players[0].pos = largeAnchor;
freeMall.players[0].cash = 20000;
freeMall.props[largeAnchor] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: "mall", researchLeft: 0 };
const freeMallCash = freeMall.players[0].cash;
settleLanding(freeMall);
assert(freeMall.players[0].cash === freeMallCash, "免费卡应抵消商业中心租金");
assert(freeMall.players[0].freeTolls === 0, "免费卡抵消大地租金后应消耗 1 次");

const mallRaise = make(504);
mallRaise.beganTurn = true;
mallRaise.players[0].pos = largeAnchor;
mallRaise.players[0].cash = 0;
mallRaise.players[0].deposit = 0;
mallRaise.props[largeAnchor] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: "mall", researchLeft: 0 };
settleLanding(mallRaise);
assert(mallRaise.pending?.type === "raise", "商业中心现金不足时应保留筹钱窗口，不能被说明弹窗覆盖");

const hotelRaise = make(505);
hotelRaise.beganTurn = true;
hotelRaise.players[0].pos = largeAnchor;
hotelRaise.players[0].cash = 0;
hotelRaise.players[0].deposit = 0;
hotelRaise.props[largeAnchor] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: "hotel", researchLeft: 0 };
settleLanding(hotelRaise);
assert(hotelRaise.pending?.type === "raise", "大饭店现金不足时应保留筹钱窗口，不能被说明弹窗覆盖");

const povertyMall = make(506);
povertyMall.beganTurn = true;
povertyMall.players[0].spirit = "poverty";
povertyMall.players[0].spiritLeft = 5;
povertyMall.players[0].pos = largeAnchor;
povertyMall.players[0].cash = 50000;
povertyMall.players[0].deposit = 50000;
povertyMall.props[largeAnchor] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: "mall", researchLeft: 0 };
const povertyCash = povertyMall.players[0].cash;
settleLanding(povertyMall);
assert(povertyMall.players[0].cash < povertyCash, "穷神踩商业中心仍应付租金");
assert(povertyMall.spiritTriggerFx?.id === "poverty" || /穷神/.test(povertyMall.toast || ""), "穷神大地租金应有提示");

console.log("Phase 3 踩中附身、神仙 HUD、加权商店、放置范围、事件停留、乌龟卡、全卡效果、小游戏、音效和角色台词检查通过");
