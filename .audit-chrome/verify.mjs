import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const pageUrl = process.argv[2];
const port = 9333;
const profile = await mkdtemp(path.join(tmpdir(), "dsh-chrome-"));
const chrome = spawn("/usr/bin/google-chrome", [
  "--headless=new",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  "--allow-file-access-from-files",
  "--window-size=1680,1000",
  pageUrl,
], { stdio: ["ignore", "pipe", "pipe"] });

let stderr = "";
chrome.stderr.on("data", (d) => { stderr += d.toString(); });

async function getJson(url) {
  const res = await fetch(url);
  return res.json();
}

let targets = [];
for (let i = 0; i < 100; i += 1) {
  try {
    targets = await getJson(`http://127.0.0.1:${port}/json/list`);
    if (targets.some((t) => t.type === "page")) break;
  } catch {}
  await sleep(100);
}
const page = targets.find((t) => t.type === "page");
if (!page) {
  console.error("No page target. stderr:", stderr);
  chrome.kill("SIGKILL");
  process.exit(1);
}

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
let seq = 0;
const pending = new Map();
const events = [];
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  } else {
    events.push(msg);
  }
};
function send(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function evaluate(expression, awaitPromise = false) {
  const res = await send("Runtime.evaluate", {
    expression,
    awaitPromise,
    returnByValue: true,
    userGesture: true,
  });
  if (res.exceptionDetails) {
    throw new Error(JSON.stringify(res.exceptionDetails));
  }
  return res.result.value;
}

await send("Page.enable");
await send("Runtime.enable");

// Wait until the page scripts have run App.init at DOMContentLoaded.
for (let i = 0; i < 100; i += 1) {
  const ready = await evaluate(`document.readyState === "complete" && !!window.datilandia && !!window.datilandia.api`);
  if (ready) break;
  await sleep(100);
}
await sleep(300);

// 1) Raw listener count on the button, straight from the DevTools DOM agent.
const doc = await send("DOM.getDocument", { depth: 0 });
const { nodeId } = await send("DOM.querySelector", {
  nodeId: doc.root.nodeId,
  selector: "#btn-script-export-json",
});
const { object } = await send("DOM.resolveNode", { nodeId });
const listeners = await send("DOMDebugger.getEventListeners", { objectId: object.objectId });
const clicks = listeners.listeners.filter((l) => l.type === "click");

// 2) Count the actual downloads caused by one click: stub the download layer,
//    give the script module a fake result and click the real button once.
const oneClick = await evaluate(`(async () => {
  const calls = [];
  const original = Utils.downloadChunks;
  const originalRun = Busy.run;
  Utils.downloadChunks = (fileName, chunks) => { calls.push(fileName); };
  Busy.run = (message, task) => task();
  try {
    UiScripts.lastResult = { columns: ["a"], rows: [[1]] };
    Ui.state.activeScript = null;
    document.getElementById("btn-script-export-json").click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    return { calls, count: calls.length, distinct: [...new Set(calls)] };
  } finally {
    Utils.downloadChunks = original;
    Busy.run = originalRun;
    UiScripts.lastResult = null;
  }
})()`, true);

console.log(JSON.stringify({ clickListeners: clicks.length, click: oneClick }, null, 2));

ws.close();
chrome.kill("SIGKILL");
