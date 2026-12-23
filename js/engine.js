/** Rules engine. Mutates a plain JSON state. No DOM. */

import {
  BASE_INTEREST,
  BOARD_LEN,
  CARDS,
  FATES,
  GOOD_SPIRITS,
  GROUPS,
  HAND_LIMIT,
  LANDMARKS,
  LARGE_BUILDINGS,
  LARGE_MAX_LEVEL,
  LEVEL_NAMES,
  LOTTERY_COST,
  MAGIC_SPELLS,
  MAX_CARDS_PER_TURN,
  NEWS,
  PRICE_INDEX_DAYS,
  RESEARCH_CARDS,
  RESEARCH_ONLY_CARDS,
  PUBLIC_CARD_IDS,
  cardRarity,
  shopWeightOf,
  SALARY,
  SMALL_MAX_LEVEL,
  START_CASH,
  splitStartingFunds,
  BAD_SPIRITS,
  SPIRITS,
  pickCharacterLine,
  START_POINTS,
  STOCKS,
  TILES,
  VEHICLES,
  bailOf,
  findTile,
  exitBack,
  exitForward,
  exitStartOf,
  isExitTile,
  isLargeLot,
  isLotAnchor,
  landCost,
  lotIndexOf,
  MAIN_BOARD_LEN,
  levelName,
  maxDiceOf,
  maxLevelOf,
  neighborsOf,
  researchCardsFor,
  researchTurnsFor,
  talentOf,
  tileLabel,
  upgradeCost,
  vehicleOf,
} from "./data.js";
import { INNER_LEN, INNER_START, OUTER_LEN, pick, rand, randInt } from "./util.js";
import { minigameReward, minigameTitle, simulateMinigameScore } from "./minigame.js";

const TOLL_MULT = [0.55, 1.15, 2.4, 4.2, 6.4];

export function createGame(opts) {
  const seed = (opts.seed ?? (Date.now() % 2147483646)) | 0;
  const state = {
    v: 2,
    rngSeed: seed || 1,
    players: opts.players.map((c, id) => ({
      id,
      name: c.name,
      emoji: c.emoji,
      color: c.color,
      persona: c.persona || "balanced",
      human: !!c.human,
      look: c.look || c.id || "shu",
      sprite: c.sprite || "",
      bot: !!c.bot,
      cash: splitStartingFunds(opts.startingCash ?? opts.setup?.startingCash ?? START_CASH).cash,
      deposit: splitStartingFunds(opts.startingCash ?? opts.setup?.startingCash ?? START_CASH).deposit,
      points: START_POINTS,
      pos: 0,
      from: OUTER_LEN - 1,
      dir: 1,
      detained: 0,
      detainWhere: null,
      turtle: 0,
      turtleTurns: 0,
      freeTolls: 0,
      bankrupt: false,
      vehicle: "foot",
      dicePick: 1,
      spirit: null,
      spiritLeft: 0,
      cards: [],
      shares: { estate: 0, tech: 0, energy: 0 },
      researchCard: null,
      sleepwalk: 0,
      away: 0,
      awayKind: null,
      holdReturn: null,
    })),
    props: TILES.map((t) =>
      t.kind === "property" && (!t.large || t.index === t.lotId)
        ? { owner: null, level: 0, mortgaged: false, loan: 0, building: null, researchLeft: 0 }
        : null,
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
    spiritTriggerFx: null,
    spiritTriggerSeq: 0,
    upgradeFx: null,
    cutin: null,
    voiceCue: null,
    speech: null,
    speeches: [],
    speechSeq: 0,
    moveState: null,
    passedBank: false,
    priceIndex: 1,
    bombFx: null,
    cardFx: null,
    dog: null,
    spawnQueue: [],
    setup: opts.setup || null,
    lottery: { pool: 10000, sold: {}, nextDrawDay: 30, lastDraw: null },
  };
  for (const player of state.players) {
    if (talentOf(player) === "fu") giveCard(state, player, pick(state, PUBLIC_CARD_IDS));
  }
  ensureBoardSpirits(state);
  ensureDog(state);
  pushLog(state, "游戏开始。经过起点领取薪水，祝各位发财。");
  return state;
}

export function shopCost(player, spec) {
  const base = spec?.cost || 0;
  if (talentOf(player) === "fu") return Math.max(1, Math.round(base * 0.85));
  return base;
}

export function landPrice(player, cost, unowned = false) {
  let price = cost;
  if (player?.spirit === "fortune") price = Math.max(1, Math.round(price * 0.5));
  if (unowned && talentOf(player) === "shu") price = Math.max(1, Math.round(price * 0.9));
  return price;
}

function holdDays(player, where, base = 2) {
  let days = base;
  if ((where === "hospital" || where === "jail") && talentOf(player) === "lin") days = Math.max(1, days - 1);
  return days;
}

function payerToll(payer, amount) {
  if (!amount) return 0;
  if (payer?.spirit === "wealth") return 0;
  if (payer?.spirit === "poverty") return Math.round(amount * 2);
  return amount;
}

function occupiedSpawnTiles(state) {
  const taken = new Set();
  for (const spirit of state.boardSpirits || []) taken.add(spirit.tile);
  for (const item of state.items || []) taken.add(item.tile);
  if (state.dog && Number.isInteger(state.dog.pos)) taken.add(state.dog.pos);
  return taken;
}

function pickSpawnTile(state) {
  const taken = occupiedSpawnTiles(state);
  let guard = 0;
  while (guard++ < 80) {
    const tile = 1 + randInt(state, MAIN_BOARD_LEN - 1);
    if (!TILES[tile] || TILES[tile].kind === "start" || isExitTile(tile)) continue;
    if (taken.has(tile)) continue;
    return tile;
  }
  return null;
}

function stepsFromStart(tile) {
  const goal = Number(tile);
  if (goal === 0) return 0;
  const seen = new Set([0]);
  let frontier = [0];
  let dist = 0;
  while (frontier.length) {
    dist += 1;
    const next = [];
    for (const cur of frontier) {
      for (const n of neighborsOf(cur)) {
        if (seen.has(n)) continue;
        if (n === goal) return dist;
        seen.add(n);
        next.push(n);
      }
    }
    frontier = next;
  }
  return 99;
}

function pickDogSpawnTile(state, minSteps = 10) {
  const taken = occupiedSpawnTiles(state);
  const candidates = [];
  for (let tile = 1; tile < MAIN_BOARD_LEN; tile++) {
    if (!TILES[tile] || TILES[tile].kind === "start" || isExitTile(tile)) continue;
    if (taken.has(tile)) continue;
    if (stepsFromStart(tile) < minSteps) continue;
    candidates.push(tile);
  }
  if (!candidates.length) return pickSpawnTile(state) ?? 12;
  return candidates[randInt(state, candidates.length)];
}

function notifySpiritTrigger(state, player, spiritId, line, toastText) {
  if (!state || !player || !spiritId || !line) return;
  const spec = SPIRITS[spiritId];
  const toast = toastText || line;
  state.spiritTriggerSeq = (state.spiritTriggerSeq || 0) + 1;
  state.toast = toast;
  state.spiritTriggerFx = {
    playerId: player.id,
    id: spiritId,
    good: !!spec?.good,
    line,
    toast,
    at: state.spiritTriggerSeq,
  };
  state.voiceCue = { playerId: player.id, kind: "spiritTrigger", spirit: spiritId, line };
  pushLog(state, toast);
}

export const DOG_RESPAWN_DAYS = [12, 16];
export const SPIRIT_RESPAWN_DAYS = [10, 15];
export const MAX_BOARD_SPIRITS = 3;

function cooldownDays(state, kind) {
  const [min, max] = kind === "dog" ? DOG_RESPAWN_DAYS : SPIRIT_RESPAWN_DAYS;
  return min + randInt(state, max - min + 1);
}

function scheduleRespawn(state, entry) {
  state.spawnQueue = state.spawnQueue || [];
  const wait = cooldownDays(state, entry.kind);
  state.spawnQueue.push({
    kind: entry.kind,
    id: entry.id || null,
    readyDay: (state.day || 1) + wait,
  });
}

export function dismissDog(state) {
  if (!state.dog) return false;
  state.dog = null;
  scheduleRespawn(state, { kind: "dog" });
  return true;
}

export function dismissBoardSpirit(state, spirit) {
  if (!spirit) return false;
  const before = (state.boardSpirits || []).length;
  state.boardSpirits = (state.boardSpirits || []).filter((s) => s !== spirit);
  if (state.boardSpirits.length === before) return false;
  scheduleRespawn(state, { kind: "spirit", id: spirit.id });
  return true;
}

export function tickSpawnRespawns(state) {
  state.spawnQueue = state.spawnQueue || [];
  const remain = [];
  for (const job of state.spawnQueue) {
    if ((state.day || 1) < job.readyDay) {
      remain.push(job);
      continue;
    }
    const tile = pickSpawnTile(state);
    if (tile == null) {
      remain.push(job);
      continue;
    }
    if (job.kind === "dog") {
      if (state.dog) {
        remain.push(job);
        continue;
      }
      state.dog = { pos: tile, dir: 1 };
      pushLog(state, `恶犬又在${tileLabel(TILES[tile])}附近出没。`);
    } else if (job.kind === "spirit" && SPIRITS[job.id]) {
      state.boardSpirits = state.boardSpirits || [];
      if (state.boardSpirits.length >= MAX_BOARD_SPIRITS) {
        remain.push(job);
        continue;
      }
      state.boardSpirits.push({ id: job.id, tile });
      pushLog(state, `${SPIRITS[job.id].name}重新出现在${tileLabel(TILES[tile])}。`);
    }
  }
  state.spawnQueue = remain;
}

export function ensureBoardSpirits(state) {
  state.boardSpirits = state.boardSpirits || [];
  state.spawnQueue = state.spawnQueue || [];
  if (state.boardSpirits.length || state.spawnQueue.some((job) => job.kind === "spirit")) {
    tickSpawnRespawns(state);
    return;
  }
  const target = Math.min(MAX_BOARD_SPIRITS, 2 + (state.day % 2));
  const ids = Object.keys(SPIRITS);
  let guard = 0;
  while (state.boardSpirits.length < target && guard++ < 80) {
    const tile = pickSpawnTile(state);
    if (tile == null) break;
    state.boardSpirits.push({ id: ids[randInt(state, ids.length)], tile });
  }
}

const CAST_SPEAK_CARDS = new Set([
  "bomb", "mine", "turtle", "missile", "nuke", "wreck", "audit", "reverse",
  "sleep", "sleepwalk", "monster", "repay", "equal", "buy", "block", "teleport",
]);

export function emitSpeech(state, player, kind) {
  if (!state || !player || !kind) return null;
  if (player.bankrupt && kind !== "bankrupt") return null;
  const text = pickCharacterLine(player, kind, () => rand(state));
  if (!text) return null;
  state.speechSeq = (state.speechSeq || 0) + 1;
  const ev = {
    seq: state.speechSeq,
    playerId: player.id,
    kind,
    text,
    at: Date.now(),
  };
  state.speech = ev;
  state.speeches = [...(state.speeches || []).slice(-11), ev];
  return ev;
}

function possess(state, player, id) {
  const spec = SPIRITS[id];
  if (!spec) return;
  player.spirit = id;
  player.spiritLeft = spec.turns;
  if (id === "confusion") {
    player.sleepwalk = Math.max(player.sleepwalk || 0, spec.turns);
    clearTurtle(player);
    clearSleep(player);
  }
  state.spiritFx = { playerId: player.id, id, good: spec.good, at: state.log.length, line: spec.line, desc: spec.desc, turns: spec.turns };
  state.voiceCue = { playerId: player.id, kind: "spirit", spirit: id, line: spec.line };
  emitSpeech(state, player, spec.good ? "goodSpirit" : "badSpirit");
  const line = `${player.name} 被${spec.name}附身，持续 ${spec.turns} 回合。`;
  pushLog(state, line);
  state.toast = line;
}

/** HUD snapshot for the attached spirit. Empty once the spirit has left. */
export function pendingActorId(state) {
  const pnd = state?.pending;
  if (!pnd) return state?.current ?? 0;
  if (pnd.playerId != null) return pnd.playerId;
  return state.current;
}

export function isPublicPending(pending) {
  if (!pending) return false;
  if (pending.public || pending.global) return true;
  if (pending.type === "news") return true;
  if (pending.type === "lotteryDraw" || pending.type === "lotteryResult") return true;
  return false;
}

export function publicPendingKey(state) {
  const pnd = state?.pending;
  if (!pnd) return "";
  return [state.day, state.current, pnd.type, pnd.newsId || "", pnd.fateId || "", pnd.title || "", pnd.text || ""].join(":");
}

export function shouldShowPendingModal(state, you, online = false) {
  if (state?.over) return true;
  if (!state?.pending) return false;
  if (!online) return true;
  if (isPublicPending(state.pending)) return true;
  return pendingActorId(state) === you;
}

export function publicModalDismissedLocally(state, you, dismissedKey) {
  if (!state?.pending || !dismissedKey) return false;
  if (!isPublicPending(state.pending)) return false;
  if (pendingActorId(state) === you) return false;
  return dismissedKey === publicPendingKey(state);
}

export function spiritHudState(player) {
  const spec = player?.spirit ? SPIRITS[player.spirit] : null;
  if (!spec) return { id: null, name: null, desc: null, line: null, left: 0, good: null };
  return {
    id: spec.id,
    name: spec.name,
    desc: spec.desc,
    line: spec.line,
    left: Math.max(0, player.spiritLeft || 0),
    good: spec.good,
  };
}

export function clearDepartedSpiritFx(state) {
  const fx = state?.spiritFx;
  if (!fx) return;
  const player = state.players?.[fx.playerId];
  if (fx.banish) {
    if (!player?.spirit) return;
    state.spiritFx = null;
    return;
  }
  if (!player?.spirit || player.spirit !== fx.id) state.spiritFx = null;
}

function releaseSpirit(state, player) {
  if (!player) return;
  player.spirit = null;
  player.spiritLeft = 0;
  if (state.spiritFx && state.spiritFx.playerId === player.id) state.spiritFx = null;
}

/** Map spirits attach only when movement stops on their tile. */
export function tryAttachBoardSpirit(state, player, pos) {
  const spirit = (state.boardSpirits || []).find((s) => s.tile === pos);
  if (!spirit) return null;
  dismissBoardSpirit(state, spirit);
  possess(state, player, spirit.id);
  return spirit;
}

function markUpgrade(state, tileIndex, level, building) {
  const tile = TILES[tileIndex];
  state.upgradeFx = {
    tile: tileIndex,
    level,
    building: building || lotProp(state, tileIndex)?.building || null,
    name: levelName(tile, level, building || lotProp(state, tileIndex)?.building),
    at: Date.now(),
  };
  state.voiceCue = { playerId: state.current, kind: "upgrade", level, large: !!tile?.large, building: state.upgradeFx.building };
  emitSpeech(state, state.players[state.current], "buyBuild");
}

export function isActivePlayer(player) {
  if (!player || player.bankrupt) return false;
  if (player.away > 0) return false;
  if (player.detained > 0 && (player.detainWhere === "hospital" || player.detainWhere === "jail")) return false;
  return true;
}

export function activePlayers(state) {
  return state.players.filter((p) => isActivePlayer(p));
}

function landmarkOf(whereKey) {
  return LANDMARKS[whereKey] || null;
}

function sendToHold(state, player, whereKey, turns = 1) {
  const from = player.pos;
  const mark = landmarkOf(whereKey);
  const dest = mark ? mark.entry : from;
  player.holdReturn = dest;
  player.pos = dest;
  player.from = from;
  player.detained = whereKey === "hospital" || whereKey === "jail" ? holdDays(player, whereKey, Math.max(turns, 2)) : turns;
  player.detainWhere = whereKey;
  state.needLanding = false;
  state.cutin = { kind: whereKey, playerId: player.id, at: Date.now() };
  state.voiceCue = { playerId: player.id, kind: whereKey };
  if (whereKey === "hospital" || whereKey === "jail") emitSpeech(state, player, "hospitalPrison");
  state.lastMove = { path: [from, dest], events: [], playerId: player.id, teleport: dest, jump: true };
}

function releaseHold(player) {
  const exitStart = exitStartOf(player.detainWhere);
  if (exitStart != null) {
    player.pos = exitStart;
    player.from = exitStart;
  } else if (player.holdReturn != null) {
    player.pos = player.holdReturn;
    player.from = player.holdReturn;
  }
  player.holdReturn = null;
  player.detained = 0;
  player.detainWhere = null;
}

function destroyVehicle(state, player) {
  if (player.vehicle === "moto" || player.vehicle === "car") {
    const name = vehicleOf(player.vehicle).name;
    player.vehicle = "foot";
    player.dicePick = 1;
    pushLog(state, `${player.name} 的${name}被毁，只能改回步行。`);
  }
}

export function creditIncome(player, amount) {
  const n = Math.max(0, Math.round(amount || 0));
  if (!player || player.bankrupt || !n) return 0;
  player.deposit += n;
  return n;
}

function scalePayout(state, amount) {
  return Math.max(0, Math.round((Number(amount) || 0) * priceIndexOf(state)));
}

export function landScale(state) {
  return 1 + 0.2 * (priceIndexOf(state) - 1);
}

export function lotProp(state, index) {
  return state?.props?.[lotIndexOf(index)] || null;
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
    if (t.kind === "property" && !t.large && t.group === group) out.push(i);
  });
  return out;
}

function isSmallLot(index) {
  const tile = TILES[index];
  return !!tile && tile.kind === "property" && !tile.large;
}

export function streetMembers(tileIndex) {
  const tile = TILES[tileIndex];
  if (!isSmallLot(tileIndex)) return [];
  let lo = tileIndex;
  let hi = tileIndex;
  while (lo > 0 && isSmallLot(lo - 1) && TILES[lo - 1].group === tile.group) lo -= 1;
  while (hi < TILES.length - 1 && isSmallLot(hi + 1) && TILES[hi + 1].group === tile.group) hi += 1;
  const out = [];
  for (let i = lo; i <= hi; i++) out.push(i);
  return out;
}

function ownsLot(state, index, ownerId, extraIndex) {
  if (index === extraIndex) return true;
  const prop = lotProp(state, index);
  return !!(prop && prop.owner === ownerId && !prop.mortgaged);
}

function ownedRun(state, tileIndex, ownerId, extraIndex) {
  const street = streetMembers(tileIndex);
  if (!street.includes(tileIndex) || !ownsLot(state, tileIndex, ownerId, extraIndex)) {
    return { run: 0, street: street.length, owned: 0 };
  }
  let run = 1;
  for (let i = tileIndex - 1; street.includes(i) && ownsLot(state, i, ownerId, extraIndex); i--) run += 1;
  for (let i = tileIndex + 1; street.includes(i) && ownsLot(state, i, ownerId, extraIndex); i++) run += 1;
  const owned = street.filter((i) => ownsLot(state, i, ownerId, extraIndex)).length;
  return { run, street: street.length, owned };
}

export function priceIndexOf(state) {
  return Math.max(1, Math.round(state?.priceIndex || 1));
}

export function scaledCost(state, cost) {
  return Math.max(1, Math.round((Number(cost) || 0) * landScale(state)));
}

export function scaledPayout(state, amount) {
  return scalePayout(state, amount);
}

export function ensureDog(state) {
  state.spawnQueue = state.spawnQueue || [];
  if (state.dog && TILES[state.dog.pos]) return;
  if (state.spawnQueue.some((job) => job.kind === "dog")) {
    tickSpawnRespawns(state);
    return;
  }
  const tile = pickDogSpawnTile(state, 10);
  state.dog = { pos: tile, dir: 1 };
}

function roamDog(state) {
  tickSpawnRespawns(state);
  const dog = state.dog;
  if (!dog) return;
  const next = defaultNext(dog.pos, null, dog.dir || 1);
  if (!isExitTile(next) && next < MAIN_BOARD_LEN) dog.pos = next;
}

function templeBoost(state, ownerId) {
  let boost = 0;
  for (let i = 0; i < TILES.length; i++) {
    const tile = TILES[i];
    const prop = state.props[i];
    if (!tile?.large || !prop || prop.owner !== ownerId || prop.mortgaged) continue;
    if (prop.building !== "temple" && prop.building !== "park") continue;
    const spec = (LARGE_BUILDINGS.temple.boost[Math.max(0, (prop.level || 1) - 1)] || 0.12);
    boost = Math.max(boost, spec);
  }
  return boost;
}

function highestLab(state, ownerId) {
  let best = null;
  for (let i = 0; i < TILES.length; i++) {
    const tile = TILES[i];
    const prop = state.props[i];
    if (!tile?.large || !prop || prop.owner !== ownerId || prop.mortgaged || prop.building !== "lab") continue;
    if (!best || (prop.level || 1) > (best.prop.level || 1)) best = { index: i, prop };
  }
  return best;
}

function oilOwners(state, exceptId) {
  const out = [];
  for (let i = 0; i < TILES.length; i++) {
    const tile = TILES[i];
    const prop = state.props[i];
    if (!tile?.large || !prop || prop.building !== "oil" || prop.owner == null || prop.mortgaged) continue;
    if (prop.owner === exceptId) continue;
    out.push({ ownerId: prop.owner, level: prop.level || 1 });
  }
  return out;
}

export function chainInfo(state, tileIndex, ownerId) {
  const tile = TILES[tileIndex];
  if (!tile || tile.kind !== "property" || tile.large) return { n: 0, total: 0, mono: false, chain: false, run: 0 };
  const { run, street, owned } = ownedRun(state, tileIndex, ownerId, tileIndex);
  const mono = street > 1 && owned === street;
  return { n: owned, total: street, run, mono, chain: run >= 2 || mono };
}

export function computeToll(state, tileIndex, level, ownerId) {
  const tile = TILES[tileIndex];
  if (!tile || tile.kind !== "property" || tile.large) return 0;
  const g = GROUPS[tile.group];
  let toll = Math.round(g.toll * (TOLL_MULT[level] ?? TOLL_MULT[TOLL_MULT.length - 1]));
  const chain = chainInfo(state, tileIndex, ownerId);
  if (chain.mono) toll = Math.round(toll * 2);
  else if (chain.run >= 2) toll = Math.round(toll * (1 + 0.2 * (chain.run - 1)));
  const temple = templeBoost(state, ownerId);
  if (temple) toll = Math.round(toll * (1 + temple));
  toll = Math.round(toll * (state.tollMul || 1));
  toll = Math.round(toll * priceIndexOf(state));
  const owner = state.players[ownerId];
  if (talentOf(owner) === "qian") toll = Math.round(toll * 1.1);
  if (owner?.spirit === "wealth") toll = Math.round(toll * 1.5);
  if (owner?.spirit === "badluck") toll = Math.round(toll * 0.9);
  return Math.max(0, toll);
}

export function tollOf(state, tileIndex) {
  const prop = lotProp(state, tileIndex);
  if (!prop || prop.owner == null || prop.mortgaged) return 0;
  return computeToll(state, tileIndex, prop.level, prop.owner);
}

export function setProgress(state, tileIndex, ownerId) {
  return chainInfo(state, tileIndex, ownerId);
}

export function invested(tileIndex, prop) {
  const tile = TILES[tileIndex];
  const g = GROUPS[tile.group];
  if (tile.large) {
    let v = g.large;
    for (let i = 1; i < (prop.level || 0); i++) v += g.largeUp[i - 1] || 0;
    return v;
  }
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
  return (player?.cash || 0) >= amount;
}

export function canAfford(player, amount) {
  return (player?.cash || 0) + (player?.deposit || 0) >= amount;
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
  if (!canSpend(player, amount)) {
    note(state, "现金不够，请先到银行取款");
    return false;
  }
  player.cash -= amount;
  return true;
}

function applyOilSurcharge(state, player, amount) {
  if (!amount || player.bankrupt) return;
  for (const oil of oilOwners(state, player.id)) {
    const owner = state.players[oil.ownerId];
    if (!owner || owner.bankrupt) continue;
    const rate = LARGE_BUILDINGS.oil.surcharge[Math.max(0, oil.level - 1)] || 0.08;
    const extra = Math.max(20, Math.round(amount * rate));
    pullDeposit(state, player, extra);
    const paid = Math.min(player.cash, extra);
    if (paid > 0) {
      player.cash -= paid;
      creditIncome(owner, paid);
      pushLog(state, `${owner.name} 的石油公司向${player.name}加收能源费 ${paid.toLocaleString("zh-CN")} 元。`);
    }
  }
}

export function tryPay(state, player, amount, creditorId) {
  amount = Math.max(0, Math.round(amount));
  if (amount === 0 || player.bankrupt) return "paid";
  pullDeposit(state, player, amount);
  if (player.cash >= amount) {
    player.cash -= amount;
    const creditor = creditorId != null ? state.players[creditorId] : null;
    if (creditor && !creditor.bankrupt) creditIncome(creditor, amount);
    applyOilSurcharge(state, player, amount);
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
    if (n > 0 && creditor && !creditor.bankrupt) creditIncome(creditor, n);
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
      prop.building = null;
      prop.researchLeft = 0;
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
  emitSpeech(state, player, "bankrupt");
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
      const gain = Math.floor((tile.large ? upgradeCost(tile, prop.level) : GROUPS[tile.group].up[prop.level - 1]) * 0.5);
      opts.push({
        kind: "down",
        tile: i,
        gain,
        label: `卖掉${name}的${levelName(tile, prop.level, prop.building)}（+${gain.toLocaleString("zh-CN")}）`,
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
    creditIncome(player, gain);
    pushLog(state, `${player.name} 卖出${meta.name} ${qty} 股，得 ${gain.toLocaleString("zh-CN")} 元，已存入银行。`);
    return gain;
  }
  const prop = lotProp(state, opt.tile);
  const tile = TILES[opt.tile];
  if (!prop || prop.owner !== player.id) return 0;
  if (opt.kind === "down") {
    if (prop.level <= 0 || prop.mortgaged) return 0;
    const gain = Math.floor((tile.large ? upgradeCost(tile, prop.level) : GROUPS[tile.group].up[prop.level - 1]) * 0.5);
    prop.level -= 1;
    if (tile.large && prop.level <= 0) prop.building = null;
    creditIncome(player, gain);
    pushLog(state, `${player.name} 拆卖了${tileLabel(tile)}一级建筑，收回 ${gain.toLocaleString("zh-CN")} 元，已存入银行。`);
    return gain;
  }
  if (opt.kind === "mortgage") {
    if (prop.mortgaged) return 0;
    const gain = Math.floor(invested(opt.tile, prop) * 0.5);
    prop.mortgaged = true;
    prop.loan = gain;
    creditIncome(player, gain);
    pushLog(state, `${player.name} 把${tileLabel(tile)}抵押给银行，获得 ${gain.toLocaleString("zh-CN")} 元，已存入银行。`);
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
  const champ = state.players[winners[0]];
  if (champ) emitSpeech(state, champ, "victory");
}

function driftStocks(state) {
  for (const s of state.stocks) {
    const shock = (rand(state) - 0.48) * 0.16;
    const prev = s.price;
    s.price = Math.max(12, Math.min(480, Math.round(prev * (1 + shock))));
    s.change = s.price - prev;
  }
}

export function ensureLottery(state) {
  if (!state.lottery || typeof state.lottery !== "object") {
    state.lottery = { pool: 10000, sold: {}, nextDrawDay: 30, lastDraw: null };
  }
  state.lottery.pool = Math.max(0, Math.round(state.lottery.pool || 10000));
  state.lottery.sold = state.lottery.sold && typeof state.lottery.sold === "object" ? state.lottery.sold : {};
  state.lottery.nextDrawDay = state.lottery.nextDrawDay || 30;
  return state.lottery;
}

export function lotteryDaysLeft(state) {
  const lot = ensureLottery(state);
  return Math.max(0, (lot.nextDrawDay || 30) - (state.day || 1));
}

export function drawMonthlyLottery(state, forcedNumber = null) {
  const lot = ensureLottery(state);
  if ((state.day || 1) < lot.nextDrawDay) return null;
  const number = forcedNumber != null ? Math.max(1, Math.min(30, forcedNumber | 0)) : 1 + randInt(state, 30);
  const ownerId = lot.sold[String(number)];
  const winner = ownerId != null ? state.players[ownerId] : null;
  let text;
  if (winner && !winner.bankrupt) {
    const prize = lot.pool;
    winner.deposit += prize;
    text = `江南彩票月底开奖：中奖号码 ${String(number).padStart(2, "0")} 号！恭喜 ${winner.name} 独享大奖 ${prize.toLocaleString("zh-CN")} 元，已存入银行！`;
    lot.lastDraw = { day: state.day, number, winnerId: winner.id, prize, rollover: false, text, shown: false };
    lot.pool = 10000;
  } else {
    lot.pool += 2000;
    text = `江南彩票月底开奖：中奖号码 ${String(number).padStart(2, "0")} 号，本期无人中奖，奖池滚存至下期！`;
    lot.lastDraw = { day: state.day, number, winnerId: null, prize: 0, rollover: true, text, shown: false };
  }
  lot.sold = {};
  lot.nextDrawDay += 30;
  pushLog(state, text);
  state.toast = text;
  state.voiceCue = { playerId: winner?.id ?? state.current, kind: "lottery" };
  if (winner && !winner.bankrupt) emitSpeech(state, winner, "collectRent");
  return lot.lastDraw;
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
  drawMonthlyLottery(state);
  state.day += 1;
  if (state.maxDays && state.day > state.maxDays) {
    state.day = state.maxDays;
    finish(state, "rich");
  } else {
    state.headline = `第 ${state.day} 日开始了。`;
    if (state.day > 1 && (state.day - 1) % PRICE_INDEX_DAYS === 0) {
      state.priceIndex = priceIndexOf(state) + 1;
      const line = `第 ${state.day} 日到来！物价指数上涨至 ×${state.priceIndex}`;
      state.headline = line;
      state.toast = line;
      state.priceNotice = { day: state.day, text: line, at: Date.now() };
      pushLog(state, line);
    }
    tickSpawnRespawns(state);
    ensureBoardSpirits(state);
    roamDog(state);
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
  if (leaving?.sleepwalk > 0) leaving.sleepwalk -= 1;
  if (leaving && turtleTurnsOf(leaving) > 0) {
    const nextTurtle = turtleTurnsOf(leaving) - 1;
    leaving.turtleTurns = nextTurtle;
    leaving.turtle = nextTurtle;
  }
  if (leaving?.spirit) {
    leaving.spiritLeft -= 1;
    if (leaving.spiritLeft <= 0) {
      const spec = SPIRITS[leaving.spirit];
      pushLog(state, `${spec?.name || "神明"}离开了${leaving.name}。`);
      releaseSpirit(state, leaving);
    }
  }
  clearDepartedSpiritFx(state);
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

function defaultNext(pos, from, dir, reverseFirst = false) {
  const opts = nextCandidates(pos, from, dir, reverseFirst);
  if (!opts.length) return pos;
  if (opts.length === 1) return opts[0];
  const stay = opts.find((n) => (pos < OUTER_LEN ? n < OUTER_LEN : n >= OUTER_LEN));
  return stay ?? opts[0];
}

/** Tile the walker just came from. Falls back to heading when `from` is stale (jail/hospital). */
export function cameFromTile(pos, from, dir) {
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

function nextCandidates(pos, from, dir, reverseFirst = false) {
  if (isExitTile(pos)) {
    const next = exitForward(pos);
    return next == null ? [] : [next];
  }
  if (isExitTile(from) && (pos === LANDMARKS.hospital.join || pos === LANDMARKS.jail.join)) {
    const next = dir < 0 ? (pos + OUTER_LEN - 1) % OUTER_LEN : (pos + 1) % OUTER_LEN;
    return [next];
  }
  const nbs = neighborsOf(pos).filter((n) => !isExitTile(n));
  const back = cameFromTile(pos, from, dir);
  if (reverseFirst && nbs.includes(back)) return [back];
  const forward = nbs.filter((n) => n !== back);
  return forward.length ? forward : nbs.slice();
}

function sliceMoveAnim(mv, base, playerId) {
  const from = mv.shown ?? 0;
  const path = mv.path.slice(from);
  const events = (base?.events || mv.events || [])
    .filter((e) => e.at >= from)
    .map((e) => ({ ...e, at: e.at - from }));
  mv.shown = Math.max(from, mv.path.length - 1);
  return {
    ...(base || {}),
    path: path.length ? path : mv.path.slice(-1),
    events,
    playerId: playerId ?? base?.playerId,
  };
}

function smashLotByMonster(state, tileIndex, summon = false) {
  const tile = TILES[tileIndex];
  const lot = lotIndexOf(tileIndex);
  state.items = (state.items || []).filter((it) => it.tile !== tileIndex && lotIndexOf(it.tile) !== lot);
  const prop = lotProp(state, tileIndex);
  if (!tile || tile.kind !== "property" || !prop) return false;
  const built = tile.large ? !!(prop.building || (prop.level || 0) > 0) : (prop.level || 0) > 0;
  if (!built) return false;
  const owner = prop.owner != null ? state.players[prop.owner] : null;
  if (tile.large) {
    prop.building = null;
    prop.level = 0;
    prop.researchLeft = 0;
  } else {
    prop.level = 0;
  }
  const who = owner ? `${owner.name}的` : "";
  const line = summon
    ? `怪兽降临，直接夷平了${who}${tileLabel(tile)}的建筑！`
    : `怪兽夷平了${who}${tileLabel(tile)}的建筑！`;
  pushLog(state, line);
  state.toast = line;
  state.bombFx = { tile: lot, playerId: state.monster?.ownerId ?? state.current, kind: "monster", at: Date.now() };
  return true;
}

function moveMonster(state) {
  const m = state.monster;
  if (!m) return null;
  const path = [m.pos];
  const steps = 3 + randInt(state, 3);
  let from = m.from ?? null;
  for (let i = 0; i < steps; i++) {
    const next = defaultNext(m.pos, from, m.dir || 1);
    from = m.pos;
    m.pos = next;
    m.from = from;
    path.push(m.pos);
    smashLotByMonster(state, m.pos, false);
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
  clearDepartedSpiritFx(state);
  tickResearch(state, player);
  tickSecurities(state, player);
  tickSpawnRespawns(state);
  ensureBoardSpirits(state);
  ensureDog(state);
  ensureLottery(state);
  pushLog(state, `—— ${player.name}的回合 · 第 ${state.day} 日 ——`);
  if (player.detained <= 0 && player.spirit === "poverty" && player.cash >= 200) {
    player.cash -= 200;
    notifySpiritTrigger(state, player, "poverty", "穷神收走两百块，哈哈！", "穷神作祟，收走 200 元！");
  }
  if (player.detained <= 0 && player.spirit === "badluck" && rand(state) < 0.4) {
    const loss = Math.min(player.cash, 300);
    if (loss > 0) {
      player.cash -= loss;
      notifySpiritTrigger(state, player, "badluck", "衰神附体，不小心掉钱啦！", `衰神作祟，掉落 ${loss.toLocaleString("zh-CN")} 元！`);
    }
  }
  if (player.detained <= 0 && player.spirit === "fortune") {
    const before = player.cards.length;
    const got = giveCard(state, player, pick(state, PUBLIC_CARD_IDS));
    if (got && player.cards.length > before) {
      notifySpiritTrigger(state, player, "fortune", "福神赐福，送你一张道具卡！", "福神赐福，获得一张道具卡！");
    } else {
      notifySpiritTrigger(state, player, "fortune", "福神赐福，手牌满了改送点券！", "福神赐福，手牌已满，改得 6 点券。");
    }
  }
  if (player.away > 0) {
    player.away -= 1;
    const label = player.awayKind === "alien" ? "外星飞船" : "度假";
    pushLog(state, `${player.name} 还在${label}，这一回合无法行动。`);
    if (player.away <= 0) {
      player.awayKind = null;
      pushLog(state, `${player.name} 回到了城里。`);
    }
    state.pending = { type: "info", title: label, text: `${player.name} 暂时离开棋盘，本回合休息。`, tone: "neutral", then: "end" };
    return { monster };
  }
  if (player.detained > 0) {
    const whereKey = player.detainWhere === "jail" ? "jail" : player.detainWhere === "hotel" ? "hotel" : player.detainWhere === "sleep" ? "sleep" : "hospital";
    const where = whereKey === "jail" ? "大牢" : whereKey === "hotel" ? "旅馆" : whereKey === "sleep" ? "冬眠" : "医馆";
    state.pending = { type: "detain", where, whereKey, bail: whereKey === "hotel" || whereKey === "sleep" ? 0 : bailOf(whereKey) };
  } else if ((player.sleepwalk || 0) > 0) {
    const line = `${player.name} 正在梦游，这一回合会自己乱走。`;
    pushLog(state, line);
    if (player.spirit === "confusion") {
      notifySpiritTrigger(state, player, "confusion", "迷迷糊糊，糊涂神带你乱走啦！", "糊涂神作祟，这一回合梦游乱走！");
    } else {
      state.toast = line;
    }
    state.forcedRoll = null;
  } else if (!player.researchCard && highestLab(state, player.id) && player.human) {
    const lab = highestLab(state, player.id);
    state.pending = { type: "researchPick", level: lab.prop.level || 1, options: researchCardsFor(lab.prop.level || 1) };
  }
  if (!state.pending && state.lottery?.lastDraw && !state.lottery.lastDraw.shown) {
    const draw = state.lottery.lastDraw;
    draw.shown = true;
    state.pending = {
      type: "info",
      title: "江南彩票月底开奖",
      text: draw.text,
      tone: draw.winnerId != null ? "good" : "neutral",
      then: "post",
      public: true,
      global: true,
    };
  }
  return { monster };
}

export function turtleTurnsOf(player) {
  return Math.max(0, Number(player?.turtleTurns ?? player?.turtle ?? 0) || 0);
}

function syncTurtle(player) {
  const n = turtleTurnsOf(player);
  player.turtleTurns = n;
  player.turtle = n;
}

function clearTurtle(player) {
  if (!player) return;
  player.turtleTurns = 0;
  player.turtle = 0;
}

function clearSleep(player) {
  if (!player) return;
  if (player.detainWhere === "sleep") {
    player.detained = 0;
    player.detainWhere = null;
  }
}

function applyTurtle(player) {
  player.turtleTurns = 3;
  player.turtle = 3;
  player.sleepwalk = 0;
  clearSleep(player);
}

function applySleepwalk(player) {
  player.sleepwalk = Math.max(player.sleepwalk || 0, 3);
  clearTurtle(player);
  clearSleep(player);
}

function applySleep(player) {
  player.detained = Math.max(player.detained || 0, 3);
  player.detainWhere = "sleep";
  player.sleepwalk = 0;
  clearTurtle(player);
}

function inStepRange(from, to, steps = ITEM_PLACE_RANGE) {
  return tilesWithinSteps(from, steps).includes(to);
}

export function allowedDice(player) {
  if (!player || turtleTurnsOf(player) > 0) return 1;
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
  if (turtleTurnsOf(player) > 0 && Number(count) !== 1) return { ok: false, reason: "乌龟状态下每回合只能走 1 步" };
  if (Number(count) > allowedDice({ ...player, turtle: 0 })) {
    return { ok: false, reason: `${vehicleOf(player.vehicle).name}最多掷 ${maxDiceOf(player.vehicle)} 颗骰子` };
  }
  player.dicePick = n;
  return { ok: true, dice: n };
}

export function diceRange(state, player = current(state)) {
  if (turtleTurnsOf(player) > 0 && state?.forcedRoll == null) return { min: 1, max: 1, dice: 1 };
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

export function previewPosition(state, player, steps, firstChoice) {
  let pos = player.pos;
  let from = player.from;
  const facing = steps < 0 ? -player.dir : player.dir;
  const n = Math.abs(steps);
  for (let i = 0; i < n; i++) {
    const reverseFirst = false;
    const cands = nextCandidates(pos, from, facing, reverseFirst);
    let next;
    if (i === 0 && firstChoice != null && cands.includes(firstChoice)) next = firstChoice;
    else next = defaultNext(pos, from, facing, reverseFirst);
    from = pos;
    pos = next;
    if (state.items.some((it) => it.tile === pos && it.kind === "roadblock")) break;
  }
  const boom = state.items.some((it) => it.tile === pos && (it.kind === "bomb" || it.kind === "mine"));
  return boom ? LANDMARKS.hospital.entry : pos;
}

function payOilDividends(state, walker, steps) {
  void steps;
}

function tickSecurities(state, player) {
  if (!player || player.bankrupt) return;
  for (let i = 0; i < TILES.length; i++) {
    const tile = TILES[i];
    const prop = state.props[i];
    if (!tile?.large || !prop || prop.owner !== player.id || prop.mortgaged || prop.building !== "securities") continue;
    const rate = LARGE_BUILDINGS.securities.skim[Math.max(0, (prop.level || 1) - 1)] || 0.03;
    for (const other of state.players) {
      if (other.id === player.id || other.bankrupt || other.deposit <= 0) continue;
      const take = Math.max(0, Math.floor(other.deposit * rate));
      if (!take) continue;
      other.deposit -= take;
      player.deposit += take;
      pushLog(state, `${player.name} 的证券中心从${other.name}存款转入 ${take.toLocaleString("zh-CN")} 元。`);
    }
  }
}

function tickResearch(state, player) {
  if (!player || player.bankrupt) return;
  const lab = highestLab(state, player.id);
  if (!lab) return;
  if (!player.researchCard) {
    player.researchCard = researchCardsFor(lab.prop.level || 1)[0];
    lab.prop.researchLeft = researchTurnsFor(lab.prop.level || 1);
  }
  lab.prop.researchLeft = (lab.prop.researchLeft || 1) - 1;
  if (lab.prop.researchLeft > 0) return;
  const id = player.researchCard;
  player.researchCard = null;
  giveCard(state, player, id);
  const line = `${player.name} 的研究所完成研究，获得「${CARDS[id]?.name || id}」。`;
  pushLog(state, line);
  state.toast = line;
  state.voiceCue = { playerId: player.id, kind: "research" };
  lab.prop.researchLeft = researchTurnsFor(lab.prop.level || 1);
}

function cleanseIfPark(state, player, tileIndex) {
  const tile = TILES[tileIndex];
  const prop = lotProp(state, tileIndex);
  if (!tile?.large || !prop || (prop.building !== "temple" && prop.building !== "park") || prop.owner !== player.id || prop.mortgaged) return;
  if (BAD_SPIRITS.includes(player.spirit)) {
    const spec = SPIRITS[player.spirit];
    releaseSpirit(state, player);
    const line = `土地庙驱散了${player.name}身上的${spec?.name || "恶神"}。`;
    pushLog(state, line);
    state.toast = line;
    state.voiceCue = { playerId: player.id, kind: "banish" };
  }
}

function applyStepEffects(state, player, pos, dir, path, events, landed) {
  if (TILES[pos]?.kind === "bank" && !landed) state.passedBank = true;
  if (pos === 0 && dir === 1) {
    creditIncome(player, SALARY);
    player.points += 5;
    events.push({ at: path.length - 1, text: `+${SALARY}`, kind: "good" });
    pushLog(state, `${player.name} 经过起点，领取薪水 ${SALARY.toLocaleString("zh-CN")} 元并存入银行，点券 +5。`);
  }
  if (landed) {
    const spirit = tryAttachBoardSpirit(state, player, pos);
    if (spirit) {
      const spec = SPIRITS[spirit.id];
      events.push({ at: path.length - 1, text: spec.name, kind: spec.good ? "good" : "bad" });
    }
  }
  cleanseIfPark(state, player, pos);
  if (player.spirit === "angel") {
    const owned = lotProp(state, pos);
    const tile = TILES[pos];
    const cap = maxLevelOf(tile);
    if (owned && owned.owner === player.id && !owned.mortgaged && owned.level < cap && (!tile.large || owned.building)) {
      owned.level += 1;
      events.push({ at: path.length - 1, text: "升级", kind: "good" });
      markUpgrade(state, pos, owned.level, owned.building);
      pushLog(state, `小天使让${tileLabel(tile)}免费升到${levelName(tile, owned.level, owned.building)}。`);
      notifySpiritTrigger(state, player, "angel", "小天使显灵，房产免费升一级！", "小天使显灵，房产免费升 1 级！");
    }
  }
}

function applyTeleportHazards(state, player) {
  if (!player || player.bankrupt) return;
  const pos = player.pos;
  const dog = state.dog;
  if (dog && dog.pos === pos) {
    if (player.vehicle === "moto" || player.vehicle === "car") {
      pushLog(state, `${player.name} 传送落地时骑车把恶犬吓跑了。`);
      dismissDog(state);
    } else {
      pushLog(state, `${player.name} 传送后被恶犬咬伤，送进医院。`);
      dismissDog(state);
      sendToHold(state, player, "hospital", 2);
    }
  }
  const boom = (state.items || []).find((it) => it.tile === pos && it.kind === "bomb");
  const mine = (state.items || []).find((it) => it.tile === pos && it.kind === "mine");
  const block = (state.items || []).find((it) => it.tile === pos && it.kind === "roadblock");
  if (block) {
    state.items = state.items.filter((it) => it !== block);
    pushLog(state, `${player.name} 传送后撞上路障，停在${tileLabel(TILES[pos])}。`);
  }
  if (boom || mine) {
    const trap = boom || mine;
    state.items = state.items.filter((it) => it !== trap);
    destroyVehicle(state, player);
    sendToHold(state, player, "hospital", 2);
    state.bombFx = { tile: pos, playerId: player.id, kind: boom ? "bomb" : "mine", at: Date.now() };
    pushLog(state, `${player.name} 传送到${boom ? "炸弹" : "地雷"}上，被送进医院。`);
  }
}

function hitRoadHazards(state, player, pos, path, events, landed) {
  if (player.detained > 0 && (player.detainWhere === "hospital" || player.detainWhere === "jail")) return;
  const dog = state.dog;
  if (dog && dog.pos === pos) {
    if (player.vehicle === "moto" || player.vehicle === "car") {
      events.push({ at: path.length - 1, text: "吓跑恶犬", kind: "good" });
      pushLog(state, `${player.name} 骑车冲过去，把恶犬吓跑了。`);
      dismissDog(state);
    } else if (landed || true) {
      events.push({ at: path.length - 1, text: "恶犬", kind: "bad" });
      pushLog(state, `${player.name} 被恶犬咬伤，送进医院。`);
      dismissDog(state);
      emitSpeech(state, player, "hitTrap");
      sendToHold(state, player, "hospital", 2);
      state.pending = {
        type: "info",
        title: "被恶犬咬伤",
        text: "路上的恶犬扑了上来。先去医院歇着，可以花 800 元提前出院。",
        tone: "bad",
        then: "post",
      };
      return;
    }
  }
}

function finishMove(state, player, path, events) {
  const boom = state.items.find((it) => it.tile === player.pos && it.kind === "bomb");
  const mine = state.items.find((it) => it.tile === player.pos && it.kind === "mine");
  state.moveState = null;
  if (player.detainWhere === "hospital" && player.detained > 0 && !boom && !mine) {
    return { path, events, playerId: player.id, teleport: player.pos };
  }
  if (boom || mine) {
    const trap = boom || mine;
    state.items = state.items.filter((it) => it !== trap);
    events.push({ at: path.length - 1, text: boom ? "炸弹" : "地雷", kind: "bad" });
    const loss = boom ? scalePayout(state, 1000) : scalePayout(state, 700 + randInt(state, 700));
    pushLog(state, `${player.name} 踩中${boom ? "炸弹" : "地雷"}，损失 ${loss.toLocaleString("zh-CN")} 元，被送进医院。`);
    destroyVehicle(state, player);
    const r = tryPay(state, player, loss, null);
    state.bombFx = { tile: player.pos, playerId: player.id, kind: boom ? "bomb" : "mine", at: Date.now() };
    emitSpeech(state, player, "hitTrap");
    sendToHold(state, player, "hospital", 2);
    if (r === "raise") state.resume = "bombInfo";
    else if (!player.bankrupt) {
      state.pending = {
        type: "info",
        title: "被送进医院",
        text: `${boom ? "炸弹" : "地雷"}炸伤了腿，载具也毁了。下一回合只能躺着，可以花 800 元提前出院。`,
        tone: "bad",
        then: "post",
      };
    }
    return { path, events, playerId: player.id, teleport: player.pos };
  }
  state.needLanding = true;
  return { path, events, playerId: player.id };
}

function continueMove(state) {
  const player = current(state);
  const mv = state.moveState;
  if (!mv) return null;
  const dir = mv.sign < 0 ? -player.dir : player.dir;
  while (mv.remain > 0) {
    const reverseFirst = mv.sign < 0 && mv.path.length === 1;
    const cands = nextCandidates(player.pos, player.from, dir, reverseFirst);
    if (cands.length > 1 && mv.choice == null) {
      state.pending = { type: "fork", options: cands.slice(), remain: mv.remain, playerId: player.id };
      const partial = sliceMoveAnim(mv, { events: mv.events.slice(), fork: true }, player.id);
      state.lastMove = partial;
      return partial;
    }
    const next = mv.choice != null && cands.includes(mv.choice) ? mv.choice : cands[0];
    mv.choice = null;
    if (next == null) break;
    player.from = player.pos;
    player.pos = next;
    mv.path.push(next);
    mv.remain -= 1;
    const block = state.items.find((it) => it.tile === next && it.kind === "roadblock");
    const landed = mv.remain <= 0 || !!block;
    applyStepEffects(state, player, next, dir, mv.path, mv.events, landed);
    hitRoadHazards(state, player, next, mv.path, mv.events, landed);
    if (player.detainWhere === "hospital" && player.detained > 0) break;
    if (block) {
      state.items = state.items.filter((it) => it !== block);
      mv.events.push({ at: mv.path.length - 1, text: "路障", kind: "bad" });
      pushLog(state, `${player.name} 撞上了路障，只得停在${tileLabel(TILES[next])}。`);
      break;
    }
  }
  const done = finishMove(state, player, mv.path, mv.events);
  const anim = sliceMoveAnim(mv, done, player.id);
  state.lastMove = anim;
  return anim;
}

function movePlayer(state, player, steps) {
  state.moveState = {
    remain: Math.abs(steps),
    sign: steps < 0 ? -1 : 1,
    path: [player.pos],
    events: [],
    choice: null,
    shown: 0,
  };
  state.needLanding = false;
  return continueMove(state);
}

export function forkBranchPath(state, first, count = 4) {
  const player = current(state);
  const sign = state.moveState?.sign ?? 1;
  const dir = sign < 0 ? -player.dir : player.dir;
  const path = [];
  let pos = player.pos;
  let from = player.from;
  let next = first;
  for (let i = 0; i < count && next != null; i++) {
    path.push(next);
    const prev = pos;
    pos = next;
    from = prev;
    const reverseFirst = false;
    const cands = nextCandidates(pos, from, dir, reverseFirst);
    if (!cands.length) break;
    next = cands.length === 1 ? cands[0] : defaultNext(pos, from, dir, reverseFirst);
  }
  return path;
}

export function chooseFork(state, next) {
  const pnd = state.pending;
  if (!pnd || pnd.type !== "fork") return { ok: false, reason: "现在不用选路" };
  if (!pnd.options.includes(next)) return { ok: false, reason: "这条路走不通" };
  state.pending = null;
  if (state.moveState) state.moveState.choice = next;
  continueMove(state);
  return { ok: true };
}

function summonGoodSpirit(state, player) {
  const goods = (state.boardSpirits || []).filter((s) => GOOD_SPIRITS.includes(s.id));
  let chosen = null;
  if (goods.length) {
    goods.sort((a, b) => tilesWithinSteps(player.pos, 99).indexOf(a.tile) - tilesWithinSteps(player.pos, 99).indexOf(b.tile));
    chosen = goods[0];
    dismissBoardSpirit(state, chosen);
    possess(state, player, chosen.id);
    return `召来了${SPIRITS[chosen.id].name}。`;
  }
  const id = pick(state, GOOD_SPIRITS);
  possess(state, player, id);
  return `附近没有好神仙，请来了${SPIRITS[id].name}。`;
}

export function rollAndMove(state, forced, dicePick) {
  const player = current(state);
  if ((player.sleepwalk || 0) > 0) {
    forced = null;
    dicePick = 1;
  }
  if (dicePick != null) setDicePick(state, player, dicePick);
  player.dicePick = clampDicePick(player, player.dicePick || 1);
  const remoteOverride = forced != null || state.forcedRoll != null;
  if (turtleTurnsOf(player) > 0 && !remoteOverride) {
    player.dicePick = 1;
    pushLog(state, `${player.name} 变成乌龟，这回合只能走 1 步。`);
  }
  const range = diceRange(state, player);
  let total;
  let faces;
  if (forced != null) {
    const want = forced | 0;
    if (want === 0 && remoteOverride) {
      total = 0;
      faces = [0];
    } else {
      const cap = remoteOverride ? Math.max(range.max, want) : range.max;
      total = Math.max(1, Math.min(cap, want));
      faces = splitDice(state, total, remoteOverride ? Math.max(1, Math.min(3, total)) : range.dice);
    }
    state.forcedRoll = null;
  } else if (turtleTurnsOf(player) > 0) {
    total = 1;
    faces = [1];
  } else {
    faces = [];
    for (let i = 0; i < range.dice; i++) faces.push(1 + randInt(state, 6));
    total = faces.reduce((a, b) => a + b, 0);
  }
  state.hasRolled = true;
  state.diceFaces = faces;
  payOilDividends(state, player, total);
  const move = movePlayer(state, player, total);
  if (move) move.faces = faces;
  state.lastMove = move;
  pushLog(state, `${player.name} 掷出 ${faces.join(" + ")} = ${total} 点。`);
  return move;
}

export function rollShop(state) {
  const bag = Object.keys(CARDS).filter((id) => shopWeightOf(id) > 0);
  const count = Math.min(bag.length, 6 + randInt(state, 3));
  const out = [];
  while (out.length < count && bag.length) {
    const total = bag.reduce((sum, id) => sum + shopWeightOf(id), 0);
    let roll = rand(state) * total;
    let chosen = bag[bag.length - 1];
    for (const id of bag) {
      roll -= shopWeightOf(id);
      if (roll <= 0) {
        chosen = id;
        break;
      }
    }
    out.push({ id: chosen, sold: false, rarity: cardRarity(chosen) });
    bag.splice(bag.indexOf(chosen), 1);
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
  if (state.passedBank && tile.kind !== "bank") {
    state.passedBank = false;
    state.pending = { type: "bank", visits: 0, thenLanding: true };
    pushLog(state, `${player.name} 路过银行，可以存取现金。`);
    return;
  }
  state.passedBank = false;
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
      state.cutin = { kind: "fate", playerId: player.id, at: Date.now(), title: fate.title, text: fate.text };
      pushLog(state, `${player.name} 抽到命运「${fate.title}」。`);
      break;
    }
    case "news":
    case "chance": {
      const news = pick(state, NEWS);
      state.pending = { type: "news", newsId: news.id, tileKind: tile.kind, public: true };
      state.cutin = { kind: tile.kind === "chance" ? "chance" : "news", playerId: player.id, at: Date.now(), title: news.title, text: news.text };
      pushLog(state, `${tile.kind === "chance" ? "机会" : "城市新闻"}：${news.title}。`);
      break;
    }
    case "bonus": {
      const amount = scalePayout(state, 800 + randInt(state, 700));
      creditIncome(player, amount);
      pushLog(state, `${player.name} 踩中加钱格，获得 ${amount.toLocaleString("zh-CN")} 元，已存入银行。`);
      state.pending = { type: "info", title: "金色加钱格", text: `捡到一笔奖金 ${amount.toLocaleString("zh-CN")} 元，已经存进银行。`, tone: "good", then: "post" };
      break;
    }
    case "penalty": {
      const amount = scalePayout(state, 500 + randInt(state, 1000));
      pushLog(state, `${player.name} 踩中扣钱格，罚款 ${amount.toLocaleString("zh-CN")} 元。`);
      const r = tryPay(state, player, amount, null);
      if (r === "paid") {
        state.pending = { type: "info", title: "灰色扣钱格", text: `被罚了 ${amount.toLocaleString("zh-CN")} 元。`, tone: "bad", then: "post" };
      }
      break;
    }
    case "cardtile": {
      const id = pick(state, PUBLIC_CARD_IDS);
      giveCard(state, player, id);
      state.pending = { type: "info", title: "蓝色拾卡格", text: `捡到一张「${CARDS[id].name}」。`, tone: "good", then: "post" };
      break;
    }
    case "points": {
      const gain = 8 + randInt(state, 8);
      player.points += gain;
      pushLog(state, `${player.name} 踩中点券格，点券 +${gain}。`);
      state.pending = { type: "info", title: "点券格", text: `获得 ${gain} 点券。`, tone: "good", then: "post" };
      break;
    }
    case "magic":
      state.pending = { type: "magic" };
      pushLog(state, `${player.name} 走进魔法屋。`);
      break;
    case "minigame": {
      const game = rand(state) < 0.5 ? "coins" : "spirits";
      state.pending = { type: "minigame", game, duration: 15000, playerId: player.id };
      pushLog(state, `${player.name} 走进小游戏摊，准备玩「${minigameTitle(game)}」。`);
      break;
    }
    case "lottery":
      ensureLottery(state);
      state.pending = { type: "lottery", playerId: player.id };
      pushLog(state, `${player.name} 来到江南彩票站。`);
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

function noteTollSpirits(state, payer, owner, rawAmount) {
  if (!rawAmount) return;
  if (owner?.spirit === "wealth") {
    notifySpiritTrigger(state, owner, "wealth", "财神驾到，租金暴涨啦！", "财神护体，名下租金提高 50%！");
  }
  if (owner?.spirit === "badluck") {
    notifySpiritTrigger(state, owner, "badluck", "衰神作祟，租金变少了！", "衰神作祟，名下过路费降为 90%！");
  }
  if (payer?.spirit === "wealth") {
    notifySpiritTrigger(state, payer, "wealth", "财神保佑，免付过路费！", "财神护体，免付过路费！");
  } else if (payer?.spirit === "poverty") {
    notifySpiritTrigger(state, payer, "poverty", "穷神来了，过路费翻倍！", "穷神作祟，过路费翻倍！");
  }
}

function settleProperty(state, player, index) {
  const prop = lotProp(state, index);
  const tile = TILES[index];
  if (prop.owner == null) {
    if (player.spirit === "earth") {
      prop.owner = player.id;
      prop.level = 0;
      prop.mortgaged = false;
      prop.loan = 0;
      const line = `土地公显灵，免费占领 ${tileLabel(tile)}！`;
      notifySpiritTrigger(state, player, "earth", "土地公显灵，这块空地免费归你啦！", line);
      state.pending = null;
      if (tile.large && !prop.building) state.pending = { type: "chooseLarge", tile: index };
      return;
    }
    const price = landPrice(player, scaledCost(state, landCost(tile)), true);
    if (player.spirit === "fortune") {
      notifySpiritTrigger(state, player, "fortune", "福神保佑，买地升级半价优惠！", "福神保佑，买地升级半价优惠！");
    }
    state.pending = { type: tile.large ? "buyLarge" : "buy", tile: index, price };
    return;
  }
  if (prop.owner === player.id) {
    if (prop.mortgaged) {
      state.pending = { type: "redeem", tile: index, cost: Math.floor(prop.loan * 1.2) };
      return;
    }
    cleanseIfPark(state, player, index);
    if (tile.large && prop.building === "oil") {
      const payout = LARGE_BUILDINGS.oil.payout[Math.max(0, (prop.level || 1) - 1)] || 800;
      creditIncome(player, scalePayout(state, payout));
      pushLog(state, `${player.name} 视察油田，领取 ${scalePayout(state, payout).toLocaleString("zh-CN")} 元，已存入银行。`);
    }
    const cap = maxLevelOf(tile);
    if (tile.large && !prop.building) {
      state.pending = { type: "chooseLarge", tile: index };
      return;
    }
    if (prop.level >= cap) {
      state.pending = {
        type: "info",
        title: tile.large ? "自己的大地" : "自己的聚宝阁",
        text: tile.large
          ? `${tileLabel(tile)}的${levelName(tile, prop.level, prop.building)}已经升满，大地不收过路费。`
          : `${tileLabel(tile)}已经是聚宝阁，过路费 ${tollOf(state, index).toLocaleString("zh-CN")} 元。`,
        tone: "good",
        then: "post",
      };
      return;
    }
    const upCost = landPrice(player, scaledCost(state, upgradeCost(tile, prop.level)));
    if (player.spirit === "fortune") {
      notifySpiritTrigger(state, player, "fortune", "福神保佑，买地升级半价优惠！", "福神保佑，买地升级半价优惠！");
    }
    state.pending = { type: "upgrade", tile: index, cost: upCost, level: prop.level };
    return;
  }
  if (tile.large) {
    settleLargeVisit(state, player, index);
    return;
  }
  if (player.spirit === "earth" && !prop.mortgaged) {
    const prev = state.players[prop.owner];
    prop.owner = player.id;
    const line = `土地公显灵，免费占领 ${tileLabel(tile)}！`;
    notifySpiritTrigger(state, player, "earth", "土地公显灵，这块地归你所有啦！", line);
    pushLog(state, `土地公帮${player.name}收下了${prev.name}的${tileLabel(tile)}，没有支付过路费。`);
    state.pending = null;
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
  const rawToll = tollOf(state, index);
  const ownerForToll = state.players[prop.owner];
  noteTollSpirits(state, player, ownerForToll, rawToll);
  const amount = payerToll(player, rawToll);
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
  const chain = chainInfo(state, index, owner.id);
  state.pending = { type: "toll", tile: index, amount, to: owner.id, chain: chain.chain, mono: chain.mono };
  state.voiceCue = { playerId: player.id, kind: "payRent" };
  emitSpeech(state, player, "payRent");
}

function settleLargeVisit(state, player, index) {
  const prop = lotProp(state, index);
  const tile = TILES[index];
  const owner = state.players[prop.owner];
  const spec = LARGE_BUILDINGS[prop.building];
  if (prop.mortgaged || !spec) {
    state.pending = {
      type: "info",
      title: "大地",
      text: `${owner.name}的${tileLabel(tile)}不收过路费。`,
      tone: "neutral",
      then: "post",
    };
    return;
  }
  if (prop.building === "hotel") {
    const lv = Math.max(0, (prop.level || 1) - 1);
    const skip = LARGE_BUILDINGS.hotel.skip[lv] || 1;
    const rawFee = LARGE_BUILDINGS.hotel.fee[lv] || 300;
    noteTollSpirits(state, player, owner, rawFee);
    let fee = payerToll(player, rawFee);
    let waivedByFree = false;
    if (fee > 0 && player.freeTolls > 0) {
      player.freeTolls -= 1;
      fee = 0;
      waivedByFree = true;
      pushLog(state, `${player.name} 用免费卡抵消了${owner.name}大饭店的住宿费。`);
    }
    player.detained = skip;
    player.detainWhere = "hotel";
    let payResult = "paid";
    if (fee > 0) payResult = tryPay(state, player, fee, owner.id);
    emitSpeech(state, player, "payRent");
    if (fee > 0 && payResult === "paid") emitSpeech(state, owner, "collectRent");
    state.cutin = { kind: "hotel", playerId: player.id, at: Date.now() };
    pushLog(state, fee > 0
      ? `${player.name} 住进${owner.name}的大饭店，支付 ${fee.toLocaleString("zh-CN")} 元并休息 ${skip} 回合。`
      : `${player.name} 住进${owner.name}的大饭店，${waivedByFree ? "免费卡" : player.spirit === "wealth" ? "财神护体" : "本次"}免掉住宿费，仍要休息 ${skip} 回合。`);
    if (payResult === "raise" || player.bankrupt) return;
    state.pending = {
      type: "info",
      title: "大饭店",
      text: fee > 0
        ? `住宿费 ${fee.toLocaleString("zh-CN")} 元。你得在饭店休息 ${skip} 回合。`
        : `${waivedByFree ? "免费卡" : "财神护体"}，这次免掉住宿费。你仍得在饭店休息 ${skip} 回合。`,
      tone: fee > 0 ? "neutral" : "good",
      then: "post",
    };
    return;
  }
  if (prop.building === "mall") {
    const lv = Math.max(0, (prop.level || 1) - 1);
    const base = LARGE_BUILDINGS.mall.rent[lv] || 600;
    const wheel = [2, 3, 4, 5, 6, 8][randInt(state, 6)];
    const rawAmount = base * wheel;
    noteTollSpirits(state, player, owner, rawAmount);
    let amount = payerToll(player, rawAmount);
    let waivedByFree = false;
    if (amount > 0 && player.freeTolls > 0) {
      player.freeTolls -= 1;
      amount = 0;
      waivedByFree = true;
      pushLog(state, `${player.name} 用免费卡抵消了${owner.name}商业中心的租金。`);
    }
    let payResult = "paid";
    if (amount > 0) payResult = tryPay(state, player, amount, owner.id);
    emitSpeech(state, player, "payRent");
    if (amount > 0 && payResult === "paid") emitSpeech(state, owner, "collectRent");
    pushLog(state, amount > 0
      ? `${player.name} 在${owner.name}的商业中心转到 ${wheel} 倍，支付 ${amount.toLocaleString("zh-CN")} 元。`
      : `${player.name} 在${owner.name}的商业中心转到 ${wheel} 倍，${waivedByFree ? "免费卡" : "财神护体"}免付租金。`);
    if (payResult === "raise" || player.bankrupt) return;
    state.pending = {
      type: "info",
      title: "商业中心",
      text: amount > 0
        ? `轮盘转到 ${wheel} 倍，应付 ${amount.toLocaleString("zh-CN")} 元。`
        : `轮盘转到 ${wheel} 倍，${waivedByFree ? "免费卡" : "财神护体"}，这次不用付租金。`,
      tone: amount > 0 ? "bad" : "good",
      then: "post",
    };
    return;
  }
  if (prop.building === "oil" && player.id === owner.id) {
    const payout = LARGE_BUILDINGS.oil.payout[Math.max(0, (prop.level || 1) - 1)] || 800;
    creditIncome(player, scalePayout(state, payout));
    pushLog(state, `${player.name} 视察油田，领取 ${scalePayout(state, payout).toLocaleString("zh-CN")} 元，已存入银行。`);
    state.pending = { type: "info", title: "石油公司", text: `油田分红 ${scalePayout(state, payout).toLocaleString("zh-CN")} 元，已存入银行。`, tone: "good", then: "post" };
    return;
  }
  if (prop.building === "temple" || prop.building === "park") cleanseIfPark(state, player, index);
  state.pending = {
    type: "info",
    title: spec.name,
    text: `${owner.name}的${spec.name}。${spec.desc}`,
    tone: "neutral",
    then: "post",
  };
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
      if (fate.amount >= 0) creditIncome(player, scalePayout(state, fate.amount));
      else tryPay(state, player, scalePayout(state, -fate.amount), null);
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
      const id = pick(state, PUBLIC_CARD_IDS);
      giveCard(state, player, id);
      break;
    }
    case "deposit":
      if (player.deposit > 0) {
        const g = Math.floor(player.deposit * 0.1) + 200;
        player.deposit += g;
        pushLog(state, `${player.name} 的存款额外增加 ${g.toLocaleString("zh-CN")} 元。`);
      } else {
        creditIncome(player, scalePayout(state, 500));
        pushLog(state, `${player.name} 没有存款，改得 ${scalePayout(state, 500).toLocaleString("zh-CN")} 元并存入银行。`);
      }
      break;
    case "upgrade": {
      const owned = [];
      for (let i = 0; i < TILES.length; i++) {
        const prop = state.props[i];
        if (prop && prop.owner === player.id && !prop.mortgaged && prop.level < maxLevelOf(TILES[i]) && (!TILES[i].large || prop.building)) owned.push(i);
      }
      if (!owned.length) {
        creditIncome(player, scalePayout(state, 800));
        pushLog(state, `没有可升级的地，改得 ${scalePayout(state, 800).toLocaleString("zh-CN")} 元并存入银行。`);
      } else {
        const i = pick(state, owned);
        state.props[i].level += 1;
        markUpgrade(state, i, state.props[i].level, state.props[i].building);
        pushLog(state, `${tileLabel(TILES[i])} 免费升到${levelName(TILES[i], state.props[i].level, state.props[i].building)}。`);
      }
      break;
    }
    case "hospital": {
      sendToHold(state, player, "hospital", 2);
      state.pending = {
        type: "info",
        title: "去医馆",
        text: "身体不适，已被送到回春医馆。下回合无法行动。",
        tone: "bad",
        then: "post",
      };
      break;
    }
    case "jail": {
      sendToHold(state, player, "jail", 2);
      state.pending = {
        type: "info",
        title: "进大牢",
        text: "被官差请去大牢。下回合无法行动。",
        tone: "bad",
        then: "post",
      };
      break;
    }
    case "mix":
      player.points += 8;
      creditIncome(player, scalePayout(state, 600));
      break;
    case "vehicle":
      giveCard(state, player, fate.vehicle === "car" ? "car" : "moto");
      break;
    case "away": {
      const turns = fate.away === "alien" ? 2 + randInt(state, 2) : (fate.turns || 2);
      player.away = turns;
      player.awayKind = fate.away || "vacation";
      state.pending = {
        type: "info",
        title: fate.title,
        text: `${player.name} 将离开 ${turns} 天，期间不受针对在场玩家的事件影响。`,
        tone: "neutral",
        then: "post",
      };
      break;
    }
    case "forceCard": {
      const cost = scalePayout(state, 800);
      if (spend(state, player, cost) || (pullDeposit(state, player, cost), spend(state, player, cost))) {
        giveCard(state, player, pick(state, PUBLIC_CARD_IDS));
      } else {
        tryPay(state, player, cost, null);
      }
      break;
    }
    default:
      break;
  }
}

function applyNews(state, news) {
  state.pending = null;
  state.headline = news.title;
  state.cutin = { kind: "news", playerId: state.current, at: Date.now(), title: news.title, text: news.text };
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
        if (prop && prop.owner != null && !prop.mortgaged && prop.level < maxLevelOf(TILES[i]) && (!TILES[i].large || prop.building)) {
          prop.level += 1;
          n += 1;
        }
      }
      pushLog(state, n ? `全城 ${n} 处房产升了一级。` : "城里没有可升级的房产。");
      break;
    }
    case "bonus":
      for (const p of activePlayers(state)) creditIncome(p, scalePayout(state, 1500));
      break;
    case "tax": {
      const ids = activePlayers(state).map((p) => p.id);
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
        pushLog(state, `${tileLabel(TILES[i])} 被拆迁，降为${levelName(TILES[i], state.props[i].level, state.props[i].building)}。`);
      }
      if (!hit.length) pushLog(state, "没有可拆迁的建筑。");
      break;
    }
    case "points":
      for (const p of activePlayers(state)) p.points += 10;
      break;
    case "moto":
      for (const p of activePlayers(state)) {
        if ((p.vehicle || "foot") === "foot" && !p.cards.some((c) => c.id === "moto" || c.id === "car")) giveCard(state, p, "moto");
      }
      break;
    case "car": {
      const lead = activePlayers(state).slice().sort((a, b) => totalAssets(state, b) - totalAssets(state, a))[0];
      if (lead && lead.vehicle !== "car") giveCard(state, lead, "car");
      break;
    }
    case "hongbao":
      for (const p of activePlayers(state)) creditIncome(p, scalePayout(state, 1200));
      break;
    case "priceUp":
      state.tollMul = 1.5;
      state.tollLeft = 3;
      break;
    case "auditDay": {
      const ids = activePlayers(state).map((p) => p.id);
      state.payQueue = ids
        .map((id) => ({
          playerId: id,
          amount: Math.round(state.players[id].cash * 0.08 + state.players[id].deposit * 0.04),
          creditorId: null,
        }))
        .filter((j) => j.amount >= 80);
      pumpQueue(state);
      break;
    }
    case "lotTax": {
      const ranked = activePlayers(state).slice().sort((a, b) => lotCount(state, b.id) - lotCount(state, a.id) || a.id - b.id);
      const top = ranked[0];
      if (top) {
        const amount = scalePayout(state, 400 * Math.max(1, lotCount(state, top.id)));
        tryPay(state, top, amount, null);
        pushLog(state, `${top.name} 名下土地最多，缴纳房产税 ${amount.toLocaleString("zh-CN")} 元。`);
      }
      break;
    }
    case "topDividend": {
      const ranked = activePlayers(state).slice().sort((a, b) => b.deposit - a.deposit || a.id - b.id);
      const top = ranked[0];
      if (top) {
        const gain = scalePayout(state, 800 + Math.floor(top.deposit * 0.05));
        creditIncome(top, gain);
        pushLog(state, `${top.name} 存款最多，获得银行分红 ${gain.toLocaleString("zh-CN")} 元。`);
      }
      break;
    }
    case "relief": {
      const ranked = activePlayers(state).slice().sort((a, b) => a.cash - b.cash || a.id - b.id);
      const low = ranked[0];
      if (low) {
        const gain = scalePayout(state, 1200);
        creditIncome(low, gain);
        pushLog(state, `${low.name} 现金最少，获得救济金 ${gain.toLocaleString("zh-CN")} 元，已存入银行。`);
      }
      break;
    }
    case "saveAll":
      for (const p of activePlayers(state)) {
        if (p.cash > 0) {
          p.deposit += p.cash;
          pushLog(state, `${p.name} 把现金 ${p.cash.toLocaleString("zh-CN")} 元全部存进银行。`);
          p.cash = 0;
        }
      }
      break;
    case "cardSwap":
      for (const p of activePlayers(state)) {
        if (!p.cards.length) continue;
        const drop = p.cards.splice(randInt(state, p.cards.length), 1)[0];
        pushLog(state, `${p.name} 交出或丢掉了「${CARDS[drop.id]?.name || "卡牌"}」。`);
      }
      break;
    default:
      break;
  }
}

function lotCount(state, ownerId) {
  return state.props.filter((p) => p && p.owner === ownerId).length;
}

function applyMagic(state, spellId) {
  const player = current(state);
  const spell = MAGIC_SPELLS.find((s) => s.id === spellId) || MAGIC_SPELLS[0];
  const pool = activePlayers(state);
  const target = pool.length ? pick(state, pool) : player;
  state.pending = null;
  pushLog(state, `${player.name} 在魔法屋施放「${spell.name}」，抽中了${target.name}。`);
  if (spell.id === "jail") sendToHold(state, target, "jail", 3);
  else if (spell.id === "bankAll") {
    target.deposit += target.cash;
    target.cash = 0;
  } else if (spell.id === "halfHand") {
    const keep = Math.ceil(target.cards.length / 2);
    target.cards = target.cards.slice(0, keep);
  } else if (spell.id === "gainCards") {
    for (let i = 0; i < 3; i++) giveCard(state, target, pick(state, PUBLIC_CARD_IDS));
  } else if (spell.id === "goodSpirit") possess(state, target, pick(state, GOOD_SPIRITS));
  else if (spell.id === "badSpirit") possess(state, target, pick(state, BAD_SPIRITS));
  state.pending = {
    type: "info",
    title: "魔法屋",
    text: `「${spell.name}」落到了${target.name}身上。${spell.text}`,
    tone: spell.tone === "good" ? "good" : "bad",
    then: "post",
  };
}

export const ITEM_PLACE_RANGE = 5;

/** Road-graph BFS. Walks every link, including forks, in both directions. */
export function tilesWithinSteps(from, maxSteps = ITEM_PLACE_RANGE) {
  const start = Number(from);
  const limit = Math.max(0, maxSteps | 0);
  if (!Number.isInteger(start) || start < 0 || start >= BOARD_LEN) return [];
  const dist = new Map([[start, 0]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const d = dist.get(cur);
    if (d >= limit) continue;
    for (const nb of neighborsOf(cur)) {
      if (dist.has(nb)) continue;
      dist.set(nb, d + 1);
      queue.push(nb);
    }
  }
  return queue;
}

function inItemRange(player, tile) {
  return tilesWithinSteps(player?.pos ?? 0, ITEM_PLACE_RANGE).includes(tile);
}

function validItemTile(state, tile) {
  if (tile == null || tile < 0 || tile >= MAIN_BOARD_LEN) return false;
  if (!TILES[tile] || TILES[tile].kind === "start" || isExitTile(tile)) return false;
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
    if (!inItemRange(player, target)) return "只能放在身边 5 步以内的格子";
    if (state.items.length >= 8) return "地图上的道具太多了";
    return "";
  }
  if (cardId === "equal") return "";
  if (cardId === "audit") {
    const other = state.players[target];
    if (!other || other.bankrupt || other.id === player.id) return "要选另一名玩家";
    if (other.cash <= 0) return "对方没有现金可查";
    return "";
  }
  if (cardId === "turtle" || cardId === "reverse") {
    const other = state.players[target];
    if (!other || other.bankrupt) return "要选一名仍在场的玩家";
    if (!inStepRange(player.pos, other.pos)) return "只能对身边 5 步内的玩家使用";
    return "";
  }
  if (cardId === "banish") {
    if (player.spirit) return "";
    const near = (state.boardSpirits || []).find((s) => inStepRange(player.pos, s.tile, 8));
    if (!near) return "附近没有可送走的神仙";
    return "";
  }
  if (cardId === "buy") {
    const tileIndex = lotIndexOf(player.pos);
    const tile = TILES[tileIndex];
    const prop = lotProp(state, tileIndex);
    if (!tile || tile.kind !== "property" || !prop || prop.owner == null || prop.owner === player.id) {
      return "只能站在对手地皮上使用购地卡";
    }
    if (prop.mortgaged) return "抵押中的地不能买";
    const base = scaledCost(state, landCost(tile));
    const price = landPrice(player, Math.floor(base * 1.5), false);
    if (!canSpend(player, price)) return "现金不够，购地卡没有打出";
    return "";
  }
  if (cardId === "wreck") {
    const tileIndex = lotIndexOf(player.pos);
    const tile = TILES[tileIndex];
    const prop = lotProp(state, tileIndex);
    if (!tile || tile.kind !== "property" || !prop || prop.owner == null || prop.owner === player.id || prop.mortgaged || prop.level <= 0) {
      return "只能站在对手有建筑的地皮上使用拆屋卡";
    }
    if (tile.large && !prop.building && prop.level <= 0) return "只能站在对手有建筑的地皮上使用拆屋卡";
    return "";
  }
  if (cardId === "monster") {
    if (state.monster) return "城里已经有一只怪兽了";
    if (target == null) return "";
    if (typeof target !== "number" || target < 0 || target >= BOARD_LEN) return "要选一个格子";
    if (!inStepRange(player.pos, target)) return "只能把怪兽放到身边 5 步以内";
    return "";
  }
  if (cardId === "stay") {
    if (state.hasRolled) return "已经掷过骰子了";
    return "";
  }
  if (cardId === "moto" || cardId === "car" || cardId === "doll" || cardId === "summon") return "";
  if (cardId === "sleepwalk") {
    const other = state.players[target];
    if (!other || other.bankrupt || other.id === player.id) return "要选另一名玩家";
    if (!inStepRange(player.pos, other.pos)) return "只能对身边 5 步内的玩家使用";
    return "";
  }
  if (cardId === "sleep") {
    const other = state.players[target];
    if (!other || other.bankrupt) return "要选一名仍在场的玩家";
    return "";
  }
  if (cardId === "missile") {
    if (typeof target !== "number" || !state.players[target]) return "要选一名仍在场的对手";
    const other = state.players[target];
    if (!other || other.bankrupt) return "要选一名仍在场的对手";
    if (other.id === player.id) return "导弹要瞄准对手";
    return "";
  }
  if (cardId === "worker") {
    const tile = TILES[target];
    const prop = lotProp(state, target);
    if (!tile || tile.kind !== "property" || !prop || prop.owner !== player.id) return "要选自己的房产";
    if (!inStepRange(player.pos, target)) return "只能升级身边 5 步内的房产";
    if (prop.mortgaged || prop.level >= maxLevelOf(tile) || (tile.large && !prop.building)) return "这里不能升级";
    return "";
  }
  if (cardId === "repay") {
    const other = state.players[target];
    if (!other || other.bankrupt || other.id === player.id) return "要选另一名玩家";
    if (other.deposit <= 0) return "对方没有银行存款";
    return "";
  }
  if (cardId === "teleport") {
    const tile = typeof target === "object" ? target?.tile : target;
    const who = typeof target === "object" ? target?.playerId : player.id;
    if (!state.players[who] || state.players[who].bankrupt) return "要选一名仍在场的玩家";
    if (tile == null || tile < 0 || tile >= MAIN_BOARD_LEN) return "要选一个主路格子";
    return "";
  }
  if (cardId === "nuke") {
    if (target == null || target < 0 || target >= BOARD_LEN) return "要选一个格子";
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
    const living = livingPlayers(state);
    const sum = living.reduce((n, p) => n + p.cash, 0);
    const share = Math.floor(sum / Math.max(1, living.length));
    let remain = sum - share * living.length;
    for (const p of living) {
      p.cash = share + (remain > 0 ? 1 : 0);
      if (remain > 0) remain -= 1;
    }
    extra = `所有在场玩家平分现金，你现在有 ${player.cash.toLocaleString("zh-CN")} 元。`;
    state.pending = {
      type: "info",
      title: "均富卡",
      text: extra,
      tone: "neutral",
      then: "post",
      public: true,
      global: true,
    };
  } else if (cardId === "free") {
    player.freeTolls += 1;
    extra = "下一次过路费可以免掉。";
  } else if (cardId === "audit") {
    const other = state.players[target];
    const tax = other.cash > 0 ? Math.min(other.cash, Math.max(1, Math.round(other.cash * 0.15))) : 0;
    if (tax <= 0) extra = `${other.name}没有现金可查。`;
    else {
      other.cash -= tax;
      creditIncome(player, tax);
      extra = `向${other.name}征收 ${tax.toLocaleString("zh-CN")} 元。`;
    }
  } else if (cardId === "buy") {
    const tileIndex = lotIndexOf(player.pos);
    const tile = TILES[tileIndex];
    const prop = lotProp(state, tileIndex);
    const base = scaledCost(state, landCost(tile));
    const price = landPrice(player, Math.floor(base * 1.5), false);
    const seller = prop.owner;
    spend(state, player, price);
    if (seller != null && !state.players[seller].bankrupt) creditIncome(state.players[seller], price);
    prop.owner = player.id;
    prop.mortgaged = false;
    prop.loan = 0;
    extra = `以 ${price.toLocaleString("zh-CN")} 元现金买下${tileLabel(tile)}。`;
  } else if (cardId === "wreck") {
    const tileIndex = lotIndexOf(player.pos);
    const prop = lotProp(state, tileIndex);
    const owner = state.players[prop.owner];
    prop.level -= 1;
    if (TILES[tileIndex].large && prop.level <= 0) prop.building = null;
    extra = `${owner.name}的${tileLabel(TILES[tileIndex])}降为${levelName(TILES[tileIndex], prop.level, prop.building)}。`;
  } else if (cardId === "turtle") {
    applyTurtle(state.players[target]);
    extra = `${state.players[target].name}变成乌龟，连续 3 回合每回合只走 1 步。`;
  } else if (cardId === "reverse") {
    const victim = state.players[target];
    const oldDir = victim.dir || 1;
    const oldAhead = defaultNext(victim.pos, victim.from, oldDir);
    victim.dir = -oldDir;
    if (oldAhead != null && oldAhead !== victim.pos) victim.from = oldAhead;
    const now = victim.dir === 1 ? "顺时针" : "逆时针";
    extra = `${victim.name}改为${now}行走。`;
  } else if (cardId === "monster") {
    const start = typeof target === "number" ? target : player.pos;
    state.monster = { pos: start, dir: player.dir || 1, left: 3, ownerId: player.id };
    const smashed = smashLotByMonster(state, start, true);
    extra = smashed
      ? `怪兽降临在${tileLabel(TILES[start])}，当场夷平建筑，之后还会沿街继续拆屋。`
      : `怪兽出现在${tileLabel(TILES[start])}，之后会沿街拆房子。`;
    state.cardFx = { id: "monster", playerId: player.id, tile: start, target: start, at: Date.now() };
  } else if (cardId === "banish") {
    if (player.spirit) {
      const spec = SPIRITS[player.spirit];
      releaseSpirit(state, player);
      state.spiritFx = { playerId: player.id, id: "banish", good: true, banish: true, at: state.log.length };
      extra = `${spec?.name || "神仙"}离开了${player.name}。`;
    } else {
      const near = (state.boardSpirits || [])
        .filter((s) => inStepRange(player.pos, s.tile, 8))
        .sort((a, b) => tilesWithinSteps(player.pos, 8).indexOf(a.tile) - tilesWithinSteps(player.pos, 8).indexOf(b.tile))[0];
      dismissBoardSpirit(state, near);
      extra = `${SPIRITS[near.id]?.name || "神仙"}被从${tileLabel(TILES[near.tile])}送走。`;
    }
    state.voiceCue = { playerId: player.id, kind: "banish" };
  } else if (cardId === "moto" || cardId === "car") {
    const summoned = grantVehicle(state, player, cardId);
    extra = summoned ? `召唤出${vehicleOf(cardId).name}！` : "已经有更好的车，这张卡换成了点券。";
  } else if (cardId === "missile") {
    const other = state.players[target];
    const hitTile = other.pos;
    const loss = Math.min(other.cash, 400);
    other.cash -= loss;
    destroyVehicle(state, other);
    const prop = lotProp(state, hitTile);
    if (prop && prop.level > 0) {
      prop.level -= 1;
      if (TILES[hitTile].large && prop.level <= 0) prop.building = null;
    }
    sendToHold(state, other, "hospital", 2);
    state.bombFx = { tile: hitTile, playerId: other.id, kind: "missile", at: Date.now() };
    extra = `${other.name} 被导弹击中，损失 ${loss.toLocaleString("zh-CN")} 元并送进医院，载具和所在地产也受损。`;
  } else if (cardId === "stay") {
    state.forcedRoll = 0;
    extra = `停留在${tileLabel(TILES[player.pos])}，接着会再次触发当前格子。`;
  } else if (cardId === "worker") {
    const prop = lotProp(state, target);
    prop.level += 1;
    markUpgrade(state, target, prop.level, prop.building);
    extra = `${tileLabel(TILES[target])}升到${levelName(TILES[target], prop.level, prop.building)}。`;
  } else if (cardId === "sleep") {
    const other = state.players[target];
    applySleep(other);
    extra = `${other.name} 陷入冬眠，连续 3 回合无法行动。`;
  } else if (cardId === "doll") {
    let pos = player.pos;
    let from = player.from;
    let cleared = 0;
    const walked = [];
    for (let i = 0; i < 10; i++) {
      const next = defaultNext(pos, from, player.dir || 1);
      from = pos;
      pos = next;
      walked.push(pos);
      const before = state.items.length;
      state.items = state.items.filter((it) => it.tile !== pos);
      cleared += before - state.items.length;
    }
    if (state.dog && walked.includes(state.dog.pos)) {
      dismissDog(state);
      extra = `机器娃娃前进 10 步，清除了 ${cleared} 个路面道具，并赶走了恶犬。`;
    } else extra = `机器娃娃前进 10 步，清除了 ${cleared} 个路面道具。`;
  } else if (cardId === "summon") {
    extra = summonGoodSpirit(state, player);
  } else if (cardId === "sleepwalk") {
    const other = state.players[target];
    applySleepwalk(other);
    extra = `${other.name} 开始梦游，持续 3 回合。`;
  } else if (cardId === "repay") {
    const other = state.players[target];
    const loss = Math.max(1, Math.round(other.deposit * 0.2));
    other.deposit = Math.max(0, other.deposit - loss);
    extra = `${other.name} 被追缴存款 ${loss.toLocaleString("zh-CN")} 元。`;
  } else if (cardId === "teleport") {
    const tile = typeof target === "object" ? target.tile : target;
    const whoId = typeof target === "object" ? target.playerId : player.id;
    const other = state.players[whoId];
    other.from = other.pos;
    other.pos = tile;
    extra = `${other.name} 被传送到${tileLabel(TILES[tile])}。`;
    const landedSpirit = tryAttachBoardSpirit(state, other, tile);
    if (landedSpirit) extra += `正好停在${SPIRITS[landedSpirit.id].name}身边，被附身了。`;
    applyTeleportHazards(state, other);
  } else if (cardId === "nuke") {
    const radius = tilesWithinSteps(target, 2);
    const hitLots = new Set();
    for (const i of radius) {
      const prop = lotProp(state, i);
      if (!prop || prop.level <= 0) continue;
      const lotId = lotIndexOf(i);
      if (hitLots.has(lotId)) continue;
      hitLots.add(lotId);
      prop.level = Math.max(0, prop.level - 2);
      if (TILES[i].large && prop.level <= 0) prop.building = null;
    }
    state.items = (state.items || []).filter((it) => !radius.includes(it.tile));
    const nukeHits = livingPlayers(state).filter((other) => radius.includes(other.pos));
    for (const other of nukeHits) {
      destroyVehicle(state, other);
      sendToHold(state, other, "hospital", 2);
    }
    state.bombFx = { tile: target, playerId: player.id, kind: "nuke", at: Date.now() };
    extra = `${tileLabel(TILES[target])}遭到核弹轰炸。`;
    state.nukeHits = nukeHits.map((p) => p.id);
  }
  const focusTile = cardFocusTile(state, player, cardId, target);
  state.cardFx = {
    id: cardId,
    playerId: player.id,
    tile: focusTile,
    target,
    at: Date.now(),
  };
  pushLog(state, `${player.name} 使用「${spec.name}」。${extra}`);
  if (CAST_SPEAK_CARDS.has(cardId)) emitSpeech(state, player, "castCard");
  if (cardId === "buy") emitSpeech(state, player, "buyBuild");
  if (cardId === "turtle" || cardId === "reverse" || cardId === "sleep" || cardId === "sleepwalk" || cardId === "missile") {
    const victim = state.players[typeof target === "number" ? target : target?.playerId];
    if (victim && victim.id !== player.id) emitSpeech(state, victim, "hitTrap");
  }
  if (cardId === "nuke") {
    for (const id of state.nukeHits || []) {
      const other = state.players[id];
      if (other && other.id !== player.id) emitSpeech(state, other, "hitTrap");
    }
    state.nukeHits = null;
  }
  if (cardId === "wreck" || cardId === "audit" || cardId === "repay") {
    const victimId = cardId === "wreck" ? lotProp(state, lotIndexOf(player.pos))?.owner : target;
    const victim = state.players[victimId];
    if (victim && victim.id !== player.id) emitSpeech(state, victim, "hitTrap");
  }
  return { ok: true, reason: extra || `使用了${spec.name}` };
}

function cardFocusTile(state, player, cardId, target) {
  if (cardId === "buy" || cardId === "wreck") return lotIndexOf(player.pos);
  if (cardId === "teleport") {
    const tile = typeof target === "object" ? target?.tile : target;
    return Number.isInteger(tile) ? tile : player.pos;
  }
  if (typeof target === "number") {
    if (["equal", "audit", "turtle", "reverse", "missile", "sleep", "sleepwalk", "banish", "repay"].includes(cardId)) {
      return state.players[target]?.pos ?? player.pos;
    }
    if (target >= 0 && target < BOARD_LEN) return target;
  }
  if (target && typeof target === "object") {
    if (Number.isInteger(target.tile)) return target.tile;
    if (target.playerId != null) return state.players[target.playerId]?.pos ?? player.pos;
  }
  return player.pos;
}

function makeLotteryTickets(state) {
  const tickets = [];
  const used = new Set();
  while (tickets.length < 6) {
    const serial = 1000 + randInt(state, 9000);
    if (used.has(serial)) continue;
    used.add(serial);
    tickets.push({ serial, sold: false });
  }
  return tickets;
}

export function buyLotteryNumber(state, player, number) {
  const lot = ensureLottery(state);
  const n = Number(number);
  if (!Number.isInteger(n) || n < 1 || n > 30) {
    note(state, "请选择 1 到 30 号");
    return false;
  }
  const key = String(n);
  if (lot.sold[key] != null) {
    note(state, "这个号码已经有人买了");
    return false;
  }
  if (!spend(state, player, LOTTERY_COST)) {
    note(state, "现金不够买彩票，请先到银行取款");
    return false;
  }
  lot.sold[key] = player.id;
  lot.pool += LOTTERY_COST * 2;
  pushLog(state, `${player.name} 用 ${LOTTERY_COST} 元现金买下本期 ${String(n).padStart(2, "0")} 号，奖池升至 ${lot.pool.toLocaleString("zh-CN")} 元。`);
  return true;
}

function playLottery(state, player, serial) {
  if (!spend(state, player, LOTTERY_COST)) {
    note(state, "现金不够买彩票，请先到银行取款");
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
  const paid = prize ? scalePayout(state, prize) : 0;
  if (paid) creditIncome(player, paid);
  pushLog(state, `${player.name} 花 ${LOTTERY_COST} 元现金买彩票 ${serial || ""}，${label}${paid ? "，得 " + paid.toLocaleString("zh-CN") + " 元并存入银行" : ""}。`);
  return { prize: paid, label, serial: serial || null };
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
  const prop = lotProp(state, tileIndex);
  const tile = TILES[tileIndex];
  if (!tile || tile.kind !== "property" || !prop || prop.owner !== player.id || prop.mortgaged || prop.level >= maxLevelOf(tile) || (tile.large && !prop.building)) {
    return { ok: false, reason: "这处地产不能升级" };
  }
  const cost = landPrice(player, scaledCost(state, upgradeCost(tile, prop.level)));
  if (!spend(state, player, cost)) return { ok: false, reason: "钱不够升级" };
  prop.level += 1;
  state.upgradesThisTurn = 1;
  markUpgrade(state, tileIndex, prop.level, prop.building);
  pushLog(state, `${player.name} 加盖${tileLabel(tile)}，现在是${levelName(tile, prop.level, prop.building)}。`);
  return { ok: true, cost };
}

export function canManage(state) {
  const player = current(state);
  return !!(
    state.beganTurn &&
    !state.over &&
    !state.pending &&
    !player.bankrupt &&
    player.human &&
    !(player.sleepwalk > 0)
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
    const prop = lotProp(state, action.tile);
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

  if (pnd.type === "fork") {
    const next = Number(decision?.next ?? decision?.tile);
    chooseFork(state, next);
    return;
  }

  if (pnd.type === "detain") {
    const who = current(state);
    if (act === "bail") {
      if (pnd.whereKey === "hotel" || !pnd.bail) {
        note(state, "旅馆休息不能提前离开");
        return;
      }
      if (!spend(state, who, pnd.bail)) {
        note(state, "现金和存款不够交保释金");
        return;
      }
      releaseHold(who);
      state.pending = null;
      pushLog(state, `${who.name} 支付 ${pnd.bail.toLocaleString("zh-CN")} 元，提前离开${pnd.where}。`);
    } else {
      who.detained = Math.max(0, who.detained - 1);
      pushLog(state, `${who.name} 在${pnd.where}度过了这一回合。`);
      if (who.detained <= 0) releaseHold(who);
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

  if (pnd.type === "magic") {
    applyMagic(state, decision.spell || decision.act);
    return;
  }

  if (pnd.type === "buy" || pnd.type === "buyLarge") {
    state.pending = null;
    if (act === "yes") {
      const tile = TILES[pnd.tile];
      const prop = lotProp(state, pnd.tile);
      if (prop.owner == null && spend(state, player, pnd.price)) {
        prop.owner = player.id;
        prop.level = 0;
        prop.mortgaged = false;
        prop.loan = 0;
        pushLog(state, `${player.name} 以 ${pnd.price.toLocaleString("zh-CN")} 元买入${tileLabel(tile)}。`);
        state.voiceCue = { playerId: player.id, kind: "buy" };
        emitSpeech(state, player, "buyBuild");
        if (tile.large) {
          const building = LARGE_BUILDINGS[decision.building] ? decision.building : null;
          if (building) applyLargeChoice(state, player, pnd.tile, building);
          else state.pending = { type: "chooseLarge", tile: pnd.tile };
        }
      } else if (act === "yes") note(state, "钱不够，没能买下");
    } else {
      pushLog(state, `${player.name} 放弃购买${tileLabel(TILES[pnd.tile])}。`);
    }
    return;
  }

  if (pnd.type === "chooseLarge") {
    const building = decision.building;
    if (!LARGE_BUILDINGS[building]) return;
    state.pending = null;
    applyLargeChoice(state, player, pnd.tile, building);
    return;
  }

  if (pnd.type === "upgrade") {
    state.pending = null;
    const prop = lotProp(state, pnd.tile);
    const tile = TILES[pnd.tile];
    if (act === "yes" && prop && prop.owner === player.id && !prop.mortgaged && prop.level < maxLevelOf(tile)) {
      if (spend(state, player, pnd.cost)) {
        prop.level += 1;
        markUpgrade(state, pnd.tile, prop.level, prop.building);
        pushLog(state, `${player.name} 把${tileLabel(tile)}升级为${levelName(tile, prop.level, prop.building)}。`);
      } else note(state, "钱不够升级");
    }
    return;
  }

  if (pnd.type === "redeem") {
    state.pending = null;
    const prop = lotProp(state, pnd.tile);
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
    if (r === "paid") {
      pushLog(state, `${player.name} 支付${label} ${amount.toLocaleString("zh-CN")} 元。`);
      if (pnd.type === "toll" && to != null) {
        emitSpeech(state, state.players[to], "collectRent");
        state.rentNotice = { to, from: player.id, amount, at: Date.now() };
      }
    }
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
        creditIncome(player, gain);
        const meta = STOCKS.find((x) => x.id === s.id);
        pushLog(state, `${player.name} 卖出${meta.name} ${qty} 股，得 ${gain.toLocaleString("zh-CN")} 元，已存入银行。`);
        if (pnd.type === "stock") pnd.traded = true;
      }
      return;
    }
    if (act === "done") {
      const resumeLanding = pnd.thenLanding;
      state.pending = null;
      if (resumeLanding) settleLanding(state);
    }
    return;
  }

  if (pnd.type === "researchPick") {
    const cardId = decision.cardId || decision.card;
    const lab = highestLab(state, player.id);
    if (!lab || !researchCardsFor(lab.prop.level || 1).includes(cardId)) return;
    player.researchCard = cardId;
    lab.prop.researchLeft = researchTurnsFor(lab.prop.level || 1);
    state.pending = null;
    pushLog(state, `${player.name} 的研究所开始研究「${CARDS[cardId].name}」，需要 ${lab.prop.researchLeft} 回合。`);
    return;
  }

  if (pnd.type === "shop") {
    if (act === "buy") {
      const item = state.shop.find((s) => s.id === decision.cardId && !s.sold);
      const spec = CARDS[decision.cardId];
      if (!item || !spec) return;
      if (player.cards.length >= HAND_LIMIT) {
        note(state, "手牌已满");
        return;
      }
      const cost = shopCost(player, spec);
      if (player.points < cost) {
        note(state, "点券不够");
        return;
      }
      player.points -= cost;
      item.sold = true;
      player.cards.push({ uid: `c${state.nextUid++}`, id: spec && decision.cardId });
      pushLog(state, `${player.name} 用 ${cost} 点券买了「${spec.name}」。`);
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

  if (pnd.type === "lottery" || pnd.type === "lotteryResult") {
    if (act === "play" || act === "buy" || act === "again") {
      buyLotteryNumber(state, player, decision.number ?? decision.serial);
      state.pending = { type: "lottery", playerId: player.id };
    } else state.pending = null;
    return;
  }

  if (pnd.type === "minigame") {
    const score = act === "finish" ? Math.max(0, Math.round(Number(decision.score) || 0)) : simulateMinigameScore((state.seed || 1) + state.day + player.id, pnd.game);
    const prize = minigameReward(score, priceIndexOf(state));
    creditIncome(player, prize);
    player.points += 4;
    const title = minigameTitle(pnd.game);
    pushLog(state, `${player.name} 玩「${title}」得到 ${score} 分，奖金 ${prize.toLocaleString("zh-CN")} 元已存入银行，另得点券 4。`);
    state.pending = {
      type: "info",
      title,
      text: `得分 ${score}。奖金 ${prize.toLocaleString("zh-CN")} 元已存入银行，另得点券 4。`,
      tone: "good",
      then: "post",
    };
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
    const reach = new Set(tilesWithinSteps(player.pos, ITEM_PLACE_RANGE));
    const out = [];
    for (let i = 0; i < MAIN_BOARD_LEN; i++) {
      if (!reach.has(i)) continue;
      if (TILES[i].kind === "start") continue;
      if (state.items.some((it) => it.tile === i)) continue;
      out.push({ value: i, label: tileLabel(TILES[i]) });
    }
    return out;
  }
  if (cardId === "equal" || cardId === "banish") return [];
  if (cardId === "audit" || cardId === "missile" || cardId === "repay") {
    return livingPlayers(state)
      .filter((p) => p.id !== player.id)
      .filter((p) => cardId !== "repay" || p.deposit > 0)
      .filter((p) => cardId !== "audit" || p.cash > 0)
      .map((p) => ({ value: p.id, label: `${p.emoji} ${p.name}　现金 ${p.cash.toLocaleString("zh-CN")}　存款 ${p.deposit.toLocaleString("zh-CN")}` }));
  }
  if (cardId === "turtle" || cardId === "reverse" || cardId === "sleep" || cardId === "sleepwalk") {
    return livingPlayers(state)
      .filter((p) => cardId === "sleep" || inStepRange(player.pos, p.pos))
      .filter((p) => cardId !== "sleepwalk" || p.id !== player.id)
      .map((p) => ({
        value: p.id,
        label: `${p.emoji} ${p.name}${p.id === player.id ? "（自己）" : ""}　${p.dir === 1 ? "顺时针" : "逆时针"}`,
      }));
  }
  if (cardId === "teleport") {
    return livingPlayers(state).map((p) => ({
      value: p.id,
      label: `${p.emoji} ${p.name}${p.id === player.id ? "（自己）" : ""}`,
    }));
  }
  if (cardId === "nuke") {
    const out = [];
    for (let i = 0; i < BOARD_LEN; i++) out.push({ value: i, label: tileLabel(TILES[i]) });
    return out;
  }
  if (cardId === "monster") {
    if (state.monster) return [];
    return tilesWithinSteps(player.pos, ITEM_PLACE_RANGE).map((i) => ({ value: i, label: tileLabel(TILES[i]) }));
  }
  if (cardId === "doll") {
    const path = [];
    let pos = player.pos;
    let from = player.from;
    for (let i = 0; i < 10; i++) {
      const next = defaultNext(pos, from, player.dir || 1);
      from = pos;
      pos = next;
      path.push({ value: pos, label: tileLabel(TILES[pos]) });
    }
    return path;
  }
  if (cardId === "worker") {
    const out = [];
    for (let i = 0; i < BOARD_LEN; i++) {
      if (!isLotAnchor(i)) continue;
      const tile = TILES[i];
      const prop = lotProp(state, i);
      if (!prop || prop.owner !== player.id || prop.mortgaged || prop.level >= maxLevelOf(tile) || (tile.large && !prop.building)) continue;
      if (!inStepRange(player.pos, i)) continue;
      out.push({ value: i, label: `${tileLabel(tile)} · ${levelName(tile, prop.level, prop.building)}` });
    }
    return out;
  }
  if (cardId === "banish") {
    return livingPlayers(state)
      .filter((p) => BAD_SPIRITS.includes(p.spirit))
      .map((p) => ({ value: p.id, label: `${p.emoji} ${p.name} · ${SPIRITS[p.spirit].name}` }));
  }
  if (cardId === "buy" || cardId === "wreck") return [];
  return [];
}

/** Tiles the 3D drag-to-place UI should highlight for a card. */
export function boardPlaceTiles(state, cardId) {
  const player = current(state);
  if (!player) return [];
  if (cardId === "missile" || cardId === "audit" || cardId === "repay" || cardId === "sleep" || cardId === "turtle" || cardId === "reverse" || cardId === "sleepwalk") {
    return listTargets(state, cardId)
      .map((t) => state.players[t.value]?.pos)
      .filter((pos) => Number.isInteger(pos));
  }
  if (cardId === "teleport") {
    const out = [];
    for (let i = 0; i < MAIN_BOARD_LEN; i++) out.push(i);
    return out;
  }
  if (cardId === "doll" || cardId === "monster" || cardId === "nuke") {
    return listTargets(state, cardId).map((t) => t.value);
  }
  const spec = CARDS[cardId];
  if (!spec) return [];
  if (spec.target === "tile" || spec.target === "lot" || spec.target === "building" || spec.target === "ownlot") {
    const ids = listTargets(state, cardId).map((t) => t.value);
    const extra = [];
    for (const id of ids) {
      extra.push(id);
      const pair = TILES[id]?.lotPair;
      if (pair) extra.push(...pair);
    }
    return [...new Set(extra)];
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
    !state.moveState &&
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
    !(player.sleepwalk > 0) &&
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
      if (before.type === "lottery" || before.type === "lotteryResult" || before.type === "shop" || before.type === "bank" || before.type === "stock" || before.type === "magic" || before.type === "minigame") {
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

function applyLargeChoice(state, player, tileIndex, building) {
  const prop = lotProp(state, tileIndex);
  const tile = TILES[tileIndex];
  if (!prop || prop.owner !== player.id || !tile?.large) return;
  prop.building = building;
  prop.level = Math.max(1, prop.level || 1);
  if (building === "lab") {
    prop.researchLeft = researchTurnsFor(prop.level || 1);
    if (player.human && !player.researchCard) {
      state.pending = { type: "researchPick", level: prop.level || 1, options: researchCardsFor(prop.level || 1) };
    } else if (!player.researchCard) {
      player.researchCard = researchCardsFor(prop.level || 1)[0];
    }
  }
  markUpgrade(state, tileIndex, prop.level, building);
  pushLog(state, `${player.name} 在${tileLabel(tile)}建起${LARGE_BUILDINGS[building].name}。`);
}

export { TILES, GROUPS, CARDS, LEVEL_NAMES, LARGE_BUILDINGS, tileLabel, LOTTERY_COST, HAND_LIMIT, VEHICLES, vehicleOf, maxDiceOf };
