/** Procedural Web Audio engine plus optional local BGM upload. */

const PREF_KEY = "dushi-dafuweng-audio";
const IDB_NAME = "dushi-dafuweng-bgm";
const IDB_STORE = "tracks";

export const BGM_TRACKS = [
  { id: "city", name: "欢快都市" },
  { id: "jiangnan", name: "江南水乡" },
  { id: "jazz", name: "轻松爵士" },
  { id: "battle", name: "热血对战" },
  { id: "off", name: "关闭音乐" },
];

let ctx = null;
let master = null;
let musicGain = null;
let sfxGain = null;
let muted = false;
let sfxOn = true;
let unlocked = false;
let bgmTimer = 0;
let bgmStep = 0;
let bgmOn = false;
let engineNodes = null;
let trackId = "city";
let bgmVolume = 0.16;
let customName = "";
let customBuffer = null;
let customEl = null;
let customSrc = null;
let customUrl = "";

const MELODY = [
  523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 392.0,
  440.0, 523.25, 587.33, 659.25, 587.33, 523.25, 493.88, 392.0,
  523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25,
  392.0, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0, 329.63,
];
const BASS = [130.81, 130.81, 146.83, 146.83, 164.81, 164.81, 196.0, 174.61];
const PENTA = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0, 987.77];
const JAZZ_BASS = [110.0, 130.81, 146.83, 164.81, 174.61, 164.81, 146.83, 130.81];
const JAZZ_CHORD = [
  [261.63, 329.63, 392.0, 493.88],
  [293.66, 349.23, 440.0, 523.25],
  [329.63, 392.0, 493.88, 587.33],
  [246.94, 311.13, 369.99, 440.0],
];
const BATTLE = [659.25, 783.99, 880.0, 987.77, 880.0, 783.99, 659.25, 587.33];

function loadMute() {
  try {
    const raw = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
    if (typeof raw.muted === "boolean") muted = raw.muted;
    if (typeof raw.sfxOn === "boolean") sfxOn = raw.sfxOn;
    if (typeof raw.trackId === "string") trackId = raw.trackId;
    if (typeof raw.bgmVolume === "number") bgmVolume = Math.max(0, Math.min(1, raw.bgmVolume));
    if (typeof raw.customName === "string") customName = raw.customName;
  } catch {
    /* ignore */
  }
}

function saveMute() {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ muted, sfxOn, trackId, bgmVolume, customName }));
  } catch {
    /* ignore */
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(value) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(value, "custom");
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function idbGet() {
  const db = await openDb();
  const value = await new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get("custom");
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return value;
}

async function idbDel() {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).delete("custom");
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

function applyMusicGain() {
  if (!musicGain || !ctx) return;
  const silent = muted || trackId === "off" || bgmVolume <= 0;
  musicGain.gain.setTargetAtTime(silent ? 0 : bgmVolume, ctx.currentTime, 0.04);
}

function applySfxGain() {
  if (!sfxGain || !ctx) return;
  sfxGain.gain.setTargetAtTime(!sfxOn || muted ? 0 : 0.22, ctx.currentTime, 0.03);
}

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  musicGain = ctx.createGain();
  sfxGain = ctx.createGain();
  musicGain.gain.value = bgmVolume;
  sfxGain.gain.value = 0.22;
  master.gain.value = muted ? 0 : 1;
  musicGain.connect(master);
  sfxGain.connect(master);
  master.connect(ctx.destination);
  applyMusicGain();
  applySfxGain();
  return ctx;
}

function applyMute() {
  if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03);
  applyMusicGain();
  applySfxGain();
}

export function isMuted() {
  return muted || !sfxOn;
}

export function isBgmMuted() {
  return muted || trackId === "off";
}

export function setMuted(v) {
  muted = !!v;
  saveMute();
  if (ctx) applyMute();
  if (muted) {
    stopEngine();
    stopBgm();
  } else if (unlocked) startBgm();
  return muted;
}

export function toggleMute() {
  return setMuted(!muted);
}

export function getBgmState() {
  const built = BGM_TRACKS.find((t) => t.id === trackId);
  const name = trackId === "custom" ? customName || "自定义音乐" : built?.name || "欢快都市";
  return {
    trackId,
    name,
    volume: bgmVolume,
    sfxOn,
    muted,
    customName,
    hasCustom: !!customBuffer || !!customName,
    tracks: BGM_TRACKS,
  };
}

export function setBgmVolume(v) {
  bgmVolume = Math.max(0, Math.min(1, Number(v) || 0));
  saveMute();
  applyMusicGain();
  if (customEl) customEl.volume = 1;
  return bgmVolume;
}

export function setSfxOn(v) {
  sfxOn = !!v;
  saveMute();
  applySfxGain();
  if (!sfxOn) stopEngine();
  return sfxOn;
}

export async function unlock() {
  const ac = ensure();
  if (!ac) return false;
  if (ac.state === "suspended") {
    try {
      await ac.resume();
    } catch {
      return false;
    }
  }
  unlocked = ac.state === "running";
  if (unlocked && !customBuffer && customName) {
    try {
      await restoreCustom();
    } catch {
      /* ignore */
    }
  }
  if (unlocked && !bgmOn && !muted && trackId !== "off") startBgm();
  else if (unlocked && trackId === "custom" && customEl?.paused && !muted) playCustom();
  return unlocked;
}

function envGain(peak, dur, attack = 0.008) {
  const g = ctx.createGain();
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  return g;
}

function tone(freq, dur, type, peak, dest, slide) {
  if (!ctx || muted) return;
  const o = ctx.createOscillator();
  const g = envGain(peak, dur);
  o.type = type;
  o.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), ctx.currentTime + dur);
  o.connect(g);
  g.connect(dest || sfxGain);
  o.start();
  o.stop(ctx.currentTime + dur + 0.02);
}

function noise(dur, peak, hp = 800) {
  if (!ctx || muted) return;
  const n = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = hp;
  const g = envGain(peak, dur, 0.004);
  src.connect(filter);
  filter.connect(g);
  g.connect(sfxGain);
  src.start();
}

function chord(freqs, dur, type = "triangle", peak = 0.12) {
  freqs.forEach((f, i) => tone(f, dur, type, peak * (1 - i * 0.12), sfxGain));
}

function blipNote(freq, dur, type, peak, when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(musicGain);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function hatTick(peak = 0.05) {
  if (!ctx) return;
  const hat = ctx.createBufferSource();
  const n = Math.floor(ctx.sampleRate * 0.04);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  hat.buffer = buf;
  const hg = ctx.createGain();
  hg.gain.value = peak;
  hat.connect(hg);
  hg.connect(musicGain);
  hat.start();
}

function scheduleBgm() {
  if (!ctx || !bgmOn || trackId === "custom" || trackId === "off") return;
  if (trackId === "jiangnan") {
    const note = PENTA[bgmStep % PENTA.length];
    blipNote(note, 0.42, "sine", 0.16);
    if (bgmStep % 2 === 0) blipNote(note * 0.5, 0.5, "triangle", 0.1);
    if (bgmStep % 4 === 0) blipNote(PENTA[(bgmStep / 4) % PENTA.length] * 2, 0.18, "sine", 0.05);
    bgmStep += 1;
    bgmTimer = window.setTimeout(scheduleBgm, 320);
    return;
  }
  if (trackId === "jazz") {
    const bass = JAZZ_BASS[bgmStep % JAZZ_BASS.length];
    blipNote(bass, 0.28, "sine", 0.2);
    if (bgmStep % 2 === 0) {
      const chord = JAZZ_CHORD[Math.floor(bgmStep / 2) % JAZZ_CHORD.length];
      chord.forEach((f, i) => blipNote(f, 0.36, "triangle", 0.06 - i * 0.008));
    }
    if (bgmStep % 2 === 1) hatTick(0.035);
    bgmStep += 1;
    bgmTimer = window.setTimeout(scheduleBgm, 240);
    return;
  }
  if (trackId === "battle") {
    const note = BATTLE[bgmStep % BATTLE.length];
    blipNote(note, 0.14, "square", 0.09);
    blipNote(note * 0.5, 0.16, "sawtooth", 0.07);
    if (bgmStep % 2 === 0) hatTick(0.07);
    bgmStep += 1;
    bgmTimer = window.setTimeout(scheduleBgm, 140);
    return;
  }
  const note = MELODY[bgmStep % MELODY.length];
  const bass = BASS[Math.floor(bgmStep / 2) % BASS.length];
  blipNote(note, 0.22, "triangle", 0.18);
  if (bgmStep % 2 === 0) blipNote(bass, 0.34, "sine", 0.22);
  if (bgmStep % 2 === 1) hatTick(0.05);
  bgmStep += 1;
  bgmTimer = window.setTimeout(scheduleBgm, 210);
}

function stopCustomPlayback() {
  if (customEl) {
    try {
      customEl.pause();
    } catch {
      /* ignore */
    }
  }
}

function ensureCustomGraph() {
  if (!ensure() || !customEl) return;
  if (!customSrc) {
    customSrc = ctx.createMediaElementSource(customEl);
    customSrc.connect(musicGain);
  }
}

async function playCustom() {
  if (!customBuffer) return false;
  if (!customEl) {
    customEl = new Audio();
    customEl.loop = true;
    customEl.preload = "auto";
    customEl.crossOrigin = "anonymous";
  }
  if (!customUrl) {
    const blob = new Blob([customBuffer.buffer], { type: customBuffer.type || "audio/mpeg" });
    customUrl = URL.createObjectURL(blob);
    customEl.src = customUrl;
  }
  ensureCustomGraph();
  applyMusicGain();
  try {
    await customEl.play();
    return true;
  } catch {
    return false;
  }
}

async function restoreCustom() {
  const saved = await idbGet();
  if (!saved?.buffer) return false;
  customBuffer = { buffer: saved.buffer, type: saved.type || "audio/mpeg" };
  customName = saved.name || customName || "自定义音乐";
  return true;
}

export async function setBgmTrack(id) {
  const next = id === "custom" || BGM_TRACKS.some((t) => t.id === id) ? id : "city";
  trackId = next;
  saveMute();
  stopBgm();
  if (trackId === "off" || muted) {
    applyMusicGain();
    return getBgmState();
  }
  if (unlocked) startBgm();
  return getBgmState();
}

export async function uploadCustomBgm(file) {
  if (!file) throw new Error("没有选到音乐文件");
  const buffer = await file.arrayBuffer();
  customBuffer = { buffer, type: file.type || "audio/mpeg" };
  customName = file.name || "自定义音乐";
  if (customUrl) {
    URL.revokeObjectURL(customUrl);
    customUrl = "";
  }
  await idbSet({ name: customName, type: customBuffer.type, buffer });
  trackId = "custom";
  saveMute();
  stopBgm();
  await unlock();
  startBgm();
  return getBgmState();
}

export async function clearCustomBgm() {
  stopCustomPlayback();
  if (customUrl) URL.revokeObjectURL(customUrl);
  customUrl = "";
  customBuffer = null;
  customName = "";
  try {
    await idbDel();
  } catch {
    /* ignore */
  }
  if (trackId === "custom") trackId = "city";
  saveMute();
  stopBgm();
  if (unlocked && !muted) startBgm();
  return getBgmState();
}

export function startBgm() {
  if (!ensure() || muted || trackId === "off") return;
  bgmOn = true;
  applyMusicGain();
  if (trackId === "custom") {
    stopCustomPlayback();
    playCustom();
    return;
  }
  stopCustomPlayback();
  if (bgmTimer) return;
  bgmStep = 0;
  scheduleBgm();
}

export function stopBgm() {
  bgmOn = false;
  if (bgmTimer) window.clearTimeout(bgmTimer);
  bgmTimer = 0;
  stopCustomPlayback();
}

export function play(name) {
  if (!ensure()) return;
  if (ctx.state === "suspended") unlock();
  if (muted || !sfxOn) return;
  switch (name) {
    case "ui":
      tone(740, 0.05, "square", 0.05);
      break;
    case "turn":
      chord([523.25, 659.25, 783.99], 0.28, "triangle", 0.1);
      break;
    case "diceShake":
      noise(0.08, 0.12, 400);
      tone(180, 0.07, "square", 0.04);
      break;
    case "diceTumble":
      noise(0.05, 0.08, 900);
      tone(320 + Math.random() * 180, 0.04, "triangle", 0.04);
      break;
    case "diceLand":
      tone(520, 0.08, "square", 0.08);
      tone(780, 0.12, "triangle", 0.07);
      noise(0.06, 0.08, 1200);
      break;
    case "step":
      tone(210, 0.05, "triangle", 0.06);
      noise(0.03, 0.04, 600);
      break;
    case "moto":
      tone(140, 0.12, "sawtooth", 0.05, sfxGain, 180);
      noise(0.08, 0.05, 300);
      break;
    case "car":
      tone(90, 0.14, "sawtooth", 0.05, sfxGain, 120);
      tone(180, 0.1, "square", 0.03);
      break;
    case "buy":
      chord([523.25, 659.25, 783.99, 1046.5], 0.32, "triangle", 0.11);
      break;
    case "build":
      tone(392, 0.08, "square", 0.06);
      tone(523.25, 0.1, "triangle", 0.08);
      tone(659.25, 0.16, "triangle", 0.09);
      noise(0.08, 0.05, 500);
      break;
    case "toll":
      tone(980, 0.06, "square", 0.06);
      tone(1320, 0.08, "triangle", 0.07);
      tone(1760, 0.1, "sine", 0.05);
      break;
    case "card":
      tone(660, 0.08, "triangle", 0.07);
      tone(990, 0.12, "sine", 0.05);
      break;
    case "block":
      tone(140, 0.12, "square", 0.1, sfxGain, 70);
      noise(0.1, 0.1, 200);
      break;
    case "boom":
      noise(0.28, 0.22, 80);
      tone(80, 0.3, "sawtooth", 0.12, sfxGain, 40);
      break;
    case "monster":
      tone(90, 0.28, "sawtooth", 0.12, sfxGain, 55);
      tone(140, 0.22, "square", 0.06);
      noise(0.18, 0.1, 120);
      break;
    case "remote":
      tone(880, 0.06, "square", 0.06);
      tone(1320, 0.08, "square", 0.05);
      tone(1760, 0.12, "sine", 0.05);
      break;
    case "turtle":
      tone(196, 0.16, "triangle", 0.08);
      tone(247, 0.18, "sine", 0.06);
      break;
    case "reverse":
      tone(520, 0.1, "square", 0.07, sfxGain, 260);
      tone(260, 0.14, "triangle", 0.06);
      break;
    case "audit":
      tone(740, 0.08, "square", 0.06);
      tone(980, 0.1, "triangle", 0.05);
      break;
    case "equal":
      chord([392, 523.25, 659.25], 0.26, "triangle", 0.08);
      break;
    case "wreck":
      noise(0.12, 0.12, 180);
      tone(140, 0.16, "square", 0.08, sfxGain, 70);
      break;
    case "deed":
      chord([523.25, 659.25, 783.99], 0.28, "triangle", 0.09);
      tone(1046, 0.14, "sine", 0.05);
      break;
    case "shield":
      chord([784, 988, 1174], 0.3, "sine", 0.08);
      break;
    case "teleport":
      tone(420, 0.18, "sine", 0.08, sfxGain, 980);
      tone(640, 0.16, "triangle", 0.05, sfxGain, 220);
      break;
    case "siren":
      tone(620, 0.18, "square", 0.07, sfxGain, 880);
      tone(880, 0.18, "square", 0.06, sfxGain, 620);
      break;
    case "bank":
      chord([392, 523.25, 659.25], 0.28, "triangle", 0.09);
      tone(1046, 0.16, "sine", 0.05);
      break;
    case "lottery":
      chord([659.25, 783.99, 987.77, 1318.5], 0.34, "triangle", 0.1);
      break;
    case "news":
      chord([349.23, 440, 523.25, 698.46], 0.36, "triangle", 0.1);
      break;
    case "bankrupt":
      tone(392, 0.18, "sawtooth", 0.08, sfxGain, 330);
      tone(311, 0.22, "sawtooth", 0.08, sfxGain, 247);
      tone(247, 0.36, "sawtooth", 0.1, sfxGain, 146);
      break;
    case "spiritGood":
      chord([659.25, 783.99, 1046.5], 0.28, "sine", 0.1);
      tone(1318, 0.2, "triangle", 0.06);
      break;
    case "spiritBad":
      tone(220, 0.2, "sawtooth", 0.08, sfxGain, 110);
      tone(160, 0.28, "square", 0.05);
      break;
    case "summon":
      chord([523.25, 659.25, 783.99, 1046.5], 0.34, "triangle", 0.11);
      noise(0.12, 0.07, 500);
      break;
    case "banish":
      tone(880, 0.08, "sine", 0.07, sfxGain, 440);
      chord([523, 659, 784], 0.22, "triangle", 0.08);
      break;
    case "gong":
      tone(180, 0.4, "sine", 0.12);
      tone(90, 0.5, "triangle", 0.08);
      noise(0.2, 0.08, 200);
      break;
    case "bell":
      tone(880, 0.18, "sine", 0.08);
      tone(1320, 0.22, "triangle", 0.06);
      break;
    case "upgrade":
      chord([523.25, 659.25, 783.99, 1046.5], 0.36, "triangle", 0.12);
      noise(0.1, 0.05, 700);
      break;
    case "research":
      chord([659.25, 880, 1174], 0.28, "sine", 0.09);
      break;
    case "win":
      chord([523.25, 659.25, 783.99], 0.22, "triangle", 0.1);
      setTimeout(() => chord([659.25, 783.99, 1046.5], 0.4, "triangle", 0.12), 180);
      break;
    default:
      tone(600, 0.06, "triangle", 0.05);
  }
}

export function startEngine(kind) {
  stopEngine();
  if (!ensure() || muted || !sfxOn || (kind !== "moto" && kind !== "car")) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = "sawtooth";
  o.frequency.value = kind === "car" ? 78 : 128;
  g.gain.value = 0.035;
  o.connect(g);
  g.connect(sfxGain);
  o.start();
  engineNodes = { o, g };
}

export function stopEngine() {
  if (!engineNodes) return;
  try {
    engineNodes.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
    engineNodes.o.stop(ctx.currentTime + 0.08);
  } catch {
    /* already stopped */
  }
  engineNodes = null;
}

export function bindUnlock(root = document) {
  loadMute();
  restoreCustom().catch(() => {});
  const go = () => {
    unlock();
  };
  root.addEventListener("pointerdown", go, { passive: true });
  root.addEventListener("touchstart", go, { passive: true });
  root.addEventListener("keydown", go);
}

loadMute();
