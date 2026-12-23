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
let customUrl = "";
let customNeedsGesture = false;
let customPlaying = false;
let customError = "";
let customDirectFile = false;
let gestureArmed = false;
let roomFollow = false;
let soloTrackId = "city";
let soloCustomName = "";

export const FILE_ACCESS_HINT =
  "系统未授权当前浏览器读取该文件，请从手机「文件管理 / 下载(Download)」里选本地 MP3/M4A，或点右上角菜单用系统浏览器打开。";

const AUDIO_EXTS = [".mp3", ".m4a", ".wav", ".ogg", ".aac", ".flac", ".webm", ".opus"];
const EXT_MIME = {
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".aac": "audio/aac",
  ".flac": "audio/flac",
  ".webm": "audio/webm",
  ".opus": "audio/ogg",
};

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
    localStorage.setItem(PREF_KEY, JSON.stringify({
      muted,
      sfxOn,
      trackId: roomFollow ? soloTrackId : trackId,
      bgmVolume,
      customName: roomFollow ? soloCustomName : customName,
    }));
  } catch {
    /* ignore */
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    try {
      if (!globalThis.indexedDB) {
        reject(new Error("IndexedDB unavailable"));
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
    } catch (err) {
      reject(err);
    }
  });
}

async function idbSet(value) {
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(value, "custom");
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error("IndexedDB abort"));
      } catch (err) {
        reject(err);
      }
    });
  } finally {
    db.close();
  }
}

async function idbGet() {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get("custom");
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  } finally {
    db.close();
  }
}

async function idbDel() {
  const db = await openDb();
  try {
    await new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).delete("custom");
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error("IndexedDB abort"));
      } catch (err) {
        reject(err);
      }
    });
  } finally {
    db.close();
  }
}

function applyMusicGain() {
  if (!musicGain || !ctx) return;
  const silent = muted || trackId === "off" || bgmVolume <= 0;
  musicGain.gain.setTargetAtTime(silent ? 0 : bgmVolume, ctx.currentTime, 0.04);
}

function applyCustomVolume() {
  if (!customEl) return;
  const silent = muted || trackId === "off" || bgmVolume <= 0;
  customEl.muted = silent;
  customEl.volume = silent ? 0 : bgmVolume;
}

function fileExt(name) {
  const lower = String(name || "").toLowerCase();
  const dot = lower.lastIndexOf(".");
  return dot >= 0 ? lower.slice(dot) : "";
}

export function guessAudioMime(file) {
  const type = String(file?.type || "").trim().toLowerCase();
  if (type && type !== "application/octet-stream" && type !== "binary/octet-stream") return file.type;
  return EXT_MIME[fileExt(file?.name)] || "audio/mpeg";
}

export function isLikelyAudioFile(file) {
  if (!file) return false;
  const type = String(file.type || "").trim().toLowerCase();
  if (!type || type === "application/octet-stream" || type === "binary/octet-stream") return true;
  if (type.startsWith("audio/") || type.startsWith("video/")) return true;
  if (type.startsWith("image/") || type.startsWith("text/")) return AUDIO_EXTS.includes(fileExt(file.name));
  return true;
}

function asArrayBuffer(value) {
  if (!value) return null;
  if (value instanceof ArrayBuffer) return value;
  if (ArrayBuffer.isView(value)) {
    return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
  }
  return null;
}

function readWithFileReader(file) {
  return new Promise((resolve, reject) => {
    if (typeof FileReader === "undefined") {
      reject(new Error("当前浏览器无法读取音乐文件"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error("读取音乐失败"));
    reader.readAsArrayBuffer(file);
  });
}

function canReadWithResponse(file) {
  return typeof Response === "function" && typeof Blob === "function" && file instanceof Blob;
}

async function readWithResponse(file) {
  if (!canReadWithResponse(file)) throw new Error("当前浏览器无法读取音乐文件");
  return new Response(file).arrayBuffer();
}

export async function readAudioFileBuffer(file) {
  if (!file) throw new Error("没有选到音乐文件");
  const attempts = [];
  if (typeof file.arrayBuffer === "function") attempts.push(() => file.arrayBuffer());
  if (canReadWithResponse(file)) attempts.push(() => readWithResponse(file));
  attempts.push(() => readWithFileReader(file));
  let lastErr = null;
  for (const attempt of attempts) {
    try {
      const buffer = await attempt();
      if (buffer) return buffer;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("读取音乐失败");
}

function shortReason(err) {
  const name = err?.name || "";
  const msg = String(err?.message || err || "").trim();
  if (name && msg) return `${name}: ${msg}`.slice(0, 80);
  return (name || msg || "未知错误").slice(0, 80);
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
  applyCustomVolume();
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
    needsGesture: customNeedsGesture,
    playing: trackId === "custom" ? customPlaying || !!(customEl && !customEl.paused) : bgmOn,
    customError,
    tracks: BGM_TRACKS,
  };
}

export function setBgmVolume(v) {
  bgmVolume = Math.max(0, Math.min(1, Number(v) || 0));
  saveMute();
  applyMusicGain();
  applyCustomVolume();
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
  if (ac?.state === "suspended") {
    try {
      await Promise.race([
        ac.resume(),
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]);
    } catch {
      /* Custom BGM uses an HTML audio element and can still play. */
    }
  }
  unlocked = !ac || ac.state === "running";
  if (!customBuffer && !customUrl && (customName || trackId === "custom")) {
    try {
      await restoreCustom();
    } catch {
      /* ignore */
    }
  }
  if (!muted && trackId === "custom") {
    bgmOn = true;
    await playCustom();
  } else if (unlocked && !bgmOn && !muted && trackId !== "off") {
    startBgm();
  }
  return unlocked || trackId === "custom";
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
  customPlaying = false;
  if (customEl) {
    try {
      customEl.pause();
    } catch {
      /* ignore */
    }
  }
}

function ensureCustomEl() {
  if (customEl) return customEl;
  customEl = typeof Audio === "function" ? new Audio() : document.createElement("audio");
  customEl.loop = true;
  customEl.preload = "auto";
  customEl.playsInline = true;
  customEl.setAttribute("playsinline", "");
  customEl.setAttribute("webkit-playsinline", "");
  customEl.setAttribute("preload", "auto");
  customEl.setAttribute("loop", "");
  if (typeof document !== "undefined" && document.body && !customEl.isConnected) {
    customEl.style.display = "none";
    document.body.appendChild(customEl);
  }
  customEl.addEventListener("playing", () => {
    customPlaying = true;
    customNeedsGesture = false;
    customError = "";
  });
  customEl.addEventListener("pause", () => {
    customPlaying = false;
  });
  customEl.addEventListener("error", () => {
    customPlaying = false;
    if (customDirectFile) {
      customError = FILE_ACCESS_HINT;
      return;
    }
    const mediaErr = customEl.error;
    customError = mediaErr ? `无法播放（code ${mediaErr.code}）` : "无法播放这首音乐";
  });
  return customEl;
}

function armGestureResume() {
  if (gestureArmed || typeof document === "undefined") return;
  gestureArmed = true;
  const resume = () => {
    if (!customNeedsGesture || trackId !== "custom" || muted) return;
    playCustom().then((ok) => {
      if (ok) customNeedsGesture = false;
    });
  };
  document.addEventListener("pointerdown", resume, { passive: true });
  document.addEventListener("touchstart", resume, { passive: true });
  document.addEventListener("click", resume, { passive: true });
}

async function invokePlay(el) {
  let rejectErr = null;
  let settled = false;
  Promise.resolve()
    .then(() => el.play())
    .then(() => {
      settled = true;
    })
    .catch((err) => {
      rejectErr = err;
      settled = true;
    });
  const started = Date.now();
  while (!settled && Date.now() - started < 450) {
    if (!el.paused) return;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  if (rejectErr) throw rejectErr;
}

async function playCustom() {
  if (!customBuffer && !customUrl) return false;
  const el = ensureCustomEl();
  if (!customUrl) {
    const bytes = asArrayBuffer(customBuffer?.buffer);
    if (!bytes) {
      customError = customDirectFile ? FILE_ACCESS_HINT : "音乐数据无效";
      return false;
    }
    const blob = new Blob([bytes], { type: customBuffer.type || "audio/mpeg" });
    customUrl = URL.createObjectURL(blob);
    el.src = customUrl;
    el.load();
  } else {
    const abs = customUrl.startsWith("blob:") || customUrl.startsWith("http")
      ? customUrl
      : new URL(customUrl, location.href).href;
    if (el.src !== abs) {
      el.src = customUrl;
      el.load();
    }
  }
  applyCustomVolume();
  applyMusicGain();
  try {
    await invokePlay(el);
    if (el.paused) {
      customNeedsGesture = true;
      customPlaying = false;
      armGestureResume();
      return false;
    }
    customNeedsGesture = false;
    customPlaying = true;
    customError = "";
    return true;
  } catch (err) {
    customPlaying = false;
    if (err?.name === "NotAllowedError" || err?.name === "AbortError") {
      customNeedsGesture = true;
      armGestureResume();
      return false;
    }
    customError = `这首音乐无法播放（${shortReason(err)}）`;
    return false;
  }
}

async function restoreCustom() {
  const saved = await idbGet();
  const buffer = asArrayBuffer(saved?.buffer);
  if (!buffer) return false;
  customBuffer = { buffer, type: saved.type || "audio/mpeg" };
  customName = saved.name || customName || "自定义音乐";
  customDirectFile = false;
  return true;
}

export async function restoreCustomBgm() {
  try {
    return await restoreCustom();
  } catch {
    return false;
  }
}

export async function setBgmTrack(id) {
  const next = id === "custom" || BGM_TRACKS.some((t) => t.id === id) ? id : "city";
  trackId = next;
  saveMute();
  stopBgm();
  if (trackId === "off" || muted) {
    applyMusicGain();
    applyCustomVolume();
    return getBgmState();
  }
  if (unlocked || trackId === "custom") startBgm();
  return getBgmState();
}

function resetCustomElement() {
  if (customUrl && customUrl.startsWith("blob:")) {
    URL.revokeObjectURL(customUrl);
  }
  customUrl = "";
  if (!customEl) return;
  try {
    customEl.pause();
    customEl.removeAttribute("src");
    customEl.load();
  } catch {
    /* ignore */
  }
}

async function playUploadedCustom() {
  trackId = "custom";
  saveMute();
  stopBgm();
  try {
    await unlock();
  } catch {
    /* ignore */
  }
  bgmOn = true;
  return playCustom();
}

export async function uploadCustomBgm(file) {
  if (!file) throw new Error("没有选到音乐文件");
  if (!isLikelyAudioFile(file)) {
    throw new Error("请选择音频文件（mp3、m4a、wav 等）");
  }
  const type = guessAudioMime(file);
  customName = file.name || "自定义音乐";
  customError = "";
  customNeedsGesture = false;
  customDirectFile = false;

  let bytes = null;
  try {
    bytes = asArrayBuffer(await readAudioFileBuffer(file));
  } catch {
    bytes = null;
  }
  if (bytes && !bytes.byteLength) throw new Error("音乐文件是空的，请换一首再试");

  resetCustomElement();

  let persistPromise = Promise.resolve("");
  if (bytes) {
    customBuffer = { buffer: bytes, type };
    customDirectFile = false;
    customUrl = URL.createObjectURL(new Blob([bytes], { type }));
    persistPromise = idbSet({ name: customName, type, buffer: bytes.slice(0) }).then(
      () => "",
      (err) => shortReason(err),
    );
  } else {
    customBuffer = null;
    customDirectFile = true;
    try {
      customUrl = URL.createObjectURL(file);
    } catch {
      throw new Error(FILE_ACCESS_HINT);
    }
  }

  const el = ensureCustomEl();
  el.src = customUrl;
  el.load();

  const played = await playUploadedCustom();
  if (customDirectFile && (el.error || (!played && !customNeedsGesture))) {
    throw new Error(FILE_ACCESS_HINT);
  }
  if (!played && customError && !customNeedsGesture) {
    throw new Error(customDirectFile ? FILE_ACCESS_HINT : customError);
  }
  const persistError = await persistPromise;
  const state = getBgmState();
  state.persistError = persistError;
  state.played = played;
  state.directFile = customDirectFile;
  return state;
}

export function beginRoomFollow() {
  if (!roomFollow) {
    soloTrackId = trackId;
    soloCustomName = customName;
  }
  roomFollow = true;
}

export async function endRoomFollow() {
  if (!roomFollow) return getBgmState();
  roomFollow = false;
  customName = soloCustomName;
  try {
    await restoreCustom();
  } catch {
    /* ignore */
  }
  return setBgmTrack(soloTrackId || "city");
}

export async function applyRoomBgm(bgm, code) {
  if (!bgm) return getBgmState();
  beginRoomFollow();
  if (muted) return getBgmState();
  if (bgm.mode === "mute" || bgm.trackId === "off") {
    trackId = "off";
    stopBgm();
    applyMusicGain();
    applyCustomVolume();
    return getBgmState();
  }
  if (bgm.mode === "custom") {
    const url = `/api/rooms/${encodeURIComponent(code)}/bgm?v=${bgm.version || 0}`;
    customBuffer = null;
    customDirectFile = false;
    customName = bgm.name || "自定义音乐";
    customError = "";
    resetCustomElement();
    customUrl = url;
    const el = ensureCustomEl();
    el.src = customUrl;
    el.load();
    trackId = "custom";
    stopBgm();
    try {
      await unlock();
    } catch {
      /* ignore */
    }
    bgmOn = true;
    await playCustom();
    return getBgmState();
  }
  const next = BGM_TRACKS.some((t) => t.id === bgm.trackId) ? bgm.trackId : "city";
  trackId = next;
  stopBgm();
  if (trackId === "off" || muted) {
    applyMusicGain();
    applyCustomVolume();
    return getBgmState();
  }
  startBgm();
  return getBgmState();
}

export async function clearCustomBgm() {
  stopCustomPlayback();
  if (customUrl && customUrl.startsWith("blob:")) URL.revokeObjectURL(customUrl);
  customUrl = "";
  customBuffer = null;
  customName = "";
  customNeedsGesture = false;
  customError = "";
  customDirectFile = false;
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
  if (muted || trackId === "off") return;
  if (trackId === "custom") {
    bgmOn = true;
    playCustom();
    return;
  }
  if (!ensure()) return;
  bgmOn = true;
  applyMusicGain();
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

export const SFX_NAMES = [
  "ui", "turn", "diceShake", "diceTumble", "diceLand", "step", "moto", "car",
  "buy", "build", "toll", "card", "block", "boom", "monster", "remote", "turtle",
  "reverse", "audit", "equal", "wreck", "deed", "shield", "teleport", "siren",
  "bank", "lottery", "news", "bankrupt", "spiritGood", "spiritBad", "summon",
  "banish", "gong", "bell", "upgrade", "research", "win", "cash", "fine", "rent",
  "whoosh", "clang", "coin", "pouch", "bomb", "spiritHit", "spiritMiss", "tick", "fanfare", "pop",
];

export function play(name, extra = {}) {
  if (!ensure()) return;
  if (ctx.state === "suspended") unlock();
  if (muted || !sfxOn) return;
  switch (name) {
    case "ui":
      tone(620, 0.04, "triangle", 0.045);
      tone(930, 0.05, "sine", 0.03);
      break;
    case "turn":
      chord([523.25, 587.33, 659.25, 783.99], 0.3, "sine", 0.09);
      break;
    case "diceShake":
      noise(0.1, 0.08, 280);
      tone(140, 0.06, "triangle", 0.04);
      tone(190, 0.05, "sine", 0.03);
      break;
    case "diceTumble":
      noise(0.05, 0.06, 700);
      tone(280 + Math.random() * 120, 0.04, "triangle", 0.035);
      break;
    case "diceLand":
      tone(392, 0.07, "triangle", 0.07);
      tone(587.33, 0.1, "sine", 0.06);
      noise(0.05, 0.05, 900);
      break;
    case "step":
      tone(196, 0.05, "sine", 0.05, sfxGain, 140);
      tone(247, 0.04, "triangle", 0.03);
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
      noise(0.32, 0.18, 60);
      tone(55, 0.34, "sine", 0.14, sfxGain, 32);
      tone(110, 0.18, "triangle", 0.06, sfxGain, 50);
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
      tone(180, 0.08, "sine", 0.07, sfxGain, 420);
      tone(320, 0.16, "triangle", 0.08, sfxGain, 180);
      tone(140, 0.12, "sine", 0.05);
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
    case "cash":
      chord([784, 988, 1174], 0.22, "triangle", 0.09);
      tone(1568, 0.12, "sine", 0.05);
      break;
    case "fine":
      tone(220, 0.12, "square", 0.07, sfxGain, 140);
      tone(160, 0.18, "sawtooth", 0.05);
      break;
    case "rent":
      tone(520, 0.08, "triangle", 0.07);
      tone(390, 0.12, "sine", 0.06);
      tone(260, 0.14, "triangle", 0.05);
      break;
    case "whoosh":
      noise(0.12, 0.08, 1400);
      tone(480, 0.1, "sine", 0.05, sfxGain, 920);
      break;
    case "clang":
      tone(180, 0.08, "square", 0.1);
      tone(90, 0.22, "triangle", 0.08);
      noise(0.16, 0.1, 300);
      break;
    case "coin": {
      const combo = Math.max(0, Number(extra.combo) || 0);
      const pitch = 784 + combo * 36;
      tone(pitch, 0.07, "sine", 0.07);
      tone(pitch * 1.25, 0.09, "triangle", 0.045);
      tone(pitch * 1.5, 0.11, "sine", 0.03);
      break;
    }
    case "pouch":
      chord([988, 1318, 1568, 1976], 0.24, "sine", 0.08);
      break;
    case "bomb":
      noise(0.22, 0.2, 90);
      tone(70, 0.24, "sawtooth", 0.12, sfxGain, 36);
      break;
    case "spiritHit":
      tone(640, 0.06, "square", 0.08);
      tone(420, 0.1, "triangle", 0.06, sfxGain, 180);
      break;
    case "spiritMiss":
      tone(180, 0.16, "sawtooth", 0.08, sfxGain, 90);
      tone(140, 0.18, "square", 0.05);
      break;
    case "tick":
      tone(980, 0.05, "square", 0.06);
      break;
    case "fanfare":
      chord([523.25, 659.25, 783.99], 0.2, "triangle", 0.1);
      setTimeout(() => chord([659.25, 783.99, 1046.5], 0.36, "triangle", 0.12), 140);
      break;
    case "pop":
      tone(880, 0.05, "sine", 0.045);
      tone(1320, 0.07, "triangle", 0.03);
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
  restoreCustomBgm();
  const go = () => {
    unlock();
  };
  root.addEventListener("pointerdown", go, { passive: true });
  root.addEventListener("touchstart", go, { passive: true });
  root.addEventListener("keydown", go);
}

loadMute();
