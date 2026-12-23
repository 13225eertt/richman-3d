/** Phase 3: exact-land spirits, spirit HUD cleanup, weighted shop, board place tiles. */
import { CARDS, CARD_RARITY, CHARACTERS, cardRarity, shopWeightOf } from "../js/data.js";
import {
  AI_CARD_LINGER_MS,
  CUTIN_MS,
  EVENT_LINGER_MS,
  SPEECH_BUBBLE_MS,
  SPIRIT_BANNER_MS,
  TOAST_MS,
  aiEventPauseMs,
} from "../js/timing.js";
import {
  boardPlaceTiles,
  clearDepartedSpiritFx,
  createGame,
  endTurn,
  applyDecision,
  rollAndMove,
  rollShop,
  spiritHudState,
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
banished.players[1].spirit = "badluck";
banished.players[1].spiritLeft = 4;
banished.spiritFx = { playerId: 1, id: "badluck", line: "不好，衰神附体", desc: "诸事不顺", at: 2 };
assert(useCard(banished, "ban-1", 1).ok, "送神卡应能送走恶神");
assert(banished.players[1].spirit == null, "送神后对方不应再有神明");
assert(!spiritHudState(banished.players[1]).desc, "送神后不应残留说明");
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
assert(SPEECH_BUBBLE_MS >= 3800 && SPEECH_BUBBLE_MS <= 4800, `气泡停留应在 3.8–4.8 秒，实际 ${SPEECH_BUBBLE_MS}`);
assert(SPIRIT_BANNER_MS >= 2400 && SPIRIT_BANNER_MS <= 4800, `神仙附身说明应短暂停留后消失，实际 ${SPIRIT_BANNER_MS}`);
for (const type of ["fate", "news", "info", "magic", "toll", "tax"]) {
  assert(aiEventPauseMs(type) >= 4500 && aiEventPauseMs(type) <= 6000, `${type} 的电脑停留应方便读完`);
  assert(aiEventPauseMs(type, true) <= 100, `${type} 在快速模式下应保持短暂停顿`);
}

console.log("Phase 3 踩中附身、神仙 HUD 清理、加权商店、放置范围和事件停留检查通过");
