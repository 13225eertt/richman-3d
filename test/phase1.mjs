/** Phase 1: grounding, cash/deposit, bombs, new cards, spirits, magic, dog, economy. */
import { CHARACTERS, GROUPS, LANDMARKS, MAGIC_SPELLS, MAIN_BOARD_LEN, SPIRITS, TILES, isExitTile } from "../js/data.js";
import { LOT_FLOOR_Y, buildingAnchor, tilePose } from "../js/util.js";
import {
  applyDecision,
  canPlayCards,
  canSpend,
  createGame,
  creditIncome,
  endTurn,
  isActivePlayer,
  landScale,
  priceIndexOf,
  rollAndMove,
  scaledCost,
  scaledPayout,
  settleLanding,
  spend,
  startTurn,
  tryPay,
  useCard,
} from "../js/engine.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function make(seed = 21) {
  const players = CHARACTERS.slice(0, 3).map((c, i) => ({ ...c, human: i === 0 }));
  return createGame({ seed, maxDays: 30, players });
}

assert(GROUPS.every((g) => g.land >= 1000 && g.land <= 2400), "小地地价应在 1000–2400");
assert(GROUPS.every((g) => g.large >= 3000 && g.large <= 5000), "大地地价应在 3000–5000");
assert(GROUPS[0].up.join() === "500,800,1200,2000", "小地升级曲线不对");
assert(GROUPS[0].largeUp.join() === "1500,2000,2500,3000", "大地升级曲线不对");

const start = make(1);
assert(start.players[0].cash === 50000 && start.players[0].deposit === 50000, "默认资金应 50/50");
assert(start.priceIndex === 1, "开局物价 ×1");
assert(start.dog && TILES[start.dog.pos], "开局应有恶犬");
assert(start.dog.pos > 0 && start.dog.pos < MAIN_BOARD_LEN && !isExitTile(start.dog.pos), "开局恶犬应在主路空闲格");

for (const tile of TILES) {
  if (tile.kind !== "property") continue;
  const pose = tilePose(tile.index);
  const anchor = buildingAnchor(tile.index);
  assert(pose.hasLot, `${tile.name} 应有地块`);
  assert(anchor.x === pose.lotX && anchor.z === pose.lotZ, `${tile.name} 建筑锚点应在地块中心`);
  assert(anchor.y === LOT_FLOOR_Y && pose.lotFloorY === LOT_FLOOR_Y, `${tile.name} 建筑应落在地块地面`);
  const roadDist = Math.hypot(pose.lotX - pose.x, pose.lotZ - pose.z);
  assert(roadDist > 1.2, `${tile.name} 地块不应压在路面上`);
}

const buy = make(2);
buy.beganTurn = true;
buy.players[0].cash = 800;
buy.players[0].deposit = 20000;
buy.players[0].pos = 1;
buy.needLanding = true;
settleLanding(buy);
assert(buy.pending?.type === "buy", "空地应可买");
assert(!canSpend(buy.players[0], buy.pending.price), "现金不够时不能直接买地");
applyDecision(buy, { act: "yes" });
assert(buy.props[1].owner == null, "现金不够时不应自动动用存款买地");

const income = make(3);
income.players[0].cash = 1000;
income.players[0].deposit = 1000;
creditIncome(income.players[0], 600);
assert(income.players[0].deposit === 1600 && income.players[0].cash === 1000, "收入应进入存款");
assert(spend(income, income.players[0], 400), "现金足够时应能花钱");
assert(income.players[0].cash === 600, "花钱应只扣现金");

const debt = make(4);
debt.players[0].cash = 100;
debt.players[0].deposit = 500;
assert(tryPay(debt, debt.players[0], 300, null) === "paid", "强制付款应能从存款补足");
assert(debt.players[0].cash === 0 && debt.players[0].deposit === 300, "强制付款应先扣现金再取存款");

const bomb = make(5);
bomb.beganTurn = true;
bomb.players[0].pos = 2;
bomb.players[0].from = 1;
bomb.players[0].vehicle = "moto";
bomb.dog = { pos: 40, dir: 1 };
bomb.items = [{ tile: 3, kind: "bomb", ownerId: 1 }];
rollAndMove(bomb, 1);
assert(bomb.players[0].detainWhere === "hospital", "炸弹应送进医院");
assert(bomb.players[0].vehicle === "foot", "炸弹应毁掉摩托车");
assert(bomb.players[0].pos === LANDMARKS.hospital.entry, "出院前应停在医院入口");

const mine = make(6);
mine.beganTurn = true;
mine.players[0].pos = 2;
mine.players[0].from = 1;
mine.players[0].vehicle = "car";
mine.dog = { pos: 40, dir: 1 };
mine.items = [{ tile: 3, kind: "mine", ownerId: 1 }];
rollAndMove(mine, 1);
assert(mine.players[0].detainWhere === "hospital", "地雷应送进医院");
assert(mine.players[0].vehicle === "foot", "地雷应毁掉轿车");

const cards = make(7);
cards.beganTurn = true;
cards.players[0].cards = [{ uid: "su", id: "summon" }, { uid: "sw", id: "sleepwalk" }];
cards.boardSpirits = [{ id: "wealth", tile: 9 }];
assert(useCard(cards, "su", null).ok && cards.players[0].spirit === "wealth", "请神卡应召来附近财神");
assert(SPIRITS.wealth.turns === 5 && SPIRITS.confusion.turns === 5, "神仙应持续 5 天");
cards.cardsUsed = 0;
assert(useCard(cards, "sw", 1).ok && cards.players[1].sleepwalk === 3, "梦游卡应持续 3 回合");
cards.players[0].sleepwalk = 2;
assert(!canPlayCards(cards), "梦游时不能出牌");

const confuse = make(8);
confuse.players[0].spirit = null;
confuse.boardSpirits = [{ id: "confusion", tile: 2 }];
confuse.players[0].pos = 1;
confuse.players[0].from = 0;
confuse.beganTurn = true;
confuse.dog = { pos: 40, dir: 1 };
rollAndMove(confuse, 1);
assert(confuse.players[0].spirit === "confusion", "应被糊涂神附身");
assert(confuse.players[0].sleepwalk >= 5, "糊涂神应进入 5 回合梦游");

const magic = make(9);
magic.beganTurn = true;
magic.players[0].pos = TILES.findIndex((t) => t.kind === "magic");
magic.needLanding = true;
settleLanding(magic);
assert(magic.pending?.type === "magic", "魔法屋应打开选咒");
assert(MAGIC_SPELLS.length >= 6, "魔法屋应有正负咒语");
applyDecision(magic, { act: "cast", spell: "gainCards" });
assert(magic.pending?.type === "info", "施咒后应给出结果");

const dog = make(10);
dog.beganTurn = true;
dog.players[0].pos = 2;
dog.players[0].from = 1;
dog.players[0].vehicle = "foot";
dog.dog = { pos: 3, dir: 1 };
rollAndMove(dog, 1);
assert(dog.players[0].detainWhere === "hospital", "步行踩恶犬应住院");

const rideDog = make(11);
rideDog.beganTurn = true;
rideDog.players[0].pos = 2;
rideDog.players[0].from = 1;
rideDog.players[0].vehicle = "car";
rideDog.dog = { pos: 3, dir: 1 };
rollAndMove(rideDog, 1);
assert(rideDog.players[0].detainWhere !== "hospital", "开车应能吓跑恶犬");

const doll = make(12);
doll.beganTurn = true;
doll.players[0].cards = [{ uid: "d", id: "doll" }];
doll.dog = { pos: 8, dir: 1 };
assert(useCard(doll, "d", null).ok, "机器娃娃应能打出");
assert(!doll.dog, "机器娃娃应立刻清掉恶犬");
assert((doll.spawnQueue || []).some((job) => job.kind === "dog"), "恶犬被清掉后应进入冷却重生");

const price = make(13);
assert(landScale(price) === 1, "开局地价倍率应为 1");
price.priceIndex = 2;
assert(Math.abs(landScale(price) - 1.2) < 1e-9, "物价 ×2 时地价应按 1.2 温和上涨");
assert(scaledCost(price, 1000) === 1200, "地价缩放不对");
assert(scaledPayout(price, 1000) === 2000, "奖金应按物价指数翻倍");

const days = make(14);
function finishDay(state) {
  for (let i = 0; i < state.players.length; i++) {
    state.current = i;
    state.beganTurn = true;
    state.hasRolled = true;
    state.pending = null;
    endTurn(state);
  }
}
for (let d = 0; d < 14; d++) finishDay(days);
assert(days.priceIndex === 1, "未满 15 日物价不应上涨");
finishDay(days);
assert(days.day === 16 && days.priceIndex === 2, "第 15 日结束后物价应上涨");

const away = make(15);
away.players[1].away = 2;
away.players[1].awayKind = "vacation";
away.players[2].detainWhere = "hospital";
away.players[2].detained = 2;
assert(!isActivePlayer(away.players[1]) && !isActivePlayer(away.players[2]), "度假和住院玩家不应算在场");
assert(isActivePlayer(away.players[0]), "正常玩家应算在场");

const bonus = make(16);
bonus.beganTurn = true;
bonus.players[0].pos = TILES.findIndex((t) => t.kind === "bonus");
bonus.needLanding = true;
const dep = bonus.players[0].deposit;
settleLanding(bonus);
assert(bonus.players[0].deposit > dep, "加钱格奖金应进银行");

console.log("Phase 1 建筑落地、资金分流、炸弹地雷、新卡、神仙、魔法屋、恶犬和物价检查通过");
void priceIndexOf;
