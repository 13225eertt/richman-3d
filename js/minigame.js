/** Playable 15-second touch mini-games: 接金币 and 打神仙. */

const GOOD = [
  { id: "wealth", name: "财神", fill: "#e23b3b", hat: "#f0c14a" },
  { id: "fortune", name: "福神", fill: "#ff6b8a", hat: "#9d2430" },
  { id: "angel", name: "天使", fill: "#fff8ec", hat: "#ffe08a" },
];
const BAD = [
  { id: "poverty", name: "穷神", fill: "#6a4d88", hat: "#3a2458" },
  { id: "badluck", name: "衰神", fill: "#8a4dff", hat: "#2a1840" },
  { id: "demon", name: "恶魔", fill: "#7a2040", hat: "#3a1020" },
];

export const MINIGAME_MS = 15000;
export const MINIGAME_IDS = ["coins", "spirits"];
export const COIN_FALL_MIN = 54;
export const COIN_FALL_SPAN = 42;
export const COIN_SPAWN_MIN = 420;
export const COIN_SPAWN_SPAN = 280;
export const COIN_CATCH_X = 50;
export const COIN_CATCH_Y = 40;
export const SPIRIT_STAY_MIN = 1300;
export const SPIRIT_STAY_SPAN = 300;
export const SPIRIT_SPAWN_MS = 640;

export function minigameTitle(id) {
  return id === "spirits" ? "打神仙" : "接金币";
}

export function simulateMinigameScore(seed = 1, game = "coins") {
  let n = (Number(seed) || 1) >>> 0;
  const next = () => {
    n = (n * 1664525 + 1013904223) >>> 0;
    return n / 4294967296;
  };
  const base = game === "spirits" ? 8 : 10;
  return Math.max(3, Math.round(base + next() * 14));
}

export function minigameReward(score, priceIndex = 1) {
  const raw = 180 + Math.max(0, score) * 40;
  return Math.max(0, Math.round(raw * Math.max(1, priceIndex || 1)));
}

function drawRoundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function startMinigame(canvas, game, { duration = MINIGAME_MS, onDone, onSfx } = {}) {
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || 360;
  const cssH = canvas.clientHeight || 520;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const state = {
    game,
    score: 0,
    lives: 3,
    started: performance.now(),
    last: performance.now(),
    duration,
    running: true,
    playerX: cssW / 2,
    items: [],
    holes: [],
    spawnAt: 0,
    pointer: false,
    combo: 0,
    pops: [],
    lastTick: 99,
    onSfx: typeof onSfx === "function" ? onSfx : () => {},
  };

  if (game === "spirits") {
    const cols = 3;
    const rows = 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        state.holes.push({
          x: (c + 0.5) * (cssW / cols),
          y: 150 + r * 150,
          up: 0,
          kind: null,
          until: 0,
        });
      }
    }
  }

  function remaining() {
    return Math.max(0, state.duration - (performance.now() - state.started));
  }

  function spawnCoins(now) {
    if (now < state.spawnAt) return;
    state.spawnAt = now + COIN_SPAWN_MIN + Math.random() * COIN_SPAWN_SPAN;
    const bomb = Math.random() < 0.22;
    const pouch = !bomb && Math.random() < 0.18;
    state.items.push({
      x: 28 + Math.random() * (cssW - 56),
      y: 56,
      vy: COIN_FALL_MIN + Math.random() * COIN_FALL_SPAN,
      r: pouch ? 20 : bomb ? 17 : 16,
      kind: bomb ? "bomb" : pouch ? "pouch" : "coin",
    });
  }

  function spawnSpirit(now) {
    if (now < state.spawnAt) return;
    state.spawnAt = now + SPIRIT_SPAWN_MS;
    const idle = state.holes.filter((h) => h.up <= 0);
    if (!idle.length) return;
    const hole = idle[Math.floor(Math.random() * idle.length)];
    const bad = Math.random() < 0.55;
    const pool = bad ? BAD : GOOD;
    hole.kind = pool[Math.floor(Math.random() * pool.length)];
    hole.up = 1;
    hole.until = now + SPIRIT_STAY_MIN + Math.random() * SPIRIT_STAY_SPAN;
  }

  function paintBg() {
    const grd = ctx.createLinearGradient(0, 0, 0, cssH);
    grd.addColorStop(0, game === "spirits" ? "#c8e8ff" : "#ffe8b8");
    grd.addColorStop(1, game === "spirits" ? "#7ec8f8" : "#f0c14a");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.fillStyle = "rgba(255,255,255,.35)";
    ctx.beginPath();
    ctx.ellipse(70, 48, 46, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(280, 70, 38, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    if (game === "spirits") {
      ctx.fillStyle = "rgba(157,36,48,.18)";
      ctx.fillRect(0, cssH - 54, cssW, 54);
      ctx.fillStyle = "#9d2430";
      ctx.fillRect(cssW / 2 - 46, 62, 92, 18);
      ctx.fillStyle = "#e4b65a";
      ctx.fillRect(cssW / 2 - 38, 56, 76, 10);
    }
  }

  function paintHud() {
    ctx.fillStyle = "rgba(42,24,16,.72)";
    drawRoundRect(ctx, 10, 10, cssW - 20, 36, 12);
    ctx.fill();
    ctx.fillStyle = "#fff8ec";
    ctx.font = "700 16px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${minigameTitle(game)}  ${Math.ceil(remaining() / 1000)}s`, 22, 34);
    ctx.textAlign = "right";
    ctx.fillText(`得分 ${state.score}`, cssW - 22, 34);
  }

  function addPop(x, y, text, color) {
    state.pops.push({ x, y, text, color, life: 1 });
  }

  function paintPops(dt) {
    state.pops = state.pops.filter((pop) => {
      pop.life -= dt * 1.15;
      pop.y -= 28 * dt;
      if (pop.life <= 0) return false;
      ctx.globalAlpha = Math.max(0, pop.life);
      ctx.fillStyle = pop.color;
      ctx.font = "800 18px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.globalAlpha = 1;
      return true;
    });
  }

  function paintCoins() {
    ctx.fillStyle = "#c4a070";
    ctx.fillRect(0, cssH - 28, cssW, 28);
    const bounce = Math.sin(performance.now() / 140) * 2;
    ctx.fillStyle = "#fff4c4";
    drawRoundRect(ctx, state.playerX - 38, cssH - 80 + bounce, 76, 30, 14);
    ctx.fill();
    ctx.fillStyle = "#9d2430";
    ctx.beginPath();
    ctx.arc(state.playerX, cssH - 80 + bounce, 16, Math.PI, 0);
    ctx.fill();
    if (state.combo > 1) {
      ctx.fillStyle = "#9d2430";
      ctx.font = "800 14px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`连击 x${state.combo}`, state.playerX, cssH - 96);
    }
    for (const it of state.items) {
      it.spin = (it.spin || 0) + 0.18;
      if (it.kind === "bomb") {
        ctx.fillStyle = "#2a2e38";
        ctx.beginPath();
        ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#f0c14a";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(it.x, it.y - it.r);
        ctx.quadraticCurveTo(it.x + 10, it.y - it.r - 12, it.x + 16, it.y - it.r - 4);
        ctx.stroke();
      } else if (it.kind === "pouch") {
        ctx.fillStyle = "#c42828";
        drawRoundRect(ctx, it.x - 14, it.y - 12, 28, 24, 8);
        ctx.fill();
        ctx.fillStyle = "#f0c14a";
        ctx.fillRect(it.x - 8, it.y - 4, 16, 6);
      } else {
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(it.spin);
        ctx.fillStyle = "#f0c14a";
        ctx.beginPath();
        ctx.ellipse(0, 0, it.r, it.r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff4c4";
        ctx.beginPath();
        ctx.arc(-3, -3, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = "rgba(255, 236, 170, .55)";
        ctx.beginPath();
        ctx.arc(it.x + 8, it.y - 10, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function paintSpirit(hole) {
    ctx.fillStyle = "#fff8ec";
    ctx.beginPath();
    ctx.ellipse(hole.x, hole.y + 36, 42, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d8c4a0";
    ctx.fillRect(hole.x - 28, hole.y + 18, 56, 22);
    if (hole.up <= 0 || !hole.kind) return;
    const lift = hole.up * 46;
    ctx.fillStyle = hole.kind.fill;
    ctx.beginPath();
    ctx.arc(hole.x, hole.y + 8 - lift, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hole.x, hole.y + 8 - lift, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = hole.kind.hat;
    ctx.beginPath();
    ctx.ellipse(hole.x, hole.y - 14 - lift, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a1840";
    ctx.beginPath();
    ctx.arc(hole.x - 8, hole.y + 6 - lift, 3, 0, Math.PI * 2);
    ctx.arc(hole.x + 8, hole.y + 6 - lift, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3a250f";
    ctx.font = "700 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(hole.kind.name, hole.x, hole.y + 58);
  }

  function tickCoins(dt) {
    spawnCoins(performance.now());
    const catchY = cssH - 78;
    for (const it of state.items) it.y += it.vy * dt;
    state.items = state.items.filter((it) => {
      if (it.y > cssH + 20) return false;
      if (Math.abs(it.x - state.playerX) < COIN_CATCH_X && Math.abs(it.y - catchY) < COIN_CATCH_Y) {
        if (it.kind === "bomb") {
          state.score = Math.max(0, state.score - 2);
          state.combo = 0;
          addPop(it.x, it.y, "💥 -50", "#9d2430");
          state.onSfx("bomb");
        } else if (it.kind === "pouch") {
          state.score += 3;
          state.combo += 1;
          addPop(it.x, it.y, "+100", "#c42828");
          state.onSfx("pouch", { combo: state.combo });
        } else {
          state.score += 1;
          state.combo += 1;
          addPop(it.x, it.y, state.combo > 1 ? `+100 连击` : "+100", "#9a6a10");
          state.onSfx("coin", { combo: state.combo });
        }
        return false;
      }
      return true;
    });
  }

  function tickSpirits(now) {
    spawnSpirit(now);
    for (const hole of state.holes) {
      if (hole.up > 0 && now > hole.until) {
        hole.up = 0;
        hole.kind = null;
      }
    }
  }

  function hitSpirit(x, y) {
    for (const hole of state.holes) {
      if (hole.up <= 0 || !hole.kind) continue;
      const lift = hole.up * 46;
      const dx = x - hole.x;
      const dy = y - (hole.y + 8 - lift);
      if (dx * dx + dy * dy <= 30 * 30) {
        const bad = BAD.some((s) => s.id === hole.kind.id);
        state.score += bad ? 2 : -1;
        if (state.score < 0) state.score = 0;
        addPop(hole.x, hole.y - 20, bad ? "+100" : "-100", bad ? "#1f7a38" : "#9d2430");
        state.hits = state.hits || [];
        state.hits.push({ x: hole.x, y: hole.y - 10, life: 1 });
        state.onSfx(bad ? "spiritHit" : "spiritMiss");
        hole.up = 0;
        hole.kind = null;
        return;
      }
    }
  }

  function frame(now) {
    if (!state.running) return;
    const dt = Math.min(0.05, Math.max(0.008, (now - state.last) / 1000));
    state.last = now;
    paintBg();
    if (game === "spirits") {
      tickSpirits(now);
      for (const hole of state.holes) paintSpirit(hole);
      state.hits = (state.hits || []).filter((hit) => {
        hit.life -= dt * 2.2;
        if (hit.life <= 0) return false;
        ctx.strokeStyle = `rgba(240, 193, 74, ${hit.life})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(hit.x, hit.y, 18 + (1 - hit.life) * 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 248, 220, ${hit.life})`;
        ctx.font = "800 16px sans-serif";
        ctx.fillText("✦", hit.x + 16, hit.y - 10);
        return true;
      });
    } else {
      tickCoins(dt);
      paintCoins();
    }
    paintPops(dt);
    paintHud();
    const secs = Math.ceil(remaining() / 1000);
    if (secs <= 3 && secs !== state.lastTick && secs > 0) {
      state.lastTick = secs;
      state.onSfx("tick");
    }
    if (remaining() <= 0) {
      finish();
      return;
    }
    requestAnimationFrame(frame);
  }

  function finish() {
    if (!state.running) return;
    state.running = false;
    state.onSfx("fanfare");
    onDone?.(state.score);
  }

  function pointerX(ev) {
    const rect = canvas.getBoundingClientRect();
    const src = ev.touches ? ev.touches[0] : ev;
    return ((src.clientX - rect.left) / rect.width) * cssW;
  }
  function pointerY(ev) {
    const rect = canvas.getBoundingClientRect();
    const src = ev.touches ? ev.touches[0] : ev;
    return ((src.clientY - rect.top) / rect.height) * cssH;
  }

  function onDown(ev) {
    ev.preventDefault();
    state.pointer = true;
    if (game === "spirits") hitSpirit(pointerX(ev), pointerY(ev));
    else state.playerX = Math.max(34, Math.min(cssW - 34, pointerX(ev)));
  }
  function onMove(ev) {
    if (game === "spirits") return;
    ev.preventDefault();
    state.pointer = true;
    state.playerX = Math.max(34, Math.min(cssW - 34, pointerX(ev)));
  }
  function onUp() {
    state.pointer = false;
  }

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  requestAnimationFrame(frame);

  return {
    stop() {
      state.running = false;
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
    },
    score: () => state.score,
  };
}
