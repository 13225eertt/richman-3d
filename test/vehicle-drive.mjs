/** Drive moto and car across spaced tiles, a corner, and a bridge. */
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const port = 8798;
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

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function settle(page) {
  for (let i = 0; i < 12; i++) {
    const pending = await page.evaluate(() => window.__DFW.state?.pending?.type || null);
    if (!pending) break;
    await page.evaluate(() => {
      const type = window.__DFW.state?.pending?.type;
      const pick = type === "buy" || type === "buyLarge" || type === "upgrade"
        ? document.querySelector('[data-act="no"]')
        : document.querySelector('[data-act="ack"], [data-act="pay"], [data-act="done"], [data-act="fork"], [data-act="leave"], [data-act="auto"]');
      pick?.click();
    });
    await delay(120);
  }
}

async function drive(page, vehicle, from, steps) {
  await settle(page);
  await page.evaluate(({ vehicle, from }) => {
    const state = window.__DFW.state;
    const player = state.players[0];
    player.vehicle = vehicle;
    player.pos = from;
    player.from = (from + 63) % 64;
    player.dir = 1;
    state.current = 0;
    state.beganTurn = true;
    state.hasRolled = false;
    state.pending = null;
    state.needLanding = false;
    state.lastMove = null;
    window.__DFW.paint();
  }, { vehicle, from });
  await delay(200);
  const samples = [];
  await page.evaluate((steps) => {
    window.__DFW.state.forcedRoll = steps;
    document.getElementById("btn-roll").click();
  }, steps);
  const started = Date.now();
  let sawMove = false;
  while (Date.now() - started < 10000) {
    const pose = await page.evaluate(() => window.__DFW.scene()?.actorPose?.(0) || null);
    if (pose) samples.push(pose);
    if (pose?.vehicle === vehicle && pose.moving) sawMove = true;
    const pending = await page.evaluate(() => window.__DFW.state?.pending?.type || null);
    if (sawMove && pose && !pose.moving && (pending || Date.now() - started > 400)) break;
    await delay(40);
  }
  const end = await page.evaluate(() => ({
    pos: window.__DFW.state.players[0].pos,
    vehicle: window.__DFW.state.players[0].vehicle,
    pose: window.__DFW.scene()?.actorPose?.(0) || null,
  }));
  return { samples, end };
}

let browser;
try {
  await waitListen();
  browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
  await page.click("#btn-solo");
  await page.click("#btn-start");
  await page.waitForFunction(() => !!window.__DFW?.scene?.()?.actorPose);

  const car = await drive(page, "car", 1, 4);
  assert(car.samples.some((s) => s.vehicle === "car" && s.moving), "汽车没有进入行驶状态");
  assert(car.samples.every((s) => s.y >= 0.56), `汽车行驶高度过低: ${Math.min(...car.samples.map((s) => s.y))}`);
  assert(car.end.vehicle === "car", "汽车行驶后载具丢失");
  assert(car.end.pose && car.end.pose.y >= 0.56, "汽车停稳后没有停在路面上方");

  const moto = await drive(page, "moto", 3, 3);
  assert(moto.samples.some((s) => s.vehicle === "moto" && s.moving), "机车没有进入行驶状态");
  assert(moto.samples.every((s) => s.y >= 0.56), `机车行驶高度过低: ${Math.min(...moto.samples.map((s) => s.y))}`);

  await settle(page);
  await page.evaluate(() => {
    const state = window.__DFW.state;
    state.players[0].vehicle = "car";
    state.players[0].pos = 0;
    window.__DFW.paint();
    window.__DFW.scene().framePick([0, 64]);
  });
  const bridgeAnim = page.evaluate(() => window.__DFW.scene().animateMove({ path: [0, 64], playerId: 0, events: [] }, false));
  const bridgeSamples = [];
  const bridgeStart = Date.now();
  while (Date.now() - bridgeStart < 8000) {
    const pose = await page.evaluate(() => window.__DFW.scene()?.actorPose?.(0) || null);
    if (pose) bridgeSamples.push(pose);
    if (bridgeSamples.some((s) => s.moving) && pose && !pose.moving && Date.now() - bridgeStart > 300) break;
    await delay(40);
  }
  await bridgeAnim;
  const bridgePose = await page.evaluate(() => window.__DFW.scene()?.actorPose?.(0) || null);
  assert(bridgeSamples.some((s) => s.vehicle === "car" && s.moving), "过桥时汽车没有行驶");
  assert(bridgeSamples.every((s) => s.y >= 0.56), "过桥时汽车高度过低");
  assert(bridgePose && bridgePose.y >= 0.56, "过桥后汽车高度异常");
  assert(errors.length === 0, `驾驶过程出现控制台错误: ${errors.join(" | ")}`);
  console.log("机车和汽车在间隔路面、转角和桥梁上的行驶检查通过");
} finally {
  try { await browser?.close(); } catch { /* ignore */ }
  server.kill("SIGKILL");
}
