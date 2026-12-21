/** Two-client authoritative multiplayer check. */
import { spawn } from "node:child_process";
import { WebSocket } from "ws";

const port = 8791;
const server = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, PORT: String(port), FAST: "1" },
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

function decide(state, you) {
  const p = state.pending;
  if (!p) return null;
  const actor = p.type === "raise" ? p.playerId : state.current;
  if (actor !== you) return null;
  if (p.type === "buy" || p.type === "upgrade" || p.type === "redeem") return { act: "yes" };
  if (p.type === "toll" || p.type === "tax") return { act: "pay" };
  if (p.type === "raise") return { act: "bankrupt" };
  if (p.type === "detain") return { act: "serve" };
  if (p.type === "lottery" || p.type === "lotteryResult") return { act: "leave" };
  if (p.type === "shop") {
    const costs = { remote: 18, block: 8, mine: 10, bomb: 14, equal: 16, free: 12, audit: 12, buy: 20, wreck: 14, turtle: 10, reverse: 10, monster: 22 };
    const me = state.players[you];
    const item = (state.shop || []).find((s) => !s.sold && me.points >= (costs[s.id] || 99));
    if (item && me.cards.length < 8) return { act: "buy", cardId: item.id };
    return { act: "done" };
  }
  if (p.type === "bank" || p.type === "stock") return { act: "done" };
  return { act: "ack" };
}

async function drive(c, you, flags, initial) {
  const deadline = Date.now() + 45000;
  let primed = initial || null;
  while (Date.now() < deadline) {
    const msg = primed || await c.wait((m) => m.type === "state" || m.type === "error", "state", 8000);
    primed = null;
    if (msg.type === "error") {
      if (/现在不能|决定已过期|还没轮到|没有待处理|不是你做决定|不能放道具/.test(msg.message)) continue;
      throw new Error(msg.message);
    }
    const state = msg.state;
    if (!state) continue;
    c.last = state;
    flags.states += 1;
    if (state.over) return state;
    const d = decide(state, you);
    if (d) {
      c.ws.send(JSON.stringify({ type: "action", action: { kind: "decision", decision: d } }));
      if (d.act === "yes" && state.pending?.type === "buy") flags.bought = true;
      continue;
    }
    if (state.current !== you || state.pending) continue;
    const me = state.players[you];
    if (!state.hasRolled && me.cards.length && !flags.card) {
      const card = me.cards.find((c) => c.id !== "buy" && c.id !== "wreck");
      if (card) {
        let target = null;
        if (card.id === "remote") target = state.diceCount === 1 ? 3 : 6;
        else if (card.id === "block" || card.id === "mine" || card.id === "bomb") {
          target = state.props.findIndex((p, i) => i !== 0 && !(state.items || []).some((it) => it.tile === i));
        } else if (card.id === "equal" || card.id === "audit" || card.id === "turtle" || card.id === "reverse") {
          target = state.players.find((p) => p.id !== you && !p.bankrupt)?.id ?? you;
        }
        if (target !== -1) {
          c.ws.send(JSON.stringify({ type: "action", action: { kind: "card", uid: card.uid, target } }));
          flags.card = true;
          continue;
        }
      }
    }
    if (!state.hasRolled && state.beganTurn) {
      c.ws.send(JSON.stringify({ type: "action", action: { kind: "roll" } }));
      flags.rolled = true;
      continue;
    }
    if (state.hasRolled && state.beganTurn && !state.pending && !state.needLanding) {
      c.ws.send(JSON.stringify({ type: "action", action: { kind: "end" } }));
    }
  }
  throw new Error(`${c.name} drive timeout last=${JSON.stringify(flags)} pending=${c.last?.pending?.type} cur=${c.last?.current} roll=${c.last?.hasRolled} day=${c.last?.day}`);
}

try {
  await waitListen();
  const a = client("A");
  const b = client("B");
  await a.ready;
  await b.ready;
  a.ws.send(JSON.stringify({ type: "create", nickname: "阿甲", look: "shu" }));
  const joinedA = await a.wait((m) => m.type === "joined", "joined A");
  const lobbyA = await a.wait((m) => m.type === "lobby", "lobby A");
  const code = lobbyA.lobby.code;
  assert(code && code.length === 5, "房间码长度不对");
  b.ws.send(JSON.stringify({ type: "join", code, nickname: "阿乙", look: "fu" }));
  await b.wait((m) => m.type === "joined", "joined B");
  await b.wait((m) => m.type === "lobby" && m.lobby.seats.length === 2, "lobby B");
  b.ws.send(JSON.stringify({ type: "ready", ready: true }));
  await a.wait((m) => m.type === "lobby" && m.lobby.seats.some((s) => s.nickname === "阿乙" && s.ready), "ready");
  a.ws.send(JSON.stringify({ type: "start" }));
  const startA = await a.wait((m) => m.type === "state" && m.state, "start A");
  const startB = await b.wait((m) => m.type === "state" && m.state, "start B");
  assert(startA.state.players.length === 2, "开局人数不对");
  assert(startB.state.players[0].cash === startA.state.players[0].cash, "开局状态不同步");

  a.ws.send(JSON.stringify({ type: "action", action: { kind: "roll" } }));
  const rolled = await b.wait((m) => m.type === "state" && m.state?.hasRolled, "sync roll");
  assert(rolled.state.players[0].pos !== 0 || rolled.state.diceFaces, "掷骰没有同步");

  a.ws.close();
  await new Promise((r) => setTimeout(r, 150));
  const a2 = client("A2");
  await a2.ready;
  a2.ws.send(JSON.stringify({ type: "reconnect", code, token: joinedA.token }));
  const back = await a2.wait((m) => m.type === "state" && m.state, "reconnect");
  assert(back.you === 0, "重连座位不对");
  assert(back.state.players[0].name === "阿甲", "重连后玩家不对");
  const latestB = [...b.inbox].reverse().find((m) => m.type === "state" && m.state) || rolled;
  assert(back.state.players[0].cash === latestB.state.players[0].cash, "重连后现金不同步");
  assert(back.state.day === latestB.state.day, "重连后天数不同步");

  const flagsA = { states: 0, rolled: true, bought: false, card: false };
  const flagsB = { states: 0, rolled: false, bought: false, card: false };
  const [endA] = await Promise.all([drive(a2, 0, flagsA, back), drive(b, 1, flagsB, rolled)]);
  assert(flagsA.bought || flagsB.bought || endA.props.some((p) => p && p.owner != null), "没有完成购地");
  assert(flagsA.card || flagsB.card, "没有打出卡牌");
  console.log(`multiplayer ok room=${code} day=${endA.day} bought=${flagsA.bought || flagsB.bought} card=${flagsA.card || flagsB.card}`);
  a2.ws.close();
  b.ws.close();
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  server.kill("SIGTERM");
}
