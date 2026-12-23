/** Static file server and authoritative multiplayer rooms. */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { CHARACTERS, START_CASH, normalizeStartingCash } from "./js/data.js";
import { createRoomLoop, makeGame } from "./js/match.js";
import { JOIN_ERRORS, normalizeRoomCode } from "./js/net-util.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 8080);
const fast = process.env.FAST === "1";
const GRACE_MS = Number(process.env.GRACE_MS || 120000);
const BGM_MAX_BYTES = 15 * 1024 * 1024;
const rooms = new Map();
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".map": "application/json",
};

const BUILTIN_BGM = {
  city: "欢快都市",
  jiangnan: "江南水乡",
  jazz: "轻松爵士",
  battle: "热血对战",
  off: "关闭音乐",
};

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function fail(ws, code, message) {
  send(ws, { type: "error", code, message: message || JOIN_ERRORS[code] || "操作失败" });
}

function roomCode() {
  let code = "";
  for (let i = 0; i < 5; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return rooms.has(code) ? roomCode() : code;
}

function token() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function defaultBgm() {
  return {
    mode: "builtin",
    trackId: "city",
    name: "欢快都市",
    mimeType: "",
    version: 0,
    updatedBy: "",
  };
}

function publicBgm(room) {
  const bgm = room.bgm || defaultBgm();
  return {
    mode: bgm.mode,
    trackId: bgm.trackId,
    name: bgm.name,
    mimeType: bgm.mimeType || "",
    version: bgm.version || 0,
    updatedBy: bgm.updatedBy || "",
  };
}

function lobbyView(room) {
  return {
    code: room.code,
    phase: room.phase,
    host: room.host,
    settings: room.settings,
    maxPlayers: room.settings.seats,
    dayLimit: room.settings.days,
    startingCash: room.settings.startingCash || START_CASH,
    roomBgm: publicBgm(room),
    seats: room.seats.map((s, i) => ({
      index: i,
      nickname: s.nickname,
      look: s.look,
      color: s.color,
      bot: !!s.bot,
      ready: !!s.ready,
      connected: !!s.connected,
      sprite: s.sprite || "",
      host: s.token === room.host,
    })),
  };
}

function snapshot(room) {
  if (!room.state) return null;
  const state = structuredClone(room.state);
  state.lastMove = null;
  return state;
}

function broadcast(room, anim) {
  const state = snapshot(room);
  const roomBgm = publicBgm(room);
  const taggedAnim = anim ? { ...anim, id: (room.animSeq = (room.animSeq || 0) + 1) } : null;
  for (const seat of room.seats) {
    if (!seat.ws) continue;
    send(seat.ws, {
      type: "state",
      state,
      anim: taggedAnim,
      you: seat.index,
      phase: room.phase,
      code: room.code,
      roomBgm,
    });
  }
}

function broadcastLobby(room) {
  const lobby = lobbyView(room);
  for (const seat of room.seats) {
    if (seat.ws) send(seat.ws, { type: "lobby", lobby, you: seat.index, roomBgm: lobby.roomBgm });
  }
}

function broadcastBgm(room) {
  const bgm = publicBgm(room);
  for (const seat of room.seats) {
    if (seat.ws) send(seat.ws, { type: "room_bgm", bgm, roomBgm: bgm, code: room.code });
  }
}

function characterOf(look) {
  return CHARACTERS.find((c) => c.id === look) || CHARACTERS[0];
}

function fillSeat(partial) {
  const c = characterOf(partial.look);
  return {
    token: partial.token || token(),
    nickname: partial.nickname || c.name,
    look: c.id,
    color: c.color,
    emoji: c.emoji,
    persona: c.persona,
    sprite: partial.sprite || "",
    bot: !!partial.bot,
    ready: !!partial.bot,
    connected: !!partial.bot || !!partial.ws,
    ws: partial.ws || null,
    index: partial.index ?? 0,
    leftAt: 0,
  };
}

function takenLooks(room, except) {
  return new Set(room.seats.filter((s) => s !== except && s.look !== "custom").map((s) => s.look));
}

function startRoom(room) {
  room.phase = "play";
  room.state = makeGame(room.seats, room.settings);
  room.fast = fast;
  room.loop = createRoomLoop(room, { broadcast });
  broadcast(room, null);
  room.loop.loop();
}

function humansConnected(room) {
  return room.seats.some((s) => !s.bot && s.connected);
}

function destroyRoom(room) {
  if (!room) return;
  room.bgmBuffer = null;
  room.bgm = defaultBgm();
  if (room.loop?.stop) {
    try {
      room.loop.stop();
    } catch {
      /* ignore */
    }
  }
  rooms.delete(room.code);
}

function markEmpty(room) {
  if (!humansConnected(room) && !room.emptySince) room.emptySince = Date.now();
  if (humansConnected(room)) room.emptySince = 0;
}

function sweepRooms() {
  const now = Date.now();
  for (const room of [...rooms.values()]) {
    if (humansConnected(room)) {
      room.emptySince = 0;
      continue;
    }
    if (!room.emptySince) room.emptySince = now;
    if (now - room.emptySince >= GRACE_MS) destroyRoom(room);
  }
}

function safeFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split("?")[0]);
  if (clean.startsWith("/vendor/")) {
    const rel = clean.slice("/vendor/".length);
    const file = path.normalize(path.join(root, "node_modules/three/build", rel));
    if (!file.startsWith(path.join(root, "node_modules/three/build"))) return null;
    return file;
  }
  const rel = clean === "/" ? "/index.html" : clean;
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root)) return null;
  return file;
}

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(data),
  });
  res.end(data);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        const err = new Error("too large");
        err.code = "TOO_LARGE";
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function parseMultipart(buf, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || "");
  if (!match) return null;
  const boundary = Buffer.from(`--${(match[1] || match[2]).trim()}`);
  let start = buf.indexOf(boundary);
  if (start < 0) return null;
  start += boundary.length;
  if (buf[start] === 13 && buf[start + 1] === 10) start += 2;
  const headerEnd = buf.indexOf("\r\n\r\n", start);
  if (headerEnd < 0) return null;
  const headers = buf.slice(start, headerEnd).toString("utf8");
  const bodyStart = headerEnd + 4;
  const next = buf.indexOf(boundary, bodyStart);
  if (next < 0) return null;
  let bodyEnd = next;
  if (buf[bodyEnd - 2] === 13 && buf[bodyEnd - 1] === 10) bodyEnd -= 2;
  const nameMatch = /filename\*?=(?:UTF-8''|"?)([^";\r\n]+)/i.exec(headers);
  const typeMatch = /content-type:\s*([^\r\n]+)/i.exec(headers);
  let filename = nameMatch ? nameMatch[1].replace(/"/g, "").trim() : "custom-bgm";
  try {
    filename = decodeURIComponent(filename);
  } catch {
    /* keep raw */
  }
  return {
    buffer: buf.subarray(bodyStart, bodyEnd),
    filename,
    mimeType: (typeMatch?.[1] || "application/octet-stream").trim(),
  };
}

function decodeFileName(raw) {
  const text = String(raw || "").trim();
  if (!text) return "";
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function applyCustomBgm(room, buffer, mimeType, name, updatedBy) {
  room.bgmBuffer = buffer;
  room.bgm = {
    mode: "custom",
    trackId: "custom",
    name: name || "自定义音乐",
    mimeType: mimeType || "audio/mpeg",
    version: (room.bgm?.version || 0) + 1,
    updatedBy: updatedBy || "",
  };
  broadcastBgm(room);
  return publicBgm(room);
}

function serveAudio(req, res, buf, mimeType) {
  const total = buf.length;
  const headers = {
    "content-type": mimeType || "application/octet-stream",
    "accept-ranges": "bytes",
    "cache-control": "no-store",
  };
  const range = req.headers.range;
  if (!range) {
    headers["content-length"] = total;
    res.writeHead(200, headers);
    res.end(req.method === "HEAD" ? undefined : buf);
    return;
  }
  const match = /bytes=(\d*)-(\d*)/.exec(String(range));
  if (!match) {
    res.writeHead(416, { "content-range": `bytes */${total}`, "accept-ranges": "bytes" });
    res.end();
    return;
  }
  let start;
  let end;
  if (!match[1] && match[2]) {
    const suffix = Number(match[2]);
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = match[1] ? Number(match[1]) : 0;
    end = match[2] ? Number(match[2]) : total - 1;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
    res.writeHead(416, { "content-range": `bytes */${total}`, "accept-ranges": "bytes" });
    res.end();
    return;
  }
  end = Math.min(end, total - 1);
  const slice = buf.subarray(start, end + 1);
  headers["content-length"] = slice.length;
  headers["content-range"] = `bytes ${start}-${end}/${total}`;
  res.writeHead(206, headers);
  res.end(req.method === "HEAD" ? undefined : slice);
}

function listOpenRooms() {
  return [...rooms.values()]
    .filter((room) => room.phase === "lobby")
    .map((room) => {
      const host = room.seats.find((s) => s.token === room.host);
      return {
        code: room.code,
        hostName: host?.nickname || "房主",
        playerCount: room.seats.length,
        maxPlayers: room.settings.seats,
        createdAt: room.createdAt,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

async function handleApi(req, res, urlPath) {
  if (req.method === "GET" && urlPath === "/api/rooms") {
    sweepRooms();
    sendJson(res, 200, { rooms: listOpenRooms() });
    return true;
  }

  const bgmMatch = urlPath.match(/^\/api\/rooms\/([^/]+)\/bgm$/);
  if (!bgmMatch) return false;
  const code = normalizeRoomCode(bgmMatch[1]);
  const room = rooms.get(code);
  if (!room) {
    sendJson(res, 404, { ok: false, code: "ROOM_NOT_FOUND", message: JOIN_ERRORS.ROOM_NOT_FOUND });
    return true;
  }

  if (req.method === "GET" || req.method === "HEAD") {
    if (!room.bgmBuffer || room.bgm?.mode !== "custom") {
      sendJson(res, 404, { ok: false, message: "这个房间还没有上传音乐" });
      return true;
    }
    serveAudio(req, res, room.bgmBuffer, room.bgm.mimeType);
    return true;
  }

  if (req.method === "POST") {
    let body;
    try {
      body = await readBody(req, BGM_MAX_BYTES + 64 * 1024);
    } catch (err) {
      sendJson(res, 413, { ok: false, message: "音乐文件太大，最多 15 MB" });
      return true;
    }
    const contentType = String(req.headers["content-type"] || "");
    let buffer = body;
    let mimeType = contentType.split(";")[0].trim() || "application/octet-stream";
    let name = decodeFileName(req.headers["x-file-name"]) || "自定义音乐";
    if (/multipart\/form-data/i.test(contentType)) {
      const parsed = parseMultipart(body, contentType);
      if (!parsed?.buffer?.length) {
        sendJson(res, 400, { ok: false, message: "没有读到音乐文件" });
        return true;
      }
      buffer = parsed.buffer;
      mimeType = parsed.mimeType || mimeType;
      name = parsed.filename || name;
    }
    if (!buffer.length) {
      sendJson(res, 400, { ok: false, message: "音乐文件是空的" });
      return true;
    }
    if (buffer.length > BGM_MAX_BYTES) {
      sendJson(res, 413, { ok: false, message: "音乐文件太大，最多 15 MB" });
      return true;
    }
    if (!/^audio\//i.test(mimeType) && mimeType !== "application/octet-stream" && !/video\//i.test(mimeType)) {
      mimeType = "audio/mpeg";
    }
    const bgm = applyCustomBgm(room, Buffer.from(buffer), mimeType, name, decodeFileName(req.headers["x-player-name"]));
    sendJson(res, 200, { ok: true, bgm });
    return true;
  }

  sendJson(res, 405, { ok: false, message: "不支持的请求" });
  return true;
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  if (urlPath.startsWith("/api/")) {
    handleApi(req, res, urlPath).catch(() => {
      if (!res.headersSent) sendJson(res, 500, { ok: false, message: "服务器出错" });
    });
    return;
  }
  const file = safeFile(req.url || "/");
  if (!file) {
    res.writeHead(403);
    res.end("forbidden");
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    const ext = path.extname(file);
    const headers = { "content-type": mime[ext] || "application/octet-stream" };
    if (ext === ".html" || ext === ".js" || ext === ".css") {
      headers["cache-control"] = "no-store, must-revalidate";
    }
    res.writeHead(200, headers);
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: "/ws" });

wss.on("connection", (ws) => {
  ws.meta = { room: null, token: null };
  ws.isAlive = true;
  ws.on("pong", () => {
    ws.isAlive = true;
  });

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      send(ws, { type: "error", message: "消息格式不对" });
      return;
    }
    try {
      handle(ws, msg);
    } catch (err) {
      send(ws, { type: "error", message: err.message || "服务器出错" });
    }
  });

  ws.on("close", () => {
    const room = rooms.get(ws.meta.room);
    if (!room) return;
    const seat = room.seats.find((s) => s.token === ws.meta.token);
    if (!seat) return;
    if (seat.ws && seat.ws !== ws) return;
    seat.connected = false;
    seat.ws = null;
    seat.leftAt = Date.now();
    markEmpty(room);
    if (room.phase === "lobby") broadcastLobby(room);
    else broadcast(room, null);
  });
});

function reclaimSeat(ws, room, seat) {
  if (seat.ws && seat.ws !== ws && seat.ws.readyState === 1) {
    try {
      seat.ws.close();
    } catch {
      /* ignore */
    }
  }
  seat.ws = ws;
  seat.connected = true;
  seat.leftAt = 0;
  room.emptySince = 0;
  ws.meta = { room: room.code, token: seat.token };
  send(ws, {
    type: "joined",
    token: seat.token,
    code: room.code,
    you: seat.index,
    roomBgm: publicBgm(room),
  });
  if (room.phase === "lobby") broadcastLobby(room);
  else {
    send(ws, {
      type: "state",
      state: snapshot(room),
      anim: null,
      you: seat.index,
      phase: room.phase,
      code: room.code,
      roomBgm: publicBgm(room),
    });
  }
}

function handle(ws, msg) {
  if (msg.type === "create") {
    const code = roomCode();
    const look = CHARACTERS.some((c) => c.id === msg.look) ? msg.look : "shu";
    const room = {
      code,
      host: null,
      phase: "lobby",
      settings: { seats: 4, days: 30, dice: 2, startingCash: normalizeStartingCash(msg.startingCash) },
      seats: [],
      state: null,
      fast,
      createdAt: Date.now(),
      emptySince: 0,
      bgm: defaultBgm(),
      bgmBuffer: null,
    };
    const seat = fillSeat({ nickname: cleanName(msg.nickname), look, ws, index: 0 });
    room.host = seat.token;
    room.seats.push(seat);
    rooms.set(code, room);
    ws.meta = { room: code, token: seat.token };
    send(ws, { type: "joined", token: seat.token, code, you: 0, roomBgm: publicBgm(room) });
    broadcastLobby(room);
    return;
  }

  if (msg.type === "join" || msg.type === "reconnect") {
    sweepRooms();
    const code = normalizeRoomCode(msg.code);
    const room = rooms.get(code);
    if (!room) {
      fail(ws, "ROOM_NOT_FOUND");
      return;
    }
    if (msg.type === "reconnect" || msg.token) {
      const seat = room.seats.find((s) => s.token === msg.token);
      if (!seat || seat.bot) {
        fail(ws, "RECONNECT_FAILED");
        return;
      }
      reclaimSeat(ws, room, seat);
      return;
    }
    if (room.phase !== "lobby") {
      fail(ws, "ROOM_STARTED");
      return;
    }
    if (room.seats.length >= room.settings.seats) {
      fail(ws, "ROOM_FULL");
      return;
    }
    const used = takenLooks(room);
    const look = !used.has(msg.look) && CHARACTERS.some((c) => c.id === msg.look) ? msg.look : CHARACTERS.find((c) => !used.has(c.id))?.id;
    const seat = fillSeat({ nickname: cleanName(msg.nickname), look, ws, index: room.seats.length });
    room.seats.push(seat);
    room.emptySince = 0;
    ws.meta = { room: code, token: seat.token };
    send(ws, { type: "joined", token: seat.token, code, you: seat.index, roomBgm: publicBgm(room) });
    broadcastLobby(room);
    return;
  }

  const room = rooms.get(ws.meta.room);
  const seat = room?.seats.find((s) => s.token === ws.meta.token);
  if (!room || !seat) {
    send(ws, { type: "error", message: "请先进入房间" });
    return;
  }

  if (msg.type === "set_room_bgm") {
    const trackId = String(msg.trackId || "");
    if (trackId === "off" || msg.mode === "mute") {
      room.bgm = {
        mode: "mute",
        trackId: "off",
        name: "关闭音乐",
        mimeType: "",
        version: (room.bgm?.version || 0) + 1,
        updatedBy: seat.nickname,
      };
      broadcastBgm(room);
      return;
    }
    if (trackId === "custom" && room.bgmBuffer) {
      room.bgm = {
        ...room.bgm,
        mode: "custom",
        trackId: "custom",
        version: (room.bgm?.version || 0) + 1,
        updatedBy: seat.nickname,
      };
      broadcastBgm(room);
      return;
    }
    if (!BUILTIN_BGM[trackId] || trackId === "off") {
      send(ws, { type: "error", message: "没有这首背景音乐" });
      return;
    }
    room.bgm = {
      mode: "builtin",
      trackId,
      name: BUILTIN_BGM[trackId],
      mimeType: "",
      version: (room.bgm?.version || 0) + 1,
      updatedBy: seat.nickname,
    };
    broadcastBgm(room);
    return;
  }

  if (msg.type === "ready" && room.phase === "lobby") {
    seat.ready = !!msg.ready;
    broadcastLobby(room);
    return;
  }
  if (msg.type === "look" && room.phase === "lobby") {
    if (msg.look === "custom") {
      const sprite = String(msg.sprite || "");
      if (!sprite.startsWith("data:image/") || sprite.length > 1800000) {
        send(ws, { type: "error", message: "角色图片太大或格式不对" });
        return;
      }
      seat.look = "custom";
      seat.sprite = sprite;
      seat.color = "#ff7a18";
      seat.emoji = "🧍";
      seat.persona = "balanced";
      broadcastLobby(room);
      return;
    }
    if (takenLooks(room, seat).has(msg.look)) {
      send(ws, { type: "error", message: "这个角色已被选择" });
      return;
    }
    const c = characterOf(msg.look);
    seat.look = c.id;
    seat.sprite = "";
    seat.color = c.color;
    seat.emoji = c.emoji;
    seat.persona = c.persona;
    broadcastLobby(room);
    return;
  }
  if (msg.type === "nick" && room.phase === "lobby") {
    seat.nickname = cleanName(msg.nickname);
    broadcastLobby(room);
    return;
  }
  if ((msg.type === "settings" || msg.type === "set_room_settings" || msg.type === "update_room_settings") && room.phase === "lobby") {
    if (seat.token !== room.host) {
      send(ws, { type: "error", code: "NOT_HOST", message: "仅房主可调" });
      return;
    }
    const humans = room.seats.filter((s) => !s.bot).length;
    let seats = Math.max(2, Math.min(4, Number(msg.seats ?? msg.maxPlayers) || room.settings.seats));
    if (seats < humans) {
      seats = humans;
      send(ws, { type: "notice", message: `人数不能少于当前玩家（${humans}人）` });
    }
    room.settings.seats = seats;
    const days = Number(msg.days ?? msg.dayLimit);
    room.settings.days = [0, 30, 60, 90].includes(days) ? days : room.settings.days;
    room.settings.dice = Number(msg.dice) === 1 ? 1 : 2;
    if (msg.startingCash != null) room.settings.startingCash = normalizeStartingCash(msg.startingCash);
    while (room.seats.length > seats) {
      const last = room.seats[room.seats.length - 1];
      if (!last.bot) break;
      room.seats.pop();
    }
    broadcastLobby(room);
    return;
  }
  if (msg.type === "addBot" && room.phase === "lobby" && seat.token === room.host) {
    if (room.seats.length >= room.settings.seats) {
      send(ws, { type: "error", message: "座位已满" });
      return;
    }
    const used = takenLooks(room);
    const c = CHARACTERS.find((x) => !used.has(x.id)) || CHARACTERS[0];
    room.seats.push(fillSeat({ nickname: c.name, look: c.id, bot: true, index: room.seats.length }));
    broadcastLobby(room);
    return;
  }
  if (msg.type === "removeBot" && room.phase === "lobby" && seat.token === room.host) {
    const idx = room.seats.findIndex((s) => s.bot);
    if (idx >= 0) room.seats.splice(idx, 1);
    room.seats.forEach((s, i) => {
      s.index = i;
    });
    broadcastLobby(room);
    return;
  }
  if (msg.type === "start" && room.phase === "lobby" && seat.token === room.host) {
    if (room.seats.length < 2) {
      send(ws, { type: "error", message: "至少需要两位玩家或电脑" });
      return;
    }
    if (room.seats.some((s) => !s.bot && s.token !== room.host && !s.ready)) {
      send(ws, { type: "error", message: "还有人没有准备" });
      return;
    }
    startRoom(room);
    return;
  }
  if (msg.type === "action" && room.phase === "play") {
    const res = room.loop.handleAction(seat.index, msg.action || {});
    if (!res.ok) send(ws, { type: "error", message: res.reason || "操作失败" });
    else if (res.reason) send(ws, { type: "notice", message: res.reason });
    return;
  }
  if (msg.type === "chat") {
    const text = String(msg.text || "").slice(0, 24);
    if (!text) return;
    for (const s of room.seats) {
      if (s.ws) send(s.ws, { type: "chat", from: seat.nickname, text, playerId: seat.index });
    }
  }
}

function cleanName(name) {
  const text = String(name || "").trim().slice(0, 8);
  return text || "玩家";
}

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {
      /* ignore */
    }
  }
  sweepRooms();
}, 20000);

heartbeat.unref?.();

const sweeper = setInterval(sweepRooms, 1000);
sweeper.unref?.();

server.listen(port, "0.0.0.0", () => {
  console.log(`都市大富翁 listening on 0.0.0.0:${port}`);
});
