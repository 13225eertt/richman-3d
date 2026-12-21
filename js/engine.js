/** Rules engine. Mutates a plain JSON state. No DOM. */

import {
  BASE_INTEREST,
  BOARD_LEN,
  CARDS,
  FATES,
  GROUPS,
  HAND_LIMIT,
  LEVEL_NAMES,
  LOTTERY_COST,
  MAX_CARDS_PER_TURN,
  NEWS,
  SALARY,
  START_CASH,
  BAD_SPIRITS,
  SPIRITS,
  START_POINTS,
  STOCKS,
  TILES,
  VEHICLES,
  bailOf,
  findTile,
  maxDiceOf,
  tileLabel,
  vehicleOf,
} from "./data.js";
import { mod, pick, rand, randInt } from "./util.js";

const TOLL_MULT = [0.55, 1.15, 2.8, 5.6];

export function createGame(opts) {
  const seed = (opts.seed ?? (Date.now() % 2147483646)) | 0;
  const state = {
    v: 1,
    rngSeed: seed || 1,
    players: opts.players.map((c, id) => ({
      id,
      name: c.name,
      emoji: c.emoji,
      color: c.color,
      persona: c.persona || "balanced",
      human: !!c.human,
      look: c.look || c.id || "shu",
      bot: !!c.bot,
      cash: START_CASH,
      deposit: 0,
      points: START_POINTS,
      pos: 0,
      dir: 1,
      detained: 0,
      detainWhere: null,
      turtle: 0,
      freeTolls: 0,
      bankrupt: false,
      vehicle: "foot",
      dicePick: 1,
      spirit: null,
      spiritLeft: 0,
      cards: [],
      shares: { estate: 0, tech: 0, energy: 0 },
    })),
    props: TILES.map((t) =>
      t.kind === "property" ? { owner: null, level: 0, mortgaged: false, loan: 0 } : null,
    ),
    items: [],
    monster: null,
    stocks: STOCKS.map((s) => ({ id: s.id, price: 100, change: 0 })),
    current: 0,
    day: 1,
    maxDays: opts.maxDays ?? null,
    diceCount: 1,
    turnsInDay: 0,
    beganTurn: false,
    hasRolled: false,
    cardsUsed: 0,
    forcedRoll: null,
    pending: null,
    lastMove: null,
    needLanding: false,
    payQueue: null,
    resume: null,
    ending: false,
    tollMul: 1,
    tollLeft: 0,
    interestRate: BASE_INTEREST,
    headline: "新的一天，从起点出发。",
    log: [],
    nextUid: 1,
    over: null,
    diceFaces: null,
    shop: [],
    toast: "",
    boardSpirits: [],
    spiritFx: null,
    setup: opts.setup || null,
  };
  ensureBoardSpirits(state);
  pushLog(state, "游戏开始。经过起点领取薪水，祝各位发财。");
  return state;
}

export function landPrice(player, cost) {
  if (player?.spirit === "fortune") return Math.max(1, Math.round(cost * 0.5));
  return cost;
}

function payerToll(payer, amount) {
  if (!amount) return 0;
  if (payer?.spirit === "wealth") return 0;
  if (payer?.spirit === "poverty") return Math.round(amount * 2);
  return amount;
}

export function ensureBoardSpirits(state) {
  state.boardSpirits = state.boardSpirits || [];
  const target = 2 + (state.day % 2);
  const ids = Object.keys(SPIRITS);
  let guard = 0;
  while (state.boardSpirits.length < target && guard++ < 80) {
    const tile = randInt(state, BOARD_LEN);
    if (tile === 0) continue;
    if (state.boardSpirits.some((s) => s.tile === tile)) continue;
    if (state.items.some((it) => it.tile === tile)) continue;
    state.boardSpirits.push({ id: ids[randInt(state, ids.length)], tile });
  }
}

function possess(state, player, id) {
  const spec = SPIRITS[id];
  if (!spec) return;
  player.spirit = id;
  player.spiritLeft = spec.turns;
  state.spiritFx = { playerId: player.id, id, good: spec.good, at: state.log.length };
  const line = `${player.name} 被${spec.name}附身，持续 ${spec.turns} 回合。`;
  pushLog(state, line);
  state.toast = line;
}

export function current(state) {
  return state.players[state.current];
}

export function livingPlayers(state) {
  return state.players.filter((p) => !p.bankrupt);
}

export function countLiving(state) {
  return livingPlayers(state).length;
}

function pushLog(state, text) {
  state.log.unshift({ day: state.day, text });
  if (state.log.length > 100) state.log.length = 100;
}

function note(state, text) {
  state.toast = text;
}

export function groupMembers(group) {
  const out = [];
  TILES.forEach((t, i) => {
    if (t.group === group) out.push(i);
  });
  return out;
}

function ownedInGroup(state, group, ownerId, extraIndex) {
  const members = groupMembers(group);
  let n = 0;
  for (const i of members) {
    if (i === extraIndex) {
      n += 1;
      continue;
    }
    const p = state.props[i];
    if (p && p.owner === ownerId && !p.mortgaged) n += 1;
  }
  return { n, total: members.length };
}

export function computeToll(state, tileIndex, level, ownerId) {
  const tile = TILES[tileIndex];
  if (!tile || tile.kind !== "property") return 0;
  const g = GROUPS[tile.group];
  let toll = Math.round(g.toll * TOLL_MULT[level] );
  const { n, total } = ownedInGroup(state, tile.group, ownerId, tileIndex);
  if (n === total && total > 1) toll = Math.round(toll * 2);
  else if (n >= 2) toll = Math.round(toll * (1 + 0.22 * (n - 1)));
  toll = Math.round(toll * (state.tollMul || 1));
  const owner = state.players[ownerId];
  if (owner?.spirit === "wealth") toll = Math.round(toll * 1.5);
  if (owner?.spirit === "badluck") toll = Math.round(toll * 0.9);
  return Math.max(0, toll);
}

export function tollOf(state, tileIndex) {
  const prop = state.props[tileIndex];
  if (!prop || prop.owner == null || prop.mortgaged) return 0;
  return computeToll(state, tileIndex, prop.level, prop.owner);
}

export function setProgress(state, tileIndex, ownerId) {
  const tile = TILES[tileIndex];
  if (!tile || tile.kind !== "property") return { n: 0, total: 0, mono: false };
  const { n, total } = ownedInGroup(state, tile.group, ownerId, tileIndex);
  return { n, total, mono: n === total && total > 1 };
}

export function invested(tileIndex, prop) {
  const g = GROUPS[TILES[tileIndex].group];
  let v = g.land;
  for (let i = 0; i < prop.level; i++) v += g.up[i];
  return v;
}

export function propertyMarket(tileIndex, prop) {
  if (!prop || prop.owner == null) return 0;
  const v = invested(tileIndex, prop);
  return prop.mortgaged ? Math.floor(v * 0.45) : v;
}

export function totalAssets(state, player) {
  if (player.bankrupt) return 0;
  let v = player.cash + player.deposit;
  for (let i = 0; i < TILES.length; i++) {
    const prop = state.props[i];
    if (prop && prop.owner === player.id) v += propertyMarket(i, prop);
  }
  for (const s of state.stocks) v += (player.shares[s.id] || 0) * s.price;
  return v;
}

export function canSpend(player, amount) {
  return player.cash + player.deposit >= amount;
}

function pullDeposit(state, player, needCash) {
  if (player.cash >= needCash || player.deposit <= 0) return 0;
  const w = Math.min(player.deposit, needCash - player.cash);
  player.deposit -= w;
  player.cash += w;
  pushLog(state, `${player.name} 从银行取出 ${w.toLocaleString("zh-CN")} 元。`);
  return w;
}

export function spend(state, player, amount) {
  amount = Math.round(amount);
  if (amount <= 0) return true;
  if (!canSpend(player, amount)) return false;
  pullDeposit(state, player, amount);
  player.cash -= amount;
  return true;
}

export function tryPay(state, player, amount, creditorId) {
  amount = Math.max(0, Math.round(amount));
  if (amount === 0 || player.bankrupt) return "paid";
  pullDeposit(state, player, amount);
  if (player.cash >= amount) {
    player.cash -= amount;
    const creditor = creditorId != null ? state.players[creditorId] : null;
    if (creditor && !creditor.bankrupt) creditor.cash += amount;
    return "paid";
  }
  state.pending = {
    type: "raise",
    playerId: player.id,
    amount,
    creditorId: creditorId ?? null,
    have: player.cash,
  };
  return "raise";
}

function releaseHoldings(state, player, creditorId) {
  const creditor = creditorId != null ? state.players[creditorId] : null;
  const give = (n) => {
    if (n > 0 && creditor && !creditor.bankrupt) creditor.cash += n;
  };
  give(player.cash);
  player.cash = 0;
  player.deposit = 0;
  for (let i = 0; i < state.props.length; i++) {
    const prop = state.props[i];
    if (prop && prop.owner === player.id) {
      prop.owner = null;
      prop.level = 0;
      prop.mortgaged = false;
      prop.loan = 0;
    }
  }
  for (const s of state.stocks) {
    const n = player.shares[s.id] || 0;
    if (n > 0) {
      give(n * s.price);
      player.shares[s.id] = 0;
    }
  }
  player.cards = [];
  player.points = 0;
  player.bankrupt = true;
  player.detained = 0;
  player.detainWhere = null;
}

export function declareBankrupt(state, playerId, creditorId) {
  const player = state.players[playerId];
  if (!player || player.bankrupt) return;
  const isCurrent = playerId === state.current;
  releaseHoldings(state, player, creditorId);
  pushLog(state, `${player.name} 破产了，名下资产被清算。`);
  if (state.pending?.type === "raise" && state.pending.playerId === playerId) {
    state.pending = null;
    if (state.payQueue?.length && state.payQueue[0].playerId === playerId) state.payQueue.shift();
  }
  if (countLiving(state) <= 1) {
    state.resume = null;
    state.needLanding = false;
    state.payQueue = null;
    finish(state, "last");
    return;
  }
  if (isCurrent) {
    state.resume = null;
    state.needLanding = false;
    state.payQueue = null;
    state.pending = {
      type: "info",
      title: "破产",
      text: `${player.name} 无力偿还，退出了这场都市争夺。`,
      tone: "bad",
      then: "end",
    };
  } else if (state.resume === "queue") {
    pumpQueue(state);
  }
}

export function liquidationOptions(state, playerId) {
  const player = state.players[playerId];
  const opts = [];
  for (const s of state.stocks) {
    const n = player.shares[s.id] || 0;
    if (n > 0) {
      const meta = STOCKS.find((x) => x.id === s.id);
      opts.push({
        kind: "stock",
        stockId: s.id,
        qty: n,
        gain: n * s.price,
        label: `卖出${meta.name} ×${n}（+${(n * s.price).toLocaleString("zh-CN")}）`,
      });
    }
  }
  for (let i = 0; i < TILES.length; i++) {
    const prop = state.props[i];
    const tile = TILES[i];
    if (!prop || prop.owner !== playerId) continue;
    const name = tileLabel(tile);
    if (prop.level > 0 && !prop.mortgaged) {
      const gain = Math.floor(GROUPS[tile.group].up[prop.level - 1] * 0.5);
      opts.push({
        kind: "down",
        tile: i,
        gain,
        label: `卖掉${name}的${LEVEL_NAMES[prop.level]}（+${gain.toLocaleString("zh-CN")}）`,
      });
    }
    if (!prop.mortgaged) {
      const gain = Math.floor(invested(i, prop) * 0.5);
      opts.push({
        kind: "mortgage",
        tile: i,
        gain,
        label: `抵押${name}（+${gain.toLocaleString("zh-CN")}）`,
      });
    }
  }
  return opts;
}

export function applyLiquidation(state, player, opt) {
  if (!opt) return 0;
  if (opt.kind === "stock") {
    const s = state.stocks.find((x) => x.id === opt.stockId);
    const meta = STOCKS.find((x) => x.id === opt.stockId);
    const have = player.shares[s.id] || 0;
    const qty = Math.min(have, opt.qty || have);
    if (qty <= 0) return 0;
    player.shares[s.id] = have - qty;
    const gain = qty * s.price;
    player.cash += gain;
    pushLog(state, `${player.name} 卖出${meta.name} ${qty} 股，得 ${gain.toLocaleString("zh-CN")} 元。`);
    return gain;
  }
  const prop = state.props[opt.tile];
  const tile = TILES[opt.tile];
  if (!prop || prop.owner !== player.id) return 0;
  if (opt.kind === "down") {
    if (prop.level <= 0 || prop.mortgaged) return 0;
    const gain = Math.floor(GROUPS[tile.group].up[prop.level - 1] * 0.5);
    prop.level -= 1;
    player.cash += gain;
    pushLog(state, `${player.name} 拆卖了${tileLabel(tile)}一级建筑，收回 ${gain.toLocaleString("zh-CN")} 元。`);
    return gain;
  }
  if (opt.kind === "mortgage") {
    if (prop.mortgaged) return 0;
    const gain = Math.floor(invested(opt.tile, prop) * 0.5);
    prop.mortgaged = true;
    prop.loan = gain;
    player.cash += gain;
    pushLog(state, `${player.name} 把${tileLabel(tile)}抵押给银行，获得 ${gain.toLocaleString("zh-CN")} 元。`);
    return gain;
  }
  return 0;
}

function finish(state, type) {
  const ranks = state.players
    .map((p) => ({
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      color: p.color,
      bankrupt: p.bankrupt,
      assets: p.bankrupt ? 0 : totalAssets(state, p),
      cash: p.cash,
      deposit: p.deposit,
      points: p.points,
    }))
    .sort((a, b) => b.assets - a.assets || a.id - b.id);
  let winners;
  if (type === "last") {
    winners = state.players.filter((p) => !p.bankrupt).map((p) => p.id);
    if (!winners.length) winners = [ranks[0].id];
  } else {
    const best = ranks.find((r) => !r.bankrupt);
    const top = best ? best.assets : 0;
    winners = ranks.filter((r) => !r.bankrupt && r.assets === top).map((r) => r.id);
    if (!winners.length) winners = [ranks[0].id];
  }
  state.over = { type, winners, ranks };
  state.pending = null;
  state.beganTurn = false;
  const names = winners.map((id) => state.players[id].name).join("、");
  const line = type === "last" ? `${names} 是最后没有破产的人，获胜！` : `规定天数到了，${names} 总资产最高，获胜！`;
  pushLog(state, line);
  state.headline = `${names} 获胜`;
}

function driftStocks(state) {
  for (const s of state.stocks) {
    const shock = (rand(state) - 0.48) * 0.16;
    const prev = s.price;
    s.price = Math.max(12, Math.min(480, Math.round(prev * (1 + shock))));
    s.change = s.price - prev;
  }
}

function closeDay(state) {
  if (state.tollLeft > 0) {
    state.tollLeft -= 1;
    if (state.tollLeft <= 0) {
      state.tollMul = 1;
      pushLog(state, "过路费恢复平常水平。");
    }
  }
  const rate = state.interestRate ?? BASE_INTEREST;
  const cap = rate > BASE_INTEREST ? 1800 : 700;
  let any = false;
  for (const p of state.players) {
    if (p.bankrupt || p.deposit <= 0) continue;
    const gain = Math.min(cap, Math.floor(p.deposit * rate));
    if (gain > 0) {
      p.deposit += gain;
      any = true;
    }
  }
  if (any) pushLog(state, `银行存款结算，利率约 ${Math.round(rate * 100)}%，单日最多 ${cap.toLocaleString("zh-CN")} 元。`);
  state.interestRate = BASE_INTEREST;
  driftStocks(state);
  const moved = state.stocks.filter((s) => Math.abs(s.change) >= 8);
  if (moved.length) {
    const bits = moved.map((s) => {
      const meta = STOCKS.find((x) => x.id === s.id);
      return `${meta.name}${s.change > 0 ? "上涨" : "下跌"}`;
    });
    pushLog(state, `收盘：${bits.join("，")}。`);
  }
  state.day += 1;
  if (state.maxDays && state.day > state.maxDays) {
    state.day = state.maxDays;
    finish(state, "rich");
  } else {
    state.headline = `第 ${state.day} 日开始了。`;
    ensureBoardSpirits(state);
  }
}

function nextLiving(state, from) {
  const n = state.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (!state.players[i].bankrupt) return i;
  }
  return from;
}

export function endTurn(state) {
  if (state.over || state.ending) return;
  state.ending = true;
  state.pending = null;
  state.needLanding = false;
  state.lastMove = null;
  state.resume = null;
  state.payQueue = null;
  state.beganTurn = false;
  state.hasRolled = false;
  state.forcedRoll = null;
  if (countLiving(state) <= 1) {
    finish(state, "last");
    state.ending = false;
    return;
  }
  const leaving = current(state);
  if (leaving?.spirit) {
    leaving.spiritLeft -= 1;
    if (leaving.spiritLeft <= 0) {
      const spec = SPIRITS[leaving.spirit];
      pushLog(state, `${spec?.name || "神明"}离开了${leaving.name}。`);
      leaving.spirit = null;
      leaving.spiritLeft = 0;
    }
  }
  state.turnsInDay += 1;
  if (state.turnsInDay >= countLiving(state)) {
    state.turnsInDay = 0;
    closeDay(state);
    if (state.over) {
      state.ending = false;
      return;
    }
  }
  state.current = nextLiving(state, state.current);
  state.ending = false;
}

function moveMonster(state) {
  const m = state.monster;
  if (!m) return null;
  const path = [m.pos];
  const steps = 3 + randInt(state, 3);
  for (let i = 0; i < steps; i++) {
    m.pos = mod(m.pos + m.dir, BOARD_LEN);
    path.push(m.pos);
    state.items = state.items.filter((it) => it.tile !== m.pos);
    const prop = state.props[m.pos];
    const tile = TILES[m.pos];
    if (tile.kind === "property" && prop && prop.owner != null && !prop.mortgaged && prop.level > 0) {
      prop.level -= 1;
      const owner = state.players[prop.owner];
      pushLog(state, `怪兽拆掉了${owner.name}在${tileLabel(tile)}的一级建筑。`);
    }
  }
  m.left -= 1;
  const done = m.left <= 0;
  if (done) {
    pushLog(state, "怪兽吃饱了，离开了城市。");
    state.monster = null;
  }
  return { path, done };
}

export function startTurn(state) {
  if (state.over || state.beganTurn) return { monster: null };
  state.beganTurn = true;
  state.hasRolled = false;
  state.upgradesThisTurn = 0;
  state.cardsUsed = 0;
  state.forcedRoll = null;
  state.needLanding = false;
  state.lastMove = null;
  state.diceFaces = null;
  state.resume = null;
  const monster = state.monster ? moveMonster(state) : null;
  const player = current(state);
  ensureBoardSpirits(state);
  pushLog(state, `—— ${player.name}的回合 · 第 ${state.day} 日 ——`);
  if (player.detained <= 0 && player.spirit === "poverty" && player.cash >= 200) {
    player.cash -= 200;
    pushLog(state, `穷神向${player.name}收走 200 元。`);
  }
  if (player.detained <= 0 && player.spirit === "badluck" && rand(state) < 0.4) {
    const loss = Math.min(player.cash, 300);
    if (loss > 0) {
      player.cash -= loss;
      pushLog(state, `衰神作祟，${player.name} 掉了 ${loss.toLocaleString("zh-CN")} 元。`);
    }
  }
  if (player.detained <= 0 && player.spirit === "fortune") giveCard(state, player, pick(state, Object.keys(CARDS)));
  if (player.detained <= 0 && player.spirit === "confusion") {
    if (player.cards.length && rand(state) < 0.7) {
      const drop = player.cards.splice(randInt(state, player.cards.length), 1)[0];
      const name = CARDS[drop.id]?.name || "卡牌";
      state.toast = `糊涂神发作！手滑把一张${name}扔掉了！`;
      pushLog(state, state.toast);
    } else {
      const max = allowedDice(player);
      player.dicePick = 1 + randInt(state, max);
      state.toast = `糊涂神发作！骰子被拨成 ${player.dicePick} 颗！`;
      pushLog(state, state.toast);
    }
  }
  if (player.detained > 0) {
    const whereKey = player.detainWhere === "jail" ? "jail" : "hospital";
    const where = whereKey === "jail" ? "监狱" : "医院";
    state.pending = { type: "detain", where, whereKey, bail: bailOf(whereKey) };
  }
  return { monster };
}

export function allowedDice(player) {
  if (!player || player.turtle > 0) return 1;
  return maxDiceOf(player.vehicle);
}

export function clampDicePick(player, count) {
  const max = allowedDice(player);
  const n = Math.max(1, Math.min(max, Number(count) || 1));
  return n;
}

export function setDicePick(state, player, count) {
  if (!player) return { ok: false, reason: "没有这名玩家" };
  const n = clampDicePick(player, count);
  if (player.turtle > 0 && Number(count) !== 1) return { ok: false, reason: "乌龟卡生效时只能掷一颗骰子" };
  if (Number(count) > allowedDice({ ...player, turtle: 0 })) {
    return { ok: false, reason: `${vehicleOf(player.vehicle).name}最多掷 ${maxDiceOf(player.vehicle)} 颗骰子` };
  }
  player.dicePick = n;
  return { ok: true, dice: n };
}

export function diceRange(state, player = current(state)) {
  const n = clampDicePick(player, player.dicePick || 1);
  return { min: n, max: n * 6, dice: n };
}

function splitDice(state, total, n) {
  if (n <= 1) return [Math.max(1, Math.min(6, total))];
  const faces = [];
  let remain = total;
  for (let i = 0; i < n - 1; i++) {
    const left = n - 1 - i;
    const min = Math.max(1, remain - 6 * left);
    const max = Math.min(6, remain - left);
    const d = min + randInt(state, Math.max(1, max - min + 1));
    faces.push(d);
    remain -= d;
  }
  faces.push(remain);
  return faces;
}

export function grantVehicle(state, player, kind) {
  const want = kind === "car" ? "car" : kind === "moto" ? "moto" : "foot";
  const rank = { foot: 0, moto: 1, car: 2 };
  if (rank[want] <= rank[player.vehicle || "foot"]) {
    const pts = want === "car" ? 16 : 10;
    player.points += pts;
    pushLog(state, `${player.name} 已经有更好的车，改得 ${pts} 点券。`);
    return false;
  }
  player.vehicle = want;
  player.dicePick = maxDiceOf(want);
  pushLog(state, `${player.name} 得到了${vehicleOf(want).name}，现在最多可掷 ${maxDiceOf(want)} 颗骰子。`);
  return true;
}

export function previewPosition(state, player, steps) {
  let pos = player.pos;
  const facing = steps < 0 ? -player.dir : player.dir;
  const n = Math.abs(steps);
  for (let i = 0; i < n; i++) {
    pos = mod(pos + facing, BOARD_LEN);
    if (state.items.some((it) => it.tile === pos && it.kind === "roadblock")) break;
  }
  const boom = state.items.some((it) => it.tile === pos && it.kind === "bomb");
  return boom ? findTile("hospital") : pos;
}

function movePlayer(state, player, steps) {
  const path = [player.pos];
  const events = [];
  let pos = player.pos;
  const n = Math.abs(steps);
  const dir = steps < 0 ? -player.dir : player.dir;
  for (let i = 0; i < n; i++) {
    pos = mod(pos + dir, BOARD_LEN);
    path.push(pos);
    if (pos === 0 && dir === 1) {
      player.cash += SALARY;
      player.points += 5;
      events.push({ at: path.length - 1, text: `+${SALARY}`, kind: "good" });
      pushLog(state, `${player.name} 经过起点，领取薪水 ${SALARY.toLocaleString("zh-CN")} 元，点券 +5。`);
    }
    const spirit = (state.boardSpirits || []).find((s) => s.tile === pos);
    if (spirit) {
      state.boardSpirits = state.boardSpirits.filter((s) => s !== spirit);
      possess(state, player, spirit.id);
      const spec = SPIRITS[spirit.id];
      events.push({ at: path.length - 1, text: spec.name, kind: spec.good ? "good" : "bad" });
    }
    if (player.spirit === "angel") {
      const owned = state.props[pos];
      if (owned && owned.owner === player.id && !owned.mortgaged && owned.level < 3) {
        owned.level += 1;
        events.push({ at: path.length - 1, text: "升级", kind: "good" });
        pushLog(state, `小天使让${tileLabel(TILES[pos])}免费升到${LEVEL_NAMES[owned.level]}。`);
      }
    }
    const block = state.items.find((it) => it.tile === pos && it.kind === "roadblock");
    if (block) {
      state.items = state.items.filter((it) => it !== block);
      events.push({ at: path.length - 1, text: "路障", kind: "bad" });
      pushLog(state, `${player.name} 撞上了路障，只得停在${tileLabel(TILES[pos])}。`);
      break;
    }
  }
  player.pos = pos;
  const boom = state.items.find((it) => it.tile === pos && it.kind === "bomb");
  const mine = state.items.find((it) => it.tile === pos && it.kind === "mine");
  if (boom) {
    state.items = state.items.filter((it) => it !== boom);
    events.push({ at: path.length - 1, text: "炸弹", kind: "bad" });
    const loss = 1000;
    pushLog(state, `${player.name} 踩中炸弹，损失 ${loss.toLocaleString("zh-CN")} 元，被送进医院。`);
    const r = tryPay(state, player, loss, null);
    const hosp = findTile("hospital");
    player.pos = hosp;
    player.detained = 1;
    player.detainWhere = "hospital";
    state.needLanding = false;
    if (r === "raise") state.resume = "bombInfo";
    else if (!player.bankrupt) {
      state.pending = {
        type: "info",
        title: "被送进医院",
        text: "炸弹炸伤了腿，下一回合只能躺着，不能行动。可以花 800 元提前出院。",
        tone: "bad",
        then: "post",
      };
    }
    return { path, events, playerId: player.id, teleport: hosp };
  }
  if (mine) {
    state.items = state.items.filter((it) => it !== mine);
    const loss = 700 + randInt(state, 700);
    events.push({ at: path.length - 1, text: `-${loss}`, kind: "bad" });
    pushLog(state, `${player.name} 踩中地雷，损失 ${loss.toLocaleString("zh-CN")} 元。`);
    const r = tryPay(state, player, loss, null);
    state.needLanding = true;
    if (r === "raise") state.resume = "landing";
    return { path, events, playerId: player.id };
  }
  state.needLanding = true;
  return { path, events, playerId: player.id };
}

export function rollAndMove(state, forced, dicePick) {
  const player = current(state);
  if (dicePick != null) setDicePick(state, player, dicePick);
  player.dicePick = clampDicePick(player, player.dicePick || 1);
  const range = diceRange(state, player);
  if (player.turtle > 0) {
    player.turtle -= 1;
    player.dicePick = 1;
    pushLog(state, `${player.name} 行动迟缓，这次只掷一颗骰子。`);
  }
  let total;
  let faces;
  if (forced != null) {
    total = Math.max(range.min, Math.min(range.max, forced | 0));
    faces = splitDice(state, total, range.dice);
    state.forcedRoll = null;
  } else {
    faces = [];
    for (let i = 0; i < range.dice; i++) faces.push(1 + randInt(state, 6));
    total = faces.reduce((a, b) => a + b, 0);
  }
  state.hasRolled = true;
  state.diceFaces = faces;
  const move = movePlayer(state, player, total);
  move.faces = faces;
  state.lastMove = move;
  pushLog(state, `${player.name} 掷出 ${faces.join(" + ")} = ${total} 点。`);
  return move;
}

function rollShop(state) {
  const ids = Object.keys(CARDS);
  const bag = [...ids];
  const out = [];
  while (out.length < 4 && bag.length) {
    out.push({ id: bag.splice(randInt(state, bag.length), 1)[0], sold: false });
  }
  return out;
}

function giveCard(state, player, id) {
  if (player.cards.length >= HAND_LIMIT) {
    player.points += 6;
    pushLog(state, `${player.name} 的手牌已满，改得 6 点券。`);
    return false;
  }
  player.cards.push({ uid: `c${state.nextUid++}`, id });
  pushLog(state, `${player.name} 获得「${CARDS[id].name}」。`);
  return true;
}

export function settleLanding(state) {
  if (state.over || !state.beganTurn) return;
  state.needLanding = false;
  const player = current(state);
  if (player.bankrupt) return;
  const index = player.pos;
  const tile = TILES[index];
  switch (tile.kind) {
    case "start":
      player.points += 10;
      pushLog(state, `${player.name} 正好停在起点，额外获得 10 点券。`);
      state.pending = {
        type: "info",
        title: "起点",
        text: "正好踩在起点上。薪水在经过时已经发放，再送 10 点券。",
        tone: "good",
        then: "post",
      };
      break;
    case "property":
      settleProperty(state, player, index);
      break;
    case "bank":
      state.pending = { type: "bank", visits: 0 };
      pushLog(state, `${player.name} 走进银行。`);
      break;
    case "shop":
      state.shop = rollShop(state);
      state.pending = { type: "shop" };
      pushLog(state, `${player.name} 逛进道具店。`);
      break;
    case "fate": {
      const fate = pick(state, FATES);
      state.pending = { type: "fate", fateId: fate.id };
      pushLog(state, `${player.name} 抽到命运「${fate.title}」。`);
      break;
    }
    case "news": {
      const news = pick(state, NEWS);
      state.pending = { type: "news", newsId: news.id };
      pushLog(state, `城市新闻：${news.title}。`);
      break;
    }
    case "hospital":
      player.points += 6;
      state.pending = {
        type: "info",
        title: "医院",
        text: "只是来看看，医生说你很健康。点券 +6。",
        tone: "good",
        then: "post",
      };
      break;
    case "jail":
      state.pending = {
        type: "info",
        title: "监狱",
        text: "铁门只是虚掩着。路过探望，没有被留下。",
        tone: "neutral",
        then: "post",
      };
      break;
    case "park":
      player.cash += 300;
      player.points += 8;
      pushLog(state, `${player.name} 在${tile.name}休息，获得 300 元和 8 点券。`);
      state.pending = {
        type: "info",
        title: tile.name,
        text: `在${tile.name}吹了会儿风，获得 300 元和 8 点券。`,
        tone: "good",
        then: "post",
      };
      break;
    case "lottery":
      state.pending = { type: "lottery", plays: 0 };
      pushLog(state, `${player.name} 经过彩票点。`);
      break;
    case "tax": {
      const amount = Math.max(300, Math.min(4000, Math.round(player.cash * 0.1 + player.deposit * 0.02)));
      state.pending = { type: "tax", amount };
      break;
    }
    case "stock":
      state.pending = { type: "stock", traded: false };
      pushLog(state, `${player.name} 来到证券交易所。`);
      break;
    default:
      break;
  }
}

function settleProperty(state, player, index) {
  const prop = state.props[index];
  const tile = TILES[index];
  const g = GROUPS[tile.group];
  if (prop.owner == null) {
    state.pending = { type: "buy", tile: index, price: landPrice(player, g.land) };
    return;
  }
  if (prop.owner === player.id) {
    if (prop.mortgaged) {
      state.pending = { type: "redeem", tile: index, cost: Math.floor(prop.loan * 1.2) };
      return;
    }
    if (prop.level >= 3) {
      state.pending = {
        type: "info",
        title: "自己的大厦",
        text: `${tileLabel(tile)}已经是大厦，过路费 ${tollOf(state, index).toLocaleString("zh-CN")} 元。`,
        tone: "good",
        then: "post",
      };
      return;
    }
    state.pending = { type: "upgrade", tile: index, cost: landPrice(player, g.up[prop.level]), level: prop.level };
    return;
  }
  if (player.spirit === "earth" && !prop.mortgaged && prop.level <= 1) {
    const prev = state.players[prop.owner];
    prop.owner = player.id;
    pushLog(state, `土地公帮${player.name}收下了${prev.name}的${tileLabel(tile)}。`);
    state.pending = {
      type: "info",
      title: "土地公",
      text: `${tileLabel(tile)}被土地公转到你名下。`,
      tone: "good",
      then: "post",
    };
    return;
  }
  const owner = state.players[prop.owner];
  if (prop.mortgaged) {
    state.pending = {
      type: "info",
      title: "抵押中",
      text: `${owner.name}的${tileLabel(tile)}正在抵押，这次不收过路费。`,
      tone: "neutral",
      then: "post",
    };
    return;
  }
  const amount = payerToll(player, tollOf(state, index));
  if (amount <= 0) {
    pushLog(state, `${player.name} 有财神附身，免掉了${tileLabel(tile)}的过路费。`);
    state.pending = {
      type: "info",
      title: "财神",
      text: "财神护体，这次不用付过路费。",
      tone: "good",
      then: "post",
    };
    return;
  }
  if (player.freeTolls > 0 && amount > 0) {
    player.freeTolls -= 1;
    pushLog(state, `${player.name} 用免费卡抵消了${tileLabel(tile)}的过路费 ${amount.toLocaleString("zh-CN")} 元。`);
    state.pending = {
      type: "info",
      title: "免费卡",
      text: `免费卡抵消了应付给${owner.name}的 ${amount.toLocaleString("zh-CN")} 元过路费。`,
      tone: "good",
      then: "post",
    };
    return;
  }
  state.pending = { type: "toll", tile: index, amount, to: owner.id };
}

function pumpQueue(state) {
  if (!state.payQueue) return;
  while (state.payQueue.length) {
    const job = state.payQueue[0];
    const player = state.players[job.playerId];
    if (!player || player.bankrupt || job.amount <= 0) {
      state.payQueue.shift();
      continue;
    }
    const r = tryPay(state, player, job.amount, job.creditorId ?? null);
    if (r === "raise") {
      state.resume = "queue";
      return;
    }
    state.payQueue.shift();
    if (job.amount > 0) pushLog(state, `${player.name} 缴税 ${job.amount.toLocaleString("zh-CN")} 元。`);
  }
  state.payQueue = null;
  state.resume = null;
}

function onResume(state) {
  if (state.pending || state.over) return;
  const hook = state.resume;
  state.resume = null;
  if (hook === "landing") {
    if (!current(state).bankrupt && state.beganTurn) settleLanding(state);
  } else if (hook === "bombInfo") {
    if (!current(state).bankrupt && !state.over) {
      state.pending = {
        type: "info",
        title: "被送进医院",
        text: "付清了治疗费。下一回合无法行动，也可以在那时交 800 元提前出院。",
        tone: "bad",
        then: "post",
      };
    }
  } else if (hook === "queue") {
    state.resume = "queue";
    pumpQueue(state);
  }
}

function applyFate(state, fate) {
  const player = current(state);
  state.pending = null;
  pushLog(state, `命运「${fate.title}」：${fate.text}`);
  switch (fate.effect) {
    case "cash":
      if (fate.amount >= 0) player.cash += fate.amount;
      else tryPay(state, player, -fate.amount, null);
      break;
    case "points":
      player.points += fate.amount;
      break;
    case "steps": {
      const move = movePlayer(state, player, fate.amount);
      move.faces = null;
      state.lastMove = move;
      break;
    }
    case "card": {
      const id = pick(state, Object.keys(CARDS));
      giveCard(state, player, id);
      break;
    }
    case "deposit":
      if (player.deposit > 0) {
        const g = Math.floor(player.deposit * 0.1) + 200;
        player.deposit += g;
        pushLog(state, `${player.name} 的存款额外增加 ${g.toLocaleString("zh-CN")} 元。`);
      } else {
        player.cash += 500;
        pushLog(state, `${player.name} 没有存款，改得 500 元现金。`);
      }
      break;
    case "upgrade": {
      const owned = [];
      for (let i = 0; i < TILES.length; i++) {
        const prop = state.props[i];
        if (prop && prop.owner === player.id && !prop.mortgaged && prop.level < 3) owned.push(i);
      }
      if (!owned.length) {
        player.cash += 800;
        pushLog(state, `没有可升级的地，改得 800 元。`);
      } else {
        const i = pick(state, owned);
        state.props[i].level += 1;
        pushLog(state, `${tileLabel(TILES[i])} 免费升到${LEVEL_NAMES[state.props[i].level]}。`);
      }
      break;
    }
    case "hospital": {
      const from = player.pos;
      player.pos = findTile("hospital");
      player.detained = 1;
      player.detainWhere = "hospital";
      state.needLanding = false;
      state.lastMove = { path: [from, player.pos], events: [], playerId: player.id, teleport: player.pos, jump: true };
      state.pending = {
        type: "info",
        title: "去医院",
        text: "身体不适，已被送到医院。下回合无法行动。",
        tone: "bad",
        then: "post",
      };
      break;
    }
    case "mix":
      player.points += 8;
      player.cash += 600;
      break;
    case "vehicle":
      grantVehicle(state, player, fate.vehicle);
      break;
    default:
      break;
  }
}

function applyNews(state, news) {
  state.pending = null;
  state.headline = news.title;
  pushLog(state, `新闻「${news.title}」：${news.text}`);
  switch (news.effect) {
    case "stockUp":
      for (const s of state.stocks) {
        const prev = s.price;
        s.price = Math.min(480, Math.round(s.price * (1.16 + rand(state) * 0.1)));
        s.change = s.price - prev;
      }
      break;
    case "stockDown":
      for (const s of state.stocks) {
        const prev = s.price;
        s.price = Math.max(12, Math.round(s.price * (0.72 + rand(state) * 0.08)));
        s.change = s.price - prev;
      }
      break;
    case "build": {
      let n = 0;
      for (let i = 0; i < TILES.length; i++) {
        const prop = state.props[i];
        if (prop && prop.owner != null && !prop.mortgaged && prop.level < 3) {
          prop.level += 1;
          n += 1;
        }
      }
      pushLog(state, n ? `全城 ${n} 处房产升了一级。` : "城里没有可升级的房产。");
      break;
    }
    case "bonus":
      for (const p of livingPlayers(state)) p.cash += 1500;
      break;
    case "tax": {
      const ids = livingPlayers(state).map((p) => p.id);
      const ordered = ids.filter((id) => id !== state.current).concat(state.current);
      state.payQueue = ordered
        .map((id) => ({
          playerId: id,
          amount: Math.round(state.players[id].cash * 0.1),
          creditorId: null,
        }))
        .filter((j) => j.amount >= 100);
      pumpQueue(state);
      break;
    }
    case "boom":
      state.tollMul = 2;
      state.tollLeft = 3;
      break;
    case "slump":
      state.tollMul = 0.5;
      state.tollLeft = 3;
      break;
    case "rate":
      state.interestRate = 0.05;
      break;
    case "demolish": {
      const builds = [];
      for (let i = 0; i < TILES.length; i++) {
        const prop = state.props[i];
        if (prop && prop.owner != null && !prop.mortgaged && prop.level > 0) builds.push(i);
      }
      builds.sort((a, b) => state.props[b].level - state.props[a].level || b - a);
      const hit = builds.slice(0, 2);
      for (const i of hit) {
        state.props[i].level -= 1;
        pushLog(state, `${tileLabel(TILES[i])} 被拆迁，降为${LEVEL_NAMES[state.props[i].level]}。`);
      }
      if (!hit.length) pushLog(state, "没有可拆迁的建筑。");
      break;
    }
    case "points":
      for (const p of livingPlayers(state)) p.points += 10;
      break;
    case "moto":
      for (const p of livingPlayers(state)) {
        if ((p.vehicle || "foot") === "foot") grantVehicle(state, p, "moto");
      }
      break;
    case "car": {
      const lead = livingPlayers(state).slice().sort((a, b) => totalAssets(state, b) - totalAssets(state, a))[0];
      if (lead) grantVehicle(state, lead, "car");
      break;
    }
    default:
      break;
  }
}

function validItemTile(state, tile) {
  if (tile == null || tile < 0 || tile >= BOARD_LEN) return false;
  if (TILES[tile].kind === "start") return false;
  if (state.items.some((it) => it.tile === tile)) return false;
  return true;
}

function validateTarget(state, cardId, target, player) {
  if (cardId === "remote") {
    if (state.hasRolled) return "已经掷过骰子了";
    const range = diceRange(state, player);
    if (typeof target !== "number" || target < range.min || target > range.max) return "点数不在可掷范围内";
    return "";
  }
  if (cardId === "block" || cardId === "mine" || cardId === "bomb") {
    if (!validItemTile(state, target)) return "这个格子不能放道具";
    if (state.items.length >= 8) return "地图上的道具太多了";
    return "";
  }
  if (cardId === "equal" || cardId === "audit") {
    const other = state.players[target];
    if (!other || other.bankrupt || other.id === player.id) return "要选另一名玩家";
    return "";
  }
  if (cardId === "turtle" || cardId === "reverse") {
    const other = state.players[target];
    if (!other || other.bankrupt) return "要选一名仍在场的玩家";
    return "";
  }
  if (cardId === "banish") {
    const other = state.players[target];
    if (!other || other.bankrupt) return "要选一名仍在场的玩家";
    if (!BAD_SPIRITS.includes(other.spirit)) return "对方没有可送走的恶神";
    return "";
  }
  if (cardId === "buy") {
    const tile = TILES[target];
    const prop = state.props[target];
    if (!tile || tile.kind !== "property" || !prop) return "要选一处地产";
    if (prop.mortgaged) return "抵押中的地不能买";
    if (prop.owner === player.id) return "这已经是你的地";
    if (prop.owner != null && prop.level > 0) return "只能收购还没盖房子的空地";
    const price = prop.owner == null ? GROUPS[tile.group].land : Math.floor(GROUPS[tile.group].land * 1.5);
    if (!canSpend(player, price)) return "现金和存款不够";
    return "";
  }
  if (cardId === "wreck") {
    const prop = state.props[target];
    if (!prop || prop.owner == null || prop.owner === player.id) return "要选别人的房产";
    if (prop.mortgaged || prop.level <= 0) return "这里没有可拆的房子";
    return "";
  }
  if (cardId === "monster") {
    if (state.monster) return "城里已经有一只怪兽了";
    return "";
  }
  return "";
}

export function useCard(state, uid, target) {
  const player = current(state);
  if (state.over || player.bankrupt) return { ok: false, reason: "对局已经结束" };
  if (!state.beganTurn || state.pending) return { ok: false, reason: "现在不能用卡" };
  if (state.cardsUsed >= MAX_CARDS_PER_TURN) return { ok: false, reason: "本回合最多使用 3 张卡" };
  const idx = player.cards.findIndex((c) => c.uid === uid);
  if (idx < 0) return { ok: false, reason: "手里没有这张卡" };
  const cardId = player.cards[idx].id;
  const spec = CARDS[cardId];
  const problem = validateTarget(state, cardId, target, player);
  if (problem) return { ok: false, reason: problem };
  player.cards.splice(idx, 1);
  state.cardsUsed += 1;
  let extra = "";
  if (cardId === "remote") {
    state.forcedRoll = target;
    extra = `下次将前进 ${target} 点。`;
  } else if (cardId === "block" || cardId === "mine" || cardId === "bomb") {
    const kind = cardId === "block" ? "roadblock" : cardId;
    state.items.push({ tile: target, kind, ownerId: player.id });
    extra = `放在了${tileLabel(TILES[target])}。`;
  } else if (cardId === "equal") {
    const other = state.players[target];
    const sum = player.cash + other.cash;
    player.cash = Math.floor(sum / 2);
    other.cash = sum - player.cash;
    extra = `与${other.name}平均现金，你现在有 ${player.cash.toLocaleString("zh-CN")} 元。`;
  } else if (cardId === "free") {
    player.freeTolls += 1;
    extra = "下一次过路费可以免掉。";
  } else if (cardId === "audit") {
    const other = state.players[target];
    const tax = other.cash > 0 ? Math.max(200, Math.round(other.cash * 0.15)) : 0;
    if (tax <= 0) extra = `${other.name}没有现金可查。`;
    else {
      extra = `向${other.name}征收 ${tax.toLocaleString("zh-CN")} 元。`;
      tryPay(state, other, tax, player.id);
    }
  } else if (cardId === "buy") {
    const tile = TILES[target];
    const prop = state.props[target];
    const price = prop.owner == null ? GROUPS[tile.group].land : Math.floor(GROUPS[tile.group].land * 1.5);
    const seller = prop.owner;
    spend(state, player, price);
    if (seller != null && !state.players[seller].bankrupt) state.players[seller].cash += price;
    prop.owner = player.id;
    prop.mortgaged = false;
    prop.loan = 0;
    extra = `以 ${price.toLocaleString("zh-CN")} 元得到${tileLabel(tile)}。`;
  } else if (cardId === "wreck") {
    const prop = state.props[target];
    prop.level -= 1;
    const owner = state.players[prop.owner];
    extra = `${owner.name}的${tileLabel(TILES[target])}降为${LEVEL_NAMES[prop.level]}。`;
  } else if (cardId === "turtle") {
    state.players[target].turtle = Math.max(1, state.players[target].turtle);
    extra = `${state.players[target].name}下次只能掷一颗骰子。`;
  } else if (cardId === "reverse") {
    state.players[target].dir *= -1;
    const now = state.players[target].dir === 1 ? "顺时针" : "逆时针";
    extra = `${state.players[target].name}改为${now}行走。`;
  } else if (cardId === "monster") {
    state.monster = { pos: player.pos, dir: player.dir || 1, left: 4, ownerId: player.id };
    extra = "怪兽将在之后的回合里沿街拆房子。";
  } else if (cardId === "banish") {
    const other = state.players[target];
    const spec = SPIRITS[other.spirit];
    other.spirit = null;
    other.spiritLeft = 0;
    extra = `${spec?.name || "恶神"}离开了${other.name}。`;
  }
  pushLog(state, `${player.name} 使用「${spec.name}」。${extra}`);
  return { ok: true, reason: extra || `使用了${spec.name}` };
}

function playLottery(state, player) {
  if (!spend(state, player, LOTTERY_COST)) {
    note(state, "钱不够买彩票");
    return null;
  }
  const roll = rand(state);
  let prize = 0;
  let label = "谢谢惠顾";
  if (roll < 0.05) {
    prize = 5000;
    label = "头奖";
  } else if (roll < 0.2) {
    prize = 1500;
    label = "二奖";
  } else if (roll < 0.5) {
    prize = 500;
    label = "小奖";
  }
  player.cash += prize;
  pushLog(state, `${player.name} 花 ${LOTTERY_COST} 元买彩票，${label}${prize ? "，得 " + prize.toLocaleString("zh-CN") + " 元" : ""}。`);
  return { prize, label };
}

function settleRaise(state) {
  const pnd = state.pending;
  if (!pnd || pnd.type !== "raise") return;
  const player = state.players[pnd.playerId];
  if (player.cash < pnd.amount) {
    pnd.have = player.cash;
    return;
  }
  const { amount, creditorId, playerId } = pnd;
  state.pending = null;
  tryPay(state, state.players[playerId], amount, creditorId);
  if (state.payQueue?.length && state.payQueue[0].playerId === playerId) {
    state.payQueue.shift();
    pushLog(state, `${player.name} 缴清了 ${amount.toLocaleString("zh-CN")} 元。`);
  } else {
    pushLog(state, `${player.name} 付清了 ${amount.toLocaleString("zh-CN")} 元。`);
  }
  onResume(state);
}

export function upgradeOwned(state, tileIndex) {
  if (!state.beganTurn || state.pending || state.over) return { ok: false, reason: "现在不能升级" };
  if ((state.upgradesThisTurn || 0) >= 1) return { ok: false, reason: "本回合已经加盖过一处" };
  const player = current(state);
  const prop = state.props[tileIndex];
  const tile = TILES[tileIndex];
  if (!tile || tile.kind !== "property" || !prop || prop.owner !== player.id || prop.mortgaged || prop.level >= 3) {
    return { ok: false, reason: "这处地产不能升级" };
  }
  const cost = landPrice(player, GROUPS[tile.group].up[prop.level]);
  if (!spend(state, player, cost)) return { ok: false, reason: "钱不够升级" };
  prop.level += 1;
  state.upgradesThisTurn = 1;
  pushLog(state, `${player.name} 加盖${tileLabel(tile)}，现在是${LEVEL_NAMES[prop.level]}。`);
  return { ok: true, cost };
}

export function canManage(state) {
  const player = current(state);
  return !!(
    state.beganTurn &&
    !state.over &&
    !state.pending &&
    !player.bankrupt &&
    player.human
  );
}

export function manageAsset(state, action) {
  if (!canManage(state)) return { ok: false, reason: "现在不能整理资产" };
  const player = current(state);
  if (action.kind === "mortgage" || action.kind === "down") {
    const opt = liquidationOptions(state, player.id).find(
      (o) => o.kind === action.kind && o.tile === action.tile,
    );
    if (!opt) return { ok: false, reason: "这处地产不能这样处理" };
    applyLiquidation(state, player, opt);
    return { ok: true };
  }
  if (action.kind === "upgrade") return upgradeOwned(state, action.tile);
  if (action.kind === "redeem") {
    const prop = state.props[action.tile];
    if (!prop || prop.owner !== player.id || !prop.mortgaged) return { ok: false, reason: "这处地没有抵押" };
    const cost = Math.floor(prop.loan * 1.2);
    if (!spend(state, player, cost)) return { ok: false, reason: "钱不够赎回" };
    prop.mortgaged = false;
    prop.loan = 0;
    pushLog(state, `${player.name} 赎回了${tileLabel(TILES[action.tile])}，花费 ${cost.toLocaleString("zh-CN")} 元。`);
    return { ok: true };
  }
  return { ok: false, reason: "未知操作" };
}

export function applyDecision(state, decision) {
  if (state.over) return;
  const pnd = state.pending;
  if (!pnd) return;
  const actorId = pnd.playerId != null ? pnd.playerId : state.current;
  const player = state.players[actorId];
  const act = decision?.act;

  if (pnd.type === "detain") {
    const who = current(state);
    if (act === "bail") {
      if (!spend(state, who, pnd.bail)) {
        note(state, "现金和存款不够交保释金");
        return;
      }
      who.detained = 0;
      who.detainWhere = null;
      state.pending = null;
      pushLog(state, `${who.name} 支付 ${pnd.bail.toLocaleString("zh-CN")} 元，提前离开${pnd.where}。`);
    } else {
      who.detained = Math.max(0, who.detained - 1);
      pushLog(state, `${who.name} 在${pnd.where}度过了这一回合。`);
      state.pending = null;
      endTurn(state);
    }
    return;
  }

  if (pnd.type === "info") {
    const then = pnd.then;
    state.pending = null;
    if (then === "end") endTurn(state);
    return;
  }

  if (pnd.type === "fate" && act === "ack") {
    const fate = FATES.find((f) => f.id === pnd.fateId) || FATES[0];
    applyFate(state, fate);
    return;
  }

  if (pnd.type === "news" && act === "ack") {
    const news = NEWS.find((f) => f.id === pnd.newsId) || NEWS[0];
    applyNews(state, news);
    return;
  }

  if (pnd.type === "buy") {
    state.pending = null;
    if (act === "yes") {
      const tile = TILES[pnd.tile];
      const prop = state.props[pnd.tile];
      if (prop.owner == null && spend(state, player, pnd.price)) {
        prop.owner = player.id;
        prop.level = 0;
        prop.mortgaged = false;
        prop.loan = 0;
        pushLog(state, `${player.name} 以 ${pnd.price.toLocaleString("zh-CN")} 元买入${tileLabel(tile)}。`);
      } else if (act === "yes") note(state, "钱不够，没能买下");
    } else {
      pushLog(state, `${player.name} 放弃购买${tileLabel(TILES[pnd.tile])}。`);
    }
    return;
  }

  if (pnd.type === "upgrade") {
    state.pending = null;
    const prop = state.props[pnd.tile];
    if (act === "yes" && prop && prop.owner === player.id && !prop.mortgaged && prop.level < 3) {
      if (spend(state, player, pnd.cost)) {
        prop.level += 1;
        pushLog(state, `${player.name} 把${tileLabel(TILES[pnd.tile])}升级为${LEVEL_NAMES[prop.level]}。`);
      } else note(state, "钱不够升级");
    }
    return;
  }

  if (pnd.type === "redeem") {
    state.pending = null;
    const prop = state.props[pnd.tile];
    if (act === "yes" && prop && prop.mortgaged) {
      if (spend(state, player, pnd.cost)) {
        prop.mortgaged = false;
        prop.loan = 0;
        pushLog(state, `${player.name} 赎回了${tileLabel(TILES[pnd.tile])}。`);
      } else note(state, "钱不够赎回");
    }
    return;
  }

  if (pnd.type === "toll" || pnd.type === "tax") {
    const amount = pnd.amount;
    const to = pnd.to ?? null;
    const label = pnd.type === "toll" ? `${tileLabel(TILES[pnd.tile])}过路费` : "税款";
    state.pending = null;
    const r = tryPay(state, player, amount, to);
    if (r === "paid") pushLog(state, `${player.name} 支付${label} ${amount.toLocaleString("zh-CN")} 元。`);
    return;
  }

  if (pnd.type === "raise") {
    if (act === "bankrupt") {
      declareBankrupt(state, player.id, pnd.creditorId);
      return;
    }
    if (act === "liquidate" && decision.option) {
      applyLiquidation(state, player, decision.option);
      settleRaise(state);
      return;
    }
    if (act === "pay") settleRaise(state);
    return;
  }

  if (pnd.type === "bank" || pnd.type === "stock") {
    if (act === "deposit") {
      const amount = Math.min(player.cash, Math.max(0, decision.amount | 0));
      if (amount > 0) {
        player.cash -= amount;
        player.deposit += amount;
        pushLog(state, `${player.name} 存入 ${amount.toLocaleString("zh-CN")} 元。`);
      }
      pnd.visits = (pnd.visits || 0) + 1;
      return;
    }
    if (act === "withdraw") {
      const amount = Math.min(player.deposit, Math.max(0, decision.amount | 0));
      if (amount > 0) {
        player.deposit -= amount;
        player.cash += amount;
        pushLog(state, `${player.name} 取出 ${amount.toLocaleString("zh-CN")} 元。`);
      }
      pnd.visits = (pnd.visits || 0) + 1;
      return;
    }
    if (act === "buyStock") {
      const s = state.stocks.find((x) => x.id === decision.stockId);
      const qty = Math.max(1, decision.qty | 0);
      if (s && spend(state, player, s.price * qty)) {
        player.shares[s.id] = (player.shares[s.id] || 0) + qty;
        const meta = STOCKS.find((x) => x.id === s.id);
        pushLog(state, `${player.name} 买入${meta.name} ${qty} 股。`);
        if (pnd.type === "stock") pnd.traded = true;
      } else note(state, "钱不够买股票");
      return;
    }
    if (act === "sellStock") {
      const s = state.stocks.find((x) => x.id === decision.stockId);
      const have = player.shares[s.id] || 0;
      const qty = Math.min(have, Math.max(1, decision.qty | 0));
      if (s && qty > 0) {
        player.shares[s.id] = have - qty;
        const gain = qty * s.price;
        player.cash += gain;
        const meta = STOCKS.find((x) => x.id === s.id);
        pushLog(state, `${player.name} 卖出${meta.name} ${qty} 股，得 ${gain.toLocaleString("zh-CN")} 元。`);
        if (pnd.type === "stock") pnd.traded = true;
      }
      return;
    }
    if (act === "done") state.pending = null;
    return;
  }

  if (pnd.type === "shop") {
    if (act === "buyVehicle") {
      const kind = decision.vehicle === "car" ? "car" : "moto";
      const spec = VEHICLES[kind];
      const rank = { foot: 0, moto: 1, car: 2 };
      if (rank[player.vehicle || "foot"] >= rank[kind]) {
        note(state, `已经有${vehicleOf(player.vehicle).name}了`);
        return;
      }
      if (player.points < spec.cost) {
        note(state, "点券不够");
        return;
      }
      player.points -= spec.cost;
      grantVehicle(state, player, kind);
      pushLog(state, `${player.name} 用 ${spec.cost} 点券买下${spec.name}。`);
      return;
    }
    if (act === "buy") {
      const item = state.shop.find((s) => s.id === decision.cardId && !s.sold);
      const spec = CARDS[decision.cardId];
      if (!item || !spec) return;
      if (player.cards.length >= HAND_LIMIT) {
        note(state, "手牌已满");
        return;
      }
      if (player.points < spec.cost) {
        note(state, "点券不够");
        return;
      }
      player.points -= spec.cost;
      item.sold = true;
      player.cards.push({ uid: `c${state.nextUid++}`, id: spec && decision.cardId });
      pushLog(state, `${player.name} 用 ${spec.cost} 点券买了「${spec.name}」。`);
      return;
    }
    if (act === "sell") {
      const idx = player.cards.findIndex((c) => c.uid === decision.uid);
      if (idx < 0) return;
      const spec = CARDS[player.cards[idx].id];
      player.cards.splice(idx, 1);
      const gain = Math.max(1, Math.floor(spec.cost / 2));
      player.points += gain;
      pushLog(state, `${player.name} 把「${spec.name}」卖回店里，得 ${gain} 点券。`);
      return;
    }
    if (act === "done") state.pending = null;
    return;
  }

  if (pnd.type === "lottery") {
    if (act === "play") {
      const result = playLottery(state, player);
      if (!result) return;
      state.pending = { type: "lotteryResult", plays: 1, ...result };
    } else state.pending = null;
    return;
  }

  if (pnd.type === "lotteryResult") {
    if (act === "again" && pnd.plays < 3) {
      const result = playLottery(state, player);
      if (!result) return;
      state.pending = { type: "lotteryResult", plays: pnd.plays + 1, ...result };
    } else state.pending = null;
    return;
  }
}

export function listTargets(state, cardId) {
  const player = current(state);
  if (cardId === "remote") {
    const range = diceRange(state, player);
    const out = [];
    for (let n = range.min; n <= range.max; n++) out.push({ value: n, label: `${n} 点` });
    return out;
  }
  if (cardId === "block" || cardId === "mine" || cardId === "bomb") {
    const out = [];
    for (let i = 0; i < BOARD_LEN; i++) {
      if (TILES[i].kind === "start") continue;
      if (state.items.some((it) => it.tile === i)) continue;
      out.push({ value: i, label: tileLabel(TILES[i]) });
    }
    return out;
  }
  if (cardId === "equal" || cardId === "audit") {
    return livingPlayers(state)
      .filter((p) => p.id !== player.id)
      .map((p) => ({ value: p.id, label: `${p.emoji} ${p.name}　现金 ${p.cash.toLocaleString("zh-CN")}` }));
  }
  if (cardId === "turtle" || cardId === "reverse") {
    return livingPlayers(state).map((p) => ({
      value: p.id,
      label: `${p.emoji} ${p.name}${p.id === player.id ? "（自己）" : ""}　${p.dir === 1 ? "顺时针" : "逆时针"}`,
    }));
  }
  if (cardId === "banish") {
    return livingPlayers(state)
      .filter((p) => BAD_SPIRITS.includes(p.spirit))
      .map((p) => ({ value: p.id, label: `${p.emoji} ${p.name} · ${SPIRITS[p.spirit].name}` }));
  }
  if (cardId === "buy") {
    const out = [];
    for (let i = 0; i < BOARD_LEN; i++) {
      const tile = TILES[i];
      const prop = state.props[i];
      if (tile.kind !== "property" || !prop || prop.mortgaged || prop.owner === player.id) continue;
      if (prop.owner != null && prop.level > 0) continue;
      const price = prop.owner == null ? GROUPS[tile.group].land : Math.floor(GROUPS[tile.group].land * 1.5);
      const who = prop.owner == null ? "无主" : state.players[prop.owner].name;
      out.push({ value: i, label: `${tileLabel(tile)} · ${who} · ${price.toLocaleString("zh-CN")} 元` });
    }
    return out;
  }
  if (cardId === "wreck") {
    const out = [];
    for (let i = 0; i < BOARD_LEN; i++) {
      const prop = state.props[i];
      if (!prop || prop.owner == null || prop.owner === player.id || prop.mortgaged || prop.level <= 0) continue;
      out.push({
        value: i,
        label: `${tileLabel(TILES[i])} · ${state.players[prop.owner].name} · ${LEVEL_NAMES[prop.level]}`,
      });
    }
    return out;
  }
  return [];
}

export function canRoll(state) {
  const player = current(state);
  return !!(
    state.beganTurn &&
    !state.hasRolled &&
    !state.pending &&
    !state.needLanding &&
    !state.over &&
    !player.bankrupt
  );
}

export function canEnd(state) {
  return !!(
    state.beganTurn &&
    state.hasRolled &&
    !state.pending &&
    !state.needLanding &&
    !state.lastMove &&
    !state.over
  );
}

export function canPlayCards(state) {
  const player = current(state);
  return !!(
    state.beganTurn &&
    !state.pending &&
    !state.over &&
    !player.bankrupt &&
    state.cardsUsed < MAX_CARDS_PER_TURN &&
    (canRoll(state) || canEnd(state))
  );
}

/** Run pending resolutions with a synchronous decider. Used by AI and the sim. */
export function resolveAll(state, decideFn, limit = 48) {
  let guard = 0;
  while (guard++ < limit && !state.over && state.beganTurn) {
    state.lastMove = null;
    if (state.needLanding && !state.pending) settleLanding(state);
    if (!state.pending) break;
    const before = state.pending;
    const d = decideFn(state);
    if (!d) throw new Error(`AI 没有处理：${before.type}`);
    state.toast = "";
    applyDecision(state, d);
    if (state.pending === before && state.toast) {
      state.toast = "";
      if (before.type === "lottery" || before.type === "lotteryResult" || before.type === "shop" || before.type === "bank" || before.type === "stock") {
        state.pending = null;
      } else if (before.type === "detain") {
        applyDecision(state, { act: "serve" });
      } else {
        throw new Error(`决策没有推进：${before.type} ${d.act}`);
      }
    }
  }
  if (guard >= limit) throw new Error(`结算卡住：${state.pending && state.pending.type}`);
}

export function stockMeta(id) {
  return STOCKS.find((s) => s.id === id);
}

export { TILES, GROUPS, CARDS, LEVEL_NAMES, tileLabel, LOTTERY_COST, HAND_LIMIT, VEHICLES, vehicleOf, maxDiceOf };
