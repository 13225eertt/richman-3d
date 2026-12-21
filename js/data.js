/** Static board, cards, and copy. Original names and numbers — not taken from any commercial edition. */

export const SALARY = 1600;
export const START_CASH = 18000;
export const START_POINTS = 24;
export const HAND_LIMIT = 8;
export const MAX_CARDS_PER_TURN = 3;
export const BASE_INTEREST = 0.02;
export const LOTTERY_COST = 500;
export const LEVEL_NAMES = ["空地", "平房", "楼房", "大厦"];

export const CHARACTERS = [
  { id: "shu", name: "小舒", emoji: "🦊", color: "#ff3355", persona: "aggressive", blurb: "红衣活力少女" },
  { id: "fu", name: "阿福", emoji: "🐼", color: "#1f6bff", persona: "careful", blurb: "金丝眼镜大亨" },
  { id: "qian", name: "钱多多", emoji: "🐯", color: "#12c46a", persona: "gambler", blurb: "街头帽衫少年" },
  { id: "lin", name: "林晓", emoji: "🐰", color: "#c44dff", persona: "balanced", blurb: "旗袍马甲千金" },
  { id: "chao", name: "潮酷少年", emoji: "🧑", color: "#ff7a18", persona: "balanced", blurb: "真人主角", preset: true },
];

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
  { name: "京城", color: "#d64545", land: 1200, toll: 200, up: [600, 1000, 1700] },
  { name: "津辽", color: "#e8883a", land: 1600, toll: 280, up: [800, 1300, 2100] },
  { name: "胶东", color: "#d4a20a", land: 2100, toll: 380, up: [1000, 1700, 2700] },
  { name: "齐鲁", color: "#c46a32", land: 2600, toll: 480, up: [1300, 2100, 3300] },
  { name: "江南", color: "#2e9a62", land: 3300, toll: 640, up: [1600, 2600, 4000] },
  { name: "沪上", color: "#2b7bb9", land: 4300, toll: 860, up: [2100, 3400, 5200] },
  { name: "闽浙", color: "#3d5fbf", land: 5100, toll: 1080, up: [2500, 4000, 6000] },
  { name: "岭南", color: "#8a4fb3", land: 6200, toll: 1360, up: [3100, 4800, 7400] },
  { name: "西南", color: "#c43b6e", land: 7400, toll: 1680, up: [3700, 5600, 8600] },
];

const KIND_EMOJI = {
  start: "🚩",
  bank: "🏦",
  shop: "🏪",
  fate: "🎴",
  news: "📰",
  hospital: "🏥",
  jail: "⛓️",
  park: "🌳",
  lottery: "🎟️",
  tax: "🏛️",
  stock: "📈",
  property: "🏘️",
};

/** 48 tiles on a winding canal loop, not a square. */
const RAW = [
  ["start", "起点"],
  ["prop", "长安街", "北京", 0],
  ["prop", "王府井", "北京", 0],
  ["fate", "命运"],
  ["prop", "和平路", "天津", 1],
  ["shop", "道具店"],
  ["prop", "滨江道", "天津", 1],
  ["lottery", "彩票"],
  ["prop", "中街", "沈阳", 1],
  ["news", "新闻"],
  ["bank", "银行"],
  ["prop", "人民路", "大连", 2],
  ["jail", "监狱"],
  ["prop", "星海街", "大连", 2],
  ["fate", "命运"],
  ["prop", "中山路", "青岛", 2],
  ["shop", "道具店"],
  ["prop", "泉城路", "济南", 3],
  ["park", "公园", "🌳"],
  ["prop", "经四路", "济南", 3],
  ["news", "新闻"],
  ["prop", "中山路", "南京", 3],
  ["lottery", "彩票"],
  ["prop", "观前街", "苏州", 4],
  ["hospital", "医院"],
  ["prop", "石路", "苏州", 4],
  ["fate", "命运"],
  ["prop", "西湖大道", "杭州", 4],
  ["stock", "证券"],
  ["prop", "南京路", "上海", 5],
  ["news", "新闻"],
  ["prop", "淮海路", "上海", 5],
  ["shop", "道具店"],
  ["prop", "外滩", "上海", 5],
  ["bank", "银行"],
  ["prop", "天一街", "宁波", 6],
  ["tax", "税务局"],
  ["prop", "鼓楼", "宁波", 6],
  ["fate", "命运"],
  ["prop", "中山路", "厦门", 6],
  ["news", "新闻"],
  ["prop", "北京路", "广州", 7],
  ["park", "空地", "🌿"],
  ["prop", "珠江路", "广州", 7],
  ["stock", "证券"],
  ["prop", "深南大道", "深圳", 7],
  ["prop", "春熙路", "成都", 8],
  ["prop", "解放碑", "重庆", 8],
];

export const TILES = RAW.map((row, index) => {
  const kind = row[0] === "prop" ? "property" : row[0];
  const tile = {
    index,
    kind,
    name: row[1],
    emoji: KIND_EMOJI[kind],
  };
  if (kind === "property") {
    tile.city = row[2];
    tile.group = row[3];
  }
  if (kind === "park" && row[2]) tile.emoji = row[2];
  return tile;
});

export const BOARD_LEN = TILES.length;

export function tileLabel(tile) {
  if (!tile) return "";
  if (tile.city) return `${tile.city}·${tile.name}`;
  return tile.name;
}

export function findTile(kind) {
  return TILES.findIndex((t) => t.kind === kind);
}

export const CARDS = {
  remote: { name: "遥控骰子", emoji: "🎯", cost: 18, desc: "指定本次前进的点数", target: "number" },
  block: { name: "路障", emoji: "🚧", cost: 8, desc: "放在一格上，走到的人会停下", target: "tile" },
  mine: { name: "地雷", emoji: "💣", cost: 10, desc: "踩中者损失一笔现金", target: "tile" },
  bomb: { name: "炸弹", emoji: "💥", cost: 14, desc: "踩中者受伤，被送进医院", target: "tile" },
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
};

export const SPIRITS = {
  angel: { id: "angel", name: "小天使", emoji: "👼", good: true, turns: 4 },
  wealth: { id: "wealth", name: "财神", emoji: "💰", good: true, turns: 4 },
  fortune: { id: "fortune", name: "福神", emoji: "🧧", good: true, turns: 4 },
  earth: { id: "earth", name: "土地公", emoji: "🗿", good: true, turns: 3 },
  poverty: { id: "poverty", name: "穷神", emoji: "👻", good: false, turns: 4 },
  badluck: { id: "badluck", name: "衰神", emoji: "💀", good: false, turns: 4 },
  confusion: { id: "confusion", name: "糊涂神", emoji: "😵", good: false, turns: 3 },
};

export const BAD_SPIRITS = ["poverty", "badluck", "confusion"];

export const STOCKS = [
  { id: "estate", name: "锦城地产", emoji: "🏠" },
  { id: "tech", name: "云帆科技", emoji: "☁️" },
  { id: "energy", name: "南海能源", emoji: "🔥" },
];

export const FATES = [
  { id: "red", title: "路上的红包", text: "捡到一个没人认领的红包，现金 +1,500。", effect: "cash", amount: 1500 },
  { id: "feast", title: "朋友聚餐", text: "今晚你做东，现金 -800。", effect: "cash", amount: -800 },
  { id: "taxi", title: "顺风车", text: "有人捎了你一程，沿当前方向前进 3 格。", effect: "steps", amount: 3 },
  { id: "back", title: "走错路口", text: "导航带反了，后退 2 格。", effect: "steps", amount: -2 },
  { id: "coupon", title: "会员积分", text: "超市积分到账，点券 +12。", effect: "points", amount: 12 },
  { id: "gift", title: "神秘礼盒", text: "打开礼盒，得到一张道具卡。手牌满了就换成点券。", effect: "card" },
  { id: "bonus", title: "年终奖", text: "公司发了年终奖，现金 +2,000。", effect: "cash", amount: 2000 },
  { id: "interest", title: "理财到账", text: "存款额外结息；没有存款则获得 500 元。", effect: "deposit" },
  { id: "reno", title: "免费装修", text: "施工队看走眼，免费帮你把一处房产升一级。", effect: "upgrade" },
  { id: "ill", title: "突然不适", text: "去医院休息，下回合无法行动。", effect: "hospital" },
  { id: "lost", title: "钱包落在车上", text: "现金 -1,200。", effect: "cash", amount: -1200 },
  { id: "fame", title: "上了本地头条", text: "点券 +8，现金 +600。", effect: "mix" },
  { id: "moto", title: "机车卡", text: "得到一张机车卡。打出后才能召唤摩托车。手牌满了就换成点券。", effect: "vehicle", vehicle: "moto" },
  { id: "car", title: "汽车卡", text: "得到一张汽车卡。打出后才能召唤轿车。手牌满了就换成点券。", effect: "vehicle", vehicle: "car" },
];

export const NEWS = [
  { id: "bull", title: "股市大涨", text: "三大指数一起上扬，持股的人笑醒了。", effect: "stockUp" },
  { id: "bear", title: "股市大跌", text: "盘面跳水，股价明显回落。", effect: "stockDown" },
  { id: "build", title: "全城盖房", text: "市政补贴装修，所有未抵押的房产免费升一级。", effect: "build" },
  { id: "bonus", title: "财政发奖金", text: "每位未破产的玩家获得 1,500 元。", effect: "bonus" },
  { id: "tax", title: "紧急加税", text: "税务局突击检查，每人缴纳现金的 10%。", effect: "tax" },
  { id: "boom", title: "旅游旺季", text: "游客涌入，未来 3 日过路费翻倍。", effect: "boom" },
  { id: "slump", title: "市面清淡", text: "未来 3 日过路费减半。", effect: "slump" },
  { id: "rate", title: "银行加息", text: "本日存款利息上调，日终按更高比例结算，仍有上限。", effect: "rate" },
  { id: "demo", title: "拆迁通知", text: "两处最高建筑各降一级。", effect: "demolish" },
  { id: "rain", title: "点券大派送", text: "每人点券 +10。", effect: "points" },
  { id: "moto", title: "机车巡游", text: "城里办机车节，还在步行的人得到一张机车卡。", effect: "moto" },
  { id: "car", title: "豪车抽奖", text: "总资产领先的人得到一张汽车卡。", effect: "car" },
];

export function bailOf(where) {
  return where === "jail" ? 1000 : 800;
}
