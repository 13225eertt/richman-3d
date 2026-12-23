/** Static board, cards, and copy. Original names and numbers — not taken from any commercial edition. */

export const SALARY = 2000;
export const START_CASH = 100000;
export const START_CASH_OPTIONS = [50000, 100000, 200000, 300000];
export function normalizeStartingCash(value) {
  const n = Number(value);
  return START_CASH_OPTIONS.includes(n) ? n : START_CASH;
}
export function splitStartingFunds(total) {
  const n = normalizeStartingCash(total);
  const half = Math.floor(n / 2);
  return { cash: half, deposit: n - half };
}
export const START_POINTS = 24;
export const HAND_LIMIT = 8;
export const MAX_CARDS_PER_TURN = 3;
export const BASE_INTEREST = 0.02;
export const LOTTERY_COST = 500;
export const PRICE_INDEX_DAYS = 15;
export const LEVEL_NAMES = ["空地", "小铺", "茶楼", "宝塔", "聚宝阁"];
export const LARGE_LEVEL_NAMES = ["空地", "一级", "二级", "三级", "四级", "五级"];
export const SMALL_MAX_LEVEL = 4;
export const LARGE_MAX_LEVEL = 5;
export const MATCH_DAY_OPTIONS = [30, 60, 90, 0];

export const CHARACTERS = [
  { id: "shu", name: "阿宁", emoji: "🧒", color: "#e53935", persona: "aggressive", blurb: "红金锦衣少年", art: "aning", talent: "买地 9 折", talentDesc: "购买无主土地时享受 9 折。" },
  { id: "fu", name: "青砚", emoji: "📘", color: "#1e88e5", persona: "careful", blurb: "蓝白书生少女", art: "qingyan", talent: "开局多 1 张卡 · 商店 85 折", talentDesc: "开局多带 1 张随机卡牌，商店买卡享 85 折。" },
  { id: "qian", name: "金宝", emoji: "🐯", color: "#f5a623", persona: "gambler", blurb: "金红小财主", art: "jinbao", talent: "小地过路费 +10%", talentDesc: "名下小地过路费提高 10%。" },
  { id: "lin", name: "翠竹", emoji: "🌿", color: "#26a65b", persona: "balanced", blurb: "翠绿侠女", art: "cuizhu", talent: "住院坐牢少 1 天", talentDesc: "住院或坐牢天数减少 1 天，最少 1 天。" },
  { id: "chao", name: "潮酷少年", emoji: "🧑", color: "#ff7a18", persona: "balanced", blurb: "真人主角", preset: true, talent: "无特殊天赋", talentDesc: "自定义主角，没有额外天赋。" },
];

export function talentOf(player) {
  return player?.look || player?.id || "";
}

export const VEHICLES = {
  foot: { id: "foot", name: "步行", emoji: "🚶", dice: 1, cost: 0, desc: "只能掷 1 颗骰子" },
  moto: { id: "moto", name: "摩托车", emoji: "🏍️", dice: 2, cost: 22, desc: "可掷 1 或 2 颗骰子" },
  car: { id: "car", name: "轿车", emoji: "🚗", dice: 3, cost: 42, desc: "可掷 1、2 或 3 颗骰子" },
};

export function vehicleOf(id) {
  return VEHICLES[id] || VEHICLES.foot;
}

export function maxDiceOf(vehicle) {
  return vehicleOf(vehicle).dice;
}

export const GROUPS = [
  { name: "荷花水坊", color: "#d64545", land: 1000, toll: 180, up: [500, 800, 1200, 2000], large: 3000, largeUp: [1500, 2000, 2500, 3000] },
  { name: "青石集市", color: "#2b7bb9", land: 1400, toll: 240, up: [550, 880, 1320, 2200], large: 3600, largeUp: [1600, 2100, 2600, 3100] },
  { name: "朱雀长街", color: "#d4a20a", land: 1800, toll: 320, up: [600, 960, 1440, 2400], large: 4200, largeUp: [1700, 2200, 2700, 3200] },
  { name: "聚宝内岛", color: "#2e9a62", land: 2400, toll: 400, up: [650, 1040, 1560, 2600], large: 5000, largeUp: [1800, 2300, 2800, 3300] },
];

export const LARGE_BUILDINGS = {
  mall: { id: "mall", name: "商业中心", emoji: "🏬", desc: "对手踩中要转动倍数轮盘，按等级支付高额租金。", rent: [600, 900, 1300, 1800, 2400] },
  lab: { id: "lab", name: "研究所", emoji: "🔬", desc: "选择已解锁卡片进行研究，完成后自动送到手上。多座研究所只生效最高级。", interval: [6, 6, 6, 14, 15] },
  oil: { id: "oil", name: "石油公司", emoji: "🛢️", desc: "对手付钱时加收能源附加费；地主踩中可领取油田分红。", surcharge: [0.08, 0.12, 0.16, 0.2, 0.25], payout: [800, 1200, 1700, 2300, 3000] },
  hotel: { id: "hotel", name: "大饭店", emoji: "🏨", desc: "对手踩中要付住宿费，并留下休息跳过回合。", fee: [300, 450, 650, 900, 1200], skip: [1, 1, 2, 2, 3] },
  temple: { id: "temple", name: "土地庙", emoji: "🛕", desc: "提升地主名下全部小地过路费，等级越高加得越多。路过可驱散恶神。", boost: [0.12, 0.2, 0.28, 0.36, 0.45] },
  securities: { id: "securities", name: "证券中心", emoji: "💹", desc: "每回合从对手银行存款中抽取一部分，转入地主存款。", skim: [0.03, 0.045, 0.06, 0.08, 0.1] },
  park: { id: "park", name: "土地庙", emoji: "🛕", desc: "旧档兼容：效果与土地庙相同。", boost: [0.12, 0.2, 0.28, 0.36, 0.45] },
};

export const RESEARCH_UNLOCKS = {
  1: ["worker"],
  2: ["worker", "repay"],
  3: ["worker", "repay", "remote"],
  4: ["worker", "repay", "remote", "teleport"],
  5: ["worker", "repay", "remote", "teleport", "nuke"],
};

export function researchCardsFor(level) {
  return RESEARCH_UNLOCKS[Math.max(1, Math.min(5, level || 1))] || RESEARCH_UNLOCKS[1];
}

export function researchTurnsFor(level) {
  return LARGE_BUILDINGS.lab.interval[Math.max(0, Math.min(4, (level || 1) - 1))] || 6;
}

const KIND_EMOJI = {
  start: "🚩",
  bank: "🏦",
  shop: "🏪",
  fate: "🎴",
  news: "📰",
  chance: "🎲",
  hospital: "🏥",
  jail: "⛓️",
  exit: "🚪",
  park: "🌳",
  lottery: "🎟️",
  tax: "🏛️",
  stock: "📈",
  property: "🏘️",
  bonus: "💰",
  penalty: "💸",
  cardtile: "🃏",
  points: "🎫",
  magic: "✨",
  minigame: "🎮",
};

/** 96 main-loop tiles plus hospital/prison exit branches. Hospital and prison sit off the road. */
export const MAIN_BOARD_LEN = 96;
const RAW = [
  ["start", "起点", 0],
  ["prop", "柳岸巷", 0],
  ["prop", "石桥头", 0],
  ["prop", "浣纱埠", 0],
  ["prop", "荷香里", 0],
  ["bonus", "加钱", 0],
  ["prop", "听雨巷", 0],
  ["prop", "青石巷", 0],
  ["chance", "机会", 0],
  ["shop", "商店", 0],
  ["prop", "布庄街", 0],
  ["prop", "灯市口", 0],
  ["prop", "米行街", 0],
  ["fate", "命运", 0],
  ["news", "新闻", 0],
  ["prop", "浣花巷", 0],
  ["chance", "机会", 1],
  ["prop", "朱雀坊", 1],
  ["prop", "状元巷", 1],
  ["large", "荷香坊", 1],
  ["large", "荷香坊", 1],
  ["prop", "绣楼街", 1],
  ["prop", "鼓楼巷", 1],
  ["magic", "魔法屋", 1],
  ["bonus", "加钱", 1],
  ["prop", "南市巷", 1],
  ["prop", "绣坊街", 1],
  ["shop", "商店", 1],
  ["prop", "鼓楼前", 1],
  ["prop", "望湖楼", 1],
  ["penalty", "扣钱", 1],
  ["bonus", "加钱", 1],
  ["news", "新闻", 2],
  ["prop", "归帆埠", 2],
  ["prop", "东桥头", 2],
  ["prop", "金鳞街", 2],
  ["prop", "花市巷", 2],
  ["prop", "花市口", 2],
  ["prop", "珠市街", 2],
  ["prop", "莲汀巷", 2],
  ["points", "点券", 2],
  ["prop", "金鳞里", 2],
  ["prop", "宝珠巷", 2],
  ["minigame", "小游戏", 2],
  ["prop", "玉带巷", 2],
  ["prop", "玉带桥", 2],
  ["lottery", "彩票", 2],
  ["fate", "命运", 2],
  ["bank", "钱庄", 3],
  ["prop", "回澜亭", 3],
  ["prop", "北岛台", 3],
  ["prop", "藏珍坞", 3],
  ["large", "集市口", 3],
  ["large", "集市口", 3],
  ["penalty", "扣钱", 3],
  ["shop", "商店", 3],
  ["news", "新闻", 3],
  ["prop", "珠市口", 3],
  ["prop", "回澜里", 3],
  ["chance", "机会", 3],
  ["large", "朱雀台", 3],
  ["large", "朱雀台", 3],
  ["cardtile", "拾卡", 3],
  ["prop", "望月街", 3],
  ["lottery", "元宝", 3],
  ["prop", "南岛口", 3],
  ["prop", "莲池巷", 3],
  ["prop", "荷风里", 3],
  ["fate", "命运", 3],
  ["prop", "西岛巷", 3],
  ["prop", "北岛口", 3],
  ["bonus", "加钱", 3],
  ["news", "新闻", 3],
  ["shop", "商店", 3],
  ["large", "东岸坊", 3],
  ["large", "东岸坊", 3],
  ["magic", "魔法屋", 3],
  ["penalty", "扣钱", 3],
  ["prop", "宝珠里", 3],
  ["prop", "玉泉街", 3],
  ["chance", "机会", 3],
  ["prop", "回春里", 3],
  ["prop", "听泉巷", 3],
  ["shop", "商店", 3],
  ["chance", "机会", 3],
  ["prop", "东岸巷", 3],
  ["stock", "证券", 3],
  ["tax", "税务局", 3],
  ["cardtile", "拾卡", 3],
  ["prop", "金波里", 3],
  ["prop", "银滩街", 3],
  ["magic", "魔法屋", 3],
  ["points", "点券", 3],
  ["lottery", "彩票", 3],
  ["prop", "临水街", 3],
  ["minigame", "小游戏", 3],
  ["exit", "医院出口", 0],
  ["exit", "医院甬道", 0],
  ["exit", "医院路口", 0],
  ["exit", "监狱出口", 2],
  ["exit", "监狱甬道", 2],
  ["exit", "监狱路口", 2],
];

export const LARGE_LOT_PAIRS = [
  [19, 20],
  [52, 53],
  [60, 61],
  [74, 75],
];

export const TILES = RAW.map((row, index) => {
  const rawKind = row[0];
  const kind = rawKind === "prop" || rawKind === "large" ? "property" : rawKind;
  const tile = {
    index,
    kind,
    name: row[1],
    emoji: KIND_EMOJI[kind],
    district: row[2],
    group: row[2],
    large: rawKind === "large",
    lotId: index,
    lotPair: null,
    fork: false,
  };
  if (kind === "property") tile.city = GROUPS[row[2]].name;
  if (kind === "lottery" && row[1] === "元宝") tile.emoji = "💰";
  if (kind === "bank") tile.name = "钱庄";
  return tile;
});

for (const [a, b] of LARGE_LOT_PAIRS) {
  const id = Math.min(a, b);
  for (const index of [a, b]) {
    TILES[index].large = true;
    TILES[index].lotId = id;
    TILES[index].lotPair = [a, b];
    TILES[index].name = TILES[id].name;
    TILES[index].kind = "property";
  }
}

export const BOARD_LEN = TILES.length;

export function lotIndexOf(index) {
  return TILES[index]?.lotId ?? index;
}

export function isLotAnchor(index) {
  const tile = TILES[index];
  return !!tile && tile.kind === "property" && (!tile.large || tile.index === tile.lotId);
}

export function largeLotGroups() {
  return LARGE_LOT_PAIRS.map(([a, b]) => ({ id: Math.min(a, b), tiles: [a, b] }));
}

export const HOSPITAL_EXIT = [96, 97, 98];
export const JAIL_EXIT = [99, 100, 101];
export const EXIT_PATHS = {
  hospital: HOSPITAL_EXIT,
  jail: JAIL_EXIT,
};

export const LANDMARKS = {
  hospital: { id: "hospital", name: "医院", x: -22.4, z: 22.4, entry: 8, exit: HOSPITAL_EXIT, join: 8 },
  jail: { id: "jail", name: "监狱", x: 22.4, z: -22.4, entry: 40, exit: JAIL_EXIT, join: 40 },
};

export function isExitTile(index) {
  return HOSPITAL_EXIT.includes(index) || JAIL_EXIT.includes(index);
}

export function exitForward(index) {
  const hospitalAt = HOSPITAL_EXIT.indexOf(index);
  if (hospitalAt >= 0) return HOSPITAL_EXIT[hospitalAt + 1] ?? LANDMARKS.hospital.join;
  const jailAt = JAIL_EXIT.indexOf(index);
  if (jailAt >= 0) return JAIL_EXIT[jailAt + 1] ?? LANDMARKS.jail.join;
  return null;
}

export function exitBack(index) {
  const hospitalAt = HOSPITAL_EXIT.indexOf(index);
  if (hospitalAt > 0) return HOSPITAL_EXIT[hospitalAt - 1];
  if (hospitalAt === 0) return index;
  const jailAt = JAIL_EXIT.indexOf(index);
  if (jailAt > 0) return JAIL_EXIT[jailAt - 1];
  if (jailAt === 0) return index;
  return null;
}

export function exitStartOf(whereKey) {
  return LANDMARKS[whereKey]?.exit?.[0] ?? null;
}

/** Outer loop 0-63, inner loop 64-95, four stone-bridge forks. */
export const LINKS = TILES.map(() => []);
function link(a, b) {
  if (!LINKS[a].includes(b)) LINKS[a].push(b);
  if (!LINKS[b].includes(a)) LINKS[b].push(a);
}
for (let i = 0; i < 64; i++) link(i, (i + 1) % 64);
for (let i = 0; i < 32; i++) link(64 + i, 64 + ((i + 1) % 32));
link(0, 64);
link(16, 72);
link(32, 80);
link(48, 88);
link(96, 97);
link(97, 98);
link(98, 8);
link(99, 100);
link(100, 101);
link(101, 40);
for (const tile of TILES) {
  const mainNeighbors = LINKS[tile.index].filter((n) => n < MAIN_BOARD_LEN);
  tile.fork = mainNeighbors.length > 2;
}

export function neighborsOf(index) {
  return LINKS[index] || [];
}

export function tileLabel(tile) {
  if (!tile) return "";
  if (tile.city) return `${tile.city}·${tile.name}`;
  return tile.name;
}

export function findTile(kind) {
  return TILES.findIndex((t) => t.kind === kind);
}

export function isLargeLot(index) {
  return !!TILES[index]?.large;
}

export function landCost(tile) {
  const g = GROUPS[tile.group];
  return tile.large ? g.large : g.land;
}

export function upgradeCost(tile, level) {
  const g = GROUPS[tile.group];
  if (tile.large) return g.largeUp[Math.max(0, level - 1)] ?? g.largeUp[g.largeUp.length - 1];
  return g.up[level];
}

export function maxLevelOf(tile) {
  return tile?.large ? LARGE_MAX_LEVEL : SMALL_MAX_LEVEL;
}

export function levelName(tile, level, building) {
  if (tile?.large) {
    const spec = LARGE_BUILDINGS[building];
    if (!spec) return "大地";
    return `${spec.name}·${LARGE_LEVEL_NAMES[level] || ""}`;
  }
  return LEVEL_NAMES[level] || "空地";
}

export const CARDS = {
  remote: { name: "遥控骰子", emoji: "🎯", cost: 18, desc: "指定本次前进的点数", target: "number" },
  block: { name: "路障", emoji: "🚧", cost: 8, desc: "放在身边 5 步内的格子上，走到的人会停下", target: "tile" },
  mine: { name: "地雷", emoji: "💣", cost: 10, desc: "放在身边 5 步内，踩中者被送进医院并毁掉载具", target: "tile" },
  bomb: { name: "炸弹", emoji: "💥", cost: 14, desc: "放在身边 5 步内，踩中者被送进医院并毁掉载具", target: "tile" },
  equal: { name: "均富卡", emoji: "⚖️", cost: 16, desc: "与一名玩家平均现金", target: "player" },
  free: { name: "免费卡", emoji: "🎫", cost: 12, desc: "抵消下一次过路费", target: "none" },
  audit: { name: "查税卡", emoji: "🔍", cost: 12, desc: "抽查一名玩家 15% 的现金", target: "player" },
  buy: { name: "购地卡", emoji: "📜", cost: 20, desc: "购买无主土地，或收购别人的空地", target: "lot" },
  wreck: { name: "拆屋卡", emoji: "🔨", cost: 14, desc: "把一处房产降一级", target: "building" },
  turtle: { name: "乌龟卡", emoji: "🐢", cost: 10, desc: "目标下一次只能掷一颗骰子", target: "anyplayer" },
  reverse: { name: "转向卡", emoji: "🔄", cost: 10, desc: "让一名玩家掉转方向", target: "anyplayer" },
  monster: { name: "怪兽卡", emoji: "👾", cost: 22, desc: "召唤怪兽，沿途拆毁建筑", target: "none" },
  banish: { name: "送神卡", emoji: "🧿", cost: 16, desc: "立刻送走穷神、衰神或糊涂神", target: "spirit" },
  moto: { name: "机车卡", emoji: "🏍️", cost: 22, desc: "打出后召唤摩托车，可选 1 或 2 颗骰子", target: "none" },
  car: { name: "汽车卡", emoji: "🚗", cost: 42, desc: "打出后召唤轿车，可选 1、2 或 3 颗骰子", target: "none" },
  missile: { name: "导弹卡", emoji: "🚀", cost: 20, desc: "瞄准任意一名对手，送进医院并损失少量现金", target: "player" },
  stay: { name: "停留卡", emoji: "📌", cost: 8, desc: "立刻再触发一次当前格子", target: "none" },
  worker: { name: "机器工人卡", emoji: "👷", cost: 16, desc: "把自己的一处房产直接升一级", target: "ownlot" },
  sleep: { name: "冬眠卡", emoji: "💤", cost: 12, desc: "让一名玩家下一回合无法行动", target: "anyplayer" },
  doll: { name: "机器娃娃", emoji: "🧸", cost: 14, desc: "向前走 10 步，清除沿途路障、地雷、炸弹和恶犬", target: "none" },
  summon: { name: "请神卡", emoji: "🙏", cost: 18, desc: "召来最近的好神仙附身；附近没有就请来一位好神仙", target: "none" },
  sleepwalk: { name: "梦游卡", emoji: "🌙", cost: 14, desc: "让一名玩家梦游 3 回合，只能乱走，不能出牌或买地", target: "anyplayer" },
  repay: { name: "还贷卡", emoji: "🏧", cost: 18, desc: "研究所专属。让有存款的对手损失一大笔银行存款", target: "player", research: true },
  teleport: { name: "传送卡", emoji: "🌀", cost: 24, desc: "研究所专属。把一名玩家传送到指定格子", target: "teleport", research: true },
  nuke: { name: "核弹卡", emoji: "☢️", cost: 36, desc: "研究所专属。轰炸一格，摧毁建筑并把周围 2 步内的人送进医院", target: "tile", research: true },
};

export const RESEARCH_ONLY_CARDS = ["repay", "teleport", "nuke"];
export const PUBLIC_CARD_IDS = [
  "remote", "block", "mine", "bomb", "equal", "free", "audit", "buy", "wreck",
  "turtle", "reverse", "monster", "banish", "missile", "stay", "worker", "sleep", "doll",
  "summon", "sleepwalk",
];

/** Shop rarity. Research-only cards stay out of the shop unless noted. */
export const CARD_RARITY = {
  block: "common",
  turtle: "common",
  reverse: "common",
  remote: "common",
  free: "common",
  doll: "common",
  mine: "common",
  bomb: "common",
  stay: "common",
  equal: "uncommon",
  audit: "uncommon",
  buy: "uncommon",
  wreck: "uncommon",
  summon: "uncommon",
  banish: "uncommon",
  sleep: "uncommon",
  sleepwalk: "uncommon",
  monster: "uncommon",
  missile: "rare",
  teleport: "rare",
  car: "rare",
  moto: "rare",
  worker: "exclusive",
  nuke: "exclusive",
  repay: "exclusive",
};

export const SHOP_RARITY_WEIGHT = {
  common: 11,
  uncommon: 6,
  rare: 2,
  exclusive: 0,
};

export const RARITY_LABEL = {
  common: "普通",
  uncommon: "稀有",
  rare: "珍稀",
  exclusive: "研究所",
};

export function cardRarity(id) {
  return CARD_RARITY[id] || "uncommon";
}

export function shopWeightOf(id) {
  return SHOP_RARITY_WEIGHT[cardRarity(id)] || 0;
}

export const BOARD_PLACE_CARDS = [
  "block", "mine", "bomb", "missile", "nuke", "monster", "wreck", "doll",
  "worker", "teleport", "buy",
];

export const SPIRITS = {
  angel: { id: "angel", name: "小天使", emoji: "👼", good: true, turns: 5, line: "小天使庇佑，平安顺遂！", desc: "走过自己未抵押且未满级的房产时免费升一级，持续 5 回合。" },
  wealth: { id: "wealth", name: "财神", emoji: "💰", good: true, turns: 5, line: "财神附体，财源滚滚来！", desc: "自己免付过路费，名下小地过路费提高 50%，持续 5 回合。" },
  fortune: { id: "fortune", name: "福神", emoji: "🧧", good: true, turns: 5, line: "福神降临，好运挡不住！", desc: "买地和升级半价，每回合开始获得一张道具卡，持续 5 回合。" },
  earth: { id: "earth", name: "土地公", emoji: "🗿", good: true, turns: 5, line: "土地公护佑，地盘稳如山！", desc: "踩到别人未抵押且不超过 1 级的小地时收归己有，持续 5 回合。" },
  poverty: { id: "poverty", name: "穷神", emoji: "👻", good: false, turns: 5, line: "糟糕，穷神缠身，荷包要空啦！", desc: "过路费翻倍，每回合开始若现金不少于 200 则被收走 200 元，持续 5 回合。" },
  badluck: { id: "badluck", name: "衰神", emoji: "💀", good: false, turns: 5, line: "不好，衰神附体，诸事不顺！", desc: "名下小地过路费降为 90%，每回合开始有 40% 概率丢失最多 300 元，持续 5 回合。" },
  confusion: { id: "confusion", name: "糊涂神", emoji: "😵", good: false, turns: 5, line: "迷迷糊糊，糊涂神上身啦！", desc: "附身期间进入梦游，持续 5 回合：自动乱走，不能出牌或买地。" },
};

export const GOOD_SPIRITS = ["angel", "wealth", "fortune", "earth"];
export const BAD_SPIRITS = ["poverty", "badluck", "confusion"];

export const STOCKS = [
  { id: "estate", name: "锦城地产", emoji: "🏠" },
  { id: "tech", name: "云帆科技", emoji: "☁️" },
  { id: "energy", name: "南海能源", emoji: "🔥" },
];

export const MAGIC_SPELLS = [
  { id: "jail", tone: "bad", name: "入狱 3 天", text: "把抽中的人关进监狱 3 天。" },
  { id: "bankAll", tone: "bad", name: "现金全存银行", text: "把抽中的人身上现金全部存进银行。" },
  { id: "halfHand", tone: "bad", name: "手牌减半", text: "抽中的人手牌减半。" },
  { id: "gainCards", tone: "good", name: "获得 3 张卡", text: "抽中的人获得 3 张道具卡。" },
  { id: "goodSpirit", tone: "good", name: "好神仙附身", text: "一位好神仙附到抽中的人身上。" },
  { id: "badSpirit", tone: "bad", name: "坏神仙附身", text: "一位坏神仙缠上抽中的人。" },
];

export const FATES = [
  { id: "red", title: "路上的红包", text: "捡到一个没人认领的红包，奖金存入银行。", effect: "cash", amount: 1500 },
  { id: "feast", title: "朋友聚餐", text: "今晚你做东，现金 -800。", effect: "cash", amount: -800 },
  { id: "taxi", title: "顺风车", text: "有人捎了你一程，沿当前方向前进 3 格。", effect: "steps", amount: 3 },
  { id: "back", title: "走错路口", text: "导航带反了，后退 2 格。", effect: "steps", amount: -2 },
  { id: "coupon", title: "会员积分", text: "超市积分到账，点券 +12。", effect: "points", amount: 12 },
  { id: "gift", title: "神秘礼盒", text: "打开礼盒，得到一张道具卡。手牌满了就换成点券。", effect: "card" },
  { id: "bonus", title: "年终奖", text: "公司发了年终奖，奖金存入银行。", effect: "cash", amount: 2000 },
  { id: "interest", title: "理财到账", text: "存款额外结息；没有存款则获得一笔奖金。", effect: "deposit" },
  { id: "reno", title: "免费装修", text: "施工队看走眼，免费帮你把一处房产升一级。", effect: "upgrade" },
  { id: "ill", title: "突然不适", text: "去医院休息，下回合无法行动。", effect: "hospital" },
  { id: "jail", title: "官差问路", text: "被请去监狱说明情况，下回合无法行动。", effect: "jail" },
  { id: "lost", title: "钱包落在车上", text: "现金 -1,200。", effect: "cash", amount: -1200 },
  { id: "fame", title: "上了本地头条", text: "点券 +8，奖金存入银行。", effect: "mix" },
  { id: "moto", title: "机车卡", text: "得到一张机车卡。打出后才能召唤摩托车。手牌满了就换成点券。", effect: "vehicle", vehicle: "moto" },
  { id: "car", title: "汽车卡", text: "得到一张汽车卡。打出后才能召唤轿车。手牌满了就换成点券。", effect: "vehicle", vehicle: "car" },
  { id: "alien", title: "外星绑架", text: "被外星人带走 2 到 3 天，期间不受针对在场玩家的事件影响。", effect: "away", away: "alien", turns: 3 },
  { id: "vacation", title: "免费度假", text: "被送去度假 2 天，期间不受针对在场玩家的事件影响。", effect: "away", away: "vacation", turns: 2 },
  { id: "fine", title: "违章罚单", text: "交一笔罚款。", effect: "cash", amount: -1000 },
  { id: "forceCard", title: "强制购卡", text: "被迫花现金买一张道具卡。", effect: "forceCard" },
];

export const NEWS = [
  { id: "bull", title: "股市大涨", text: "三大指数一起上扬，持股的人笑醒了。", effect: "stockUp" },
  { id: "bear", title: "股市大跌", text: "盘面跳水，股价明显回落。", effect: "stockDown" },
  { id: "build", title: "全城盖房", text: "市政补贴装修，所有未抵押的房产免费升一级。", effect: "build" },
  { id: "bonus", title: "财政发奖金", text: "每位在场玩家获得一笔奖金，存入银行。", effect: "bonus" },
  { id: "tax", title: "紧急加税", text: "税务局突击检查，每人缴纳现金的 10%。", effect: "tax" },
  { id: "boom", title: "旅游旺季", text: "游客涌入，未来 3 日过路费翻倍。", effect: "boom" },
  { id: "slump", title: "市面清淡", text: "未来 3 日过路费减半。", effect: "slump" },
  { id: "rate", title: "银行加息", text: "本日存款利息上调，日终按更高比例结算，仍有上限。", effect: "rate" },
  { id: "demo", title: "拆迁通知", text: "两处最高建筑各降一级。", effect: "demolish" },
  { id: "rain", title: "点券大派送", text: "每位在场玩家点券 +10。", effect: "points" },
  { id: "moto", title: "机车巡游", text: "城里办机车节，还在步行的人得到一张机车卡。", effect: "moto" },
  { id: "car", title: "豪车抽奖", text: "总资产领先的人得到一张汽车卡。", effect: "car" },
  { id: "hongbao", title: "全员发红包", text: "城里过节，每位在场玩家获得红包，存入银行。", effect: "hongbao" },
  { id: "priceUp", title: "物价上涨", text: "百物价钱上扬，未来 3 日过路费提高五成。", effect: "priceUp" },
  { id: "auditDay", title: "查税日", text: "税务局突击查账，每人按现金和存款缴纳一笔税款。", effect: "auditDay" },
  { id: "rateUp", title: "银行加息", text: "本日存款利息上调，日终按更高比例结算。", effect: "rate" },
  { id: "lotTax", title: "房产税开征", text: "名下土地最多的人缴纳一笔房产税。", effect: "lotTax" },
  { id: "topDividend", title: "存款分红", text: "银行存款最多的人获得一笔分红。", effect: "topDividend" },
  { id: "relief", title: "济弱扶贫", text: "现金最少的人获得一笔救济金，存入银行。", effect: "relief" },
  { id: "saveAll", title: "全员强制储蓄", text: "所有在场玩家把现金全部存进银行。", effect: "saveAll" },
  { id: "cardSwap", title: "手牌交换", text: "所有在场玩家交出一张手牌，或随机丢掉一张。", effect: "cardSwap" },
];

export const EMOTES = ["别炸我！", "承让了", "救命啊", "稳了！", "加把劲", "哈哈！"];

export function bailOf(where) {
  return where === "jail" ? 1000 : 800;
}

export const RESEARCH_CARDS = ["worker", "repay", "remote", "teleport", "nuke"];
