/** Jail/hospital cut-in must appear once and fully disappear. */
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const port = 8793;
const debugPort = 9333;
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

async function waitJson(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return res.json();
    } catch {
      /* retry */
    }
    await delay(150);
  }
  throw new Error(`timeout ${url}`);
}

function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || "cdp error"));
      else resolve(msg.result);
    }
  });
  async function send(method, params = {}) {
    await ready;
    const next = ++id;
    ws.send(JSON.stringify({ id: next, method, params }));
    return new Promise((resolve, reject) => pending.set(next, { resolve, reject }));
  }
  return { send, close: () => ws.close() };
}

async function evaluate(client, expression) {
  const result = await client.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text || "evaluate failed");
  }
  return result.result?.value;
}

const chrome = spawn(
  "google-chrome",
  [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    `--remote-debugging-port=${debugPort}`,
    `--window-size=390,844`,
    "about:blank",
  ],
  { stdio: ["ignore", "pipe", "pipe"] },
);

let client;
try {
  await waitListen();
  await waitJson(`http://127.0.0.1:${debugPort}/json/version`);
  const page = await fetch(`http://127.0.0.1:${debugPort}/json/new?http://127.0.0.1:${port}/`, { method: "PUT" }).then((r) => r.json());
  client = cdp(page.webSocketDebuggerUrl);
  await client.send("Runtime.enable");
  await client.send("Page.enable");
  await delay(800);
  await evaluate(client, `document.getElementById("btn-solo").click()`);
  await delay(200);
  await evaluate(client, `document.getElementById("btn-start").click()`);
  await delay(900);
  const shown = await evaluate(
    client,
    `(() => {
      window.__DFW.showCutin("jail");
      const el = document.getElementById("cutin");
      return {
        visible: window.__DFW.cutinVisible(),
        text: el.textContent,
        hidden: el.hidden,
        display: getComputedStyle(el).display,
      };
    })()`,
  );
  if (!shown?.visible || !/大牢/.test(shown.text || "")) {
    throw new Error(`大牢切入没有出现: ${JSON.stringify(shown)}`);
  }
  let gone = null;
  const hideDeadline = Date.now() + 8000;
  while (Date.now() < hideDeadline) {
    gone = await evaluate(
      client,
      `(() => {
        const el = document.getElementById("cutin");
        return {
          visible: window.__DFW.cutinVisible(),
          hidden: el.hidden,
          display: getComputedStyle(el).display,
          text: el.textContent.trim(),
          on: el.classList.contains("on"),
        };
      })()`,
    );
    if (!gone.visible && gone.hidden && gone.display === "none" && !gone.text && !gone.on) break;
    await delay(150);
  }
  if (!gone || gone.visible || !gone.hidden || gone.display !== "none" || gone.text || gone.on) {
    throw new Error(`大牢切入没有完全消失: ${JSON.stringify(gone)}`);
  }

  const hospShown = await evaluate(
    client,
    `(() => {
      window.__DFW.showCutin("hospital");
      return { visible: window.__DFW.cutinVisible(), text: document.getElementById("cutin").textContent };
    })()`,
  );
  if (!hospShown?.visible || !/医馆/.test(hospShown.text || "")) {
    throw new Error(`医馆切入没有出现: ${JSON.stringify(hospShown)}`);
  }
  await evaluate(client, `document.getElementById("cutin").click()`);
  const tapped = await evaluate(client, `window.__DFW.cutinVisible()`);
  if (tapped) throw new Error("点击后医馆切入仍在屏幕上");

  console.log("监狱/医馆切入显示与消失检查通过");
} finally {
  try { client?.close(); } catch { /* ignore */ }
  chrome.kill("SIGKILL");
  server.kill("SIGKILL");
}
