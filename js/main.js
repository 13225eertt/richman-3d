/** Solo loop, online rooms, and 3D board wiring. */

import { BOARD_PLACE_CARDS, CHARACTERS, CARDS, TILES, SPIRITS, START_CASH, lotIndexOf, normalizeStartingCash } from "./data.js";
import { cutoutFile } from "./chroma.js";
import { aiDevelop, chooseDice, decide, pickCard } from "./ai.js";
import * as audio from "./audio.js";
import { bindBgmFileInput, bindBgmFileLabel } from "./bgm-picker.js";
import { JOIN_ERRORS, normalizeRoomCode } from "./net-util.js";
import { bindVoiceBubble, speak, speakSpirit, unlockVoice } from "./voice.js";
import {
  applyDecision,
  boardPlaceTiles,
  canEnd,
  canManage,
  canPlayCards,
  canRoll,
  clearDepartedSpiritFx,
  createGame,
  current,
  emitSpeech,
  endTurn,
  ensureDog,
  isPublicPending,
  pendingActorId,
  listTargets,
  manageAsset,
  rollAndMove,
  rollShop,
  setDicePick,
  settleLanding,
  spiritHudState,
  startTurn,
  upgradeOwned,
  useCard,
} from "./engine.js";
import { createCityScene } from "./scene3d.js";
import { wait } from "./util.js";
import { AI_CARD_LINGER_MS, SPEECH_COOLDOWN_MS, aiEventPauseMs } from "./timing.js";
import * as ui from "./ui.js";

const SAVE_KEY = "dushi-dafuweng-v1";
const PREF_KEY = "dushi-dafuweng-prefs";
const NET_KEY = "dushi-dafuweng-net";

const setup = { human: 0, opponents: 2, days: 30, dice: 1, startingCash: START_CASH, useCustom: false, customSprite: "" };
const session = { autoplay: false, fast: false, sound: true, online: false, you: 0 };
let lastSfxKey = "";
let lastTurnKey = "";
let state = null;
let generation = 0;
let decisionWait = null;
let rollWait = null;
let drainingGen = -1;
let lastOnlineAnimId = 0;
let rollPending = false;
let endWait = null;
let targetWait = null;
let scene = null;
let socket = null;
let net = { code: "", token: "", you: 0 };
let lobby = null;
let animChain = Promise.resolve();
let netEpoch = 0;
let reconnectTimer = 0;
let reconnectDelay = 800;
let wantNet = false;
let roomListTimer = 0;
let lastBgmKey = "";
let pendingInvite = "";
let applyingRoomBgm = false;

function $(id) {
  return document.getElementById(id);
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

function ensureScene() {
  if (scene) {
    scene.resize();
    return scene;
  }
  const canvas = $("city");
  scene = createCityScene(canvas, {
    onTile: (index) => {
      if (state?.pending?.type === "fork" && canPickFork() && state.pending.options.includes(index)) {
        pickFork(index);
        return;
      }
      if (!targetWait || !ui.hasPick()) return;
      if (!ui.isPickable(index)) {
        ui.toast("这个格子不能选");
        return;
      }
      targetWait(index);
    },
    onSfx: (name) => audio.play(name),
    onDiceBadge: (text, on) => ui.showDiceBadge(text, on),
    onEngine: (kind) => {
      if (kind) audio.startEngine(kind);
      else audio.stopEngine();
    },
  });
  ui.setScenePick((indices) => scene.setPick(indices));
  return scene;
}

function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
    if (typeof p.fast === "boolean") session.fast = p.fast;
    if (typeof p.sound === "boolean") session.sound = p.sound;
  } catch {
    /* ignore */
  }
  session.sound = !audio.isMuted();
  ui.setMuted(!session.sound);
}
function savePrefs() {
  localStorage.setItem(PREF_KEY, JSON.stringify({ fast: session.fast, sound: session.sound }));
  audio.setMuted(!session.sound);
}
function toggleSound() {
  session.sound = !session.sound;
  audio.setMuted(!session.sound);
  ui.setMuted(!session.sound);
  savePrefs();
  paint();
}
let bgmStatus = "";
function setBgmStatus(text) {
  bgmStatus = text || "";
  const el = document.getElementById("bgm-status");
  if (el) el.textContent = bgmStatus;
}
function closeBgmPanel() {
  const panel = $("bgm-panel");
  if (panel) panel.hidden = true;
}
function openBgmPanel() {
  const panel = $("bgm-panel");
  if (!panel) return;
  const st = audio.getBgmState();
  const tracks = st.tracks.map((t) =>
    `<button type="button" class="bgm-track${st.trackId === t.id ? " on" : ""}" data-bgm="${t.id}">${t.name}</button>`,
  ).join("");
  const customBtn = st.hasCustom
    ? `<button type="button" class="bgm-track${st.trackId === "custom" ? " on" : ""}" data-bgm="custom">${escapeHtml(st.customName || "自定义音乐")}</button>`
    : "";
  panel.hidden = false;
  panel.innerHTML = `<div class="bgm-sheet">
    <h3>背景音乐</h3>
    <p class="bgm-now">正在播放：${st.trackId === "off" ? "已关闭" : escapeHtml(st.name)}</p>
    <p class="bgm-status" id="bgm-status">${escapeHtml(bgmStatus)}</p>
    ${tracks}
    ${customBtn}
    <div class="bgm-row">
      <label for="bgm-vol">音量</label>
      <input id="bgm-vol" type="range" min="0" max="100" value="${Math.round(st.volume * 100)}">
    </div>
    <div class="bgm-row">
      <label>音效</label>
      <button type="button" class="btn" id="bgm-sfx">${st.sfxOn ? "音效开" : "音效关"}</button>
    </div>
    <p class="bgm-hint">可选择手机里的 mp3、m4a、wav 等音频。若系统没标类型，也会按文件名尝试播放。</p>
    <div class="bgm-actions">
      <label for="bgm-file-input" class="btn primary" id="bgm-upload">上传本地音乐</label>
      <label for="bgm-file-input-any" class="bgm-folder-pick" id="bgm-upload-any">打不开/读不到？从文件夹选音频</label>
      ${st.hasCustom ? `<button type="button" class="btn" id="bgm-clear">删除自定义音乐</button>` : ""}
      <button type="button" class="btn ghost" id="bgm-close">关闭</button>
    </div>
  </div>`;
  panel.querySelectorAll("[data-bgm]").forEach((btn) => {
    btn.onclick = async () => {
      await audio.unlock();
      await audio.setBgmTrack(btn.dataset.bgm);
      session.sound = !audio.isMuted() || !audio.isBgmMuted();
      ui.setMuted(audio.isBgmMuted() && audio.isMuted());
      if (inRoom()) {
        send({ type: "set_room_bgm", trackId: btn.dataset.bgm, mode: btn.dataset.bgm === "off" ? "mute" : "builtin" });
        setBgmStatus("已同步给房间内所有玩家");
      }
      openBgmPanel();
    };
  });
  panel.querySelector("#bgm-vol").oninput = (e) => {
    audio.setBgmVolume(Number(e.target.value) / 100);
  };
  panel.querySelector("#bgm-sfx").onclick = () => {
    audio.setSfxOn(!audio.getBgmState().sfxOn);
    openBgmPanel();
  };
  bindBgmFileLabel(panel.querySelector("#bgm-upload"), $("bgm-file-input"), () => {
    setBgmStatus("正在读取音乐...");
  });
  bindBgmFileLabel(panel.querySelector("#bgm-upload-any"), $("bgm-file-input-any"), () => {
    setBgmStatus("正在读取音乐...");
  });
  const clearBtn = panel.querySelector("#bgm-clear");
  if (clearBtn) {
    clearBtn.onclick = async () => {
      await audio.clearCustomBgm();
      if (inRoom()) send({ type: "set_room_bgm", trackId: "city", mode: "builtin" });
      setBgmStatus("");
      openBgmPanel();
    };
  }
  panel.querySelector("#bgm-close").onclick = closeBgmPanel;
  panel.onclick = (e) => {
    if (e.target === panel) closeBgmPanel();
  };
}
function sfxForPending(state) {
  if (!state) return;
  const turnKey = `${state.day}:${state.current}:${state.beganTurn ? 1 : 0}`;
  if (state.beganTurn && turnKey !== lastTurnKey) {
    lastTurnKey = turnKey;
    audio.play("turn");
  }
  const top = state.log[0]?.text || "";
  if (/召唤出/.test(top) && lastSfxKey !== top) {
    lastSfxKey = top;
    audio.play("summon");
  }
  if (/附身/.test(top) && lastSfxKey !== top) {
    lastSfxKey = top;
    audio.play(/穷神|衰神|糊涂神/.test(top) ? "spiritBad" : "spiritGood");
  }
  if (state.over) {
    if (lastSfxKey !== "over") {
      lastSfxKey = "over";
      audio.play("win");
    }
    return;
  }
  const p = state.pending;
  const key = p ? `${p.type}:${p.fateId || p.newsId || p.tile || ""}:${state.current}` : "";
  if (!p || key === lastSfxKey) return;
  lastSfxKey = key;
  if (p.type === "buy" || p.type === "upgrade") audio.play(p.type === "buy" ? "buy" : "build");
  else if (p.type === "toll") audio.play("rent");
  else if (p.type === "tax") audio.play("fine");
  else if (p.type === "bank" || p.type === "stock") audio.play("bank");
  else if (p.type === "lottery" || p.type === "lotteryResult") audio.play("lottery");
  else if (p.type === "fate" || p.type === "news") audio.play("news");
  else if (p.whereKey === "jail" || p.type === "detain" && /牢|监狱/.test(p.where || p.title || "")) audio.play("clang");
  else if (p.type === "detain" || p.whereKey === "hospital" || p.whereKey === "jail") audio.play("siren");
  else if (p.type === "info" && /医院|监狱/.test(p.title || "")) audio.play("siren");
  else if (p.type === "info" && p.tone === "bad" && /破产/.test(p.title || "")) audio.play("bankrupt");
  const tile = TILES[state.players[state.current]?.pos];
  if (p.type === "info" && tile && (tile.kind === "hospital" || tile.kind === "jail")) audio.play("siren");
}
function saveGame() {
  if (!state || session.online) return;
  try {
    const copy = JSON.parse(JSON.stringify(state));
    delete copy.toast;
    localStorage.setItem(SAVE_KEY, JSON.stringify(copy));
  } catch {
    /* private mode */
  }
}
function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.v !== 2 || !Array.isArray(data.players)) return null;
    data.ending = false;
    data.toast = "";
    data.lastMove = null;
    for (const p of data.players) {
      if (!p.vehicle) p.vehicle = "foot";
      if (!p.dicePick) p.dicePick = 1;
      if (!("spirit" in p)) p.spirit = null;
      if (!p.spiritLeft) p.spiritLeft = 0;
      if (p.turtleTurns == null) p.turtleTurns = p.turtle || 0;
      if (p.turtle == null) p.turtle = p.turtleTurns || 0;
    }
    if (!Array.isArray(data.boardSpirits)) data.boardSpirits = [];
    if (!data.lottery) data.lottery = { pool: 10000, sold: {}, nextDrawDay: 30, lastDraw: null };
    if (!Array.isArray(data.spawnQueue)) data.spawnQueue = [];
    if (!data.dog && !(data.spawnQueue || []).some((job) => job.kind === "dog")) ensureDog(data);
    if (data.needLanding && !data.pending && !data.over) settleLanding(data);
    return data;
  } catch {
    return null;
  }
}
function refreshContinue() {
  const btn = $("btn-continue");
  const data = loadGame();
  btn.hidden = !data;
  btn.textContent = data?.over ? "查看上一局结果" : "继续上次单人局";
}

function rivalsText() {
  const names = [];
  for (let i = 1; i <= setup.opponents; i++) names.push(CHARACTERS[(setup.human + i) % CHARACTERS.length].name);
  $("rival-line").textContent = `对手：${names.join("、")}`;
}
function charFace(c) {
  if (c.preset) return `<img class="face" src="/assets/preset-char/custom-char-preset.png" alt="">`;
  if (c.art) return `<img class="face" src="/assets/guofeng/avatar-${c.art}.png" alt="">`;
  return `<span class="emoji">${c.emoji}</span>`;
}
function paintChars() {
  const row = $("char-row");
  row.innerHTML = CHARACTERS.map(
    (c, i) => `<button type="button" class="char${!setup.useCustom && i === setup.human ? " on" : ""}" data-char="${i}">
      ${charFace(c)}<b>${c.name}</b><small>${c.blurb}</small><small class="talent">${c.talent || ""}</small>
    </button>`,
  ).join("");
  row.querySelectorAll("[data-char]").forEach((btn) => {
    btn.onclick = () => {
      setup.useCustom = false;
      setup.human = Number(btn.dataset.char);
      paintChars();
      rivalsText();
    };
  });
  const upload = $("btn-upload-solo");
  if (upload) upload.classList.toggle("primary", !!setup.useCustom);
}
function bindSeg(id, key, parse) {
  const root = $(id);
  root.querySelectorAll("button").forEach((btn) => {
    btn.onclick = () => {
      setup[key] = parse(btn.dataset.value);
      root.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === btn));
      rivalsText();
    };
  });
}

function thinkTime(type) {
  return aiEventPauseMs(type, session.fast);
}
function alive(gen) {
  return gen === generation && state && !session.online;
}
function abortWaits() {
  const token = { aborted: true };
  if (decisionWait) { const r = decisionWait; decisionWait = null; r(token); }
  if (rollWait) { const r = rollWait; rollWait = null; r(token); }
  if (endWait) { const r = endWait; endWait = null; r(token); }
  if (targetWait) { const r = targetWait; targetWait = null; r(null); }
  ui.closeDrawer();
  ui.setPickSet(null);
  ui.hidePickBanner();
  ui.hidePlaceBar();
  ui.hideSpiritPop();
  ui.hideSpiritBanner();
  scene?.endPlaceMode?.();
}
function decisionIsHuman() {
  if (session.autoplay || !state?.pending) return false;
  const pnd = state.pending;
  if (pnd.type === "raise") return !!state.players[pnd.playerId]?.human;
  return !!current(state).human;
}
let lastCueKey = "";
let lastCutinAt = 0;
let lastBombAt = 0;
let lastCardAt = 0;
let lastSpiritFxAt = 0;
let lastSpiritTriggerAt = 0;
let lastRentNoticeAt = 0;
let lastSpeechSeq = 0;
let speechBusyUntil = 0;
const speechCoolUntil = new Map();
function playCharacterSpeech() {
  if (!state) return false;
  const list = state.speeches || (state.speech ? [state.speech] : []);
  const fresh = list.filter((ev) => ev && ev.seq > lastSpeechSeq);
  if (!fresh.length) return false;
  lastSpeechSeq = Math.max(lastSpeechSeq, ...fresh.map((ev) => ev.seq));
  const now = Date.now();
  const ev = [...fresh].reverse().find((item) => (speechCoolUntil.get(item.playerId) || 0) <= now) || fresh[fresh.length - 1];
  if (!ev) return false;
  if (now < speechBusyUntil && (speechCoolUntil.get(ev.playerId) || 0) > now) return false;
  const who = state.players[ev.playerId];
  const screen = ensureScene().actorScreen?.(ev.playerId);
  ui.showBubble(ev.text, { name: who?.name, playerId: ev.playerId, x: screen?.x, y: screen?.y });
  audio.play("pop");
  if (who) speak(who, ev.kind, { line: ev.text, bubble: false });
  speechCoolUntil.set(ev.playerId, now + SPEECH_COOLDOWN_MS);
  speechBusyUntil = now + SPEECH_COOLDOWN_MS;
  return true;
}
function playCues() {
  if (!state) return;
  clearDepartedSpiritFx(state);
  const spokeSpeech = playCharacterSpeech();
  const cue = state.voiceCue;
  const spirit = state.spiritFx;
  const trigger = state.spiritTriggerFx;
  const cut = state.cutin;
  const up = state.upgradeFx;
  const key = JSON.stringify({ cue, spirit: spirit?.at, trigger: trigger?.at, cut: cut?.at, up: up?.at, bomb: state.bombFx?.at, card: state.cardFx?.at });
  if (key === lastCueKey) return;
  lastCueKey = key;
  let spokeSpirit = false;
  if (spirit?.line && spirit.at !== lastSpiritFxAt) {
    lastSpiritFxAt = spirit.at;
    ui.showSpiritBanner(spirit.line, spirit.desc || SPIRITS[spirit.id]?.desc);
    speakSpirit(spirit.line, spirit.id);
    spokeSpirit = true;
    audio.play(spirit.good === false ? "spiritBad" : "spiritGood");
    ensureScene().playSpiritFx?.(spirit);
    ensureScene().zoomPulse?.();
  }
  if (trigger?.line && trigger.at !== lastSpiritTriggerAt) {
    lastSpiritTriggerAt = trigger.at;
    ui.toast(trigger.toast || trigger.line);
    ui.showSpiritBanner(trigger.line, SPIRITS[trigger.id]?.name || "");
    speakSpirit(trigger.line, trigger.id);
    spokeSpirit = true;
    audio.play(trigger.good === false ? "spiritBad" : "spiritGood");
    ensureScene().playSpiritFx?.(trigger);
  }
  if (spirit?.banish && spirit.at !== lastSpiritFxAt) {
    lastSpiritFxAt = spirit.at;
    ui.hideSpiritBanner();
    ui.hideSpiritPop();
    audio.play("banish");
    ensureScene().playBanishFx?.(spirit.playerId);
  }
  if (!spirit) {
    const viewer = state.players[session.online ? session.you : (state.players.find((p) => p.human)?.id ?? 0)];
    if (!spiritHudState(viewer).id) {
      ui.hideSpiritBanner();
      ui.hideSpiritPop();
    }
  }
  if (cut && cut.at && cut.at !== lastCutinAt) {
    lastCutinAt = cut.at;
    const modalHasEvent = state.pending && ["fate", "news", "info"].includes(state.pending.type);
    if (!modalHasEvent) {
      const title = cut.title || (cut.kind === "jail" ? "官府大牢" : cut.kind === "hotel" ? "大饭店" : cut.kind === "news" ? "城市新闻" : cut.kind === "fate" ? "命运" : "回春医馆");
      const text = cut.text || (cut.kind === "jail" ? "铁栏落下，先在牢里歇着。" : cut.kind === "hotel" ? "对手的饭店留你休息。" : "药香升起，先去医馆歇一歇。");
      ui.showCutin(cut.kind, title, text);
      audio.play(cut.kind === "jail" ? "gong" : "bell");
    } else {
      ui.hideCutin();
    }
  }
  if (state.bombFx?.at && state.bombFx.at !== lastBombAt) {
    lastBombAt = state.bombFx.at;
    ensureScene().playBombFx?.(state.bombFx);
    audio.play(state.bombFx.kind === "monster" ? "monster" : "boom");
  }
  if (state.cardFx?.at && state.cardFx.at !== lastCardAt) {
    lastCardAt = state.cardFx.at;
    ensureScene().playCardFx?.(state.cardFx);
    audio.play("whoosh");
    audio.play("card");
  }
  if (cue?.kind === "payRent") ensureScene().reactRent?.(cue.playerId, false);
  if (cue && cue.playerId != null && !spokeSpeech && !spokeSpirit) {
    const actor = state.players[cue.playerId];
    if (actor) speak(actor, cue.kind, { ...cue, bubble: false });
  }
  if (state.pending?.type === "toll" && state.pending.to != null) ensureScene().reactRent?.(state.pending.to, true);
  if (up) {
    audio.play("upgrade");
    ensureScene().playUpgradeFx?.(up);
    if (state.players[state.current]?.spirit !== "angel") {
      ui.toast(`Lv.${up.level} 升级成功! ${up.name || ""}`);
    }
  }
  state.voiceCue = null;
}

function canPickFork() {
  if (!state?.pending || state.pending.type !== "fork") return false;
  if (session.online) return state.current === session.you || state.pending.playerId === session.you;
  return decisionIsHuman();
}
function pickFork(next) {
  const d = { act: "fork", next, tile: next };
  if (session.online) {
    send({ type: "action", action: { kind: "decision", decision: d } });
    return;
  }
  if (decisionWait) {
    const r = decisionWait;
    decisionWait = null;
    r(d);
  }
}
let lastForkFrame = "";
function paint() {
  if (!state) return;
  const city = ensureScene();
  city.sync(state);
  if (state.pending?.type === "fork") {
    const forkKey = `${state.pending.playerId}:${(state.pending.options || []).join(",")}`;
    if (lastForkFrame !== forkKey) {
      city.frameFork?.(state);
      lastForkFrame = forkKey;
    }
    ui.setForkMeta(city.showForkGuides(state));
  } else {
    lastForkFrame = "";
    city.clearForkGuides();
    ui.setForkMeta(null);
  }
  ui.tickCutin();
  if (state.pending && ["info", "fate", "news", "tax", "toll"].includes(state.pending.type)) ui.hideCutin();
  ui.render(state, session);
  sfxForPending(state);
  playCues();
  if (state.toast) {
    ui.toast(state.toast);
    state.toast = "";
  }
  if (session.online && state.rentNotice && state.rentNotice.to === session.you) {
    const note = state.rentNotice;
    if (note.at !== lastRentNoticeAt) {
      lastRentNoticeAt = note.at;
      ui.toast(`收到过路费 +${Number(note.amount || 0).toLocaleString("zh-CN")} 元`);
    }
  }
}
function resolveAmounts(decision) {
  if (!state?.pending) return;
  const player = state.players[state.pending.playerId != null ? state.pending.playerId : state.current];
  if (decision.liqIndex != null) {
    decision.act = "liquidate";
    decision.option = ui.liqOption(state, decision.liqIndex);
  }
  if ((decision.act === "deposit" || decision.act === "withdraw") && decision.amountSpec) {
    const pool = decision.act === "deposit" ? player.cash : player.deposit;
    if (decision.amountSpec === "all") decision.amount = pool;
    else if (decision.amountSpec === "half") decision.amount = Math.floor(pool / 2);
    else decision.amount = Math.min(pool, Number(decision.amountSpec) || 0);
  }
}

async function drain(gen) {
  if (drainingGen === gen) return;
  drainingGen = gen;
  try {
    let guard = 0;
    while (guard++ < 36 && alive(gen) && state.beganTurn && !state.over) {
      if (state.lastMove) {
        const mv = state.lastMove;
        state.lastMove = null;
        ui.suppress(true);
        await ensureScene().animateMove(mv, session.fast);
        ui.suppress(false);
        if (!alive(gen)) return;
        paint();
      }
      if (state.needLanding && !state.pending) {
        await wait(session.fast ? 40 : 350);
        if (!alive(gen)) return;
        settleLanding(state);
        paint();
      }
      if (state.lastMove) continue;
      if (!state.pending) break;
      let decision;
      if (decisionIsHuman()) {
        paint();
        decision = await new Promise((res) => { decisionWait = res; });
        decisionWait = null;
      } else {
        paint();
        await wait(thinkTime(state.pending.type));
        if (!alive(gen) || !state.pending) return;
        decision = decide(state);
      }
      if (!decision || decision.aborted || !alive(gen)) return;
      resolveAmounts(decision);
      applyDecision(state, decision);
      if (state.toast) {
        ui.toast(state.toast);
        state.toast = "";
      }
      paint();
      wakeIfTurnFinished();
      if (!state.beganTurn || state.over) break;
    }
  } finally {
    if (drainingGen === gen) drainingGen = -1;
  }
}
function wakeIfTurnFinished() {
  if (!state || (state.beganTurn && !state.over)) return;
  if (endWait) { const r = endWait; endWait = null; r("done"); }
  if (rollWait) { const r = rollWait; rollWait = null; r("abort"); }
}
async function aiPrelude(gen) {
  for (let i = 0; i < 2; i++) {
    if (!alive(gen) || !state.beganTurn || state.over) return;
    const pick = pickCard(state);
    if (!pick) return;
    const res = useCard(state, pick.uid, pick.target);
    ui.toast(res.reason || "");
    paint();
    await wait(session.fast ? 90 : AI_CARD_LINGER_MS);
    if (state.pending || state.lastMove || state.needLanding) await drain(gen);
  }
}
async function waitRoll(gen) {
  paint();
  while (alive(gen) && !state.hasRolled && state.beganTurn && !state.over) {
    if (session.autoplay || !current(state).human) return "auto";
    const msg = await new Promise((res) => { rollWait = res; });
    rollWait = null;
    if (!alive(gen) || !msg || msg.aborted) return "abort";
    if (msg === "rolled" || msg === "auto") return msg;
  }
  return "abort";
}
async function waitEnd(gen) {
  paint();
  while (alive(gen) && canEnd(state) && !state.over) {
    if (session.autoplay || !current(state).human) {
      aiDevelop(state);
      endTurn(state);
      return;
    }
    const msg = await new Promise((res) => { endWait = res; });
    endWait = null;
    if (!alive(gen) || !msg || msg.aborted || msg === "done") return;
    if (msg === "end" || msg === "auto") {
      if (msg === "auto") aiDevelop(state);
      if (state.beganTurn && !state.over) endTurn(state);
      return;
    }
  }
}
async function playOneTurn(gen) {
  if (!alive(gen) || state.over) return;
  if (!state.beganTurn) {
    const info = startTurn(state);
    saveGame();
    paint();
    if (info.monster) {
      ui.suppress(true);
      await ensureScene().animateMonster(info.monster, session.fast);
      ui.suppress(false);
    }
    if (!alive(gen)) return;
    paint();
    await drain(gen);
    if (!alive(gen) || state.over || !state.beganTurn) return;
  } else {
    await drain(gen);
    if (!alive(gen) || state.over || !state.beganTurn) return;
  }
  if (!state.hasRolled) {
    let mode = "human";
    if (!current(state).human || session.autoplay) mode = "auto";
    else if ((current(state).sleepwalk || 0) > 0) mode = "auto";
    else mode = await waitRoll(gen);
    if (!alive(gen) || mode === "abort") return;
    if (mode === "auto" || session.autoplay || !current(state).human) {
      await aiPrelude(gen);
      if (!alive(gen) || state.over || !state.beganTurn) return;
      if (!state.hasRolled) {
        setDicePick(state, current(state), chooseDice(state));
        rollAndMove(state, state.forcedRoll);
      }
    }
    if (state.diceFaces?.length) {
      const faces = state.diceFaces;
      state.diceFaces = null;
      ui.suppress(true);
      await ensureScene().animateDice(faces, session.fast);
      ui.suppress(false);
    }
    if (!alive(gen)) return;
    if (state.lastMove) {
      const mv = state.lastMove;
      state.lastMove = null;
      ui.suppress(true);
      await ensureScene().animateMove(mv, session.fast);
      ui.suppress(false);
    }
    if (!alive(gen)) return;
    paint();
    await drain(gen);
    if (!alive(gen) || state.over || !state.beganTurn) return;
  }
  if (canEnd(state)) {
    if (!current(state).human || session.autoplay) {
      aiDevelop(state);
      endTurn(state);
    } else await waitEnd(gen);
  } else if (state.beganTurn && state.hasRolled && !state.pending && !state.needLanding && !state.over) {
    endTurn(state);
  }
  if (!session.fast) {
    const left = ui.cutinRemainingMs?.() || 0;
    if (left > 0) await wait(left);
  }
  ui.hideCutin();
  paint();
}
async function run(gen) {
  ui.showGame();
  ensureScene();
  paint();
  if (state.over) return;
  while (alive(gen) && !state.over) {
    await playOneTurn(gen);
    if (!alive(gen)) return;
    saveGame();
    paint();
  }
  if (gen === generation && state?.over) {
    saveGame();
    paint();
  }
}
function bootSolo(next) {
  generation += 1;
  const gen = generation;
  session.online = false;
  session.autoplay = false;
  session.you = next.players.findIndex((p) => p.human);
  abortWaits();
  state = next;
  lastCutinAt = 0;
  lastCardAt = 0;
  lastCueKey = "";
  lastSpiritFxAt = 0;
  lastSpiritTriggerAt = 0;
  lastRentNoticeAt = 0;
  lastSpeechSeq = 0;
  speechBusyUntil = 0;
  speechCoolUntil.clear();
  ui.hideCutin();
  window.__DFW = {
    get state() { return state; },
    session,
    scene: () => scene,
    paint,
    showCutin: (kind) => {
      const title = kind === "jail" ? "官府大牢" : kind === "hotel" ? "大型旅馆" : "回春医馆";
      const text = kind === "jail" ? "铁栏落下，先在牢里歇着。" : kind === "hotel" ? "对手的旅馆留你休息。" : "药香升起，先去医馆歇一歇。";
      ui.showCutin(kind, title, text);
    },
    hideCutin: () => ui.hideCutin(),
    cutinVisible: () => ui.cutinVisible(),
    bgm: () => audio.getBgmState(),
    debugOpenShop() {
      if (!state) return;
      ui.hideCutin();
      state.beganTurn = true;
      state.players[state.current].points = 99;
      state.shop = rollShop(state);
      state.pending = { type: "shop" };
      paint();
    },
    debugSpeak(kind = "buyBuild") {
      if (!state) return null;
      ui.hideCutin();
      state.pending = null;
      const player = state.players[state.current];
      const ev = emitSpeech(state, player, kind);
      paint();
      scene?.sync(state);
      scene?.recenter?.(player.pos);
      return ev;
    },
    debugShowTurtle() {
      if (!state) return;
      ui.hideCutin();
      state.pending = null;
      const player = state.players[state.current];
      player.turtleTurns = 3;
      player.turtle = 3;
      paint();
      scene?.sync(state);
      scene?.recenter?.(player.pos);
    },
    debugBeginPlace(cardId = "block") {
      if (!state) return null;
      ui.hideCutin();
      ui.closeDrawer();
      state.beganTurn = true;
      state.pending = null;
      const player = state.players[state.current];
      player.cards = [{ uid: "place-debug", id: cardId }];
      const tiles = boardPlaceTiles(state, cardId);
      const tile = tiles.find((id) => id !== player.pos) ?? tiles[0] ?? player.pos;
      ui.setPickSet(tiles);
      ensureScene().framePick?.(tiles);
      ensureScene().beginPlaceMode?.({ cardId, tiles, tile });
      ui.showPlaceBar(CARDS[cardId]?.name || "");
      paint();
      ensureScene().beginPlaceMode?.({ cardId, tiles, tile });
      return { cardId, tiles, tile };
    },
    debugOpenLottery() {
      if (!state) return;
      ui.hideCutin();
      state.beganTurn = true;
      state.lottery = state.lottery || { pool: 10000, sold: { 3: 1 }, nextDrawDay: 30, lastDraw: null };
      state.pending = { type: "lottery", playerId: state.current };
      paint();
    },
    debugOpenMinigame(game = "coins") {
      if (!state) return;
      ui.hideCutin();
      state.beganTurn = true;
      state.pending = { type: "minigame", game, duration: 15000, playerId: state.current };
      paint();
    },
    debugPlayCardVfx(id = "bomb", tile = 3) {
      if (!state) return;
      ui.hideCutin();
      state.pending = null;
      const player = state.players[state.current];
      player.pos = tile;
      state.items = [
        { tile, kind: "bomb", ownerId: player.id },
        { tile: Math.max(1, tile - 1), kind: "mine", ownerId: player.id },
        { tile: tile + 1, kind: "roadblock", ownerId: player.id },
      ];
      state.cardFx = { id, playerId: player.id, tile, target: tile, at: Date.now() };
      paint();
      scene?.sync(state);
      scene?.recenter?.(tile);
      scene?.playCardFx?.(state.cardFx);
      scene?.playCardFx?.({ id: "missile", playerId: player.id, tile: tile + 1, target: tile + 1 });
    },
  };
  ui.showGame();
  ensureScene();
  saveGame();
  refreshContinue();
  setTimeout(() => {
    if (gen !== generation) return;
    scene.recenter(current(state).pos);
    run(gen);
  }, 30);
}
function startNew() {
  const picked = CHARACTERS[Math.max(0, setup.human)] || CHARACTERS[0];
  const human = setup.useCustom
    ? { id: "custom", name: ($("nick-home").value || "我").slice(0, 8) || "我", emoji: "🧍", color: "#ff7a18", persona: "balanced", human: true, look: "custom", sprite: setup.customSprite }
    : { ...picked, human: true, look: picked.id, sprite: "" };
  const players = [human];
  for (let i = 1; i <= setup.opponents; i++) {
    const c = CHARACTERS[(setup.human + i) % CHARACTERS.length];
    players.push({ ...c, human: false, look: c.id, bot: true });
  }
  bootSolo(createGame({
    players,
    maxDays: setup.days > 0 ? setup.days : null,
    diceCount: 1,
    seed: (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0 || 1,
    startingCash: setup.startingCash,
    setup: { human: setup.human, opponents: setup.opponents, days: setup.days, dice: setup.dice, startingCash: setup.startingCash },
  }));
}
function resume() {
  const data = loadGame();
  if (!data) return;
  if (data.setup) {
    setup.human = data.setup.human ?? setup.human;
    setup.opponents = data.setup.opponents ?? setup.opponents;
    setup.days = data.setup.days ?? setup.days;
    setup.dice = data.setup.dice ?? setup.dice;
    setup.startingCash = normalizeStartingCash(data.setup.startingCash ?? setup.startingCash);
  }
  bootSolo(data);
}

function wsUrl() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${location.host}/ws`;
}
function send(msg) {
  if (socket && socket.readyState === 1) socket.send(JSON.stringify(msg));
}
function saveNet() {
  sessionStorage.setItem(NET_KEY, JSON.stringify({ code: net.code, token: net.token }));
}
function inRoom() {
  return !!(net.code && net.token);
}
function setNetStatus(text) {
  for (const id of ["net-status", "lobby-net-status"]) {
    const el = $(id);
    if (!el) continue;
    el.hidden = !text;
    el.textContent = text || "";
  }
}
function showBgmTap(on) {
  const btn = $("bgm-tap");
  if (btn) btn.hidden = !on;
}
function myNickname() {
  return lobby?.seats?.[net.you]?.nickname || $("nick-home")?.value || "玩家";
}
async function applyIncomingBgm(bgm, announce) {
  if (!bgm || !inRoom()) return;
  const key = `${bgm.version}:${bgm.mode}:${bgm.trackId}:${bgm.name}`;
  const changed = key !== lastBgmKey;
  lastBgmKey = key;
  if (audio.getBgmState().muted) {
    audio.beginRoomFollow();
    showBgmTap(false);
    return;
  }
  applyingRoomBgm = true;
  try {
    await audio.applyRoomBgm(bgm, net.code);
  } finally {
    applyingRoomBgm = false;
  }
  const st = audio.getBgmState();
  showBgmTap(!!st.needsGesture && bgm.mode === "custom");
  if (announce && changed && bgm.updatedBy && bgm.updatedBy !== myNickname()) {
    const hostName = lobby?.seats?.find((s) => s.host)?.nickname;
    const who = bgm.updatedBy === hostName ? "房主" : bgm.updatedBy;
    ui.toast(`${who}切换了背景音乐：《${bgm.name}》`);
  }
}
function connect() {
  return new Promise((resolve, reject) => {
    if (socket && socket.readyState === 1) { resolve(); return; }
    if (socket && socket.readyState === 0) {
      const waitOpen = () => {
        socket.removeEventListener("open", waitOpen);
        resolve();
      };
      socket.addEventListener("open", waitOpen);
      return;
    }
    socket = new WebSocket(wsUrl());
    socket.onopen = () => resolve();
    socket.onerror = () => reject(new Error(JOIN_ERRORS.SERVER_WAKING));
    socket.onmessage = (ev) => onNet(JSON.parse(ev.data));
    socket.onclose = () => {
      if (wantNet && net.token) scheduleReconnect();
    };
  });
}
async function connectWithRetry() {
  setNetStatus("正在连接服务器…");
  let delay = 400;
  let lastErr = null;
  for (let i = 0; i < 8; i++) {
    try {
      await connect();
      setNetStatus("");
      reconnectDelay = 800;
      return;
    } catch (err) {
      lastErr = err;
      setNetStatus(i === 0 ? JOIN_ERRORS.SERVER_WAKING : "连接断开，正在自动重连…");
      await wait(delay);
      delay = Math.min(delay * 2, 4000);
    }
  }
  throw lastErr || new Error("连不上服务器，请稍后再试");
}
function scheduleReconnect() {
  if (!wantNet || !net.token || !net.code) return;
  setNetStatus("连接断开，正在自动重连…");
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => reconnect(), reconnectDelay);
  reconnectDelay = Math.min(reconnectDelay * 2, 8000);
}
async function reconnect() {
  if (!net.token || !net.code) return;
  const epoch = netEpoch;
  try {
    await connectWithRetry();
    if (epoch !== netEpoch) return;
    send({ type: "reconnect", code: net.code, token: net.token });
  } catch {
    scheduleReconnect();
  }
}
function onNet(msg) {
  if (msg.type === "error") {
    ui.toast(msg.message);
    if (msg.code === "ROOM_NOT_FOUND" || msg.code === "RECONNECT_FAILED") {
      if (!lobby && !session.online) {
        wantNet = false;
        sessionStorage.removeItem(NET_KEY);
      }
    }
    return;
  }
  if (msg.type === "notice") { ui.toast(msg.message); return; }
  if (msg.type === "joined") {
    net = { code: msg.code, token: msg.token, you: msg.you };
    saveNet();
    wantNet = true;
    session.online = true;
    setNetStatus("");
    reconnectDelay = 800;
    applyIncomingBgm(msg.roomBgm, false);
    return;
  }
  if (msg.type === "lobby") {
    lobby = msg.lobby;
    net.you = msg.you;
    session.online = true;
    lastOnlineAnimId = 0;
    rollPending = false;
    renderLobby();
    ui.showScreen("screen-lobby");
    applyIncomingBgm(msg.roomBgm || msg.lobby?.roomBgm, false);
    return;
  }
  if (msg.type === "room_bgm") {
    applyIncomingBgm(msg.bgm || msg.roomBgm, true);
    return;
  }
  if (msg.type === "chat") {
    ui.toast(`${msg.from}：${msg.text}`);
    ui.showBubble(`${msg.from}：${msg.text}`);
    ensureScene().showEmote?.(msg.playerId, msg.text);
    return;
  }
  if (msg.type === "state") {
    session.online = true;
    session.you = msg.you;
    session.autoplay = false;
    applyIncomingBgm(msg.roomBgm, false);
    const incoming = msg.state;
    rollPending = false;
    const anim = msg.anim;
    const freshAnim = anim && (anim.id == null || anim.id > lastOnlineAnimId);
    if (freshAnim && anim.id != null) lastOnlineAnimId = anim.id;
    animChain = animChain.then(async () => {
      state = incoming;
      ui.showGame();
      ensureScene();
      if (freshAnim) {
        ui.suppress(true);
        try {
          if (anim?.dice) await scene.animateDice(anim.dice, session.fast);
          if (anim?.monster) await scene.animateMonster(anim.monster, session.fast);
          if (anim?.move) await scene.animateMove(anim.move, session.fast);
        } finally {
          ui.suppress(false);
        }
      }
      if (anim?.move) await wait(session.fast ? 40 : 350);
      paint();
    }).catch((err) => ui.toast(err.message || "同步失败"));
  }
}

function renderLobby() {
  if (!lobby) return;
  $("lobby-code").textContent = lobby.code;
  if ($("lobby-code-lg")) $("lobby-code-lg").textContent = lobby.code;
  const link = `${location.origin}/?room=${lobby.code}`;
  $("lobby-link").textContent = link;
  $("lobby-seats").innerHTML = lobby.seats.map((s) => {
    const c = CHARACTERS.find((x) => x.id === s.look);
    return `<div class="seat"><span>${c?.emoji || ""} ${s.nickname}${s.host ? " · 房主" : ""}${s.bot ? " · 电脑" : ""}</span><b>${s.bot ? "电脑" : s.ready ? "已准备" : s.connected ? "未准备" : "离线"}</b></div>`;
  }).join("");
  const me = lobby.seats[net.you];
  const used = new Set(lobby.seats.filter((s) => s.index !== net.you).map((s) => s.look));
  $("lobby-chars").innerHTML = CHARACTERS.map((c) => `<button type="button" class="char${me?.look === c.id ? " on" : ""}" data-look="${c.id}" ${used.has(c.id) ? "disabled" : ""}>
    ${charFace(c)}<b>${c.name}</b><small>${c.blurb}</small><small class="talent">${c.talent || ""}</small>
  </button>`).join("");
  $("lobby-chars").querySelectorAll("[data-look]").forEach((btn) => {
    btn.onclick = () => send({ type: "look", look: btn.dataset.look });
  });
  const host = !!me?.host;
  paintLobbySettings(host);
  $("btn-lobby-start").hidden = !host;
  $("btn-ready").textContent = me?.ready ? "取消准备" : "准备";
  $("btn-ready").hidden = !!host;
  if (host) $("btn-ready").hidden = true;
}
function paintLobbySettings(host) {
  const settings = lobby?.settings || { seats: 4, days: 30, startingCash: START_CASH };
  $("host-settings").hidden = false;
  $("host-bot-row").hidden = !host;
  $("lobby-settings-hint").textContent = host
    ? "骰子数量跟载具走：步行 1 颗，摩托车最多 2 颗，轿车最多 3 颗。"
    : "仅房主可调";
  $("lobby-seats-n").querySelectorAll("button").forEach((btn) => {
    btn.classList.toggle("on", Number(btn.dataset.value) === Number(settings.seats));
    btn.disabled = !host;
  });
  $("lobby-days").querySelectorAll("button").forEach((btn) => {
    btn.classList.toggle("on", Number(btn.dataset.value) === Number(settings.days));
    btn.disabled = !host;
  });
  $("lobby-cash")?.querySelectorAll("button").forEach((btn) => {
    btn.classList.toggle("on", Number(btn.dataset.value) === Number(settings.startingCash || START_CASH));
    btn.disabled = !host;
  });
}
function isLobbyHost() {
  return !!lobby?.seats?.[net.you]?.host;
}

async function createRoom() {
  try {
    netEpoch += 1;
    wantNet = true;
    await connectWithRetry();
    send({ type: "create", nickname: $("nick-home").value, look: "shu", startingCash: setup.startingCash });
  } catch (err) {
    ui.toast(err.message || "连不上服务器");
  }
}
async function joinRoom(code) {
  const room = normalizeRoomCode(code);
  if (!room) {
    ui.toast(JOIN_ERRORS.ROOM_NOT_FOUND);
    return;
  }
  $("room-code").value = room;
  try {
    netEpoch += 1;
    wantNet = true;
    await connectWithRetry();
    send({ type: "join", code: room, nickname: $("nick-home").value, look: "fu" });
  } catch (err) {
    ui.toast(err.message || "连不上服务器");
  }
}
async function copyInviteLink() {
  const code = lobby?.code || normalizeRoomCode($("lobby-code")?.textContent);
  const link = `${location.origin}/?room=${code}`;
  let ok = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(link);
      ok = true;
    }
  } catch {
    ok = false;
  }
  if (!ok) {
    const ta = document.createElement("textarea");
    ta.value = link;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, link.length);
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
  }
  ui.toast(ok ? "已复制，发给微信/QQ好友点开即进房" : link);
}
async function refreshOpenRooms() {
  const box = $("open-rooms");
  if (!box) return;
  try {
    const res = await fetch("/api/rooms", { cache: "no-store" });
    const data = await res.json();
    const rooms = data.rooms || [];
    if (!rooms.length) {
      box.innerHTML = `<p class="hint">暂时没有公开房间，可以自己创建一个。</p>`;
      return;
    }
    box.innerHTML = rooms.map((room) => `<button type="button" class="open-room" data-room="${room.code}">
      <span><b>${room.code}</b><small>${room.hostName} · ${room.playerCount}/${room.maxPlayers} 人</small></span>
      <span>加入</span>
    </button>`).join("");
    box.querySelectorAll("[data-room]").forEach((btn) => {
      btn.onclick = () => joinRoom(btn.dataset.room);
    });
  } catch {
    box.innerHTML = `<p class="hint">${JOIN_ERRORS.SERVER_WAKING}</p>`;
  }
}
function startRoomListPoll() {
  refreshOpenRooms();
  clearInterval(roomListTimer);
  roomListTimer = setInterval(refreshOpenRooms, 3000);
}
async function leaveRoom() {
  wantNet = false;
  clearTimeout(reconnectTimer);
  session.online = false;
  lobby = null;
  lastBgmKey = "";
  sessionStorage.removeItem(NET_KEY);
  net = { code: "", token: "", you: 0 };
  showBgmTap(false);
  try { socket?.close(); } catch { /* ignore */ }
  socket = null;
  await audio.endRoomFollow();
}
async function syncUploadedBgm(file) {
  if (!inRoom() || !file) return;
  const bytes = await audio.readAudioFileBuffer(file);
  if (bytes.byteLength > 15 * 1024 * 1024) throw new Error("音乐文件太大，最多 15 MB");
  const res = await fetch(`/api/rooms/${encodeURIComponent(net.code)}/bgm`, {
    method: "POST",
    headers: {
      "content-type": audio.guessAudioMime(file),
      "x-file-name": encodeURIComponent(file.name || "自定义音乐"),
      "x-player-name": encodeURIComponent(myNickname()),
    },
    body: bytes,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.message || "房间音乐同步失败");
  lastBgmKey = `${data.bgm.version}:${data.bgm.mode}:${data.bgm.trackId}:${data.bgm.name}`;
  setBgmStatus("已同步给房间内所有玩家");
}

async function useFromHand(uid) {
  const player = session.online ? state.players[session.you] : current(state);
  const card = player.cards.find((c) => c.uid === uid);
  if (!card) return;
  if (!canPlayCards(state) || current(state).id !== player.id) {
    ui.toast("现在不能出牌");
    return;
  }
  const spec = CARDS[card.id];
  let target = null;
  if (spec.target !== "none" || BOARD_PLACE_CARDS.includes(card.id)) {
    target = await askTarget(spec, card.id);
    if (target == null) return;
  }
  if (session.online) {
    send({ type: "action", action: { kind: "card", uid, target } });
    return;
  }
  const res = useCard(state, uid, target);
  if (res.ok) {
    const sfx = { remote: "remote", block: "block", mine: "boom", bomb: "boom", monster: "monster", free: "shield", reverse: "reverse", banish: "banish", moto: "summon", car: "summon", turtle: "turtle", audit: "audit", equal: "equal", wreck: "wreck", buy: "deed", missile: "boom", nuke: "boom", teleport: "teleport" }[card.id] || "whoosh";
    audio.play(sfx);
  }
  ui.toast(res.reason || (res.ok ? "已使用" : "用不了"));
  paint();
  if (res.ok && (state.pending || state.lastMove || state.needLanding)) await drain(generation);
  paint();
  saveGame();
}
function finishPlaceMode() {
  ui.setPickSet(null);
  ui.hidePickBanner();
  ui.hidePlaceBar();
  ensureScene().endPlaceMode?.();
}

function engineTargetFromTile(cardId, tile) {
  if (tile == null) return null;
  if (["missile", "audit", "repay", "sleep", "turtle", "reverse", "sleepwalk"].includes(cardId)) {
    const victim = state.players.find((p) => !p.bankrupt && p.pos === tile && (cardId === "turtle" || cardId === "reverse" || cardId === "sleep" || p.id !== current(state).id));
    return victim ? victim.id : null;
  }
  if (cardId === "buy" || cardId === "wreck" || cardId === "worker") return lotIndexOf(tile);
  if (cardId === "doll") return current(state).pos;
  return tile;
}

function askBoardPlace(cardId, tiles, mapValue) {
  if (!tiles.length) {
    ui.toast(cardId === "buy" ? "没有能买的地" : "没有合适的目标");
    return Promise.resolve(null);
  }
  ui.closeDrawer();
  ui.setPickSet(tiles);
  const start = tiles.find((id) => id !== current(state).pos) ?? tiles[0];
  ensureScene().framePick?.(tiles);
  ensureScene().beginPlaceMode?.({ cardId, tiles, tile: start });
  ui.showPlaceBar(`${CARDS[cardId]?.emoji || ""} ${CARDS[cardId]?.name || ""}`.trim());
  ui.bindPlaceBar(
    () => {
      const tile = ensureScene().placeTile?.();
      const value = mapValue ? mapValue(tile) : tile;
      if (value == null) {
        ui.toast("请选一个有效目标");
        return;
      }
      if (targetWait) targetWait(value);
    },
    () => {
      if (targetWait) targetWait(null);
    },
  );
  paint();
  ensureScene().beginPlaceMode?.({ cardId, tiles, tile: start });
  return new Promise((resolve) => {
    targetWait = (value) => {
      targetWait = null;
      finishPlaceMode();
      paint();
      resolve(value);
    };
  });
}

function askTarget(spec, cardId) {
  const targets = listTargets(state, cardId);
  const boardPlace = BOARD_PLACE_CARDS.includes(cardId);
  if (boardPlace && cardId !== "teleport") {
    const tiles = boardPlaceTiles(state, cardId);
    return askBoardPlace(cardId, tiles, (tile) => engineTargetFromTile(cardId, tile));
  }
  if (!targets.length) {
    ui.toast(cardId === "buy" ? "没有能买的地" : "没有合适的目标");
    return Promise.resolve(null);
  }
  paint();
  ui.openDrawer(ui.targetHTML(spec.name, targets));
  return new Promise((resolve) => {
    targetWait = async (value) => {
      targetWait = null;
      ui.setPickSet(null);
      ui.closeDrawer();
      paint();
      if (cardId === "teleport" && value != null) {
        const tiles = boardPlaceTiles(state, "teleport");
        const tile = await askBoardPlace("teleport", tiles, (picked) => picked);
        resolve(tile == null ? null : { playerId: value, tile });
        return;
      }
      resolve(value);
    };
  });
}
function myPlayer() {
  return session.online ? state.players[session.you] : current(state);
}
function onDicePick(count) {
  if (!state || state.over) return;
  const me = myPlayer();
  if (!me || current(state).id !== me.id || !canRoll(state)) return;
  audio.play("ui");
  if (session.online) {
    send({ type: "action", action: { kind: "dice", count } });
    return;
  }
  const res = setDicePick(state, me, count);
  if (!res.ok) ui.toast(res.reason);
  paint();
}
function onRollClick() {
  if (!state || state.over) return;
  audio.play("ui");
  if (session.online) {
    if (canEnd(state) && current(state).id === session.you) send({ type: "action", action: { kind: "end" } });
    else if (canRoll(state) && current(state).id === session.you && !rollPending) {
      rollPending = true;
      setTimeout(() => { rollPending = false; }, 1500);
      send({ type: "action", action: { kind: "roll", dice: myPlayer()?.dicePick || 1 } });
    }
    return;
  }
  if (canEnd(state) && !canRoll(state)) {
    if (endWait) { const r = endWait; endWait = null; r("end"); }
    return;
  }
  if (!canRoll(state) || !rollWait) return;
  rollAndMove(state, state.forcedRoll);
  if (navigator.vibrate) navigator.vibrate(12);
  if (rollWait) { const r = rollWait; rollWait = null; r("rolled"); }
}
function openAssets(playerId) {
  const id = playerId != null ? Number(playerId) : (session.online ? session.you : current(state).id);
  const manage = !session.online && canManage(state) && id === current(state).id;
  const onlineManage = session.online && state.current === session.you && id === session.you && !state.pending;
  ui.openDrawer(ui.assetHTML(state, id, manage || onlineManage));
}
function handleDrawer(data) {
  if (!data || !state) return;
  if (data.d === "cancel") {
    if (targetWait) targetWait(null);
    else ui.closeDrawer();
    ui.hidePickBanner();
    return;
  }
  if (data.d === "target") {
    if (targetWait) targetWait(Number(data.value));
    return;
  }
  if (data.d === "card") {
    ui.closeDrawer();
    useFromHand(data.uid);
    return;
  }
  if (data.d === "player") { openAssets(data.id); return; }
  if (data.d === "upgrade" || data.d === "down" || data.d === "mortgage" || data.d === "redeem") {
    const tile = Number(data.tile);
    if (session.online) {
      send({ type: "action", action: { kind: "manage", op: data.d === "down" ? "down" : data.d, tile } });
      ui.closeDrawer();
      return;
    }
    const res = data.d === "upgrade"
      ? upgradeOwned(state, tile)
      : manageAsset(state, { kind: data.d === "down" ? "down" : data.d, tile });
    if (!res.ok) ui.toast(res.reason);
    paint();
    openAssets(current(state).id);
    saveGame();
    return;
  }
  if (data.d === "bgm") {
    ui.closeDrawer();
    openBgmPanel();
    return;
  }
  if (data.d === "sound") {
    toggleSound();
    ui.openDrawer(ui.menuHTML(session.sound));
    return;
  }
  if (data.d === "speed") {
    session.fast = !session.fast;
    savePrefs();
    paint();
    ui.closeDrawer();
    return;
  }
  if (data.d === "auto") {
    $("btn-auto").click();
    ui.closeDrawer();
    return;
  }
  if (data.d === "center") {
    if (state) scene?.recenter(current(state).pos);
    ui.closeDrawer();
    return;
  }
  if (data.d === "rules") { ui.openDrawer(ui.rulesHTML()); return; }
  if (data.d === "spirits") { ui.openDrawer(ui.spiritsHTML()); return; }
  if (data.d === "save") {
    if (!session.online) saveGame();
    generation += 1;
    abortWaits();
    session.online = false;
    ui.hideCutin();
    ui.showStart();
    refreshContinue();
    if (inRoom()) leaveRoom();
  }
}
function leaveOver(action) {
  if (action === "again" && !session.online && state?.setup) {
    setup.human = state.setup.human;
    setup.opponents = state.setup.opponents;
    setup.days = state.setup.days;
    setup.dice = state.setup.dice;
    startNew();
    return;
  }
  generation += 1;
  abortWaits();
  session.online = false;
  ui.hideCutin();
  ui.showStart();
  refreshContinue();
  if (inRoom()) leaveRoom();
}

function bind() {
  $("btn-solo").onclick = () => ui.showScreen("screen-solo");
  $("btn-online").onclick = () => {
    $("online-box").hidden = !$("online-box").hidden;
    if (!$("online-box").hidden) startRoomListPoll();
  };
  $("btn-create").onclick = createRoom;
  $("btn-join").onclick = () => joinRoom($("room-code").value);
  $("btn-invite-join").onclick = () => joinRoom(pendingInvite || $("room-code").value);
  $("room-code").addEventListener("keydown", (e) => {
    if (e.key === "Enter") joinRoom($("room-code").value);
  });
  $("btn-back-home").onclick = () => ui.showStart();
  $("btn-start").onclick = startNew;
  $("btn-continue").onclick = resume;
  $("btn-copy").onclick = () => copyInviteLink();
  $("btn-ready").onclick = () => {
    const me = lobby?.seats?.[net.you];
    send({ type: "ready", ready: !me?.ready });
  };
  $("btn-lobby-start").onclick = () => send({ type: "start" });
  $("btn-add-bot").onclick = () => send({ type: "addBot" });
  $("btn-remove-bot").onclick = () => send({ type: "removeBot" });
  $("btn-leave-lobby").onclick = async () => {
    await leaveRoom();
    ui.showStart();
  };
  const hostSeg = (id, key) => {
    $(id).querySelectorAll("button").forEach((btn) => {
      btn.onclick = () => {
        if (!lobby) return;
        if (!isLobbyHost()) {
          ui.toast("仅房主可调");
          return;
        }
        const value = Number(btn.dataset.value);
        lobby.settings = { ...lobby.settings, [key]: value };
        paintLobbySettings(true);
        send({
          type: "settings",
          seats: lobby.settings.seats,
          days: lobby.settings.days,
          dice: lobby.settings.dice,
          startingCash: lobby.settings.startingCash,
          maxPlayers: lobby.settings.seats,
          dayLimit: lobby.settings.days,
        });
      };
    });
  };
  hostSeg("lobby-seats-n", "seats");
  hostSeg("lobby-days", "days");
  hostSeg("lobby-cash", "startingCash");
  bindSeg("seg-opponents", "opponents", Number);
  bindSeg("seg-days", "days", Number);
  bindSeg("seg-cash", "startingCash", Number);
  bindSeg("create-cash", "startingCash", Number);
  async function useUpload(file, online) {
    try {
      const url = await cutoutFile(file);
      if (online) send({ type: "look", look: "custom", sprite: url });
      else {
        setup.useCustom = true;
        setup.customSprite = url;
        paintChars();
        ui.toast("自定义角色已抠好");
      }
    } catch (err) {
      ui.toast(err.message || "上传失败");
    }
  }
  $("btn-upload-solo").onclick = () => $("file-solo").click();
  $("file-solo").onchange = () => {
    const file = $("file-solo").files?.[0];
    if (file) useUpload(file, false);
    $("file-solo").value = "";
  };
  $("btn-upload-lobby").onclick = () => $("file-lobby").click();
  $("file-lobby").onchange = () => {
    const file = $("file-lobby").files?.[0];
    if (file) useUpload(file, true);
    $("file-lobby").value = "";
  };
  $("btn-roll").onclick = onRollClick;
  $("dice-pick").querySelectorAll("[data-dice]").forEach((btn) => {
    btn.onclick = () => onDicePick(Number(btn.dataset.dice));
  });
  $("btn-audio").onclick = () => {
    audio.unlock();
    unlockVoice();
    openBgmPanel();
    audio.play("ui");
  };
  const onBgmFile = async (file) => {
    setBgmStatus("正在读取音乐...");
    if ($("bgm-panel") && !$("bgm-panel").hidden) openBgmPanel();
    try {
      const st = await audio.uploadCustomBgm(file);
      const title = st.customName || file.name || "自定义音乐";
      if (inRoom()) {
        try {
          await syncUploadedBgm(file);
          ui.toast("已同步给房间内所有玩家");
        } catch (syncErr) {
          ui.toast(syncErr.message || "本地已播放，但没能同步给房间");
        }
      }
      if (st.needsGesture) setBgmStatus(inRoom() ? "已同步给房间内所有玩家，点此播放" : `已载入《${title}》，点此播放`);
      else setBgmStatus(inRoom() ? "已同步给房间内所有玩家" : `已切换为本地音乐：${title}`);
      ui.toast(st.needsGesture ? `已载入《${title}》，点此播放` : (inRoom() ? "已同步给房间内所有玩家" : `已切换为本地音乐：${title}`));
      openBgmPanel();
    } catch (err) {
      const msg = err.message || "音乐上传失败";
      setBgmStatus(msg);
      ui.toast(msg);
      if ($("bgm-panel") && !$("bgm-panel").hidden) openBgmPanel();
    }
  };
  bindBgmFileInput($("bgm-file-input"), onBgmFile);
  bindBgmFileInput($("bgm-file-input-any"), onBgmFile);
  $("btn-cards").onclick = () => {
    if (!state || !canPlayCards(state) || current(state).id !== (session.online ? session.you : current(state).id)) {
      ui.toast("现在不能出牌");
      return;
    }
    ui.openDrawer(ui.handHTML(state));
  };
  $("btn-assets").onclick = () => openAssets(session.online ? session.you : state.players.find((p) => p.human)?.id ?? 0);
  $("portrait").onclick = () => openAssets(session.online ? session.you : state?.players.find((p) => p.human)?.id ?? 0);
  $("btn-map").onclick = () => scene?.overview();
  $("btn-center").onclick = () => state && scene?.recenter(current(state).pos);
  $("btn-speed").onclick = () => { session.fast = !session.fast; savePrefs(); paint(); };
  $("btn-auto").onclick = () => {
    if (session.online) return;
    session.autoplay = !session.autoplay;
    paint();
    if (!session.autoplay) return;
    if (rollWait) { const r = rollWait; rollWait = null; r("auto"); }
    if (endWait) { const r = endWait; endWait = null; r("auto"); }
    if (decisionWait) { const r = decisionWait; decisionWait = null; r(decide(state)); }
  };
  $("btn-chat").onclick = () => { $("chat-bar").hidden = !$("chat-bar").hidden; };
  $("chat-bar").querySelectorAll("[data-chat]").forEach((btn) => {
    btn.onclick = () => {
      const text = btn.dataset.chat;
      $("chat-bar").hidden = true;
      if (session.online) send({ type: "chat", text });
      else {
        const me = myPlayer();
        ui.showBubble(text);
        ensureScene().showEmote?.(me?.id ?? 0, text);
      }
    };
  });
  $("btn-menu").onclick = () => ui.openDrawer(ui.menuHTML(session.sound));
  $("log-peek").onclick = () => state && ui.openDrawer(ui.logHTML(state));
}

ui.bindUI({
  decision: (d) => {
    resolveAmounts(d);
    if (session.online) {
      if (state?.pending && isPublicPending(state.pending) && pendingActorId(state) !== session.you) {
        ui.dismissPublicModalLocally(state);
        paint();
        return;
      }
      send({ type: "action", action: { kind: "decision", decision: d } });
      return;
    }
    if (decisionWait) { const r = decisionWait; decisionWait = null; r(d); }
  },
  over: leaveOver,
  tile: () => {},
  drawer: handleDrawer,
});

audio.bindUnlock();
bindVoiceBubble((player, text) => ui.showBubble(text));
document.addEventListener("pointerdown", () => unlockVoice(), { passive: true });
document.addEventListener("pointerdown", () => {
  if (!/点此播放/.test(bgmStatus)) return;
  window.setTimeout(() => {
    const st = audio.getBgmState();
    if (st.trackId === "custom" && !st.needsGesture) {
      setBgmStatus(`已切换为本地音乐：${st.customName || st.name}`);
      if ($("bgm-panel") && !$("bgm-panel").hidden) openBgmPanel();
    }
  }, 80);
}, { passive: true });
loadPrefs();
paintChars();
rivalsText();
bind();
document.addEventListener("click", (e) => {
  if (e.target.closest("button")) audio.play("ui");
}, true);
refreshContinue();
ui.showStart();

const params = new URLSearchParams(location.search);
const invite = normalizeRoomCode(params.get("room") || "");
if (invite) {
  pendingInvite = invite;
  $("room-code").value = invite;
  $("online-box").hidden = false;
  const inviteBtn = $("btn-invite-join");
  inviteBtn.hidden = false;
  inviteBtn.textContent = `立即加入房间 ${invite}`;
  startRoomListPoll();
  setNetStatus(`已识别房间 ${invite}，请先填写昵称再点击下方加入`);
}
const saved = JSON.parse(sessionStorage.getItem(NET_KEY) || "null");
if (saved?.token && saved?.code && (!invite || invite === saved.code)) {
  net = { code: saved.code, token: saved.token, you: 0 };
  wantNet = true;
  reconnect();
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && wantNet && net.token) reconnect();
});
window.addEventListener("online", () => {
  if (wantNet && net.token) reconnect();
});
$("bgm-tap")?.addEventListener("click", async () => {
  await audio.unlock();
  showBgmTap(!!audio.getBgmState().needsGesture);
});

window.addEventListener("error", (e) => ui.toast(e.message || "出现了一个错误"));
window.__DFW = {
  get state() { return state; },
  session,
  scene: () => scene,
  bgm: () => audio.getBgmState(),
};
