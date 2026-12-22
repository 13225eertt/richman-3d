/** Upload a real WAV through the Android-safe file input at phone size. */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const port = 8796;
const debugPort = 9336;
const wavPath = path.join(os.tmpdir(), "richman-bgm-upload.wav");
const wavAnyPath = path.join(os.tmpdir(), "richman-bgm-folder.wav");

function writeWav(filePath) {
  const sampleRate = 8000;
  const samples = 1600;
  const dataSize = samples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples; i++) {
    buf.writeInt16LE(Math.round(Math.sin(i / 6) * 9000), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

writeWav(wavPath);
writeWav(wavAnyPath);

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
  const events = [];
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.method) events.push(msg);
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
  return { send, close: () => ws.close(), events };
}

async function evaluate(client, expression) {
  const result = await client.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text || result.exceptionDetails.exception?.description || "evaluate failed");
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
    "--autoplay-policy=no-user-gesture-required",
    `--remote-debugging-port=${debugPort}`,
    "--window-size=390,844",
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
  await client.send("DOM.enable");
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await delay(800);
  await evaluate(client, `document.getElementById("btn-solo").click()`);
  await delay(200);
  await evaluate(client, `document.getElementById("btn-start").click()`);
  await delay(900);
  await evaluate(client, `document.getElementById("btn-audio").click()`);
  await delay(200);

  const picker = await evaluate(
    client,
    `(() => {
      const input = document.getElementById("bgm-file-input");
      const anyInput = document.getElementById("bgm-file-input-any");
      const label = document.querySelector('label[for="bgm-file-input"]');
      const anyLabel = document.querySelector('label[for="bgm-file-input-any"]');
      const style = input ? getComputedStyle(input) : null;
      const anyStyle = anyInput ? getComputedStyle(anyInput) : null;
      return {
        hasInput: !!input,
        hasAnyInput: !!anyInput,
        accept: input?.getAttribute("accept") || "",
        anyAccept: anyInput?.getAttribute("accept"),
        hiddenAttr: input?.hasAttribute("hidden") || false,
        anyHiddenAttr: anyInput?.hasAttribute("hidden") || false,
        display: style?.display || "",
        anyDisplay: anyStyle?.display || "",
        position: style?.position || "",
        labelText: label?.textContent?.trim() || "",
        anyLabelText: anyLabel?.textContent?.trim() || "",
        panelOpen: !document.getElementById("bgm-panel")?.hidden,
      };
    })()`,
  );
  if (!picker?.hasInput || picker.accept !== "audio/*" || picker.hiddenAttr || picker.display === "none") {
    throw new Error(`文件选择控件不符合安卓要求: ${JSON.stringify(picker)}`);
  }
  if (!picker.hasAnyInput || picker.anyAccept != null || picker.anyHiddenAttr || picker.anyDisplay === "none") {
    throw new Error(`文件夹选音频控件不符合安卓要求: ${JSON.stringify(picker)}`);
  }
  if (!picker.panelOpen || picker.labelText !== "上传本地音乐") {
    throw new Error(`背景音乐面板没有可用的上传按钮: ${JSON.stringify(picker)}`);
  }
  if (picker.anyLabelText !== "打不开/读不到？从文件夹选音频") {
    throw new Error(`背景音乐面板缺少从文件夹选音频入口: ${JSON.stringify(picker)}`);
  }

  const doc = await client.send("DOM.getDocument", { depth: 1 });
  const node = await client.send("DOM.querySelector", {
    nodeId: doc.root.nodeId,
    selector: "#bgm-file-input",
  });
  if (!node?.nodeId) throw new Error("找不到 #bgm-file-input");
  await client.send("DOM.setFileInputFiles", { nodeId: node.nodeId, files: [wavPath] });
  let after = null;
  for (let i = 0; i < 20; i++) {
    await delay(150);
    after = await evaluate(
      client,
      `(() => {
        const st = window.__DFW?.bgm ? window.__DFW.bgm() : {};
        const now = document.querySelector(".bgm-now")?.textContent || "";
        const status = document.getElementById("bgm-status")?.textContent || "";
        const custom = document.querySelector('[data-bgm="custom"]')?.textContent || "";
        const media = document.querySelector("audio");
        const input = document.getElementById("bgm-file-input");
        return {
          st,
          now,
          status,
          custom,
          inputValue: input ? input.value : "",
          panelOpen: !document.getElementById("bgm-panel")?.hidden,
          mediaPaused: media ? media.paused : null,
          mediaLoop: media ? media.loop : null,
        };
      })()`,
    );
    if (/已切换为本地音乐|点此播放/.test(after?.status || "") && /richman-bgm-upload\.wav/.test(`${after?.now} ${after?.custom} ${after?.status}`)) break;
  }
  const switched = after?.st?.trackId === "custom" && /richman-bgm-upload\.wav/.test(`${after?.now} ${after?.custom} ${after?.status}`);
  if (!switched) {
    throw new Error(`上传后没有切到自定义音乐: ${JSON.stringify(after)}`);
  }
  const playing = after.st?.playing || after.mediaPaused === false || after.st?.needsGesture || /点此播放/.test(after.status || "");
  if (!playing) {
    throw new Error(`自定义音乐没有进入播放或待点击播放状态: ${JSON.stringify(after)}`);
  }
  if (!after.inputValue) {
    throw new Error(`上传后立刻清空了 input.value，安卓会收回文件句柄: ${JSON.stringify(after)}`);
  }

  const anyNode = await client.send("DOM.querySelector", {
    nodeId: doc.root.nodeId,
    selector: "#bgm-file-input-any",
  });
  if (!anyNode?.nodeId) throw new Error("找不到 #bgm-file-input-any");
  await client.send("DOM.setFileInputFiles", { nodeId: anyNode.nodeId, files: [wavAnyPath] });
  let afterAny = null;
  for (let i = 0; i < 20; i++) {
    await delay(150);
    afterAny = await evaluate(
      client,
      `(() => {
        const st = window.__DFW?.bgm ? window.__DFW.bgm() : {};
        const now = document.querySelector(".bgm-now")?.textContent || "";
        const status = document.getElementById("bgm-status")?.textContent || "";
        const custom = document.querySelector('[data-bgm="custom"]')?.textContent || "";
        const input = document.getElementById("bgm-file-input-any");
        return {
          st,
          now,
          status,
          custom,
          inputValue: input ? input.value : "",
        };
      })()`,
    );
    if (/richman-bgm-folder\.wav/.test(`${afterAny?.now} ${afterAny?.custom} ${afterAny?.status} ${afterAny?.st?.name || ""}`)) break;
  }
  if (!/richman-bgm-folder\.wav/.test(`${afterAny?.now} ${afterAny?.custom} ${afterAny?.status} ${afterAny?.st?.name || ""}`)) {
    throw new Error(`从文件夹选音频后没有切到自定义音乐: ${JSON.stringify(afterAny)}`);
  }
  if (!afterAny.inputValue) {
    throw new Error(`文件夹选音频后立刻清空了 input.value: ${JSON.stringify(afterAny)}`);
  }

  const errors = client.events
    .filter((ev) => ev.method === "Runtime.exceptionThrown" || ev.method === "Runtime.consoleAPICalled")
    .map((ev) => {
      if (ev.method === "Runtime.exceptionThrown") {
        return ev.params?.exceptionDetails?.text || ev.params?.exceptionDetails?.exception?.description || "exception";
      }
      if (ev.params?.type === "error") {
        return (ev.params.args || []).map((a) => a.value || a.description || "").join(" ");
      }
      return "";
    })
    .filter(Boolean);
  if (errors.length) throw new Error(`页面出现控制台错误: ${errors.join(" | ")}`);

  console.log("手机尺寸本地音乐上传检查通过");
} finally {
  try { client?.close(); } catch { /* ignore */ }
  chrome.kill("SIGKILL");
  server.kill("SIGKILL");
  try { fs.unlinkSync(wavPath); } catch { /* ignore */ }
  try { fs.unlinkSync(wavAnyPath); } catch { /* ignore */ }
}
