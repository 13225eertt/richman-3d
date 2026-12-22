/** Static file server and authoritative multiplayer rooms. */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { CHARACTERS } from "./js/data.js";
import { createRoomLoop, makeGame } from "./js/match.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 8080);
const fast = process.env.FAST === "1";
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

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function roomCode() {
  let code = "";
  for (let i = 0; i < 5; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return rooms.has(code) ? roomCode() : code;
}

function token() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function lobbyView(room) {
  return {
    code: room.code,
    phase: room.phase,
    host: room.host,
    settings: room.settings,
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
  for (const seat of room.seats) {
    if (!seat.ws) continue;
    send(seat.ws, {
      type: "state",
      state,
      anim: anim || null,
      you: seat.index,
      phase: room.phase,
      code: room.code,
    });
  }
}

function broadcastLobby(room) {
  const lobby = lobbyView(room);
  for (const seat of room.seats) {
    if (seat.ws) send(seat.ws, { type: "lobby", lobby, you: seat.index });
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

const server = http.createServer((req, res) => {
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
    res.writeHead(200, { "content-type": mime[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: "/ws" });

wss.on("connection", (ws) => {
  ws.meta = { room: null, token: null };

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
    seat.connected = false;
    seat.ws = null;
    seat.leftAt = Date.now();
    seat.connected = false;
    if (room.phase === "lobby") broadcastLobby(room);
    else broadcast(room, null);
  });
});

function handle(ws, msg) {
  if (msg.type === "create") {
    const code = roomCode();
    const look = CHARACTERS.some((c) => c.id === msg.look) ? msg.look : "shu";
    const room = {
      code,
      host: null,
      phase: "lobby",
      settings: { seats: 4, days: 20, dice: 2 },
      seats: [],
      state: null,
      fast,
    };
    const seat = fillSeat({ nickname: cleanName(msg.nickname), look, ws, index: 0 });
    room.host = seat.token;
    room.seats.push(seat);
    rooms.set(code, room);
    ws.meta = { room: code, token: seat.token };
    send(ws, { type: "joined", token: seat.token, code, you: 0 });
    broadcastLobby(room);
    return;
  }

  if (msg.type === "join" || msg.type === "reconnect") {
    const code = String(msg.code || "").toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      send(ws, { type: "error", message: "没有这个房间" });
      return;
    }
    if (msg.type === "reconnect" || msg.token) {
      const seat = room.seats.find((s) => s.token === msg.token);
      if (!seat || seat.bot) {
        send(ws, { type: "error", message: "重连失败，请重新加入" });
        return;
      }
      seat.ws = ws;
      seat.connected = true;
      ws.meta = { room: code, token: seat.token };
      send(ws, { type: "joined", token: seat.token, code, you: seat.index });
      if (room.phase === "lobby") broadcastLobby(room);
      else send(ws, { type: "state", state: snapshot(room), anim: null, you: seat.index, phase: room.phase, code });
      return;
    }
    if (room.phase !== "lobby") {
      send(ws, { type: "error", message: "这局已经开始了" });
      return;
    }
    if (room.seats.length >= room.settings.seats) {
      send(ws, { type: "error", message: "房间已满" });
      return;
    }
    const used = takenLooks(room);
    const look = !used.has(msg.look) && CHARACTERS.some((c) => c.id === msg.look) ? msg.look : CHARACTERS.find((c) => !used.has(c.id))?.id;
    const seat = fillSeat({ nickname: cleanName(msg.nickname), look, ws, index: room.seats.length });
    room.seats.push(seat);
    ws.meta = { room: code, token: seat.token };
    send(ws, { type: "joined", token: seat.token, code, you: seat.index });
    broadcastLobby(room);
    return;
  }

  const room = rooms.get(ws.meta.room);
  const seat = room?.seats.find((s) => s.token === ws.meta.token);
  if (!room || !seat) {
    send(ws, { type: "error", message: "请先进入房间" });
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
  if (msg.type === "settings" && room.phase === "lobby" && seat.token === room.host) {
    const seats = Math.max(2, Math.min(4, Number(msg.seats) || 4));
    room.settings.seats = seats;
    room.settings.days = [0, 10, 20, 40].includes(Number(msg.days)) ? Number(msg.days) : room.settings.days;
    room.settings.dice = Number(msg.dice) === 1 ? 1 : 2;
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
      if (s.ws) send(s.ws, { type: "chat", from: seat.nickname, text });
    }
  }
}

function cleanName(name) {
  const text = String(name || "").trim().slice(0, 8);
  return text || "玩家";
}

server.listen(port, "0.0.0.0", () => {
  console.log(`都市大富翁 listening on 0.0.0.0:${port}`);
});
