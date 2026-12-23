/** Authoritative turn driver for online rooms. No DOM. */

import { aiDevelop, chooseDice, decide, pickCard } from "./ai.js";
import {
  applyDecision,
  canEnd,
  canPlayCards,
  canRoll,
  createGame,
  current,
  endTurn,
  manageAsset,
  rollAndMove,
  setDicePick,
  settleLanding,
  startTurn,
  upgradeOwned,
  useCard,
} from "./engine.js";
import { AI_CARD_LINGER_MS, aiEventPauseMs } from "./timing.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function makeGame(seats, settings) {
  const players = seats.map((s) => ({
    name: s.nickname,
    emoji: s.emoji,
    color: s.color,
    persona: s.persona || "balanced",
    human: !s.bot,
    bot: !!s.bot,
    look: s.look,
    sprite: s.sprite || "",
    id: s.look,
  }));
  return createGame({
    players,
    maxDays: settings.days > 0 ? settings.days : null,
    diceCount: 1,
    startingCash: settings.startingCash,
    seed: (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0 || 1,
    setup: { online: true, days: settings.days, dice: settings.dice, seats: seats.length, startingCash: settings.startingCash },
  });
}

function actorIndex(state) {
  const p = state.pending;
  if (p && p.type === "raise") return p.playerId;
  return state.current;
}

function seatOf(room, playerId) {
  return room.seats[playerId];
}

function controlledByAI(room, playerId) {
  const seat = seatOf(room, playerId);
  if (!seat) return true;
  if (seat.bot) return true;
  if (!seat.connected && Date.now() - (seat.leftAt || 0) > (room.fast ? 1500 : 6000)) return true;
  return false;
}

export function createRoomLoop(room, api) {
  let running = false;
  let waiter = null;

  function waitHuman() {
    return new Promise((resolve) => {
      waiter = resolve;
      room.deadline = Date.now() + (room.fast ? 8000 : 40000);
    });
  }

  function resolveWait(value) {
    if (!waiter) return false;
    const r = waiter;
    waiter = null;
    room.deadline = 0;
    r(value);
    return true;
  }

  async function pause(ms) {
    if (room.fast) return;
    await sleep(ms);
  }

  async function push(anim) {
    api.broadcast(room, anim || null);
  }

  async function drain() {
    let guard = 0;
    while (guard++ < 40 && room.state.beganTurn && !room.state.over) {
      const state = room.state;
      if (state.lastMove) {
        const move = state.lastMove;
        state.lastMove = null;
        await push({ move });
        await pause(420 + (move.path?.length || 1) * 450);
      }
      if (state.needLanding && !state.pending) {
        await pause(350);
        settleLanding(state);
      }
      if (state.lastMove) continue;
      if (!state.pending) break;
      const who = actorIndex(state);
      let decision;
      if (controlledByAI(room, who)) {
        await pause(room.fast ? 0 : aiEventPauseMs(state.pending?.type));
        decision = decide(state);
      } else {
        await push(null);
        decision = await Promise.race([
          waitHuman(),
          sleep(room.fast ? 8000 : 40000).then(() => ({ timeout: true })),
        ]);
        if (decision?.timeout) decision = decide(state);
        if (decision?.kind === "card") continue;
      }
      applyDecision(state, decision);
      if (!state.lastMove) await push(null);
      if (!state.beganTurn || state.over) break;
    }
  }

  async function aiCards() {
    for (let i = 0; i < 2; i++) {
      if (!room.state.beganTurn || room.state.over) return;
      const pick = pickCard(room.state);
      if (!pick) return;
      useCard(room.state, pick.uid, pick.target);
      if (!room.state.lastMove) await push(null);
      await pause(room.fast ? 0 : AI_CARD_LINGER_MS);
      await drain();
    }
  }

  async function loop() {
    if (running) return;
    running = true;
    try {
      while (room.state && !room.state.over && room.phase === "play") {
        const state = room.state;
        if (!state.beganTurn) {
          const info = startTurn(state);
          await push(info.monster ? { monster: info.monster } : null);
          if (info.monster) await pause(700);
        }
        await drain();
        if (!state.beganTurn || state.over) continue;

        if (!state.hasRolled) {
          if (controlledByAI(room, state.current)) {
            await aiCards();
            if (state.beganTurn && !state.hasRolled && !state.over) {
              setDicePick(state, state.players[state.current], chooseDice(state));
              const move = rollAndMove(state, state.forcedRoll);
              state.lastMove = null;
              await push({ dice: state.diceFaces, move });
              await pause(1800 + (move.path?.length || 1) * 450);
            }
          } else {
            await push(null);
            while (state.beganTurn && !state.hasRolled && !state.over && !controlledByAI(room, state.current)) {
              const msg = await Promise.race([
                waitHuman(),
                sleep(room.fast ? 8000 : 40000).then(() => ({ timeout: true })),
              ]);
              if (state.pending || state.needLanding || state.lastMove) await drain();
              if (msg?.timeout) {
                await aiCards();
                if (state.beganTurn && !state.hasRolled) {
                  setDicePick(state, state.players[state.current], chooseDice(state));
                  const move = rollAndMove(state, state.forcedRoll);
                  state.lastMove = null;
                  await push({ dice: state.diceFaces, move });
                  await pause(1800 + (move.path?.length || 1) * 450);
                }
                break;
              }
            }
          }
          await drain();
        }

        if (state.over) break;
        if (canEnd(state)) {
          if (controlledByAI(room, state.current)) {
            aiDevelop(state);
            endTurn(state);
            await push(null);
            await pause(240);
          } else {
            await push(null);
            const msg = await Promise.race([
              waitHuman(),
              sleep(room.fast ? 8000 : 40000).then(() => ({ timeout: true })),
            ]);
            if (msg?.timeout && canEnd(state)) {
              aiDevelop(state);
              endTurn(state);
              await push(null);
            }
          }
        } else if (state.beganTurn && state.hasRolled && !state.pending && !state.needLanding) {
          endTurn(state);
          await push(null);
        }
      }
      if (room.state?.over) {
        room.phase = "over";
        await push(null);
      }
    } finally {
      running = false;
    }
  }

  function handleAction(seatIndex, action) {
    const state = room.state;
    if (!state || room.phase !== "play" || state.over) return { ok: false, reason: "对局未在进行" };
    const seat = room.seats[seatIndex];
    if (!seat || seat.bot) return { ok: false, reason: "不能操作" };

    if (action.kind === "card") {
      if (state.current !== seatIndex) return { ok: false, reason: "还没轮到你" };
      if (!canPlayCards(state)) return { ok: false, reason: "现在不能出牌" };
      const res = useCard(state, action.uid, action.target ?? null);
      if (!res.ok) return res;
      if (!state.lastMove) push(null);
      if (state.pending || state.needLanding || state.lastMove) resolveWait({ kind: "card" });
      return { ok: true, reason: res.reason };
    }

    if (action.kind === "manage") {
      if (state.current !== seatIndex) return { ok: false, reason: "还没轮到你" };
      const res = action.op === "upgrade" ? upgradeOwned(state, action.tile) : manageAsset(state, { kind: action.op, tile: action.tile });
      if (res.ok) push(null);
      return res;
    }

    if (action.kind === "dice") {
      if (state.current !== seatIndex || !canRoll(state)) return { ok: false, reason: "现在不能改骰子数" };
      const res = setDicePick(state, state.players[seatIndex], action.count);
      if (res.ok) push(null);
      return res;
    }

    if (action.kind === "roll") {
      if (state.current !== seatIndex || !canRoll(state)) return { ok: false, reason: "现在不能掷骰" };
      if (action.dice != null) {
        const picked = setDicePick(state, state.players[seatIndex], action.dice);
        if (!picked.ok) return picked;
      }
      const move = rollAndMove(state, state.forcedRoll);
      state.lastMove = null;
      push({ dice: state.diceFaces, move });
      resolveWait({ kind: "roll" });
      return { ok: true };
    }

    if (action.kind === "end") {
      if (state.current !== seatIndex || !canEnd(state)) return { ok: false, reason: "现在不能结束回合" };
      if (action.develop) aiDevelop(state);
      endTurn(state);
      push(null);
      resolveWait({ kind: "end" });
      return { ok: true };
    }

    if (action.kind === "decision") {
      if (!state.pending) return { ok: false, reason: "没有待处理的事项" };
      if (actorIndex(state) !== seatIndex) return { ok: false, reason: "现在不是你做决定" };
      const ok = resolveWait(action.decision);
      if (!ok) return { ok: false, reason: "决定已过期" };
      return { ok: true };
    }

    return { ok: false, reason: "未知操作" };
  }

  return { loop, handleAction, resolveWait };
}
