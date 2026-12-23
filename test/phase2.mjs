/** Phase 2: illustrated art, lottery picker, mini-game bank rewards, card camera/VFX hooks. */
import { CARDS, CHARACTERS, LARGE_BUILDINGS, MAIN_BOARD_LEN, SPIRITS, TILES, isExitTile } from "../js/data.js";
import {
  ART_BUILDING_IDS,
  ART_CARD_IDS,
  ART_SPIRIT_IDS,
  artworkLooksIllustrated,
  buildingSvg,
  cardSvg,
  lotteryTicketSvg,
  spiritSvg,
} from "../js/art.js";
import { minigameReward, simulateMinigameScore } from "../js/minigame.js";
import {
  applyDecision,
  createGame,
  DOG_RESPAWN_DAYS,
  MAX_BOARD_SPIRITS,
  priceIndexOf,
  rollAndMove,
  settleLanding,
  SPIRIT_RESPAWN_DAYS,
  tickSpawnRespawns,
  useCard,
} from "../js/engine.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function make(seed = 21) {
  const players = CHARACTERS.slice(0, 3).map((c, i) => ({ ...c, human: i === 0 }));
  return createGame({ seed, maxDays: 30, players });
}

const cardIds = Object.keys(CARDS);
assert(cardIds.length === 25, `应有 25 张道具卡，实际 ${cardIds.length}`);
assert(ART_CARD_IDS.length === 25, `卡牌插画数量是 ${ART_CARD_IDS.length}`);
for (const id of cardIds) {
  const svg = cardSvg(id);
  assert(ART_CARD_IDS.includes(id), `缺少卡牌插画 ${id}`);
  assert(artworkLooksIllustrated(svg), `${CARDS[id].name} 插画不够完整`);
  assert(!/^<svg[^>]*>\s*<text/.test(svg), `${id} 不能只是文字框`);
}

const buildingIds = Object.keys(LARGE_BUILDINGS).filter((id) => id !== "park");
assert(buildingIds.length === 6, `应有 6 座大地建筑，实际 ${buildingIds.length}`);
assert(ART_BUILDING_IDS.length === 6, `建筑插画数量是 ${ART_BUILDING_IDS.length}`);
for (const id of buildingIds) {
  assert(artworkLooksIllustrated(buildingSvg(id)), `${LARGE_BUILDINGS[id].name} 缺少插画`);
}

const spiritIds = Object.keys(SPIRITS);
assert(spiritIds.length === 7, `应有 7 位神仙，实际 ${spiritIds.length}`);
assert(ART_SPIRIT_IDS.length === 7, `神仙插画数量是 ${ART_SPIRIT_IDS.length}`);
for (const id of spiritIds) {
  assert(artworkLooksIllustrated(spiritSvg(id)), `${SPIRITS[id].name} 缺少插画`);
}

assert(artworkLooksIllustrated(lotteryTicketSvg(2048, true)), "彩票票面应有插画");

const lottery = make(3);
lottery.beganTurn = true;
lottery.players[0].pos = TILES.findIndex((t) => t.kind === "lottery");
lottery.players[0].cash = 4000;
lottery.players[0].deposit = 1000;
lottery.needLanding = true;
settleLanding(lottery);
assert(lottery.pending?.type === "lottery", "踩彩票应打开选票");
assert(Array.isArray(lottery.pending.tickets) && lottery.pending.tickets.length === 6, "应展示 6 张编号彩票");
const cashBefore = lottery.players[0].cash;
const depBefore = lottery.players[0].deposit;
const serial = lottery.pending.tickets[0].serial;
applyDecision(lottery, { act: "buy", serial });
assert(lottery.pending?.type === "lotteryResult", "买票后应开奖");
assert(lottery.players[0].cash === cashBefore - 500, "买彩票应只扣现金");
assert(lottery.players[0].deposit >= depBefore, "中奖奖金应进入存款，未中奖存款不变");
if (lottery.pending.prize) {
  assert(lottery.players[0].deposit === depBefore + lottery.pending.prize, "彩票奖金必须进银行存款");
}

const mini = make(4);
mini.beganTurn = true;
mini.players[0].pos = TILES.findIndex((t) => t.kind === "minigame");
mini.players[0].cash = 3000;
mini.players[0].deposit = 2000;
mini.needLanding = true;
settleLanding(mini);
assert(mini.pending?.type === "minigame", "踩小游戏应打开可玩对局");
assert(mini.pending.game === "coins" || mini.pending.game === "spirits", "小游戏应是接金币或打神仙");
const miniCash = mini.players[0].cash;
const miniDep = mini.players[0].deposit;
applyDecision(mini, { act: "finish", score: 12 });
assert(mini.players[0].cash === miniCash, "小游戏奖金不应进入现金");
assert(mini.players[0].deposit === miniDep + minigameReward(12, priceIndexOf(mini)), "小游戏奖金应进入银行存款");
assert(simulateMinigameScore(9, "coins") >= 3, "电脑应能模拟小游戏得分");

const fx = make(5);
fx.beganTurn = true;
fx.players[0].cards = [{ uid: "b1", id: "bomb" }];
fx.players[0].pos = 2;
const used = useCard(fx, "b1", 3);
assert(used.ok, used.reason);
assert(fx.cardFx?.id === "bomb" && fx.cardFx.tile === 3, "出牌应写入镜头/VFX 目标");
assert(fx.items.some((it) => it.tile === 3 && it.kind === "bomb"), "炸弹应放到目标格");

const missile = make(6);
missile.beganTurn = true;
missile.players[0].cards = [{ uid: "m1", id: "missile" }];
assert(useCard(missile, "m1", 1).ok, "导弹卡应能打出");
assert(missile.cardFx?.id === "missile", "导弹应触发 3D 卡牌特效");
assert(missile.bombFx?.kind === "missile", "导弹应保留爆炸特效");

function validSpawnTile(state, tile) {
  return Number.isInteger(tile)
    && tile > 0
    && tile < MAIN_BOARD_LEN
    && !isExitTile(tile)
    && TILES[tile]
    && TILES[tile].kind !== "start"
    && !(state.items || []).some((it) => it.tile === tile);
}

const dogSpawn = make(21);
dogSpawn.beganTurn = true;
dogSpawn.players[0].pos = 2;
dogSpawn.players[0].from = 1;
dogSpawn.players[0].vehicle = "foot";
dogSpawn.dog = { pos: 3, dir: 1 };
dogSpawn.boardSpirits = [];
rollAndMove(dogSpawn, 1);
assert(!dogSpawn.dog, "踩中恶犬后应立刻从地图消失");
const dogJob = (dogSpawn.spawnQueue || []).find((job) => job.kind === "dog");
assert(dogJob, "恶犬消失后应进入冷却队列");
const dogWait = dogJob.readyDay - dogSpawn.day;
assert(dogWait >= DOG_RESPAWN_DAYS[0] && dogWait <= DOG_RESPAWN_DAYS[1], `恶犬冷却应是 ${DOG_RESPAWN_DAYS[0]}–${DOG_RESPAWN_DAYS[1]} 天，实际 ${dogWait}`);
dogSpawn.day = dogJob.readyDay - 1;
tickSpawnRespawns(dogSpawn);
assert(!dogSpawn.dog, "冷却天数未满时恶犬不应重生");
dogSpawn.day = dogJob.readyDay;
tickSpawnRespawns(dogSpawn);
assert(dogSpawn.dog && validSpawnTile(dogSpawn, dogSpawn.dog.pos), "冷却结束后恶犬应重生到合法空闲主路格");
assert(!(dogSpawn.boardSpirits || []).some((s) => s.tile === dogSpawn.dog.pos), "恶犬重生不应叠在神仙格子上");

const spiritSpawn = make(22);
spiritSpawn.beganTurn = true;
spiritSpawn.players[0].pos = 1;
spiritSpawn.players[0].from = 0;
spiritSpawn.players[0].vehicle = "foot";
spiritSpawn.dog = { pos: 40, dir: 1 };
spiritSpawn.boardSpirits = [{ id: "wealth", tile: 2 }];
rollAndMove(spiritSpawn, 1);
assert(spiritSpawn.players[0].spirit === "wealth", "停在财神格应附身");
assert(!(spiritSpawn.boardSpirits || []).some((s) => s.id === "wealth" && s.tile === 2), "触发后的神仙应立刻离开地图");
const spiritJob = (spiritSpawn.spawnQueue || []).find((job) => job.kind === "spirit" && job.id === "wealth");
assert(spiritJob, "神仙消失后应进入冷却队列");
const spiritWait = spiritJob.readyDay - spiritSpawn.day;
assert(spiritWait >= SPIRIT_RESPAWN_DAYS[0] && spiritWait <= SPIRIT_RESPAWN_DAYS[1], `神仙冷却应是 ${SPIRIT_RESPAWN_DAYS[0]}–${SPIRIT_RESPAWN_DAYS[1]} 天，实际 ${spiritWait}`);
spiritSpawn.day = spiritJob.readyDay - 1;
tickSpawnRespawns(spiritSpawn);
assert(!(spiritSpawn.boardSpirits || []).some((s) => s.id === "wealth"), "冷却天数未满时神仙不应重生");
spiritSpawn.day = spiritJob.readyDay;
tickSpawnRespawns(spiritSpawn);
const reborn = (spiritSpawn.boardSpirits || []).find((s) => s.id === "wealth");
assert(reborn && validSpawnTile(spiritSpawn, reborn.tile), "冷却结束后神仙应重生到合法空闲主路格");
assert(spiritSpawn.boardSpirits.length <= MAX_BOARD_SPIRITS, "场上未附身神仙不应超过上限");
assert(!spiritSpawn.dog || spiritSpawn.dog.pos !== reborn.tile, "神仙重生不应叠在恶犬格子上");

console.log("Phase 2 插画、彩票选票、小游戏存款奖励、卡牌镜头/VFX 和低频重生检查通过");
