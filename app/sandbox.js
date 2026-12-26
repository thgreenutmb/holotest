"use strict";

const VERSION = "0.13.10";
const VIRTUAL_WIDTH = 1024;
const VIRTUAL_HEIGHT = 768;
const API_ROOT = "./sandbox-api/";
const statusEl = document.querySelector("#sandbox-status");
const stateEl = document.querySelector("#main-state");
const mainFrame = document.querySelector("#main-frame");
const resetButton = document.querySelector("#sandbox-reset");
const routeButtons = Array.from(document.querySelectorAll("[data-route]"));

function setStatus(message, error = false) {
  statusEl.lastChild.textContent = " " + message;
  statusEl.classList.toggle("is-error", error);
}

async function post(path, body) {
  const response = await fetch(API_ROOT + path, {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(body || {})
  });
  if (!response.ok) throw new Error("Sandbox request failed: " + response.status);
  return response.json();
}

function clearSandboxStorage() {
  const keys = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (key && key.includes("-sandbox-")) keys.push(key);
  }
  keys.forEach(key => localStorage.removeItem(key));
}

function loadSandboxFrames(mainRoute = "/") {
  document.querySelectorAll("iframe[data-src]").forEach(frame => {
    frame.src = frame === mainFrame ? frame.dataset.src + "#" + mainRoute : frame.dataset.src;
  });
}

function selectRoute(route) {
  routeButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.route === route)));
}

async function fetchState() {
  const response = await fetch(API_ROOT + "state", {cache: "no-store"});
  if (!response.ok) throw new Error("State unavailable");
  return response.json();
}

async function initializeSandbox() {
  setStatus("Restoring test session");
  try {
    const state = await fetchState();
    const route = state.onboardingComplete ? "launcher" : "onboarding";
    loadSandboxFrames(route === "launcher" ? "/" : "/onboarding");
    selectRoute(route);
    await refreshStatus(state);
  } catch (error) {
    setStatus("Server unavailable", true);
  }
}

async function resetSandbox() {
  setStatus("Resetting test session");
  resetButton.disabled = true;
  try {
    await post("contestants/clear", {});
    await post("onboarding", {complete: false});
    await post("state", {mode: "idle", phase: "idle", reset: true});
    clearSandboxStorage();
    loadSandboxFrames("/onboarding");
    selectRoute("onboarding");
    await refreshStatus();
  } catch (error) {
    setStatus("Server unavailable", true);
  } finally {
    resetButton.disabled = false;
  }
}

function titleCase(value) {
  const text = String(value || "idle").replace(/-/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

async function refreshStatus(currentState) {
  try {
    const state = currentState || await fetchState();
    const count = Array.isArray(state.contestants) ? state.contestants.length : 0;
    setStatus(count + "/3 pads linked");
    stateEl.textContent = state.onboardingComplete
      ? titleCase(state.mode) + " · " + titleCase(state.phase)
      : "Onboarding · " + count + " enrolled";
  } catch (error) {
    setStatus("Server unavailable", true);
  }
}

function resizeVirtualScreens() {
  document.querySelectorAll(".screen-stage").forEach(stage => {
    const screen = stage.querySelector(".virtual-screen");
    const scale = Math.min(stage.clientWidth / VIRTUAL_WIDTH, stage.clientHeight / VIRTUAL_HEIGHT);
    const left = Math.max(0, (stage.clientWidth - VIRTUAL_WIDTH * scale) / 2);
    const top = Math.max(0, (stage.clientHeight - VIRTUAL_HEIGHT * scale) / 2);
    screen.style.transform = `translate(${left}px,${top}px) scale(${scale})`;
  });
}

routeButtons.forEach(button => {
  button.addEventListener("click", () => {
    const route = button.dataset.route;
    const hash = route === "launcher" ? "#/" : "#/" + route;
    mainFrame.contentWindow.location.hash = hash;
    routeButtons.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
  });
});

resetButton.addEventListener("click", resetSandbox);
new ResizeObserver(resizeVirtualScreens).observe(document.querySelector(".lab-grid"));
window.addEventListener("resize", resizeVirtualScreens);
window.addEventListener("load", resizeVirtualScreens);

initializeSandbox();
setInterval(refreshStatus, 2000);
document.documentElement.dataset.version = VERSION;
