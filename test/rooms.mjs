/** Room join reliability, open-room list, grace reconnect, and synced BGM. */
import { spawn } from "node:child_process";
import { WebSocket } from "ws";
import { normalizeRoomCode } from "../js/net-util.js";

const port = 8798;
const server = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, PORT: String(port), FAST: "1", GRACE_MS: "1800" },
  stdio: ["ignore", "pipe", "pipe"],
});

function waitListen() {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("server start timeout")), 8000);
    server.stdout.on("data", (buf) => {
      if (String(buf).includes("都市大富翁")) {
        clearTimeout(t);
        resolve();
      }
    });
    server.stderr.on("data", (buf) => process.stderr.write(buf));
    server.on("exit", (code) => reject(new Error(`server exited ${code}`)));
  });
}

function client(name) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox = [];
  const waiters = [];
  ws.on("message", (raw) => {
    const msg = JSON.parse(String(raw));
    const i = waiters.findIndex((w) => w.pred(msg));
    if (i >= 0) waiters.splice(i, 1)[0].resolve(msg);
    else inbox.push(msg);
  });
  const ready = new Promise((resolve, reject) => {
    ws.on("open", resolve);
    ws.on("error", reject);
  });
  function wait(pred, label, ms = 8000) {
    const hit = inbox.findIndex(pred);
    if (hit >= 0) return Promise.resolve(inbox.splice(hit, 1)[0]);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`${name} timeout ${label}`)), ms);
      waiters.push({
        pred,
        resolve: (msg) => {
          clearTimeout(t);
          resolve(msg);
        },
      });
    });
  }
  return { ws, ready, wait, name, inbox };
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tinyWav() {
  const samples = 80;
  const dataSize = samples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(8000, 24);
  buf.writeUInt32LE(16000, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  return buf;
}

try {
  assert(normalizeRoomCode(" ab-c 12 ") === "ABC12", "房间码没有去掉空格和横杠");
  assert(normalizeRoomCode("https://richman-3d.onrender.com/?room=xy-9k") === "XY9K", "邀请链接没有抽出房间码");
  assert(normalizeRoomCode("  qw12z  ") === "QW12Z", "房间码没有转成大写");

  await waitListen();

  const missing = client("missing");
  await missing.ready;
  missing.ws.send(JSON.stringify({ type: "join", code: "  zz-zz ", nickname: "路人", look: "fu" }));
  const missingErr = await missing.wait((m) => m.type === "error", "missing room");
  assert(missingErr.code === "ROOM_NOT_FOUND", "找不到房间时应返回 ROOM_NOT_FOUND");
  assert(missingErr.message === "房间不存在，请检查房间号", "找不到房间的中文提示不对");
  missing.ws.close();

  const host = client("host");
  await host.ready;
  host.ws.send(JSON.stringify({ type: "create", nickname: "房主甲", look: "shu" }));
  const joinedHost = await host.wait((m) => m.type === "joined", "host joined");
  const lobbyHost = await host.wait((m) => m.type === "lobby", "host lobby");
  const code = lobbyHost.lobby.code;
  assert(joinedHost.roomBgm?.trackId === "city", "建房时应带上默认房间音乐");

  const listed = await fetch(`http://127.0.0.1:${port}/api/rooms`).then((r) => r.json());
  assert(listed.rooms.some((r) => r.code === code && r.hostName === "房主甲" && r.playerCount === 1), "公开房间列表没有新建房间");

  const guest = client("guest");
  await guest.ready;
  guest.ws.send(JSON.stringify({ type: "join", code: ` ${code.toLowerCase()} `, nickname: "客人乙", look: "fu" }));
  await guest.wait((m) => m.type === "joined", "guest joined messy code");
  await guest.wait((m) => m.type === "lobby" && m.lobby.seats.length === 2, "guest lobby");

  host.ws.close();
  await sleep(250);
  const late = client("late");
  await late.ready;
  late.ws.send(JSON.stringify({ type: "join", code, nickname: "客人丙", look: "qian" }));
  const lateJoin = await late.wait((m) => m.type === "joined" || m.type === "error", "join after host drop");
  assert(lateJoin.type === "joined", "房主短暂掉线后朋友应仍能进房");

  const hostBack = client("hostBack");
  await hostBack.ready;
  hostBack.ws.send(JSON.stringify({ type: "reconnect", code: ` ${code.toLowerCase()} `, token: joinedHost.token }));
  const reclaimed = await hostBack.wait((m) => m.type === "joined", "host reclaim");
  assert(reclaimed.you === 0, "房主重连后应回到原座位");
  const hostLobby = await hostBack.wait((m) => m.type === "lobby" && m.lobby.seats[0]?.connected, "host lobby back");
  assert(hostLobby.lobby.seats[0].nickname === "房主甲", "房主座位没有被凭证收回");

  hostBack.ws.send(JSON.stringify({ type: "set_room_bgm", trackId: "jazz", mode: "builtin" }));
  const jazzGuest = await guest.wait((m) => m.type === "room_bgm" && m.bgm?.trackId === "jazz", "jazz sync");
  assert(jazzGuest.bgm.name === "轻松爵士", "内置曲目没有同步给房间");

  const wav = tinyWav();
  const uploaded = await fetch(`http://127.0.0.1:${port}/api/rooms/${code}/bgm`, {
    method: "POST",
    headers: {
      "content-type": "audio/wav",
      "x-file-name": encodeURIComponent("party.wav"),
      "x-player-name": encodeURIComponent("房主甲"),
    },
    body: wav,
  }).then((r) => r.json());
  assert(uploaded.ok && uploaded.bgm.mode === "custom" && uploaded.bgm.name === "party.wav", "上传房间音乐失败");
  const customGuest = await guest.wait((m) => m.type === "room_bgm" && m.bgm?.mode === "custom", "custom sync");
  assert(customGuest.bgm.version === uploaded.bgm.version, "自定义音乐版本没有广播");

  const full = await fetch(`http://127.0.0.1:${port}/api/rooms/${code}/bgm`);
  assert(full.status === 200, "GET 房间音乐失败");
  assert(full.headers.get("accept-ranges") === "bytes", "房间音乐没有声明 Accept-Ranges");
  assert(full.headers.get("cache-control") === "no-store", "房间音乐应禁止缓存");
  const fullBuf = Buffer.from(await full.arrayBuffer());
  assert(fullBuf.length === wav.length, "下载的房间音乐长度不对");

  const partial = await fetch(`http://127.0.0.1:${port}/api/rooms/${code}/bgm`, {
    headers: { Range: "bytes=0-15" },
  });
  assert(partial.status === 206, "Range 请求应返回 206");
  assert(partial.headers.get("content-range") === `bytes 0-15/${wav.length}`, "Content-Range 不对");
  const partBuf = Buffer.from(await partial.arrayBuffer());
  assert(partBuf.length === 16 && partBuf.equals(wav.subarray(0, 16)), "206 片段内容不对");

  const newbie = client("newbie");
  await newbie.ready;
  newbie.ws.send(JSON.stringify({ type: "join", code: `${code.slice(0, 2)}-${code.slice(2)}`, nickname: "客人丁", look: "lin" }));
  const newbieJoin = await newbie.wait((m) => m.type === "joined", "late joiner");
  assert(newbieJoin.roomBgm?.mode === "custom" && newbieJoin.roomBgm?.name === "party.wav", "后来加入的人没有拿到房间音乐");
  const newbieLobby = await newbie.wait((m) => m.type === "lobby", "late lobby");
  assert(newbieLobby.roomBgm?.mode === "custom" || newbieLobby.lobby.roomBgm?.mode === "custom", "大厅快照没有房间音乐");

  guest.ws.send(JSON.stringify({ type: "ready", ready: true }));
  late.ws.send(JSON.stringify({ type: "ready", ready: true }));
  newbie.ws.send(JSON.stringify({ type: "ready", ready: true }));
  await hostBack.wait((m) => m.type === "lobby" && m.lobby.seats.filter((s) => s.ready || s.host).length >= 4, "all ready");
  hostBack.ws.send(JSON.stringify({ type: "start" }));
  await hostBack.wait((m) => m.type === "state" && m.state, "started");

  const blocked = client("blocked");
  await blocked.ready;
  blocked.ws.send(JSON.stringify({ type: "join", code, nickname: "迟到", look: "fu" }));
  const startedErr = await blocked.wait((m) => m.type === "error", "join started");
  assert(startedErr.code === "ROOM_STARTED", "开局后加入应返回 ROOM_STARTED");
  assert(startedErr.message === "该房间已开局，无法中途加入", "开局后加入的中文提示不对");
  blocked.ws.close();

  const fullHost = client("fullHost");
  await fullHost.ready;
  fullHost.ws.send(JSON.stringify({ type: "create", nickname: "满员房", look: "shu" }));
  const fullLobby = await fullHost.wait((m) => m.type === "lobby", "full lobby");
  fullHost.ws.send(JSON.stringify({ type: "settings", seats: 2, days: 30, dice: 2 }));
  await fullHost.wait((m) => m.type === "lobby" && m.lobby.settings.seats === 2, "seats 2");
  const fullGuest = client("fullGuest");
  await fullGuest.ready;
  fullGuest.ws.send(JSON.stringify({ type: "join", code: fullLobby.lobby.code, nickname: "第二人", look: "fu" }));
  await fullGuest.wait((m) => m.type === "joined", "second seat");
  const overflow = client("overflow");
  await overflow.ready;
  overflow.ws.send(JSON.stringify({ type: "join", code: fullLobby.lobby.code, nickname: "第三人", look: "qian" }));
  const fullErr = await overflow.wait((m) => m.type === "error", "room full");
  assert(fullErr.code === "ROOM_FULL", "满员应返回 ROOM_FULL");
  assert(/房间已满/.test(fullErr.message), "满员中文提示不对");

  const setHost = client("setHost");
  const setGuest = client("setGuest");
  await setHost.ready;
  await setGuest.ready;
  setHost.ws.send(JSON.stringify({ type: "create", nickname: "设置房主", look: "shu" }));
  const setLobby = await setHost.wait((m) => m.type === "lobby", "settings lobby");
  setGuest.ws.send(JSON.stringify({ type: "join", code: setLobby.lobby.code, nickname: "设置客人", look: "fu" }));
  await setGuest.wait((m) => m.type === "lobby" && m.lobby.seats.length === 2, "settings guest");
  setHost.ws.send(JSON.stringify({ type: "settings", seats: 3, days: 90, dice: 2, startingCash: 50000 }));
  const hostUpdated = await setHost.wait((m) => m.type === "lobby" && m.lobby.settings.seats === 3 && m.lobby.settings.days === 90 && m.lobby.settings.startingCash === 50000, "host settings");
  const guestUpdated = await setGuest.wait((m) => m.type === "lobby" && m.lobby.settings.seats === 3 && m.lobby.settings.days === 90 && m.lobby.settings.startingCash === 50000, "guest settings");
  assert(hostUpdated.lobby.maxPlayers === 3 && hostUpdated.lobby.dayLimit === 90, "大厅快照没有带上人数和对局长度");
  assert(guestUpdated.lobby.settings.days === 90, "客人没有收到房主改过的对局长度");
  assert(guestUpdated.lobby.startingCash === 50000 && guestUpdated.lobby.settings.startingCash === 50000, "客人没有收到房主改过的初始资金");
  const listedAfter = await fetch(`http://127.0.0.1:${port}/api/rooms`).then((r) => r.json());
  assert(listedAfter.rooms.some((r) => r.code === setLobby.lobby.code && r.maxPlayers === 3), "公开房间列表没有更新人数上限");
  setGuest.ws.send(JSON.stringify({ type: "settings", seats: 2, days: 60, dice: 2 }));
  const guestDenied = await setGuest.wait((m) => m.type === "error", "guest cannot change settings");
  assert(guestDenied.code === "NOT_HOST" && guestDenied.message === "仅房主可调", "非房主不应改房间设置");
  const stillHost = await fetch(`http://127.0.0.1:${port}/api/rooms`).then((r) => r.json());
  assert(stillHost.rooms.some((r) => r.code === setLobby.lobby.code && r.maxPlayers === 3), "客人改设置后人数上限被改掉了");
  const setThird = client("setThird");
  await setThird.ready;
  setThird.ws.send(JSON.stringify({ type: "join", code: setLobby.lobby.code, nickname: "第三人", look: "qian" }));
  await setThird.wait((m) => m.type === "joined", "third settings player");
  setHost.ws.send(JSON.stringify({ type: "set_room_settings", maxPlayers: 2, dayLimit: 60 }));
  const clamped = await setHost.wait((m) => m.type === "lobby" && m.lobby.settings.days === 60, "clamp seats");
  assert(clamped.lobby.settings.seats === 3, "人数不能少于当前玩家");
  setGuest.ws.send(JSON.stringify({ type: "ready", ready: true }));
  setThird.ws.send(JSON.stringify({ type: "ready", ready: true }));
  await setHost.wait((m) => m.type === "lobby" && m.lobby.seats.filter((s) => s.ready || s.host).length >= 3, "cash ready");
  setHost.ws.send(JSON.stringify({ type: "start" }));
  const cashStart = await setHost.wait((m) => m.type === "state" && m.state, "cash start");
  assert(cashStart.state.players.every((p) => p.cash === 25000 && p.deposit === 25000), "开局没有把每位玩家的初始资金按现金/存款各半设成所选金额");
  const guestCash = await setGuest.wait((m) => m.type === "state" && m.state, "guest cash start");
  assert(guestCash.state.players.every((p) => p.cash === 25000 && p.deposit === 25000), "客人开局现金没有同步成初始资金");
  setHost.ws.close();
  setGuest.ws.close();
  setThird.ws.close();

  const ghost = client("ghost");
  await ghost.ready;
  ghost.ws.send(JSON.stringify({ type: "create", nickname: "闪退房", look: "shu" }));
  const ghostLobby = await ghost.wait((m) => m.type === "lobby", "ghost lobby");
  const ghostCode = ghostLobby.lobby.code;
  ghost.ws.close();
  await sleep(400);
  const stillThere = await fetch(`http://127.0.0.1:${port}/api/rooms`).then((r) => r.json());
  assert(stillThere.rooms.some((r) => r.code === ghostCode), "宽限期内房间不应立刻消失");
  await sleep(2200);
  const gone = await fetch(`http://127.0.0.1:${port}/api/rooms`).then((r) => r.json());
  assert(!gone.rooms.some((r) => r.code === ghostCode), "超过宽限期后空房间应关闭");
  const goneJoin = client("goneJoin");
  await goneJoin.ready;
  goneJoin.ws.send(JSON.stringify({ type: "join", code: ghostCode, nickname: "来晚了", look: "fu" }));
  const goneErr = await goneJoin.wait((m) => m.type === "error", "expired room");
  assert(goneErr.code === "ROOM_NOT_FOUND", "过期房间应提示不存在");

  console.log(`rooms ok code=${code} bgm=${uploaded.bgm.version}`);
  hostBack.ws.close();
  guest.ws.close();
  late.ws.close();
  newbie.ws.close();
  fullHost.ws.close();
  fullGuest.ws.close();
  overflow.ws.close();
  goneJoin.ws.close();
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  server.kill("SIGTERM");
}
