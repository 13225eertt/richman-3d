/** Custom BGM upload: empty MIME fallback, IndexedDB failure, reload persistence. */

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function createLocalStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

function createIdbMock() {
  const stores = new Map();
  const state = { failOpen: false, failPut: false };
  return {
    state,
    stores,
    open() {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        if (state.failOpen) {
          req.error = new Error("IndexedDB blocked");
          req.onerror?.();
          return;
        }
        const db = {
          objectStoreNames: { contains: (name) => stores.has(name) },
          createObjectStore(name) {
            stores.set(name, new Map());
          },
          transaction(name) {
            if (!stores.has(name)) stores.set(name, new Map());
            const store = stores.get(name);
            const tx = {
              error: null,
              oncomplete: null,
              onerror: null,
              objectStore() {
                return {
                  put(value, key) {
                    if (state.failPut) {
                      tx.error = new Error("QuotaExceededError");
                      queueMicrotask(() => tx.onerror?.());
                      return;
                    }
                    store.set(key, structuredClone(value));
                    queueMicrotask(() => tx.oncomplete?.());
                  },
                  get(key) {
                    const getReq = { result: store.has(key) ? structuredClone(store.get(key)) : undefined, onsuccess: null, onerror: null };
                    queueMicrotask(() => getReq.onsuccess?.());
                    return getReq;
                  },
                  delete(key) {
                    store.delete(key);
                    queueMicrotask(() => tx.oncomplete?.());
                  },
                };
              },
            };
            return tx;
          },
          close() {},
        };
        req.result = db;
        if (!stores.has("tracks")) req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };
}

class FakeAudio {
  constructor() {
    this.loop = false;
    this.preload = "";
    this.volume = 1;
    this.muted = false;
    this.paused = true;
    this.src = "";
    this.playsInline = false;
    this.error = null;
    this.isConnected = false;
    this.style = {};
    this._listeners = {};
  }
  setAttribute() {}
  removeAttribute(name) {
    if (name === "src") this.src = "";
  }
  load() {}
  pause() {
    this.paused = true;
    for (const fn of this._listeners.pause || []) fn();
  }
  async play() {
    this.paused = false;
    for (const fn of this._listeners.playing || []) fn();
  }
  addEventListener(type, fn) {
    (this._listeners[type] ||= []).push(fn);
  }
}

class FakeAudioContext {
  constructor() {
    this.state = "running";
    this.currentTime = 0;
    this.destination = {};
  }
  createGain() {
    return { gain: { value: 1, setTargetAtTime() {} }, connect() {} };
  }
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  createOscillator() {
    return {
      type: "",
      frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 },
      connect() {},
      start() {},
      stop() {},
    };
  }
  createBuffer(_channels, length) {
    return { getChannelData: () => new Float32Array(length) };
  }
  createBufferSource() {
    return { buffer: null, connect() {}, start() {} };
  }
  createBiquadFilter() {
    return { type: "", frequency: { value: 0 }, connect() {} };
  }
}

const idb = createIdbMock();
globalThis.localStorage = createLocalStorage();
globalThis.indexedDB = idb;
globalThis.Audio = FakeAudio;
globalThis.AudioContext = FakeAudioContext;
globalThis.window = globalThis;
globalThis.document = {
  body: {
    appendChild(el) {
      el.isConnected = true;
    },
  },
  addEventListener() {},
  createElement(tag) {
    return tag === "audio" ? new FakeAudio() : { style: {} };
  },
};
if (!globalThis.URL.createObjectURL) {
  let n = 0;
  globalThis.URL.createObjectURL = () => `blob:bgm-${++n}`;
  globalThis.URL.revokeObjectURL = () => {};
}

const audio = await import("../js/audio.js");

function makeFile(name, type, bytes = [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
  return new File([Uint8Array.from(bytes)], name, { type });
}

assert(audio.guessAudioMime(makeFile("song.m4a", "")) === "audio/mp4", "空 MIME 应按扩展名识别 m4a");
assert(audio.isLikelyAudioFile(makeFile("clip.mp3", "")), "空 MIME 的 mp3 应接受");
assert(audio.isLikelyAudioFile(makeFile("voice.aac", "application/octet-stream")), "octet-stream 音频应接受");

const uploaded = await audio.uploadCustomBgm(makeFile("local-theme.mp3", "audio/mpeg"));
assert(uploaded.trackId === "custom", "上传后应切到自定义音乐");
assert(uploaded.customName === "local-theme.mp3", "应记住文件名");
assert(uploaded.played === true, "上传后应立即尝试播放");
assert(audio.getBgmState().trackId === "custom", "状态应保持自定义曲目");

const emptyType = await audio.uploadCustomBgm(makeFile("android-pick.m4a", ""));
assert(emptyType.trackId === "custom", "空 file.type 仍应能上传");
assert(emptyType.customName === "android-pick.m4a", "空类型文件应保留文件名");
const savedEmpty = idb.stores.get("tracks")?.get("custom");
assert(savedEmpty?.type === "audio/mp4", "空 MIME 应按扩展名写入 audio/mp4");
assert(savedEmpty?.buffer instanceof ArrayBuffer, "IndexedDB 应保存 ArrayBuffer 而不是 File");

idb.state.failPut = true;
const persistedFail = await audio.uploadCustomBgm(makeFile("memory-only.wav", "audio/wav", [9, 8, 7, 6]));
assert(persistedFail.trackId === "custom", "IndexedDB 失败时仍应切到自定义音乐");
assert(persistedFail.played === true, "IndexedDB 失败时仍应在当前会话播放");
assert(persistedFail.persistError, "IndexedDB 失败应记录原因但不阻断播放");
assert(audio.getBgmState().hasCustom, "内存中应仍保留自定义音乐");
idb.state.failPut = false;

const persisted = await audio.uploadCustomBgm(makeFile("reload-song.ogg", "audio/ogg", [3, 1, 4, 1, 5]));
assert(persisted.played === true, "持久化前应能播放");
const saved = idb.stores.get("tracks")?.get("custom");
assert(saved?.name === "reload-song.ogg", "刷新前应写入曲名");
assert(saved?.buffer?.byteLength === 5, "刷新前应写入音频数据");

const reloaded = await import("../js/audio.js?reload=1");
assert(reloaded.getBgmState().customName === "reload-song.ogg", "刷新后应从本地偏好恢复曲名");
const restored = await reloaded.restoreCustomBgm();
assert(restored === true, "刷新后应能从 IndexedDB 恢复自定义音乐");
assert(reloaded.getBgmState().hasCustom, "刷新后自定义音乐应仍可用");
assert(reloaded.getBgmState().customName === "reload-song.ogg", "刷新后曲名应保持");

const readerFile = {
  name: "legacy.wav",
  type: "",
  arrayBuffer: undefined,
};
globalThis.FileReader = class {
  readAsArrayBuffer() {
    this.result = Uint8Array.from([7, 7, 7, 7]).buffer;
    queueMicrotask(() => this.onload?.());
  }
};
const legacy = await audio.readAudioFileBuffer(readerFile);
assert(legacy.byteLength === 4, "缺少 arrayBuffer 时应走 FileReader");

console.log("本地音乐上传与持久化检查通过");
