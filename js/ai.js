/** Heuristic opponents. Decisions are deterministic so a saved game stays stable. */

import { BOARD_LEN, CARDS, GROUPS, LANDMARKS, LARGE_BUILDINGS, TILES, VEHICLES, exitBack, exitForward, isExitTile, landCost, maxLevelOf, neighborsOf, upgradeCost } from "./data.js";
import { INNER_LEN, INNER_START, OUTER_LEN } from "./util.js";
import {
  allowedDice,
  canPlayCards,
  canSpend,
  computeToll,
  current,
  diceRange,
  setDicePick,
  endTurn,
  liquidationOptions,
  landPrice,
  upgradeOwned,
  livingPlayers,
  lotProp,
  listTargets,
  previewPosition,
  resolveAll,
  rollAndMove,
  setProgress,
  startTurn,
  tollOf,
  totalAssets,
  useCard,
} from "./engine.js";

function cameFromTile(pos, from, dir) {
  const nbs = neighborsOf(pos);
  if (isExitTile(pos)) {
    if (from != null && nbs.includes(from)) return from;
    return exitBack(pos) ?? pos;
  }
  if (from != null && nbs.includes(from)) return from;
  if (pos < OUTER_LEN) {
    const prev = (pos + OUTER_LEN - 1) % OUTER_LEN;
    const next = (pos + 1) % OUTER_LEN;
    return dir < 0 ? next : prev;
  }
  const i = pos - INNER_START;
  const prev = INNER_START + ((i + INNER_LEN - 1) % INNER_LEN);
  const next = INNER_START + ((i + 1) % INNER_LEN);
  return dir < 0 ? next : prev;
}

function walkDefault(pos, from, dir, steps) {
  let p = pos;
  let f = from;
  for (let i = 0; i < steps; i++) {
    const nbs = neighborsOf(p);
    const back = cameFromTile(p, f, dir);
    let next;
    if (isExitTile(p)) next = exitForward(p) ?? p;
    else if (isExitTile(f) && (p === LANDMARKS.hospital.join || p === LANDMARKS.jail.join)) {
      next = dir < 0 ? (p + OUTER_LEN - 1) % OUTER_LEN : (p + 1) % OUTER_LEN;
    } else if (dir < 0 && i === 0 && nbs.includes(back)) next = back;
    else {
      const forward = nbs.filter((n) => n !== back && !isExitTile(n));
      const opts = forward.length ? forward : nbs.filter((n) => !isExitTile(n));
      next = opts.find((n) => (p < OUTER_LEN ? n < OUTER_LEN : n >= OUTER_LEN && n < 96)) ?? opts[0] ?? p;
    }
    f = p;
    p = next;
  }
  return p;
}

function reserveOf(persona) {
  if (persona === "aggressive") return 1200;
  if (persona === "careful") return 6800;
  if (persona === "gambler") return 1800;
  return 3400;
}

function funds(player) {
  return player.cash + player.deposit;
}

export function wantBuy(state, player, tileIndex, price) {
  if (!canSpend(player, price)) return false;
  const after = funds(player) - price;
  const set = setProgress(state, tileIndex, player.id);
  const completes = set.total > 1 && set.n === set.total;
  if (completes && after >= 300) return true;
  const persona = player.persona;
  if (persona === "careful") return after >= 6800 || (price <= 2200 && after >= 4500);
  if (persona === "aggressive") return after >= 700;
  if (persona === "gambler") return after >= 1400 && price <= 6800;
  return after >= 2400;
}

function wantUpgrade(state, player, tileIndex, cost, level) {
  if (!canSpend(player, cost)) return false;
  const after = funds(player) - cost;
  const set = setProgress(state, tileIndex, player.id);
  if (set.mono && after >= 600) return true;
  if (level === 0 && after >= reserveOf(player.persona) * 0.45) return true;
  if (player.persona === "careful") return after >= 7500;
  if (player.persona === "aggressive") return after >= 1000;
  if (player.persona === "gambler") return after >= 2200 && level < 2;
  return after >= 2800;
}

function scoreStop(state, player, index) {
  const tile = TILES[index];
  if (!tile) return 0;
  if (state.items.some((it) => it.tile === index && it.kind === "bomb")) return -90;
  if (state.items.some((it) => it.tile === index && it.kind === "mine")) return -35;
  if (tile.kind === "property") {
    const prop = lotProp(state, index);
    if (prop.owner == null) {
      return wantBuy(state, player, index, landCost(tile)) ? 16 + landCost(tile) / 350 : -4;
    }
    if (prop.owner === player.id) {
      if (prop.mortgaged) return 4;
      if (prop.level < maxLevelOf(tile)) return 14 + prop.level * 6;
      return 6;
    }
    if (tile.large) {
      if (prop.building === "hotel") return -18;
      return 4;
    }
    if (prop.mortgaged) return 5;
    return -tollOf(state, index) / 90;
  }
  if (tile.kind === "tax") return -16;
  if (tile.kind === "penalty") return -10;
  if (tile.kind === "bonus" || tile.kind === "cardtile" || tile.kind === "points" || tile.kind === "minigame") return 10;
  if (tile.kind === "magic") return 4;
  if (tile.kind === "lottery") return player.persona === "gambler" ? 14 : -3;
  if (tile.kind === "shop") return player.points >= 12 ? 12 : 1;
  if (tile.kind === "bank") return player.cash < reserveOf(player.persona) ? 14 : 6;
  if (tile.kind === "stock") return player.persona === "gambler" ? 11 : 4;
  if (tile.kind === "fate" || tile.kind === "news" || tile.kind === "chance" || tile.kind === "start") return 6;
  return 0;
}

function cardById(player, id) {
  return player.cards.find((c) => c.id === id) || null;
}

function others(state, player) {
  return livingPlayers(state).filter((p) => p.id !== player.id);
}

function bestRemote(state, player) {
  if (state.hasRolled || player.turtle > 0) return null;
  const card = cardById(player, "remote");
  if (!card) return null;
  const range = diceRange(state, player);
  let best = null;
  let sum = 0;
  let count = 0;
  for (let t = range.min; t <= range.max; t++) {
    const dest = previewPosition(state, player, t);
    const s = scoreStop(state, player, dest);
    sum += s;
    count += 1;
    if (!best || s > best.s) best = { t, s, dest };
  }
  const avg = sum / count;
  if (best && best.s >= avg + 12 && best.s >= 16) return { uid: card.uid, target: best.t };
  return null;
}

function pathLoss(state, player, sign) {
  let pos = player.pos;
  let from = player.from;
  let loss = 0;
  let hits = 0;
  const dir = player.dir * sign;
  for (let i = 0; i < 7; i++) {
    const next = walkDefault(pos, from, dir, 1);
    from = pos;
    pos = next;
    const prop = lotProp(state, pos);
    if (prop && prop.owner != null && prop.owner !== player.id && !prop.mortgaged) {
      loss += tollOf(state, pos);
      hits += 1;
    }
  }
  return { loss, hits };
}

function itemTargets(state, cardId) {
  return new Set(listTargets(state, cardId).map((t) => t.value));
}

function bestBlock(state, player) {
  const card = cardById(player, "block");
  if (!card) return null;
  const allowed = itemTargets(state, "block");
  let best = null;
  for (const other of others(state, player)) {
    for (let step = 2; step <= 9; step++) {
      const dest = previewPosition(state, other, step);
      if (!allowed.has(dest)) continue;
      const prop = lotProp(state, dest);
      if (!prop || prop.owner !== player.id || prop.mortgaged) continue;
      if (TILES[dest].kind === "start") continue;
      if (state.items.some((it) => it.tile === dest)) continue;
      const toll = tollOf(state, dest);
      if (!best || toll > best.toll) best = { dest, toll };
    }
  }
  if (best && best.toll >= 500) return { uid: card.uid, target: best.dest };
  return null;
}

function placeAhead(state, player, cardId, minStep, maxStep) {
  const card = cardById(player, cardId);
  if (!card || state.items.length >= 8) return null;
  const allowed = itemTargets(state, cardId);
  const foes = others(state, player).sort((a, b) => b.cash - a.cash);
  const foe = foes[0];
  if (!foe) return null;
  for (let step = minStep; step <= maxStep; step++) {
    let pos = foe.pos;
    let from = foe.from;
    let blocked = false;
    for (let i = 0; i < step; i++) {
      const next = walkDefault(pos, from, foe.dir, 1);
      from = pos;
      pos = next;
      if (state.items.some((it) => it.tile === pos && it.kind === "roadblock")) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    if (!allowed.has(pos)) continue;
    if (TILES[pos].kind === "start") continue;
    if (state.items.some((it) => it.tile === pos)) continue;
    const prop = lotProp(state, pos);
    if (prop && prop.owner === player.id) continue;
    return { uid: card.uid, target: pos };
  }
  for (const pos of allowed) {
    if (TILES[pos].kind === "start") continue;
    const prop = lotProp(state, pos);
    if (prop && prop.owner === player.id) continue;
    return { uid: card.uid, target: pos };
  }
  return null;
}

function bestWreck(state, player) {
  const card = cardById(player, "wreck");
  if (!card) return null;
  let best = null;
  for (let i = 0; i < TILES.length; i++) {
    const prop = state.props[i];
    if (!prop || prop.owner == null || prop.owner === player.id || prop.mortgaged || prop.level <= 0) continue;
    const toll = tollOf(state, i);
    const score = prop.level * 1000 + toll;
    if (!best || score > best.score) best = { i, score, level: prop.level };
  }
  if (!best) return null;
  if (best.level >= 2 || (best.level >= 1 && player.persona === "aggressive")) return { uid: card.uid, target: best.i };
  return null;
}

function bestLot(state, player) {
  const card = cardById(player, "buy");
  if (!card) return null;
  let best = null;
  for (let i = 0; i < TILES.length; i++) {
    const tile = TILES[i];
    const prop = state.props[i];
    if (tile.kind !== "property" || !prop || prop.mortgaged) continue;
    if (prop.owner === player.id) continue;
    if (prop.owner != null && prop.level > 0) continue;
    const raw = prop.owner == null ? landCost(tile) : Math.floor(landCost(tile) * 1.5);
    const price = landPrice(player, raw);
    if (!wantBuy(state, player, i, price)) continue;
    const set = setProgress(state, i, player.id);
    const score = (set.n === set.total ? 100000 : 0) + GROUPS[tile.group].land - price;
    if (!best || score > best.score) best = { i, score };
  }
  if (!best) return null;
  return { uid: card.uid, target: best.i };
}

function bestSummon(player) {
  const rank = { foot: 0, moto: 1, car: 2 };
  const have = rank[player.vehicle || "foot"] || 0;
  const car = cardById(player, "car");
  if (car && have < 2) return { uid: car.uid, target: null };
  const moto = cardById(player, "moto");
  if (moto && have < 1) return { uid: moto.uid, target: null };
  return null;
}

export function pickCard(state) {
  if (!canPlayCards(state)) return null;
  const player = current(state);
  const summon = bestSummon(player);
  if (summon) return summon;
  const foes = others(state, player);
  if (!foes.length) return null;

  const remote = bestRemote(state, player);
  if (remote) return remote;

  const poorGap = foes
    .map((f) => ({ f, gap: f.cash - player.cash }))
    .sort((a, b) => b.gap - a.gap)[0];
  const equal = cardById(player, "equal");
  if (equal && poorGap && poorGap.gap >= 4000) return { uid: equal.uid, target: poorGap.f.id };

  const wreck = bestWreck(state, player);
  if (wreck) return wreck;

  const audit = cardById(player, "audit");
  if (audit) {
    const richCash = foes.slice().sort((a, b) => b.cash - a.cash)[0];
    if (richCash && richCash.cash >= 7000) return { uid: audit.uid, target: richCash.id };
  }

  const block = bestBlock(state, player);
  if (block) return block;

  const lot = bestLot(state, player);
  if (lot) return lot;

  const free = cardById(player, "free");
  if (free && player.freeTolls <= 0 && !state.hasRolled) {
    const range = diceRange(state, player);
    let worst = 0;
    for (let t = range.min; t <= range.max; t++) {
      const dest = previewPosition(state, player, t);
      const prop = lotProp(state, dest);
      if (prop && prop.owner != null && prop.owner !== player.id && !prop.mortgaged) {
        worst = Math.max(worst, tollOf(state, dest));
      }
    }
    if (worst >= 1600) return { uid: free.uid, target: null };
  }

  const leader = foes.slice().sort((a, b) => totalAssets(state, b) - totalAssets(state, a))[0];
  const banish = cardById(player, "banish");
  if (banish) {
    const victims = livingPlayers(state).filter((p) => ["poverty", "badluck", "confusion"].includes(p.spirit));
    victims.sort((a, b) => (a.id === player.id ? -1 : 1));
    if (victims.length) return { uid: banish.uid, target: victims[0].id };
  }

  const turtle = cardById(player, "turtle");
  if (turtle && leader && leader.turtle <= 0 && totalAssets(state, leader) > totalAssets(state, player) * 1.12) {
    return { uid: turtle.uid, target: leader.id };
  }

  const reverse = cardById(player, "reverse");
  if (reverse) {
    const ahead = pathLoss(state, player, 1);
    const back = pathLoss(state, player, -1);
    if (ahead.loss > back.loss + 900) return { uid: reverse.uid, target: player.id };
    if (leader) {
      const threat = pathLoss(state, leader, 1);
      if (threat.hits >= 2 && threat.loss >= 1200) return { uid: reverse.uid, target: leader.id };
    }
  }

  if (player.persona !== "careful" || (leader && totalAssets(state, leader) > totalAssets(state, player) * 1.4)) {
    const bomb = placeAhead(state, player, "bomb", 3, 8);
    if (bomb && player.persona !== "careful") return bomb;
    const mine = placeAhead(state, player, "mine", 2, 7);
    if (mine && player.persona === "aggressive") return mine;
  }

  const missile = cardById(player, "missile");
  if (missile && leader) return { uid: missile.uid, target: leader.id };
  const sleep = cardById(player, "sleep");
  if (sleep && leader) return { uid: sleep.uid, target: leader.id };
  const repay = cardById(player, "repay");
  if (repay) {
    const rich = foes.filter((f) => f.deposit >= 800).sort((a, b) => b.deposit - a.deposit)[0];
    if (rich) return { uid: repay.uid, target: rich.id };
  }
  const worker = cardById(player, "worker");
  if (worker) {
    const opts = listTargets(state, "worker");
    if (opts.length) return { uid: worker.uid, target: opts[0].value };
  }
  const nuke = cardById(player, "nuke");
  if (nuke && leader) return { uid: nuke.uid, target: leader.pos };
  const doll = cardById(player, "doll");
  if (doll && state.items.length) return { uid: doll.uid, target: null };
  const stay = cardById(player, "stay");
  if (stay && TILES[player.pos]?.kind === "lottery") return { uid: stay.uid, target: null };

  const monster = cardById(player, "monster");
  if (monster && !state.monster) {
    let levels = 0;
    for (const prop of state.props) {
      if (prop && prop.owner != null && prop.owner !== player.id && !prop.mortgaged) levels += prop.level;
    }
    const need = player.persona === "aggressive" ? 4 : 6;
    if (levels >= need) return { uid: monster.uid, target: null };
  }

  return null;
}

function maybeTrade(state, player) {
  const reserve = reserveOf(player.persona);
  if (player.persona === "gambler" || player.persona === "balanced") {
    const dip = state.stocks.slice().sort((a, b) => a.change - b.change)[0];
    if (dip && dip.change <= -4 && player.cash - dip.price >= reserve * 0.45) {
      return { act: "buyStock", stockId: dip.id, qty: 1 };
    }
  }
  if (player.persona === "gambler") {
    const up = state.stocks.slice().sort((a, b) => b.change - a.change)[0];
    if (up && up.change >= 10 && (player.shares[up.id] || 0) > 0) {
      return { act: "sellStock", stockId: up.id, qty: 1 };
    }
  }
  if (player.persona === "careful" && player.cash > reserve + 2500) {
    const cheap = state.stocks.slice().sort((a, b) => a.price - b.price)[0];
    if (cheap && cheap.price <= 92) return { act: "buyStock", stockId: cheap.id, qty: 1 };
  }
  return null;
}

function decideMoneyPlace(state, player, pnd) {
  if (!pnd.aiTraded) {
    const trade = maybeTrade(state, player);
    if (trade) {
      pnd.aiTraded = true;
      return trade;
    }
  }
  if (pnd.type === "bank") {
    const reserve = reserveOf(player.persona);
    const targetCash = Math.max(reserve, 8000);
    if (player.cash > targetCash + 4000) return { act: "deposit", amount: player.cash - targetCash };
    if (player.cash < targetCash && player.deposit > 0) {
      return { act: "withdraw", amount: Math.min(player.deposit, Math.max(1000, targetCash - player.cash)) };
    }
  }
  return { act: "done" };
}

function shopPrefs(persona) {
  if (persona === "aggressive") return ["nuke", "missile", "bomb", "wreck", "audit", "block", "mine", "monster", "remote"];
  if (persona === "careful") return ["free", "banish", "block", "remote", "turtle", "reverse", "buy", "stay"];
  if (persona === "gambler") return ["remote", "monster", "equal", "buy", "bomb", "missile"];
  return ["remote", "buy", "free", "wreck", "block", "turtle", "worker", "doll"];
}

export function decide(state) {
  const pnd = state.pending;
  if (!pnd) return { act: "ack" };
  const player = state.players[pnd.playerId != null ? pnd.playerId : state.current];

  switch (pnd.type) {
    case "detain":
      if (player.cash >= pnd.bail + Math.min(4000, reserveOf(player.persona))) return { act: "bail" };
      return { act: "serve" };
    case "buy":
    case "buyLarge":
      return { act: wantBuy(state, player, pnd.tile, pnd.price) ? "yes" : "no", building: pickLarge(state, player) };
    case "chooseLarge":
      return { act: "build", building: pickLarge(state, player) };
    case "researchPick": {
      const opts = pnd.options || [];
      const prefer = ["nuke", "teleport", "remote", "repay", "worker"];
      const cardId = prefer.find((id) => opts.includes(id)) || opts[0];
      return { act: "research", cardId };
    }
    case "fork":
      return { act: "fork", next: pickFork(state, pnd) };
    case "upgrade":
      return { act: wantUpgrade(state, player, pnd.tile, pnd.cost, pnd.level) ? "yes" : "no" };
    case "redeem": {
      const prop = lotProp(state, pnd.tile);
      const future = prop ? computeToll(state, pnd.tile, prop.level, player.id) : 0;
      if (future >= 400 && canSpend(player, pnd.cost) && funds(player) - pnd.cost >= 1500) return { act: "yes" };
      return { act: "no" };
    }
    case "toll":
    case "tax":
    case "info":
    case "fate":
    case "news":
      return { act: pnd.type === "toll" || pnd.type === "tax" ? "pay" : "ack" };
    case "magic": {
      const good = ["gainCards", "goodSpirit"];
      const bad = ["jail", "bankAll", "halfHand", "badSpirit"];
      const pool = player.persona === "aggressive" ? bad : good;
      return { act: "cast", spell: pool[Math.abs(player.id + (state.day || 1)) % pool.length] };
    }
    case "raise": {
      if (player.cash >= pnd.amount) return { act: "pay" };
      const gap = pnd.amount - player.cash;
      const opts = liquidationOptions(state, player.id).filter((o) => o.gain > 0);
      if (!opts.length) return { act: "bankrupt" };
      opts.sort((a, b) => {
        const sa = a.gain >= gap ? a.gain : 1000000 + (gap - a.gain);
        const sb = b.gain >= gap ? b.gain : 1000000 + (gap - b.gain);
        return sa - sb;
      });
      return { act: "liquidate", option: opts[0] };
    }
    case "bank":
    case "stock":
      return decideMoneyPlace(state, player, pnd);
    case "shop": {
      if ((pnd.buys || 0) >= 1) return { act: "done" };
      const rank = { foot: 0, moto: 1, car: 2 };
      const have = rank[player.vehicle || "foot"] || 0;
      const wantCar = player.points >= VEHICLES.car.cost + (player.persona === "careful" ? 8 : 0);
      const wantMoto = player.points >= VEHICLES.moto.cost + (player.persona === "careful" ? 6 : 0);
      const held = new Set(player.cards.map((c) => c.id));
      if (have < 2 && wantCar && !held.has("car")) {
        const item = state.shop.find((s) => s.id === "car" && !s.sold);
        if (item && player.cards.length < 8) {
          pnd.buys = 1;
          return { act: "buy", cardId: "car" };
        }
      }
      if (have < 1 && wantMoto && !held.has("moto") && !held.has("car")) {
        const item = state.shop.find((s) => s.id === "moto" && !s.sold);
        if (item && player.cards.length < 8) {
          pnd.buys = 1;
          return { act: "buy", cardId: "moto" };
        }
      }
      for (const id of shopPrefs(player.persona)) {
        const item = state.shop.find((s) => s.id === id && !s.sold);
        if (!item) continue;
        if (player.cards.length >= 8) break;
        if (player.points < CARDS[id].cost) continue;
        if (player.persona === "careful" && player.points - CARDS[id].cost < 4 && CARDS[id].cost > 14) continue;
        pnd.buys = 1;
        return { act: "buy", cardId: id };
      }
      return { act: "done" };
    }
    case "lottery": {
      const serial = (pnd.tickets || []).find((t) => !t.sold)?.serial;
      if (player.persona === "careful") return funds(player) > 28000 ? { act: "play", serial } : { act: "leave" };
      if (player.persona === "gambler" && canSpend(player, 800 + 500)) return { act: "play", serial };
      if (canSpend(player, 500) && player.cash > 12000) return { act: "play", serial };
      return { act: "leave" };
    }
    case "lotteryResult": {
      const serial = (pnd.tickets || []).find((t) => !t.sold)?.serial;
      if (pnd.plays >= 3) return { act: "leave" };
      if (player.persona === "gambler" && pnd.plays < 3 && player.cash > 4000) return { act: "again", serial };
      return { act: "leave" };
    }
    case "minigame":
      return { act: "auto" };
    case "magic":
      return { act: "cast", spell: "gainCards" };
    default:
      return { act: "ack" };
  }
}

export function aiFullTurn(state) {
  if (state.over) return;
  if (!state.beganTurn) startTurn(state);
  resolveAll(state, decide);
  if (state.over || !state.beganTurn) return;
  for (let i = 0; i < 2; i++) {
    const pick = pickCard(state);
    if (!pick) break;
    const res = useCard(state, pick.uid, pick.target);
    if (!res.ok) break;
    resolveAll(state, decide);
    if (state.over || !state.beganTurn) return;
  }
  if (!state.hasRolled && state.beganTurn && !state.over) {
    setDicePick(state, current(state), chooseDice(state));
    rollAndMove(state, state.forcedRoll);
    resolveAll(state, decide);
  }
  if (state.beganTurn && !state.over && !state.pending) aiDevelop(state);
  if (state.beganTurn && !state.over) endTurn(state);
}

function pickLarge(state, player) {
  const ownedLabs = state.props.filter((p) => p && p.owner === player.id && p.building === "lab").length;
  if (player.persona === "careful") return "temple";
  if (player.persona === "aggressive") return ownedLabs ? "hotel" : "lab";
  if (player.persona === "gambler") return "mall";
  return ownedLabs ? "securities" : "lab";
}

function pickFork(state, pnd) {
  const player = current(state);
  let best = pnd.options[0];
  let bestScore = -Infinity;
  for (const next of pnd.options) {
    const dest = previewPosition(state, player, pnd.remain, next);
    const s = scoreStop(state, player, dest);
    if (s > bestScore) {
      bestScore = s;
      best = next;
    }
  }
  return best;
}

export function chooseDice(state) {
  const player = current(state);
  const max = allowedDice(player);
  if (player.spirit === "confusion") return Math.max(1, Math.min(max, player.dicePick || 1));
  if (max <= 1) return 1;
  let best = 1;
  let bestScore = -Infinity;
  for (let n = 1; n <= max; n++) {
    let sum = 0;
    let count = 0;
    for (let t = n; t <= n * 6; t++) {
      sum += scoreStop(state, player, previewPosition(state, player, t));
      count += 1;
    }
    let score = sum / count;
    if (player.persona === "gambler") score += n * 0.55;
    if (player.persona === "careful") score -= (n - 1) * 0.7;
    if (player.persona === "aggressive") score += n * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = n;
    }
  }
  return best;
}

export function aiDevelop(state) {
  const player = current(state);
  let best = null;
  for (let i = 0; i < TILES.length; i++) {
    const prop = state.props[i];
    if (!prop || prop.owner !== player.id || prop.mortgaged || prop.level >= 3) continue;
    const cost = landPrice(player, upgradeCost(TILES[i], prop.level));
    if (!wantUpgrade(state, player, i, cost, prop.level)) continue;
    const score = TILES[i].large ? 800 + prop.level * 200 : computeToll(state, i, prop.level + 1, player.id);
    if (!best || score > best.score) best = { i, score };
  }
  if (best) upgradeOwned(state, best.i);
}

