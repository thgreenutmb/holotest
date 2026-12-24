import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const WebSocket = require("ws");

const endpoint = "http://127.0.0.1:9222";
const pages = await fetch(`${endpoint}/json`).then(response => response.json());
const page = pages.find(candidate => candidate.type === "page");
if (!page) throw new Error("No Chromium page target found");

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

let id = 0;
const pending = new Map();
const failures = [];
socket.addEventListener("message", event => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  }
  if (message.method === "Runtime.exceptionThrown") failures.push(message.params.exceptionDetails.text);
  if (message.method === "Log.entryAdded" && message.params.entry.level === "error") failures.push(message.params.entry.text);
  if (message.method === "Network.loadingFailed" && !message.params.canceled) failures.push(message.params.errorText);
});

function send(method, params = {}) {
  const messageId = ++id;
  socket.send(JSON.stringify({ id: messageId, method, params }));
  return new Promise((resolve, reject) => pending.set(messageId, { resolve, reject }));
}

async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}

async function capture(path) {
  const result = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await writeFile(path, Buffer.from(result.data, "base64"));
}

const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
await send("Runtime.enable");
await send("Log.enable");
await send("Network.enable");

const start = await evaluate(`({
  title: document.title,
  launcherVisible: !document.querySelector('#launcher').hidden,
  testHidden: document.querySelector('#display').hidden,
  activeModules: document.querySelectorAll('a.module-card').length
})`);
if (!start.launcherVisible || !start.testHidden || start.activeModules !== 2) throw new Error("Launcher state is incorrect");

await evaluate("document.querySelector('.module-card-active').click()");
await wait(250);
const moduleStart = await evaluate(`({
  hash: location.hash,
  launcherHidden: document.querySelector('#launcher').hidden,
  testVisible: !document.querySelector('#display').hidden,
  progress: document.querySelector('#progress').textContent
})`);
if (moduleStart.hash !== "#/holotest" || !moduleStart.launcherHidden || !moduleStart.testVisible) throw new Error("Module route did not open");

await evaluate("document.querySelector('#next').click()");
await wait(250);
const afterClick = await evaluate("document.querySelector('#progress').textContent");
if (afterClick === moduleStart.progress) throw new Error("Next button did not advance");

await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight" });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight" });
await wait(250);
const afterKeyboard = await evaluate("document.querySelector('#progress').textContent");
if (afterKeyboard === afterClick) throw new Error("ArrowRight did not advance");

await evaluate("document.querySelector('#reset').click()");
await wait(250);
const afterReset = await evaluate("document.querySelector('#progress').textContent");
if (!afterReset.startsWith("01")) throw new Error("Reset did not return to item 01");

await evaluate("document.querySelector('.archive-link').click()");
await wait(250);
const returned = await evaluate(`({
  hash: location.hash,
  launcherVisible: !document.querySelector('#launcher').hidden,
  testHidden: document.querySelector('#display').hidden
})`);
if (!returned.launcherVisible || !returned.testHidden) throw new Error("Archive route did not return to launcher");

await evaluate("document.querySelector('a[href=\"#/cantina\"]').click()");
await wait(400);
const cantinaBriefing = await evaluate(`({
  hash: location.hash,
  moduleVisible: !document.querySelector('#cantina-module').hidden,
  briefingVisible: !document.querySelector('#cantina-briefing').hidden,
  portraitLoaded: document.querySelector('.subject-card img').complete && document.querySelector('.subject-card img').naturalWidth > 0
})`);
if (cantinaBriefing.hash !== "#/cantina" || !cantinaBriefing.moduleVisible || !cantinaBriefing.briefingVisible || !cantinaBriefing.portraitLoaded) throw new Error("Cantina briefing did not open");
await capture("/home/tgreen/WARS/artifacts/browser-review/cantina-briefing-desktop.png");

await evaluate("document.querySelector('#begin-search').click()");
await wait(300);
const searchReady = await evaluate(`({
  searchVisible: !document.querySelector('#cantina-search').hidden,
  sceneLoaded: document.querySelector('#cantina-scene img').complete && document.querySelector('#cantina-scene img').naturalWidth > 0
})`);
if (!searchReady.searchVisible || !searchReady.sceneLoaded) throw new Error("Cantina search scene did not open");

await evaluate(`(()=>{const e=document.querySelector('#cantina-scene img').getBoundingClientRect();document.querySelector('#cantina-scene').dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1,clientX:e.left+e.width*.2,clientY:e.top+e.height*.5}))})()`);
await wait(300);
const afterMiss = await evaluate(`({ attempts: document.querySelector('#attempt-count').textContent, feedback: document.querySelector('#cantina-feedback').textContent })`);
if (!afterMiss.attempts.endsWith("1") || !afterMiss.feedback.includes("Keep looking")) throw new Error("Cantina miss feedback failed");

await evaluate(`(()=>{const e=document.querySelector('#cantina-scene img').getBoundingClientRect();document.querySelector('#cantina-scene').dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1,clientX:e.left+e.width*.61,clientY:e.top+e.height*.43}))})()`);
await wait(300);
const afterFound = await evaluate(`({ found: document.querySelector('#cantina-scene').classList.contains('found'), feedback: document.querySelector('#cantina-feedback').textContent })`);
if (!afterFound.found || !afterFound.feedback.includes("confirmed")) throw new Error("Cantina target identification failed");
await capture("/home/tgreen/WARS/artifacts/browser-review/cantina-found-desktop.png");

await evaluate("document.querySelector('#view-subject').click();document.querySelector('#begin-search').click();document.querySelector('#reveal-subject').click()");
await wait(250);
const afterReveal = await evaluate(`({ found: document.querySelector('#cantina-scene').classList.contains('found'), feedback: document.querySelector('#cantina-feedback').textContent })`);
if (!afterReveal.found || !afterReveal.feedback.includes("revealed")) throw new Error("Cantina reveal failed");

await evaluate("document.querySelector('#cantina-module .archive-link').click()");
await wait(250);
const cantinaReturned = await evaluate("!document.querySelector('#launcher').hidden && document.querySelector('#cantina-module').hidden");
if (!cantinaReturned) throw new Error("Cantina archive route failed");
if (failures.length) throw new Error(`Browser failures: ${failures.join(" | ")}`);

console.log(JSON.stringify({ start, moduleStart, afterClick, afterKeyboard, afterReset, returned, cantinaBriefing, searchReady, afterMiss, afterFound, afterReveal, cantinaReturned, failures }, null, 2));
socket.close();
