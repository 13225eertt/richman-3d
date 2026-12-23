/** DOM rendering and board animation. */

import {
  CARDS,
  FATES,
  GROUPS,
  LARGE_BUILDINGS,
  CHARACTERS,
  LEVEL_NAMES,
  LOTTERY_COST,
  MAGIC_SPELLS,
  NEWS,
  RARITY_LABEL,
  STOCKS,
  TILES,
  cardRarity,
  isLotAnchor,
  SPIRITS,
  VEHICLES,
  cardScopeLabel,
  landCost,
  levelName,
  tileLabel,
  upgradeCost,
  vehicleOf,
  researchTurnsFor,
} from "./data.js";
import { avatarUrl } from "./guofeng.js";
import {
  buildingArtUrl,
  cardArtUrl,
  eventCardUrl,
  lotteryTicketUrl,
  spiritArtUrl,
} from "./art.js";
import { minigameTitle, startMinigame } from "./minigame.js";
import {
  allowedDice,
  canEnd,
  canPlayCards,
  canRoll,
  canSpend,
  chainInfo,
  computeToll,
  current,
  lotProp,
  shopCost,
  spiritHudState,
  liquidationOptions,
  setProgress,
  totalAssets,
  isPublicPending,
  pendingActorId,
  publicPendingKey,
  shouldShowPendingModal,
  publicModalDismissedLocally,
} from "./engine.js";
import { BOARD_PX, TILE, esc, formatCompact, formatMoney, tileXY, wait } from "./util.js";
import * as audio from "./audio.js";
import { CUTIN_MS, SPEECH_BUBBLE_MS, SPIRIT_BANNER_MS, TOAST_MS } from "./timing.js";

const PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};
const SLOTS = [
  [20, 22],
  [46, 22],
  [20, 48],
  [46, 48],
];

let onDecision = () => {};
let onOver = () => {};
let onTile = () => {};
let onDrawer = () => {};
let suppressModal = false;
let animLock = false;
let pickSet = null;
let scenePick = null;
let forkMeta = null;
export function setForkMeta(meta) {
  forkMeta = meta;
}
export function setScenePick(fn) {
  scenePick = fn;
}
let cam = { x: 0, y: 0, zoom: 1, mode: "follow" };
let audioCtx = null;
let muted = false;
let toastTimer = 0;

let overlayBound = false;
let overlayWatch = false;
let lastOverlayKey = "";
let dismissedPublicKey = "";
let publicLocalDismiss = false;

export function dismissPublicModalLocally(state) {
  dismissedPublicKey = publicPendingKey(state);
}

export function clearDismissedPublicModal() {
  dismissedPublicKey = "";
}

function bindOverlay() {
  const overlay = $("overlay");
  if (!overlay || overlayBound) return;
  overlayBound = true;
  const fire = (e) => {
    if (overlayWatch) return;
    const btn = e.target.closest?.("[data-act]");
    if (btn && overlay.contains(btn) && !btn.disabled) {
      e.preventDefault();
      onDecision(readAct(btn));
      return;
    }
    if (e.target === overlay && overlay.dataset.simpleAck === "1") {
      onDecision({ act: "ack" });
    }
  };
  overlay.addEventListener("click", fire);
}

export function bindUI(handlers) {
  onDecision = handlers.decision || onDecision;
  onOver = handlers.over || onOver;
  onTile = handlers.tile || onTile;
  onDrawer = handlers.drawer || onDrawer;
  bindOverlay();
}

export function setMuted(v) {
  muted = v;
}
export function suppress(v) {
  suppressModal = v;
}
export function setPickSet(indices) {
  pickSet = indices ? new Set(indices) : null;
  scenePick?.(indices);
}
export function hasPick() {
  return !!pickSet;
}
export function isPickable(index) {
  return !!pickSet && pickSet.has(index);
}

const $ = (id) => document.getElementById(id);

export function showScreen(id) {
  document.querySelectorAll(".screen").forEach((el) => {
    el.hidden = el.id !== id;
  });
  closeDrawer();
  $("overlay").hidden = true;
}

export function showStart() {
  showScreen("screen-home");
}

export function showGame() {
  showScreen("screen-game");
}

export function toast(msg) {
  if (!msg) return;
  const el = $("toast");
  el.hidden = false;
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, TOAST_MS);
}

export function toastDurationMs() {
  return TOAST_MS;
}

function blip(freq, dur = 0.07) {
  if (muted) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = audioCtx || new AC();
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = "triangle";
  o.frequency.value = freq;
  g.gain.value = 0.035;
  o.connect(g);
  g.connect(audioCtx.destination);
  o.start();
  const stop = audioCtx.currentTime + dur;
  g.gain.exponentialRampToValueAtTime(0.0001, stop);
  o.stop(stop);
}

export function buildBoard() {
  const board = $("board");
  board.innerHTML = "";
  const center = document.createElement("div");
  center.id = "center";
  center.innerHTML = `
    <div class="mini-seal">富</div>
    <h2>都市大富翁</h2>
    <div id="headline"></div>
    <div id="stocks" class="stock-mini"></div>`;
  board.appendChild(center);
  for (const tile of TILES) {
    const { x, y } = tileXY(tile.index);
    const el = document.createElement("button");
    el.type = "button";
    el.className = `tile k-${tile.kind}`;
    el.dataset.i = String(tile.index);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    if (tile.kind === "property") el.style.setProperty("--g", GROUPS[tile.group].color);
    const label = tile.city
      ? `<i class="bar"></i><span class="city">${esc(tile.city)}</span><span class="street">${esc(tile.name)}</span>`
      : `<span class="emo">${tile.emoji}</span><span class="street">${esc(tile.name)}</span>`;
    el.innerHTML = `${label}<i class="owner"></i><span class="houses"></span><span class="tag" hidden></span>`;
    board.appendChild(el);
  }
  const layer = document.createElement("div");
  layer.id = "pieces";
  board.appendChild(layer);
  board.onclick = (e) => {
    const tile = e.target.closest(".tile");
    if (!tile || board.dataset.dragged === "1") return;
    onTile(Number(tile.dataset.i));
  };
}

function pieceLayer() {
  return $("pieces");
}

function faceSrc(player) {
  if (!player) return "";
  if (player.look === "chao") return "/assets/preset-char/custom-char-preset.png";
  if (player.sprite) return player.sprite;
  return avatarUrl(player.look);
}

export function render(state, session = {}) {
  if (!state) return;
  const you = session.you ?? state.players.findIndex((p) => p.human);
  const player = state.players[you] || current(state);
  const actor = current(state);
  const day = $("day-label");
  const limit = state.maxDays ? ` / ${state.maxDays}` : "";
  const mul = state.tollMul === 1 ? "" : state.tollMul === 2 ? " · 旺季" : " · 淡季";
  if (day) day.textContent = `第 ${state.day}${limit} 日${mul}`;
  const hudName = $("hud-name");
  const hudCash = $("hud-cash");
  const hudAvatar = $("hud-avatar");
  const hudLevel = $("hud-level");
  const hudRank = $("hud-rank");
  const hudPrice = $("hud-price");
  if (hudName) hudName.textContent = player.name;
  if (hudCash) hudCash.innerHTML = `<span>¥${formatMoney(player.cash)}</span><small>存 ¥${formatMoney(player.deposit)}</small>`;
  if (hudAvatar) {
    const src = faceSrc(player);
    if (hudAvatar.tagName === "IMG") {
      hudAvatar.src = src || "/assets/guofeng/avatar-aning.png";
      hudAvatar.alt = player.name;
    } else hudAvatar.textContent = player.emoji;
  }
  if (hudLevel) hudLevel.textContent = `第 ${state.day} 日`;
  if (hudPrice) hudPrice.textContent = `物价 ×${Math.max(1, state.priceIndex || 1)}`;
  if (hudRank) {
    const ranks = state.players.slice().sort((a, b) => totalAssets(state, b) - totalAssets(state, a));
    hudRank.textContent = `NO.${Math.max(1, ranks.findIndex((p) => p.id === player.id) + 1)}`;
  }
  $("btn-speed").classList.toggle("on", !!session.fast);
  $("btn-speed").textContent = session.fast ? "加速中" : "加速";
  $("btn-auto").hidden = !!session.online;
  $("btn-speed").hidden = true;
  $("btn-chat").hidden = false;
  $("btn-auto").classList.toggle("on", !!session.autoplay);
  $("btn-auto").textContent = session.autoplay ? "托管中" : "托管";
  const banner = $("turn-banner");
  if (banner) {
    const mine = actor.id === you;
    banner.textContent = state.over ? "对局结束" : mine ? "轮到你了" : `等待 ${actor.name}`;
    banner.classList.toggle("mine", mine && !state.over);
  }

  const strip = $("players");
  strip.innerHTML = state.players
    .map((p) => {
      const assets = totalAssets(state, p);
      const face = faceSrc(p);
      const hud = spiritHudState(p);
      return `<button type="button" class="pchip${p.id === state.current && !state.over ? " now" : ""}${p.bankrupt ? " out" : ""}" data-player="${p.id}">
        <span class="chip-main">${face ? `<img class="chip-face" src="${esc(face)}" alt="">` : p.emoji}<b>${esc(p.name)}</b>${hud.id ? `<span class="chip-spirit" data-spirit-player="${p.id}" role="button" tabindex="0" aria-label="${esc(hud.name)}"><img src="${spiritArtUrl(hud.id)}" alt="${esc(hud.name)}"></span>` : ""}</span>
        <em>${p.bankrupt ? "破产" : `¥${formatCompact(p.cash)} · 存${formatCompact(p.deposit)}`}</em>
      </button>`;
    })
    .join("");
  strip.querySelectorAll(".pchip").forEach((btn) => {
    btn.onclick = (e) => {
      const badge = e.target.closest("[data-spirit-player]");
      if (badge) {
        e.preventDefault();
        e.stopPropagation();
        showSpiritPop(state, Number(badge.dataset.spiritPlayer));
        return;
      }
      onDrawer({ d: "player", id: btn.dataset.player });
    };
  });

  const latest = state.log[0];
  $("log-peek").textContent = latest ? `第${latest.day}日 ${latest.text}` : "对局开始";

  const me = player;
  const myTurn = actor.id === you;
  const cardsBtn = $("btn-cards");
  if (cardsBtn) {
    cardsBtn.hidden = false;
    cardsBtn.disabled = !myTurn || !canPlayCards(state) || !!session.autoplay;
    cardsBtn.innerHTML = `卡牌${me.cards.length ? `<span class="badge">${me.cards.length}</span>` : ""}`;
  }
  const badge = $("vehicle-badge");
  if (badge) {
    const v = vehicleOf(me.vehicle);
    badge.textContent = `${v.emoji} ${v.name}`;
  }
  const portrait = $("portrait-emoji");
  const portraitBtn = $("portrait");
  const portraitFace = $("portrait-face");
  const portraitLv = $("portrait-lv");
  if (portraitFace) {
    portraitFace.src = faceSrc(me) || "/assets/guofeng/avatar-aning.png";
    portraitFace.hidden = false;
  }
  if (portrait) portrait.hidden = true;
  if (portraitBtn) {
    portraitBtn.classList.add("photo");
    portraitBtn.style.backgroundImage = "";
  }
  if (portraitLv) portraitLv.textContent = String(Math.max(1, state.day));
  const spiritBadge = $("portrait-spirit");
  const myHud = spiritHudState(me);
  if (spiritBadge) {
    spiritBadge.hidden = !myHud.id;
    spiritBadge.innerHTML = myHud.id ? `<img src="${spiritArtUrl(myHud.id)}" alt="${esc(myHud.name)}"><b>${myHud.left}</b>` : "";
    spiritBadge.onclick = myHud.id
      ? (e) => {
        e.preventDefault();
        e.stopPropagation();
        showSpiritPop(state, me.id);
      }
      : null;
  }
  const pop = $("spirit-pop");
  if (pop && !pop.hidden) {
    const pid = Number(pop.dataset.playerId);
    const who = Number.isInteger(pid) ? state.players[pid] : me;
    if (!spiritHudState(who).id) hideSpiritPop();
  }
  if (!myHud.id) hideSpiritBanner();
  const fan = $("hand-fan");
  if (fan) fan.hidden = true;
  const pick = $("dice-pick");
  if (pick) {
    const max = allowedDice(me);
    const chosen = me.turtle > 0 ? 1 : Math.min(max, me.dicePick || 1);
    pick.querySelectorAll("[data-dice]").forEach((btn) => {
      const n = Number(btn.dataset.dice);
      btn.disabled = !myTurn || !!session.autoplay || !canRoll(state) || n > max;
      btn.classList.toggle("on", n === chosen);
    });
  }
  const audioBtn = $("btn-audio");
  if (audioBtn) audioBtn.textContent = session.sound === false ? "🔇" : "♪";

  const roll = $("btn-roll");
  const canAct = myTurn && !session.autoplay && !state.over;
  roll.classList.toggle("pulse", canAct && canRoll(state));
  if (state.over) {
    roll.disabled = true;
    roll.textContent = "已结束";
  } else if (!myTurn) {
    roll.disabled = true;
    roll.textContent = `${actor.name}行动中`;
  } else if (canRoll(state)) {
    roll.disabled = false;
    roll.textContent = state.forcedRoll ? String(state.forcedRoll) : "GO";
  } else if (canEnd(state)) {
    roll.disabled = false;
    roll.textContent = "结束";
  } else {
    roll.disabled = true;
    roll.textContent = "…";
  }

  const pendingActor = pendingActorId(state);
  const online = !!session.online;
  const publicEvent = isPublicPending(state.pending);
  const showModal = shouldShowPendingModal(state, you, online);
  const waitPill = $("wait-pill");
  if (waitPill) {
    const waiting = online && state.pending && !publicEvent && pendingActor !== you;
    waitPill.hidden = !waiting;
    if (waiting) {
      const who = state.players[pendingActor];
      waitPill.textContent = `等待 ${who?.name || "对方"} 处理事件…`;
    }
  }
  if (online && publicEvent && dismissedPublicKey && dismissedPublicKey !== publicPendingKey(state)) {
    dismissedPublicKey = "";
  }
  if (!state.pending) dismissedPublicKey = "";
  const locallyDismissed = online && publicModalDismissedLocally(state, you, dismissedPublicKey);
  publicLocalDismiss = online && publicEvent && pendingActor !== you;
  if (!showModal || locallyDismissed) {
    renderOverlay({ ...state, pending: null, over: state.over && showModal ? state.over : null }, false);
    if (state.over && showModal) renderOverlay(state, false);
    return;
  }
  renderOverlay(state, online && !publicEvent && pendingActor !== you);
}

function renderPieces(state) {
  const layer = pieceLayer();
  if (!layer) return;
  layer.innerHTML = "";
  state.players.forEach((p, i) => {
    if (p.bankrupt) return;
    const el = document.createElement("div");
    el.className = "token" + (p.id === state.current ? " me" : "");
    el.style.setProperty("--c", p.color);
    el.dataset.pid = String(p.id);
    el.textContent = p.emoji;
    if (p.dir === -1) {
      const rev = document.createElement("span");
      rev.className = "rev";
      rev.textContent = "↩";
      el.appendChild(rev);
    }
    placePiece(el, p.pos, i);
    layer.appendChild(el);
  });
  if (state.monster) {
    const el = document.createElement("div");
    el.id = "monster";
    el.textContent = "👾";
    placePiece(el, state.monster.pos, 0);
    el.style.marginLeft = "8px";
    layer.appendChild(el);
  }
}

function placePiece(el, index, slot) {
  const { x, y } = tileXY(index);
  const [ox, oy] = SLOTS[slot % 4];
  el.style.left = `${x + ox}px`;
  el.style.top = `${y + oy}px`;
}

function tokenEl(pid) {
  return document.querySelector(`.token[data-pid="${pid}"]`);
}

export function focusIndex(index) {
  if (cam.mode !== "follow") return;
  const wrap = $("board-wrap");
  if (!wrap) return;
  const { x, y } = tileXY(index);
  const z = cam.zoom;
  cam.x = wrap.clientWidth / 2 - (x + TILE / 2) * z;
  cam.y = wrap.clientHeight / 2 - (y + TILE / 2) * z;
  applyCam();
}

export function zoomFit() {
  const wrap = $("board-wrap");
  cam.mode = "fit";
  const z = Math.min(wrap.clientWidth, wrap.clientHeight) / BOARD_PX * 0.94;
  cam.zoom = z;
  cam.x = (wrap.clientWidth - BOARD_PX * z) / 2;
  cam.y = (wrap.clientHeight - BOARD_PX * z) / 2;
  applyCam();
  return cam.mode;
}

export function zoomFollow(index) {
  cam.mode = "follow";
  cam.zoom = 1;
  focusIndex(index);
  return cam.mode;
}

export function camMode() {
  return cam.mode;
}

function applyCam() {
  const board = $("board");
  if (!board) return;
  board.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.zoom})`;
}

export function installPan() {
  const wrap = $("board-wrap");
  const board = $("board");
  let drag = null;
  wrap.addEventListener("pointerdown", (e) => {
    if (e.target.closest && e.target.closest("button.tile") && pickSet) {
      drag = null;
      return;
    }
    drag = { x: e.clientX, y: e.clientY, ox: cam.x, oy: cam.y, id: e.pointerId };
    board.dataset.dragged = "0";
  });
  wrap.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 8) {
      board.dataset.dragged = "1";
      cam.mode = "manual";
      cam.x = drag.ox + dx;
      cam.y = drag.oy + dy;
      applyCam();
    }
  });
  const end = () => {
    drag = null;
    setTimeout(() => {
      if (board) board.dataset.dragged = "0";
    }, 0);
  };
  wrap.addEventListener("pointerup", end);
  wrap.addEventListener("pointercancel", end);
  window.addEventListener("resize", () => {
    if (cam.mode === "fit") zoomFit();
  });
}

function dieHTML(face) {
  const on = new Set(PIPS[face] || []);
  let cells = "";
  for (let i = 0; i < 9; i++) cells += `<i class="${on.has(i) ? "on" : ""}"></i>`;
  return `<div class="die rolling">${cells}</div>`;
}

export async function animateDice(faces, fast) {
  const layer = $("dice-layer");
  layer.hidden = false;
  const ticks = fast ? 4 : 8;
  for (let t = 0; t < ticks; t++) {
    layer.innerHTML = faces.map(() => dieHTML(1 + Math.floor(Math.random() * 6))).join("");
    blip(420 + t * 30, 0.04);
    await wait(fast ? 36 : 68);
  }
  layer.innerHTML = faces
    .map((f) => dieHTML(f).replace(" rolling", ""))
    .join("");
  blip(620, 0.09);
  await wait(fast ? 90 : 320);
}

export function hideDice() {
  $("dice-layer").hidden = true;
}

export async function animateMove(move, fast) {
  if (!move) return;
  animLock = true;
  const el = tokenEl(move.playerId);
  const ms = fast ? 40 : 145;
  const path = move.path || [];
  for (let i = 0; i < path.length; i++) {
    if (el) placePiece(el, path[i], move.playerId);
    focusIndex(path[i]);
    const ev = (move.events || []).find((e) => e.at === i);
    if (ev) floater(path[i], ev.text, ev.kind);
    blip(ev ? 700 : 520, 0.03);
    await wait(ms);
  }
  if (move.teleport != null && el) {
    placePiece(el, move.teleport, move.playerId);
    focusIndex(move.teleport);
    floater(move.teleport, "送医", "bad");
    await wait(fast ? 80 : 220);
  }
  animLock = false;
}

export async function animateMonster(info, fast) {
  if (!info?.path?.length) return;
  animLock = true;
  let el = document.getElementById("monster");
  const layer = pieceLayer();
  if (!el && layer) {
    el = document.createElement("div");
    el.id = "monster";
    el.textContent = "👾";
    layer.appendChild(el);
  }
  const ms = fast ? 46 : 160;
  for (const index of info.path) {
    if (el) {
      placePiece(el, index, 0);
      el.style.marginLeft = "8px";
    }
    focusIndex(index);
    await wait(ms);
  }
  animLock = false;
}

export function showDiceBadge(text, on = true) {
  let el = $("dice-result");
  if (!el) {
    el = document.createElement("div");
    el.id = "dice-result";
    document.body.appendChild(el);
  }
  el.hidden = !on || !text;
  el.textContent = text || "";
}

function floater(index, text, kind) {
  const board = $("board");
  const { x, y } = tileXY(index);
  const el = document.createElement("div");
  el.className = `floater ${kind || ""}`;
  el.textContent = text;
  el.style.left = `${x + TILE / 2}px`;
  el.style.top = `${y + 8}px`;
  board.appendChild(el);
  setTimeout(() => el.remove(), 900);
}

let miniHandle = null;
function stopMiniGame() {
  if (miniHandle) {
    miniHandle.stop();
    miniHandle = null;
  }
}
function mountMiniGame(state, watch) {
  const canvas = $("minigame-canvas");
  const pnd = state.pending;
  if (!canvas || !pnd || pnd.type !== "minigame") return;
  if (watch) {
    const g = canvas.getContext("2d");
    g.fillStyle = "#ffe8b8";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = "#3a250f";
    g.font = "700 22px sans-serif";
    g.textAlign = "center";
    g.fillText("对方正在玩小游戏…", canvas.width / 2, canvas.height / 2);
    return;
  }
  miniHandle = startMinigame(canvas, pnd.game, {
    duration: pnd.duration || 15000,
    onDone: (score) => onDecision({ act: "finish", score }),
    onSfx: (name, extra) => audio.play(name, extra),
  });
}

function overlayStateKey(state, watch) {
  const pnd = state.pending;
  const actorId = pnd?.playerId != null ? pnd.playerId : state.current;
  const player = state.players[actorId] || {};
  return JSON.stringify({
    over: state.over || null,
    pending: pnd || null,
    watch: !!watch,
    cash: player.cash,
    deposit: player.deposit,
    points: player.points,
    cards: (player.cards || []).map((c) => c.uid).join(","),
    shop: state.shop || null,
    lottery: state.lottery || null,
    day: state.day,
  });
}

function renderOverlay(state, watch = false) {
  const overlay = $("overlay");
  bindOverlay();
  overlayWatch = !!watch;
  if (suppressModal || (!state.pending && !state.over)) {
    stopMiniGame();
    overlay.hidden = true;
    overlay.innerHTML = "";
    overlay.dataset.miniKey = "";
    overlay.dataset.simpleAck = "";
    lastOverlayKey = "";
    return;
  }
  const nextKey = overlayStateKey(state, watch);
  if (!overlay.hidden && lastOverlayKey === nextKey && overlay.innerHTML) {
    overlay.querySelectorAll("[data-act]").forEach((btn) => {
      if (watch) btn.disabled = true;
    });
    return;
  }
  lastOverlayKey = nextKey;
  if (state.over) {
    overlay.hidden = false;
    overlay.className = "center";
    overlay.dataset.simpleAck = "";
    overlay.innerHTML = overHTML(state);
    overlay.querySelectorAll("[data-over]").forEach((btn) => {
      btn.onclick = () => onOver(btn.dataset.over);
    });
    return;
  }
  const pnd = state.pending;
  const miniKey = pnd.type === "minigame" ? `${pnd.game}:${pnd.playerId ?? state.current}:${state.day}` : "";
  if (pnd.type === "minigame" && overlay.dataset.miniKey === miniKey && overlay.querySelector("#minigame-canvas")) {
    return;
  }
  stopMiniGame();
  const center = ["info", "fate", "news", "lotteryResult", "lottery", "minigame"].includes(pnd.type);
  overlay.hidden = false;
  overlay.className = center ? "center" : pnd.type === "fork" ? "fork-pass" : "";
  overlay.dataset.miniKey = miniKey;
  overlay.dataset.simpleAck = ["info", "fate", "news"].includes(pnd.type) ? "1" : "";
  overlay.innerHTML = modalHTML(state);
  overlay.querySelectorAll("[data-act]").forEach((btn) => {
    if (watch) btn.disabled = true;
  });
  if (publicLocalDismiss) {
    overlay.querySelectorAll("[data-act]").forEach((btn) => {
      btn.disabled = false;
    });
  }
  if (pnd.type === "minigame") mountMiniGame(state, watch);
}

function readAct(btn) {
  const act = btn.dataset.act;
  const decision = { act };
  if (btn.dataset.tile) decision.tile = Number(btn.dataset.tile);
  if (btn.dataset.tile && btn.dataset.act === "fork") decision.next = Number(btn.dataset.tile);
  if (btn.dataset.building) decision.building = btn.dataset.building;
  if (btn.dataset.amt) decision.amountSpec = btn.dataset.amt;
  if (btn.dataset.field) decision.field = btn.dataset.field;
  if (btn.dataset.stock) decision.stockId = btn.dataset.stock;
  if (btn.dataset.qty) decision.qty = Number(btn.dataset.qty);
  if (btn.dataset.card) decision.cardId = btn.dataset.card;
  if (btn.dataset.spell) decision.spell = btn.dataset.spell;
  if (btn.dataset.vehicle) decision.vehicle = btn.dataset.vehicle;
  if (btn.dataset.uid) decision.uid = btn.dataset.uid;
  if (btn.dataset.serial) decision.serial = Number(btn.dataset.serial);
  if (btn.dataset.number) decision.number = Number(btn.dataset.number);
  if (btn.dataset.score) decision.score = Number(btn.dataset.score);
  if (btn.dataset.liq != null && btn.dataset.liq !== "") decision.liqIndex = Number(btn.dataset.liq);
  return decision;
}

function sheet(title, body, actions) {
  return `<div class="sheet"><h3>${esc(title)}</h3>${body}<div class="row">${actions}</div></div>`;
}

function modalHTML(state) {
  const pnd = state.pending;
  const player = state.players[pnd.playerId != null ? pnd.playerId : state.current];
  if (pnd.type === "info") {
    return card(pnd.title, `<p>${esc(pnd.text)}</p><p class="muted">看完后点继续。</p>`, `<button type="button" class="btn primary" data-act="ack">继续 / 知道了</button>`, pnd.tone);
  }
  if (pnd.type === "fate") {
    const fate = FATES.find((f) => f.id === pnd.fateId);
    return eventModal("fate", "命运", fate.title, fate.text, `<button type="button" class="btn primary" data-act="ack">继续 / 知道了</button>`);
  }
  if (pnd.type === "news") {
    const news = NEWS.find((f) => f.id === pnd.newsId);
    const kind = pnd.tileKind === "chance" ? "chance" : "news";
    return eventModal(kind, kind === "chance" ? "机会" : "城市新闻", news.title, news.text, `<button type="button" class="btn primary" data-act="ack">继续 / 知道了</button>`);
  }
  if (pnd.type === "fork") {
    const opts = (pnd.options || []).map((idx, i) => {
      const tile = TILES[idx];
      const meta = forkMeta?.[idx];
      const arrow = meta?.arrow || (i === 0 ? "←" : "→");
      const word = meta?.word || (i === 0 ? "往左" : "往右");
      const dest = meta?.dest || tile.city || tileLabel(tile);
      const color = meta?.color || (i === 0 ? "#f5a623" : "#22d3ee");
      return `<button type="button" class="choice fork-choice" data-act="fork" data-tile="${idx}" style="--fork:${color}">${esc(arrow)} ${esc(word)}：${esc(dest)}</button>`;
    }).join("");
    return `<div class="fork-banner"><div class="fork-hint">点击棋盘上的箭头选择路线</div><div class="fork-fallback">${opts}</div></div>`;
  }
  if (pnd.type === "researchPick") {
    const opts = (pnd.options || []).map((id) => {
      const spec = CARDS[id];
      const unlockLevel = { worker: 1, repay: 2, remote: 3, teleport: 4, nuke: 5 }[id] || 1;
      const turns = researchTurnsFor(unlockLevel);
      return `<button type="button" class="choice art-choice" data-act="research" data-card="${id}">
        <img src="${cardArtUrl(id)}" alt="">
        <span><b>${esc(spec.name)} · ${turns}回合</b><small>${esc(spec.desc)}</small></span>
      </button>`;
    }).join("");
    return sheet("研究所选题", `<p>研究所 ${pnd.level} 级，点选一张卡片开始研究。</p><div class="art-list">${opts}</div>`, "");
  }
  if (pnd.type === "buyLarge" || pnd.type === "chooseLarge") {
    const tile = TILES[pnd.tile];
    const afford = pnd.type === "chooseLarge" || canSpend(player, pnd.price);
    const opts = Object.values(LARGE_BUILDINGS).filter((b) => b.id !== "park").map((b) =>
      `<button type="button" class="choice large-opt art-choice" data-act="yes" data-building="${b.id}"${afford ? "" : " disabled"}>
        <img src="${buildingArtUrl(b.id)}" alt="">
        <span><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></span>
      </button>`,
    ).join("");
    return sheet(
      pnd.type === "buyLarge" ? "买入大地" : "选择大地建筑",
      `<p class="lead">${esc(tileLabel(tile))} · 2×2 大地</p>
       <p class="muted">大地不收过路费。${pnd.price ? `地价 ${formatMoney(pnd.price)} 元。` : ""}请选择一座特殊建筑。</p>
       ${opts}`,
      pnd.type === "buyLarge" ? `<button type="button" class="btn ghost" data-act="no">放弃</button>` : "",
    );
  }
  if (pnd.type === "buy" || pnd.type === "upgrade") {
    const tile = TILES[pnd.tile];
    const g = GROUPS[tile.group];
    const set = setProgress(state, pnd.tile, player.id);
    const rows = [0, 1, 2, 3, 4]
      .map((lv) => {
        const toll = computeToll(state, pnd.tile, lv, player.id);
        return `<li><span>${LEVEL_NAMES[lv]}</span><b>${formatMoney(toll)} 元</b></li>`;
      })
      .join("");
    const afford = canSpend(player, pnd.type === "buy" ? pnd.price : pnd.cost);
    if (pnd.type === "buy") {
      return sheet(
        "买入空地",
        `<p class="lead">${esc(tileLabel(tile))}</p>
         <p class="muted">${esc(g.name)} · 地价 ${formatMoney(pnd.price)} 元 · 本街 ${set.n}/${set.total}${set.chain ? " · 连锁加租" : ""}${set.mono ? " · 整街翻倍 ×2" : ""}</p>
         <ul class="toll-list">${rows}</ul>
         <p class="muted">现金 ${formatMoney(player.cash)} 元。现金不够时请先到银行取款。</p>`,
        `<button type="button" class="btn ghost" data-act="no">放弃</button>
         <button type="button" class="btn primary" data-act="yes"${afford ? "" : " disabled"}>买入</button>`,
      );
    }
    const next = levelName(tile, pnd.level + 1, lotProp(state, pnd.tile)?.building);
    return sheet(
      "升级房产",
      `<p class="lead">${esc(tileLabel(tile))} · 现在是${levelName(tile, pnd.level, lotProp(state, pnd.tile)?.building)}</p>
       <p>升到${next}需要 <b>${formatMoney(pnd.cost)}</b> 元</p>
       <ul class="toll-list">${rows}</ul>`,
      `<button type="button" class="btn ghost" data-act="no">先不盖</button>
       <button type="button" class="btn primary" data-act="yes"${afford ? "" : " disabled"}>升级</button>`,
    );
  }
  if (pnd.type === "redeem") {
    const afford = canSpend(player, pnd.cost);
    return sheet(
      "赎回土地",
      `<p>${esc(tileLabel(TILES[pnd.tile]))}正在抵押，赎回需要 ${formatMoney(pnd.cost)} 元。</p>`,
      `<button type="button" class="btn ghost" data-act="no">以后再说</button>
       <button type="button" class="btn primary" data-act="yes"${afford ? "" : " disabled"}>赎回</button>`,
    );
  }
  if (pnd.type === "toll") {
    const owner = state.players[pnd.to];
    const prop = lotProp(state, pnd.tile);
    return sheet(
      "支付过路费",
      `<p class="lead">${esc(tileLabel(TILES[pnd.tile]))}</p>
       <p>这是${owner.emoji}${esc(owner.name)}的${levelName(TILES[pnd.tile], prop.level, prop.building)}。</p>
       ${pnd.chain ? `<p class="muted">${pnd.mono ? "整街翻倍 ×2" : "连锁加租"}生效。</p>` : ""}
       <p>应付 <b>${formatMoney(pnd.amount)}</b> 元。现金不够时会先取存款，还不够就要变卖资产。</p>`,
      `<button type="button" class="btn primary" data-act="pay">继续 / 支付 ${formatMoney(pnd.amount)}</button>`,
    );
  }
  if (pnd.type === "tax") {
    return sheet(
      "税务局",
      `<p>根据现金和存款，这次要缴 <b>${formatMoney(pnd.amount)}</b> 元。</p>`,
      `<button type="button" class="btn primary" data-act="pay">继续 / 缴税</button>`,
    );
  }
  if (pnd.type === "detain") {
    const afford = canSpend(player, pnd.bail);
    return sheet(
      pnd.where,
      `<p>你被留在${esc(pnd.where)}。可以支付 ${formatMoney(pnd.bail)} 元马上离开，或者本回合休息。</p>`,
      `<button type="button" class="btn ghost" data-act="serve">休息</button>
       <button type="button" class="btn primary" data-act="bail"${afford ? "" : " disabled"}>支付离开</button>`,
    );
  }
  if (pnd.type === "raise") {
    const opts = liquidationOptions(state, player.id);
    const gap = Math.max(0, pnd.amount - player.cash);
    const list = opts
      .map(
        (o, i) =>
          `<button type="button" class="choice" data-act="liquidate" data-liq="${i}">${esc(o.label)}</button>`,
      )
      .join("");
    return sheet(
      "现金不够",
      `<p>${esc(player.name)}还差 <b>${formatMoney(gap)}</b> 元。卖股票、拆楼或抵押来凑。</p>
       ${list || `<p class="muted">已经没有可变卖的资产。</p>`}`,
      `<button type="button" class="btn primary" data-act="pay">再试着支付</button>
       <button type="button" class="btn ghost" data-act="bankrupt">宣告破产</button>`,
    );
  }
  if (pnd.type === "bank" || pnd.type === "stock") {
    return moneyHTML(state, player, pnd.type);
  }
  if (pnd.type === "shop") return shopHTML(state, player);
  if (pnd.type === "magic") {
    const opts = MAGIC_SPELLS.map((spell) =>
      `<button type="button" class="choice" data-act="cast" data-spell="${spell.id}"><b>${esc(spell.name)}</b><small>${esc(spell.text)} 会随机落到一名在场玩家身上，也可能是自己。</small></button>`,
    ).join("");
    return sheet("魔法屋", `<p>选一道咒语。命运会随机点中一位还在场上的玩家。</p>${opts}`, "");
  }
  if (pnd.type === "lottery" || pnd.type === "lotteryResult") {
    return lotteryHTML(state, player);
  }
  if (pnd.type === "minigame") {
    return `<div class="card-modal minigame-modal">
      <h3>${esc(minigameTitle(pnd.game))}</h3>
      <p class="muted">${pnd.game === "spirits" ? "点坏神仙得分，别点到好神仙。" : "左右拖动接金币，躲开炸弹。"}</p>
      <canvas id="minigame-canvas" class="minigame-canvas" width="360" height="480"></canvas>
      <div class="row">
        <button type="button" class="btn ghost" data-act="auto">托管结算</button>
      </div>
    </div>`;
  }
  return sheet("提示", "<p>继续</p>", `<button type="button" class="btn primary" data-act="ack">好</button>`);
}

function eventModal(kind, title, headline, text, actions) {
  return `<div class="card-modal event-modal tone-good">
    <img class="event-art" src="${eventCardUrl(kind, headline)}" alt="">
    <h3>${esc(title)}</h3>
    <p class="lead">${esc(headline)}</p>
    <p>${esc(text)}</p>
    <div class="row">${actions}</div>
  </div>`;
}

function lotteryHTML(state, player) {
  const lot = state.lottery || { pool: 10000, sold: {}, nextDrawDay: 30 };
  const sold = lot.sold || {};
  const mine = [];
  const buttons = [];
  for (let n = 1; n <= 30; n++) {
    const ownerId = sold[String(n)];
    const owner = ownerId != null ? state.players[ownerId] : null;
    const minePick = ownerId === player.id;
    if (minePick) mine.push(String(n).padStart(2, "0"));
    const cls = owner ? `sold owned${minePick ? " mine" : ""}` : "";
    const disabled = owner ? " disabled" : player.cash < LOTTERY_COST ? " disabled" : "";
    const ownerStyle = owner ? `--owner:${owner.color};border-color:${owner.color};background:color-mix(in srgb, ${owner.color} 28%, #fffaf1)` : "";
    buttons.push(`<button type="button" class="lottery-num ${cls}" data-act="buy" data-number="${n}" data-owner="${owner ? owner.id : ""}"${disabled} style="${ownerStyle}">
      <b>${String(n).padStart(2, "0")}</b>
      ${owner ? `<i class="lottery-owner-pill" style="background:${esc(owner.color)}">${esc(owner.name)}</i>` : `<small>${LOTTERY_COST}</small>`}
    </button>`);
  }
  const left = Math.max(0, (lot.nextDrawDay || 30) - (state.day || 1));
  const legend = state.players
    .filter((p) => !p.bankrupt)
    .map((p) => `<span class="lottery-legend-item"><i style="background:${esc(p.color)}"></i>${esc(p.name)}</span>`)
    .join("");
  return `<div class="card-modal lottery-modal">
    <h3>江南彩票</h3>
    <div class="lottery-banner">
      <b>本期奖池 ${formatMoney(lot.pool || 10000)}</b>
      <span>距月底开奖还剩 ${left} 天</span>
    </div>
    <p class="muted">选 01–30 号，每注 ${formatMoney(LOTTERY_COST)} 现金。同一号码本期只能一人购买。中奖奖金进入银行存款。</p>
    <div class="lottery-legend" aria-label="角色颜色图例"><b>角色颜色图例</b>${legend}</div>
    <div class="lottery-nums">${buttons.join("")}</div>
    <p class="lottery-mine">我的本期号码：${mine.length ? mine.join("、") : "还没有"}</p>
    <p class="muted">现金 ${formatMoney(player.cash)} · 存款 ${formatMoney(player.deposit)}</p>
    <div class="row"><button type="button" class="btn primary" data-act="leave">离开</button></div>
  </div>`;
}

function card(title, body, actions, tone) {
  return `<div class="card-modal ${tone ? "tone-" + tone : ""}"><div class="seal" style="width:52px;height:52px;font-size:26px">${title === "命运" ? "运" : title === "城市新闻" ? "闻" : "富"}</div><h3>${esc(title)}</h3>${body}<div class="row">${actions}</div></div>`;
}

function moneyHTML(state, player, type) {
  const stocks = state.stocks
    .map((s) => {
      const meta = STOCKS.find((x) => x.id === s.id);
      const have = player.shares[s.id] || 0;
      const cls = s.change > 0 ? "up" : s.change < 0 ? "down" : "";
      return `<div class="statline"><span>${meta.emoji} ${esc(meta.name)} <b class="${cls}">${s.price}</b></span><span>持有 ${have}</span></div>
        <div class="row">
          <button type="button" class="btn" data-act="buyStock" data-stock="${s.id}" data-qty="1">买入1股</button>
          <button type="button" class="btn" data-act="sellStock" data-stock="${s.id}" data-qty="1"${have ? "" : " disabled"}>卖出1股</button>
        </div>`;
    })
    .join("");
  const bankBits =
    type === "bank"
      ? `<div class="statline"><span>现金</span><b>${formatMoney(player.cash)}</b></div>
         <div class="statline"><span>存款</span><b>${formatMoney(player.deposit)}</b></div>
         <div class="money-grid">
           <button type="button" class="btn" data-act="deposit" data-amt="1000">存1000</button>
           <button type="button" class="btn" data-act="deposit" data-amt="half">存一半</button>
           <button type="button" class="btn" data-act="deposit" data-amt="all">全部存入</button>
           <button type="button" class="btn" data-act="withdraw" data-amt="1000">取1000</button>
           <button type="button" class="btn" data-act="withdraw" data-amt="half">取一半</button>
           <button type="button" class="btn" data-act="withdraw" data-amt="all">全部取出</button>
         </div>
         <p class="muted">收入进银行，花钱用现金。存款日终计息。过路费、税款和罚款在现金不够时才会动用存款。</p>`
      : `<p class="muted">红涨绿跌。想存取现金，请走到银行。</p>`;
  return sheet(type === "bank" ? "银行" : "证券交易所", `${bankBits}<h3 style="margin-top:14px">股票</h3>${stocks}`, `<button type="button" class="btn primary" data-act="done">离开</button>`);
}

function shopHTML(state, player) {
  const goods = state.shop
    .map((item) => {
      const spec = CARDS[item.id];
      const cost = shopCost(player, spec);
      const rarity = item.rarity || cardRarity(item.id);
      return `<button type="button" class="shop-card rarity-${esc(rarity)}" data-act="buy" data-card="${item.id}"${item.sold || player.points < cost ? " disabled" : ""}>
        <span class="rarity-pill ${esc(rarity)}">${esc(RARITY_LABEL[rarity] || "普通")}</span>
        <img src="${cardArtUrl(item.id)}" alt="">
        <b>${esc(spec.name)}</b>
        <em class="scope-tag">${esc(cardScopeLabel(item.id))}</em>
        <small>${cost} 点券${item.sold ? " · 售出" : ""}</small>
      </button>`;
    })
    .join("");
  const hand = player.cards
    .map((c) => {
      const spec = CARDS[c.id];
      const back = Math.max(1, Math.floor(spec.cost / 2));
      return `<button type="button" class="choice" data-act="sell" data-uid="${esc(c.uid)}">卖回「${esc(spec.name)}」得 ${back} 点券</button>`;
    })
    .join("");
  return sheet(
    "道具店",
    `<p>你有 <b>${player.points}</b> 点券，手牌 ${player.cards.length}/8。货架每次随机上新，普通卡更常见。</p>
     <div class="shop-grid">${goods}</div>
     ${hand ? `<h3 style="margin-top:12px">卖回手牌</h3>${hand}` : ""}`,
    `<button type="button" class="btn primary" data-act="done">离开</button>`,
  );
}

function overHTML(state) {
  const over = state.over;
  const names = over.winners.map((id) => state.players[id].name).join("、");
  const human = state.players.find((p) => p.human);
  const won = human && over.winners.includes(human.id);
  const reason = over.type === "last" ? "其他人都破产了。" : `走到第 ${state.maxDays} 日，按总资产结算。`;
  const bits = ["#e4b65a", "#9d2430", "#1f7a58", "#4c7fd1", "#e39b2b"];
  const confetti = bits
    .map((c, i) => `<i style="--c:${c};--x:${12 + i * 18}%"></i>`)
    .join("");
  const ranks = over.ranks
    .map((r, i) => {
      const win = over.winners.includes(r.id);
      return `<li class="${win ? "win" : ""}"><span>${i + 1}. ${r.emoji} ${esc(r.name)}${r.bankrupt ? " · 破产" : ""}</span><b>${formatMoney(r.assets)}</b></li>`;
    })
    .join("");
  return `<div class="card-modal"><div class="confetti">${confetti}</div><div class="seal" style="width:58px;height:58px;font-size:28px">${won ? "胜" : "终"}</div>
    <h3>${esc(names)} 获胜</h3>
    <p>${won ? "这一局是你的。" : human ? `${esc(human.name)}这次没能笑到最后。` : ""}${esc(reason)}</p>
    <ol class="ranks">${ranks}</ol>
    <div class="row">
      <button type="button" class="btn ghost" data-over="menu">回主菜单</button>
      <button type="button" class="btn primary" data-over="again">再来一局</button>
    </div></div>`;
}

export function openDrawer(html, center = false) {
  const drawer = $("drawer");
  drawer.hidden = false;
  drawer.className = center ? "center" : "";
  drawer.innerHTML = html;
  drawer.onclick = (e) => {
    if (e.target === drawer) closeDrawer();
  };
  drawer.querySelectorAll("[data-d]").forEach((btn) => {
    btn.onclick = () => onDrawer({ ...btn.dataset });
  });
  const close = drawer.querySelector("[data-close]");
  if (close) close.onclick = () => closeDrawer();
}

export function closeDrawer() {
  const drawer = $("drawer");
  drawer.hidden = true;
  drawer.innerHTML = "";
}

export function handHTML(state) {
  const player = current(state);
  const counts = {};
  for (const c of player.cards) counts[c.id] = (counts[c.id] || 0) + 1;
  const cards = player.cards
    .map((c, i) => {
      const spec = CARDS[c.id];
      const rot = (i - (player.cards.length - 1) / 2) * 4;
      return `<button type="button" class="illust-card k-${esc(c.id)}" data-d="card" data-uid="${esc(c.uid)}" style="--rot:${rot}deg">
        <img src="${cardArtUrl(c.id)}" alt="">
        <b>${esc(spec.name)}</b>
        <em class="scope-tag">${esc(cardScopeLabel(c.id))}</em>
        <small>${esc(spec.desc)}</small>
        <span class="cnt">x${counts[c.id]}</span>
      </button>`;
    })
    .join("");
  return `<div class="sheet card-drawer"><h3>手牌 ${player.cards.length}/8</h3>
    <p class="muted">本回合还能用 ${Math.max(0, 3 - state.cardsUsed)} 张。点一张使用，点空白处收起。</p>
    <div class="illust-fan">${cards || `<p>还没有卡。走到道具店，用点券买。</p>`}</div>
    <div class="row"><button type="button" class="btn primary" data-close="1">收起</button></div></div>`;
}

export function targetHTML(title, targets) {
  const list = targets
    .map(
      (t) =>
        `<button type="button" class="choice" data-d="target" data-value="${esc(t.value)}">${esc(t.label)}</button>`,
    )
    .join("");
  return `<div class="sheet aim-sheet"><h3>${esc(title)}</h3>
    <div style="max-height:36vh;overflow:auto">${list || `<p>现在没有合适的目标。</p>`}</div>
    <div class="row"><button type="button" class="btn ghost" data-d="cancel">取消</button></div></div>`;
}

export function assetHTML(state, playerId, manage) {
  const player = state.players[playerId];
  const props = [];
  for (let i = 0; i < TILES.length; i++) {
    if (!isLotAnchor(i)) continue;
    const prop = lotProp(state, i);
    if (!prop || prop.owner !== playerId) continue;
    const tile = TILES[i];
    const g = GROUPS[tile.group];
    let actions = "";
    if (manage && playerId === current(state).id) {
      if (!prop.mortgaged && prop.level < (tile.large ? 5 : 4) && !(state.upgradesThisTurn >= 1) && (!tile.large || prop.building)) {
        actions += `<button type="button" class="btn" data-d="upgrade" data-tile="${i}">升级 ${formatMoney(upgradeCost(tile, prop.level))}</button>`;
      }
      if (!prop.mortgaged && prop.level > 0) {
        actions += `<button type="button" class="btn" data-d="down" data-tile="${i}">卖楼</button>`;
      }
      if (!prop.mortgaged) actions += `<button type="button" class="btn" data-d="mortgage" data-tile="${i}">抵押</button>`;
      if (prop.mortgaged) actions += `<button type="button" class="btn" data-d="redeem" data-tile="${i}">赎回</button>`;
    }
    const chain = chainInfo(state, i, playerId);
    props.push(`<div class="statline"><span>${esc(tileLabel(tile))}<br><small>${prop.mortgaged ? "抵押中" : levelName(tile, prop.level, prop.building)} · ${tile.large ? "大地不收过路费" : `过路费 ${formatMoney(prop.mortgaged ? 0 : computeToll(state, i, prop.level, playerId))}`}${chain.mono ? " · 整街翻倍 ×2" : chain.chain ? " · 连锁加租" : ""}</small></span></div>
      ${actions ? `<div class="row">${actions}</div>` : ""}`);
  }
  const shares = state.stocks
    .map((s) => {
      const n = player.shares[s.id] || 0;
      if (!n) return "";
      const meta = STOCKS.find((x) => x.id === s.id);
      return `<div class="sub">${meta.name} ${n} 股 · ${formatMoney(n * s.price)}</div>`;
    })
    .join("");
  return `<div class="sheet"><h3>${player.emoji} ${esc(player.name)}</h3>
    <div class="statline"><span>现金</span><b>${formatMoney(player.cash)}</b></div>
    <div class="statline"><span>银行存款</span><b>${formatMoney(player.deposit)}</b></div>
    <div class="statline"><span>天赋</span><b>${esc((CHARACTERS.find((c) => c.id === player.look) || {}).talent || "无")}</b></div>
    <div class="statline"><span>点券</span><b>${player.points}</b></div>
    <div class="statline"><span>载具</span><b>${vehicleOf(player.vehicle).emoji} ${vehicleOf(player.vehicle).name}</b></div>
    <div class="statline"><span>总资产</span><b>${formatMoney(totalAssets(state, player))}</b></div>
    ${shares}
    <h3 style="margin-top:12px">地产</h3>
    ${props.join("") || `<p class="muted">还没有地。</p>`}
    <p class="muted">每回合可额外加盖一处。走到自己的地时还能再升级一次。</p>
    <div class="row"><button type="button" class="btn primary" data-close="1">关闭</button></div></div>`;
}

export function logHTML(state) {
  const lines = state.log
    .slice(0, 40)
    .map((l) => `<p class="muted" style="color:var(--ink);margin:6px 0"><b>第${l.day}日</b> ${esc(l.text)}</p>`)
    .join("");
  return `<div class="sheet"><h3>战报</h3><div style="max-height:60vh;overflow:auto">${lines}</div>
    <div class="row"><button type="button" class="btn primary" data-close="1">关闭</button></div></div>`;
}

export function menuHTML(hasSound) {
  return `<div class="sheet"><h3>菜单</h3>
    <button type="button" class="choice" data-d="bgm">背景音乐</button>
    <button type="button" class="choice" data-d="sound">${hasSound ? "关闭音乐和音效" : "打开音乐和音效"}</button>
    <button type="button" class="choice" data-d="speed">切换动画加速</button>
    <button type="button" class="choice" data-d="auto">切换托管</button>
    <button type="button" class="choice" data-d="center">镜头回中</button>
    <button type="button" class="choice" data-d="rules">规则摘要</button>
    <button type="button" class="choice" data-d="spirits">神仙图鉴</button>
    <button type="button" class="choice" data-d="save">保存并回到主菜单</button>
    <div class="row"><button type="button" class="btn primary" data-close="1">继续游戏</button></div></div>`;
}

export function rulesHTML() {
  return `<div class="sheet"><h3>规则摘要</h3>
    <p>棋盘是国风水乡的六十格，分成荷花水坊、青石集市、朱雀长街、聚宝内岛，石桥处有岔路。步行只能掷 1 颗骰子。摩托车可选 1 或 2 颗，轿车可选 1 到 3 颗。</p>
    <p>小地可以盖到聚宝阁。大地可升到 5 级，买下后可选商业中心、研究所、石油公司、大饭店、土地庙或证券中心。同一条街上相邻小地会连锁加租，整街买齐后过路费翻倍。每周物价指数上涨，过路费和地价一起提高。</p>
    <p>现金和银行存款分开。路过或停在银行可以存取。付账先用现金，不够再自动取存款。</p>
    <p>道具店可以买机车卡和汽车卡。打出卡片才会召唤载具。只有正好停在神明格子上才会附身，路过不会收走。踩中大牢或医馆要休息。</p>
    <p>路障、地雷、炸弹只能放在自己身边 5 步以内。放置类卡片可以在棋盘上拖动 3D 预览，再点「确认布置」。路过神明不会附身，只有正好踩中才会附身。</p>
    <p>银行可存取。存款每天计息，但有上限。点券在道具店买卡，也能把卡卖回一半点券。</p>
    <p>付不起钱时可以卖楼、抵押、抛股票。抵押期间不收租，赎回要多付两成。仍然不够就破产，地产收回。</p>
    <p>选了天数就在那天结束时比总资产（现金、存款、地产、股票）。选无限则玩到只剩一人。</p>
    <div class="row"><button type="button" class="btn primary" data-close="1">知道了</button></div></div>`;
}

export function spiritsHTML() {
  const cards = Object.values(SPIRITS)
    .map((spec) => `<article class="spirit-guide-card">
      <img src="${spiritArtUrl(spec.id)}" alt="">
      <b>${esc(spec.name)} · ${spec.good ? "吉神" : "恶神"} · ${spec.turns} 回合</b>
      <small>${esc(spec.desc)}</small>
    </article>`)
    .join("");
  return `<div class="sheet"><h3>神仙图鉴</h3>
    <p>路上会刷新小天使、财神、福神、土地公、穷神、衰神和糊涂神。只有正好停在对应格子上才会附身，路过不会收走，也不会把神明带走。</p>
    <p>附身期间按图鉴效果生效。送神卡可以立刻送走穷神、衰神或糊涂神。走到自己的土地庙时，也会驱散身上的恶神。</p>
    <div class="spirit-guide">${cards}</div>
    <div class="row"><button type="button" class="btn primary" data-close="1">知道了</button></div></div>`;
}

export function showBubble(text, opts = {}) {
  const el = $("speech-bubble");
  if (!el) return;
  if (!text) {
    el.hidden = true;
    el.classList.remove("anchored", "speaking");
    return;
  }
  el.hidden = false;
  el.classList.toggle("anchored", opts.x != null && opts.y != null);
  el.classList.add("speaking");
  if (opts.name) {
    el.innerHTML = `<b>${esc(opts.name)}</b><span>${esc(text)}</span>`;
  } else {
    el.textContent = text;
  }
  if (opts.x != null && opts.y != null) {
    const canvas = $("city");
    const box = canvas?.getBoundingClientRect();
    const pad = 18;
    const w = el.offsetWidth || 220;
    const maxX = Math.max(pad, (window.innerWidth || 390) - w / 2 - pad);
    const minX = Math.min(maxX, w / 2 + pad);
    const x = Math.max(minX, Math.min(maxX, (box?.left || 0) + opts.x));
    const y = Math.max(118, Math.min((window.innerHeight || 844) - 168, (box?.top || 0) + opts.y));
    el.style.position = "fixed";
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.zIndex = "42";
  } else {
    el.style.position = "";
    el.style.left = "";
    el.style.top = "";
    el.style.zIndex = "";
  }
  document.querySelectorAll(".pchip.speaking").forEach((chip) => chip.classList.remove("speaking"));
  if (opts.playerId != null) {
    document.querySelector(`.pchip[data-player="${opts.playerId}"]`)?.classList.add("speaking");
  }
  clearTimeout(showBubble.timer);
  showBubble.timer = setTimeout(() => {
    el.hidden = true;
    el.classList.remove("anchored", "speaking");
    document.querySelectorAll(".pchip.speaking").forEach((chip) => chip.classList.remove("speaking"));
  }, SPEECH_BUBBLE_MS);
}

let spiritBannerTimer = 0;
export function hideSpiritBanner() {
  const el = $("spirit-banner");
  if (el) {
    el.hidden = true;
    el.innerHTML = "";
  }
  clearTimeout(spiritBannerTimer);
  spiritBannerTimer = 0;
}

export function showSpiritBanner(text, desc) {
  const el = $("spirit-banner");
  if (!el) return;
  if (!text) {
    hideSpiritBanner();
    return;
  }
  el.hidden = false;
  el.innerHTML = `<b>${esc(text)}</b>${desc ? `<small>${esc(desc)}</small>` : ""}`;
  clearTimeout(spiritBannerTimer);
  spiritBannerTimer = setTimeout(() => {
    hideSpiritBanner();
  }, SPIRIT_BANNER_MS);
}

export function showPlaceBar(text) {
  const el = $("place-bar");
  const label = $("place-bar-text");
  if (label) label.textContent = text || "";
  if (el) el.hidden = false;
  hidePickBanner();
}

export function hidePlaceBar() {
  const el = $("place-bar");
  if (el) el.hidden = true;
}

export function bindPlaceBar(onConfirm, onCancel) {
  const ok = $("place-confirm");
  const cancel = $("place-cancel");
  if (ok) ok.onclick = onConfirm;
  if (cancel) cancel.onclick = onCancel;
}

export function showPickBanner(text) {
  const el = $("pick-banner");
  const label = $("pick-banner-text");
  if (!el) return;
  if (label) label.textContent = text || "";
  el.hidden = false;
}

export function hidePickBanner() {
  const el = $("pick-banner");
  if (el) el.hidden = true;
}

export function bindPickCancel(fn) {
  const btn = $("pick-cancel");
  if (btn) btn.onclick = fn;
}

export function hideSpiritPop() {
  const el = $("spirit-pop");
  if (el) el.hidden = true;
}

export function showSpiritPop(state, playerId) {
  const el = $("spirit-pop");
  const player = state?.players?.[playerId];
  const spec = player?.spirit ? SPIRITS[player.spirit] : null;
  if (!el || !spec) {
    hideSpiritPop();
    return;
  }
  el.hidden = false;
  el.dataset.spiritId = player.spirit;
  el.dataset.playerId = String(player.id);
  el.innerHTML = `<img class="spirit-pop-art" src="${spiritArtUrl(player.spirit)}" alt="">
    <h3>${esc(spec.name)} <span class="tag ${spec.good ? "good" : "bad"}">${spec.good ? "吉神" : "恶神"}</span></h3>
    <p>${esc(spec.desc || "")}</p>
    <p class="muted">剩余 ${Math.max(0, player.spiritLeft || 0)} 回合 · ${esc(player.name)}</p>
    <div class="row"><button type="button" class="btn primary" id="spirit-pop-close">知道了</button></div>`;
  el.querySelector("#spirit-pop-close").onclick = hideSpiritPop;
}

let cutinTimer = 0;
let cutinDeadline = 0;
let cutinWatch = 0;

export function hideCutin() {
  const el = $("cutin");
  if (!el) return;
  clearTimeout(cutinTimer);
  cutinTimer = 0;
  cutinDeadline = 0;
  if (cutinWatch) {
    clearInterval(cutinWatch);
    cutinWatch = 0;
  }
  el.hidden = true;
  el.classList.remove("on", "jail", "hospital", "hotel");
  el.className = "cutin";
  el.innerHTML = "";
  el.style.display = "none";
  el.style.pointerEvents = "none";
}

export function cutinVisible() {
  const el = $("cutin");
  if (!el) return false;
  const style = getComputedStyle(el);
  return !el.hidden && el.classList.contains("on") && style.display !== "none" && style.visibility !== "hidden" && !!el.textContent.trim();
}

export function showCutin(kind, title, text, artUrl = "") {
  const el = $("cutin");
  if (!el) return;
  hideCutin();
  if (!kind) return;
  el.hidden = false;
  el.style.display = "";
  el.style.pointerEvents = "auto";
  el.className = `cutin on ${kind}`;
  el.innerHTML = `<div class="panel">${artUrl ? `<img class="cutin-art" src="${esc(artUrl)}" alt="">` : ""}<div>${esc(title)}</div><p>${esc(text)}</p></div>`;
  el.onclick = () => hideCutin();
  cutinDeadline = Date.now() + CUTIN_MS;
  cutinTimer = setTimeout(() => hideCutin(), CUTIN_MS);
  if (cutinWatch) clearInterval(cutinWatch);
  cutinWatch = setInterval(() => {
    if (cutinDeadline && Date.now() >= cutinDeadline) hideCutin();
  }, 120);
}

export function tickCutin() {
  if (cutinDeadline && Date.now() >= cutinDeadline) hideCutin();
}

export function cutinRemainingMs() {
  if (!cutinDeadline) return 0;
  return Math.max(0, cutinDeadline - Date.now());
}

export function cutinDurationMs() {
  return CUTIN_MS;
}

export function liqOption(state, index) {
  const pnd = state.pending;
  if (!pnd || pnd.type !== "raise") return null;
  return liquidationOptions(state, pnd.playerId)[index] || null;
}
