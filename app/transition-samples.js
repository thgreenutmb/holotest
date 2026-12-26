"use strict";

const samples = {
  entrance: {
    title: "Character entrance",
    description: "A portrait becomes a full-screen reaction using lateral motion, overshoot, close framing, and score typography."
  },
  impact: {
    title: "Impact drop",
    description: "A square portrait is treated as a designed character medallion, with a vertical drop, impact rings, and a controlled push-in."
  },
  scan: {
    title: "Holographic materialization",
    description: "A scan line, progressive image reveal, temporary color treatment, and identity readout turn one still into a sci-fi arrival."
  },
  leader: {
    title: "Leader promotion",
    description: "The production moment stays inside the scoreboard: rank movement, portrait emphasis, and an animated credit award tell the story."
  },
  finale: {
    title: "Champion finale",
    description: "A slower cinematic reveal combines a still portrait, controlled camera push, insignia, final score, and restrained title treatment."
  }
};

const stage = document.querySelector("#stage");
const tabs = [...document.querySelectorAll(".sample-tab")];
const panels = [...document.querySelectorAll("[data-panel]")];
const replay = document.querySelector("#replay");
const title = document.querySelector("#sample-title");
const description = document.querySelector("#sample-description");
const leaderScore = document.querySelector("#leader-score");
const requestedSample = new URLSearchParams(location.search).get("sample");
let activeSample = samples[requestedSample] ? requestedSample : "leader";
let scoreFrame = 0;

function animateScore() {
  cancelAnimationFrame(scoreFrame);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion) {
    leaderScore.textContent = "900";
    return;
  }

  const start = performance.now() + 900;
  const duration = 1050;
  leaderScore.textContent = "800";

  function tick(now) {
    if (now < start) {
      scoreFrame = requestAnimationFrame(tick);
      return;
    }
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    leaderScore.textContent = String(Math.round(800 + (100 * eased)));
    if (progress < 1) scoreFrame = requestAnimationFrame(tick);
  }
  scoreFrame = requestAnimationFrame(tick);
}

function play(sampleName = activeSample) {
  const panel = panels.find(item => item.dataset.panel === sampleName);
  if (!panel) return;

  panel.classList.remove("is-playing");
  void panel.offsetWidth;
  panel.classList.add("is-playing");
  if (sampleName === "leader") animateScore();
}

function selectSample(sampleName, moveFocus = false) {
  if (!samples[sampleName]) return;
  activeSample = sampleName;

  for (const panel of panels) {
    const isActive = panel.dataset.panel === sampleName;
    panel.hidden = !isActive;
    panel.classList.toggle("is-playing", false);
  }

  for (const tab of tabs) {
    const isActive = tab.dataset.sample === sampleName;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-pressed", String(isActive));
    if (isActive && moveFocus) tab.focus();
  }

  title.textContent = samples[sampleName].title;
  description.textContent = samples[sampleName].description;
  play(sampleName);
}

for (const tab of tabs) {
  tab.addEventListener("click", () => selectSample(tab.dataset.sample));
}

replay.addEventListener("click", () => play());

document.addEventListener("keydown", event => {
  if (event.key.toLowerCase() === "r") {
    event.preventDefault();
    play();
    return;
  }
  const index = Number(event.key) - 1;
  if (index >= 0 && index < tabs.length) {
    event.preventDefault();
    selectSample(tabs[index].dataset.sample, true);
  }
});

stage.addEventListener("click", event => {
  if (event.target.closest("button")) return;
  play();
});

selectSample(activeSample);
