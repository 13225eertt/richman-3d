/** Wave 2: bank split, large buildings, new cards, talents, emote sync. */
import { spawn } from "node:child_process";
import { WebSocket } from "ws";
import {
  CARDS,
  CHARACTERS,
  LARGE_BUILDINGS,
  LARGE_MAX_LEVEL,
  NEWS,
  TILES,
  lotIndexOf,
  researchCardsFor,
  researchTurnsFor,
} from "../js/data.js";
import {
  applyDecision,
  computeToll,
  createGame,
  landPrice,
  listTargets,
  settleLanding,
  shopCost,
  rollAndMove,
  startTurn,
  useCard,
} from "../js/engine.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function make(seed = 11, looks = ["shu", "fu"]) {
  const players = looks.map((look, i) => {
    const c = CHARACTERS.find((x) => x.id === look) || CHARACTERS[i];
    return { ...c, human: i === 0, look: c.id };
  });
  return createGame({ seed, maxDays: 8, players, setup: { opponents: looks.length - 1, maxDays: 8, humanIndex: 0 } });
}

function ownLarge(state, tile, owner, building, level = 1) {
  state.props[lotIndexOf(tile)] = { owner, level, mortgaged: false, loan: 0, building, researchLeft: 6 };
}

assert(LARGE_MAX_LEVEL === 5, "大地最高应是 5 级");
assert(researchTurnsFor(1) === 6 && researchTurnsFor(2) === 6 && researchTurnsFor(3) === 6, "研究所 1-3 级应是 6 回合");
assert(researchTurnsFor(4) === 14 && researchTurnsFor(5) === 15, "研究所 4/5 级应是 14/15 回合");
assert(researchCardsFor(1).join() === "worker", "1 级只能研究机器工人");
assert(researchCardsFor(5).includes("nuke") && researchCardsFor(4).includes("teleport"), "高等级应解锁传送和核弹");
assert(NEWS.some((n) => n.id === "hongbao") && NEWS.some((n) => n.id === "priceUp") && NEWS.some((n) => n.id === "auditDay"), "应有全员红包、物价上涨、查税日");

const bank = make(3);
assert(bank.players[0].cash === 50000 && bank.players[0].deposit === 50000, "开局应现金存款各一半");
bank.beganTurn = true;
bank.players[0].pos = TILES.findIndex((t) => t.kind === "bank");
bank.needLanding = true;
settleLanding(bank);
assert(bank.pending?.type === "bank", "停在银行应打开存取");
applyDecision(bank, { act: "deposit", amount: 4000 });
assert(bank.players[0].cash === 46000 && bank.players[0].deposit === 54000, "存款没有从现金转入银行");
applyDecision(bank, { act: "withdraw", amount: 1500 });
assert(bank.players[0].cash === 47500 && bank.players[0].deposit === 52500, "取款没有回到现金");
applyDecision(bank, { act: "done" });

const { endTurn, tryPay } = await import("../js/engine.js");
const interest = make(4);
interest.players[0].deposit = 10000;
interest.players[1].deposit = 0;
interest.turnsInDay = 1;
interest.current = 1;
interest.beganTurn = true;
interest.hasRolled = true;
endTurn(interest);
assert(interest.day === 2, "两名玩家都结束后应进入下一日");
assert(interest.players[0].deposit === 10200, `日终应按 2% 计息，实际 ${interest.players[0].deposit}`);

const pay = make(5);
pay.players[0].cash = 200;
pay.players[0].deposit = 5000;
pay.beganTurn = true;
pay.props[1] = { owner: 1, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
pay.players[0].pos = 1;
pay.needLanding = true;
settleLanding(pay);
assert(pay.pending?.type === "toll", "踩别人的地应收过路费");
applyDecision(pay, { act: "pay" });
assert(pay.players[0].cash + pay.players[0].deposit < 5200, "过路费应先扣现金再动存款");
assert(pay.players[0].deposit < 5000 || pay.players[0].cash < 200, "现金不够时应自动取存款");

const largeTiles = TILES.filter((t) => t.large && t.index === t.lotId).map((t) => t.index);
const lab = make(6);
lab.beganTurn = true;
ownLarge(lab, largeTiles[0], 0, "lab", 1);
lab.players[0].researchCard = null;
lab.pending = { type: "researchPick", level: 1, options: researchCardsFor(1) };
applyDecision(lab, { act: "research", cardId: "worker" });
assert(lab.players[0].researchCard === "worker", "研究所应记下所选卡片");
assert(lab.props[largeTiles[0]].researchLeft === 6, "1 级研究应是 6 回合");
ownLarge(lab, largeTiles[1], 0, "lab", 4);
lab.players[0].researchCard = "worker";
lab.props[largeTiles[0]].researchLeft = 3;
lab.props[largeTiles[1]].researchLeft = 14;
lab.beganTurn = false;
startTurn(lab);
assert(lab.props[largeTiles[1]].researchLeft === 13, "多座研究所只应让最高级那座倒计时");
assert(lab.props[largeTiles[0]].researchLeft === 3, "较低级研究所不应同时运转");
lab.pending = null;
lab.props[largeTiles[1]].level = 5;
assert(researchCardsFor(5).includes("nuke"), "5 级应能选核弹");

const sec = make(7);
sec.beganTurn = false;
ownLarge(sec, largeTiles[0], 0, "securities", 2);
sec.players[1].deposit = 10000;
sec.players[0].deposit = 0;
startTurn(sec);
assert(sec.players[1].deposit < 10000 && sec.players[0].deposit > 0, "证券中心应从对手存款转入地主存款");

const mall = make(8);
mall.beganTurn = true;
ownLarge(mall, largeTiles[0], 1, "mall", 1);
mall.players[0].pos = largeTiles[0];
mall.needLanding = true;
const mallCash = mall.players[0].cash;
settleLanding(mall);
assert(mall.pending?.type === "info" && /商业中心/.test(mall.pending.title), "踩商业中心应结算轮盘租金");
assert(mall.players[0].cash < mallCash, "商业中心应扣租金");

const oil = make(9);
oil.beganTurn = true;
ownLarge(oil, largeTiles[0], 0, "oil", 1);
oil.players[0].pos = largeTiles[0];
oil.needLanding = true;
const oilCash = oil.players[0].cash;
settleLanding(oil);
assert(oil.players[0].deposit > 50000, "地主踩石油公司应领油田分红并存入银行");
oil.pending = null;
oil.players[1].cash = 5000;
assert(oil.players[0].deposit > 50000, "地主踩石油公司应领油田分红并存入银行");
oil.players[1].deposit = 0;
tryPay(oil, oil.players[1], 1000, null);
assert(oil.players[1].cash < 4000, "对手付钱时应被石油公司加收能源费");

const hotel = make(10);
hotel.beganTurn = true;
ownLarge(hotel, largeTiles[0], 1, "hotel", 1);
hotel.players[0].pos = largeTiles[0];
hotel.needLanding = true;
const hotelCash = hotel.players[0].cash;
settleLanding(hotel);
assert(hotel.players[0].detained > 0 && hotel.players[0].detainWhere === "hotel", "踩大饭店应留下休息");
assert(hotel.players[0].cash < hotelCash, "大饭店应收入住费");

const temple = make(12);
temple.props[1] = { owner: 0, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
const baseToll = computeToll(temple, 1, 1, 0);
ownLarge(temple, largeTiles[0], 0, "temple", 3);
assert(computeToll(temple, 1, 1, 0) > baseToll, "土地庙应提高名下小地过路费");

const cards = make(13);
cards.beganTurn = true;
cards.players[0].cards = [
  { uid: "m1", id: "missile" },
  { uid: "s1", id: "stay" },
  { uid: "w1", id: "worker" },
  { uid: "z1", id: "sleep" },
  { uid: "d1", id: "doll" },
  { uid: "r1", id: "repay" },
  { uid: "t1", id: "teleport" },
  { uid: "n1", id: "nuke" },
];
cards.props[1] = { owner: 0, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
assert(useCard(cards, "m1", 1).ok, "导弹卡应能瞄准对手");
assert(cards.players[1].detainWhere === "hospital", "导弹应把对手送进医院");
cards.players[1].detained = 0;
cards.players[1].detainWhere = null;
cards.cardsUsed = 0;
cards.players[0].pos = 1;
cards.players[0].from = 0;
assert(useCard(cards, "s1", null).ok && cards.forcedRoll === 0, "停留卡应把下次行动固定为原地停留");
rollAndMove(cards, cards.forcedRoll);
assert(cards.needLanding && cards.players[0].pos === 1, "停留卡应再次触发当前格");
cards.needLanding = false;
cards.hasRolled = false;
cards.cardsUsed = 0;
assert(listTargets(cards, "worker").some((t) => t.value === 1), "机器工人应能选自己的房产");
assert(useCard(cards, "w1", 1).ok && cards.props[1].level === 2, "机器工人应直接升级");
cards.cardsUsed = 0;
assert(useCard(cards, "z1", 1).ok && cards.players[1].detainWhere === "sleep", "冬眠卡应让目标下回合休息");
cards.cardsUsed = 0;
cards.items = [{ tile: 8, kind: "bomb", ownerId: 1 }, { tile: 9, kind: "mine", ownerId: 1 }];
cards.players[0].pos = 7;
cards.players[0].from = 6;
cards.players[0].dir = 1;
assert(useCard(cards, "d1", null).ok, "机器娃娃应能打出");
assert(!cards.items.some((it) => it.tile === 8 || it.tile === 9), "机器娃娃应清除沿途道具");
cards.cardsUsed = 0;
cards.players[1].deposit = 3000;
assert(useCard(cards, "r1", 1).ok && cards.players[1].deposit < 3000, "还贷卡应扣对手存款");
cards.cardsUsed = 0;
assert(useCard(cards, "t1", { playerId: 1, tile: 15 }).ok && cards.players[1].pos === 15, "传送卡应把目标送到指定格");
cards.cardsUsed = 0;
const nukeTile = TILES.findIndex((t) => t.kind === "property" && !t.large);
cards.props[nukeTile] = { owner: 1, level: 3, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
cards.players[1].pos = nukeTile;
cards.players[1].detained = 0;
assert(useCard(cards, "n1", nukeTile).ok, "核弹卡应能轰炸格子");
assert(cards.props[nukeTile].level <= 1, "核弹应摧毁或连降建筑");
assert(cards.players[1].detainWhere === "hospital", "核弹半径内的人应进医院");

const talent = make(14, ["shu", "fu", "qian", "lin"]);
assert(landPrice(talent.players[0], 1000, true) === 900, "阿宁买无主地应 9 折");
assert(talent.players[1].cards.length >= 1, "青砚开局应多带 1 张卡");
assert(shopCost(talent.players[1], CARDS.bomb) === Math.round(CARDS.bomb.cost * 0.85), "青砚商店应 85 折");
talent.props[1] = { owner: 2, level: 1, mortgaged: false, loan: 0, building: null, researchLeft: 0 };
const jinToll = computeToll(talent, 1, 1, 2);
talent.props[1].owner = 0;
const ningToll = computeToll(talent, 1, 1, 0);
assert(jinToll > ningToll, "金宝名下小地过路费应更高");
talent.beganTurn = true;
talent.players[3].pos = 4;
talent.players[3].from = 3;
talent.players[3].vehicle = "moto";
talent.current = 3;
talent.items = [{ tile: 5, kind: "mine", ownerId: 0 }];
talent.hasRolled = false;
talent.dog = { pos: 30, dir: 1 };
rollAndMove(talent, 1);
assert(talent.players[3].detainWhere === "hospital" && talent.players[3].detained === 1, "翠竹住院应减少到 1 天");
assert(talent.players[3].vehicle === "foot", "地雷应毁掉摩托车");

const port = 8812;
const server = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, PORT: String(port), FAST: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error("server start timeout")), 8000);
  server.stdout.on("data", (buf) => {
    if (String(buf).includes("都市大富翁")) {
      clearTimeout(t);
      resolve();
    }
  });
  server.on("exit", (code) => reject(new Error(`server exited ${code}`)));
});
function client(name) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  const waiters = [];
  ws.on("message", (raw) => {
    const msg = JSON.parse(String(raw));
    const i = waiters.findIndex((w) => w.pred(msg));
    if (i >= 0) waiters.splice(i, 1)[0].resolve(msg);
    else inbox.push(msg);
  });
  const ready = new Promise((resolve, reject) => {
    ws.on("open", resolve);
    ws.on("error", reject);
  });
  function wait(pred, label, ms = 8000) {
    const hit = inbox.findIndex(pred);
    if (hit >= 0) return Promise.resolve(inbox.splice(hit, 1)[0]);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`${name} timeout ${label}`)), ms);
      waiters.push({ pred, resolve: (msg) => { clearTimeout(t); resolve(msg); } });
    });
  }
  return { ws, ready, wait };
}
try {
  const a = client("host");
  const b = client("guest");
  await a.ready;
  await b.ready;
  a.ws.send(JSON.stringify({ type: "create", nickname: "阿宁", look: "shu" }));
  const lobby = await a.wait((m) => m.type === "lobby", "lobby");
  b.ws.send(JSON.stringify({ type: "join", code: lobby.lobby.code, nickname: "青砚", look: "fu" }));
  await b.wait((m) => m.type === "lobby" && m.lobby.seats.length === 2, "joined");
  b.ws.send(JSON.stringify({ type: "ready", ready: true }));
  await a.wait((m) => m.type === "lobby" && m.lobby.seats.some((s) => s.ready && !s.host), "ready");
  a.ws.send(JSON.stringify({ type: "start" }));
  await a.wait((m) => m.type === "state" && m.state, "start");
  a.ws.send(JSON.stringify({ type: "chat", text: "别炸我！" }));
  const heard = await b.wait((m) => m.type === "chat" && m.text === "别炸我！", "emote");
  assert(heard.from && heard.playerId === 0, "表情应带上玩家编号并同步给对手");
  a.ws.close();
  b.ws.close();
} finally {
  server.kill("SIGKILL");
}

console.log("Wave 2 银行、大地、新卡、天赋和表情同步检查通过");
