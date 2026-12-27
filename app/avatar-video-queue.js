"use strict";

const STORAGE_KEY = "holotest-avatar-video-queue-v1";
const FIVE_HOURS = 5 * 60 * 60 * 1000;
const state = loadState();
let jobs = [];
let selectedName = state.selectedName || "";
let promptMode = state.promptMode || "stinger";
let countdownTimer = 0;

const elements = {
  layout: document.querySelector("#queue-layout"),
  error: document.querySelector("#error-state"),
  errorCopy: document.querySelector("#error-copy"),
  list: document.querySelector("#job-list"),
  previewWrap: document.querySelector("#preview-wrap"),
  detail: document.querySelector(".job-detail"),
  video: document.querySelector("#job-video"),
  image: document.querySelector("#job-image"),
  state: document.querySelector("#job-state"),
  id: document.querySelector("#job-id"),
  title: document.querySelector("#job-title"),
  label: document.querySelector("#job-label"),
  prompt: document.querySelector("#prompt-text"),
  download: document.querySelector("#download-image"),
  importCommand: document.querySelector("#import-command"),
  verified: document.querySelector("#verified-details"),
  primaryActions: document.querySelector(".primary-actions"),
  promptDetails: document.querySelector(".prompt-details"),
  workflowSteps: [...document.querySelectorAll(".workflow-step")],
  message: document.querySelector("#message"),
  progressLabel: document.querySelector("#progress-label"),
  progressFill: document.querySelector("#progress-fill"),
  progressCount: document.querySelector("#progress-count"),
  countdown: document.querySelector("#countdown"),
  resetTime: document.querySelector("#reset-time"),
  resetClock: document.querySelector(".reset-clock"),
  resetInput: document.querySelector("#reset-input"),
  notify: document.querySelector("#notify")
};

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      schemaVersion: 1,
      selectedName: typeof parsed.selectedName === "string" ? parsed.selectedName : "",
      promptMode: parsed.promptMode === "action" ? "action" : "stinger",
      requested: parsed.requested && typeof parsed.requested === "object" ? parsed.requested : {},
      nextResetAt: Number(parsed.nextResetAt) || 0,
      notifiedResetAt: Number(parsed.notifiedResetAt) || 0
    };
  } catch {
    return {schemaVersion: 1, selectedName: "", promptMode: "stinger", requested: {}, nextResetAt: 0, notifiedResetAt: 0};
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function setMessage(text, isError = false) {
  elements.message.textContent = text;
  elements.message.classList.toggle("is-error", isError);
}

function effectiveStatus(job) {
  if (job.status === "imported" || job.status === "fallback") return job.status;
  if (state.requested[job.name]) return "requested";
  return job.status === "unverified" ? "unverified" : "pending";
}

function statusLabel(status) {
  return {imported: "Imported", fallback: "Still fallback", requested: "Requested", unverified: "Needs import", pending: "Pending"}[status] || status;
}

function isReady(job) {
  return job.status === "imported" || job.status === "fallback";
}

async function loadJobs({announce = false} = {}) {
  try {
    const response = await fetch("./api/avatar-video-jobs", {cache: "no-store"});
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.jobs) || data.jobs.length !== 10) throw new Error("Expected ten avatar jobs");
    jobs = data.jobs;
    await Promise.all(jobs.map(async job => {
      if (job.actionPrompt) return;
      const promptResponse = await fetch(`./prompts/avatar-actions/${job.name}.txt`, {cache: "no-store"});
      if (!promptResponse.ok) throw new Error(`Missing action prompt for ${job.name}`);
      job.actionPrompt = await promptResponse.text();
    }));
    if (!jobs.some(job => job.name === selectedName)) {
      selectedName = jobs.find(job => !isReady(job))?.name || jobs[0].name;
    }
    state.selectedName = selectedName;
    saveState();
    elements.error.hidden = true;
    elements.layout.hidden = false;
    render();
    if (announce) setMessage("Imported files and queue status refreshed.");
  } catch (error) {
    elements.layout.hidden = true;
    elements.error.hidden = false;
    elements.errorCopy.textContent = `${error.message}. Start the full Holotest server; the basic static server cannot read prompt files.`;
    setMessage("Queue server unavailable.", true);
  }
}

function render() {
  renderList();
  renderDetail();
  renderProgress();
  renderTimer();
}

function renderList() {
  elements.list.replaceChildren();
  for (const job of jobs) {
    const status = effectiveStatus(job);
    const button = document.createElement("button");
    button.type = "button";
    button.className = `job-button${job.name === selectedName ? " is-selected" : ""}`;
    button.dataset.name = job.name;
    button.innerHTML = `<img src="${job.imageUrl}" alt=""><span><strong>${job.player} · ${job.name.slice(-2)}</strong><small>${job.label}</small></span><span class="status-pill is-${status}">${statusLabel(status)}</span>`;
    button.addEventListener("click", () => {
      selectedName = job.name;
      state.selectedName = selectedName;
      saveState();
      render();
    });
    elements.list.append(button);
  }
}

function selectedJob() {
  return jobs.find(job => job.name === selectedName) || jobs[0];
}

function selectedPrompt(job) {
  return promptMode === "action" ? job.actionPrompt : job.prompt;
}

function renderDetail() {
  const job = selectedJob();
  if (!job) return;
  const status = effectiveStatus(job);
  const hasVideo = status === "imported" && Boolean(job.videoUrl);
  elements.previewWrap.classList.toggle("has-video", hasVideo);
  elements.detail.classList.toggle("has-video", hasVideo);
  elements.image.hidden = hasVideo;
  elements.video.hidden = !hasVideo;
  elements.image.src = job.imageUrl;
  elements.image.alt = `${job.player}'s ${job.label} avatar`;
  elements.video.poster = job.imageUrl;
  elements.video.setAttribute("aria-label", `${job.player}'s ${job.label} winner stinger preview`);
  if (hasVideo) {
    const fingerprint = job.details?.sha256?.slice(0, 12) || job.details?.editedAt || "current";
    const source = `${job.videoUrl}?v=${encodeURIComponent(fingerprint)}`;
    if (elements.video.dataset.source !== source) {
      elements.video.dataset.source = source;
      elements.video.src = source;
      elements.video.load();
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        elements.video.play().catch(() => {});
      }
    }
  } else {
    elements.video.pause();
    elements.video.removeAttribute("src");
    elements.video.removeAttribute("data-source");
    elements.video.load();
  }
  elements.state.textContent = statusLabel(status);
  elements.state.className = `job-state is-${status}`;
  elements.id.textContent = job.name;
  elements.title.textContent = job.player;
  elements.label.textContent = job.label;
  elements.prompt.textContent = selectedPrompt(job);
  document.querySelector("#mode-stinger").classList.toggle("is-active", promptMode === "stinger");
  document.querySelector("#mode-action").classList.toggle("is-active", promptMode === "action");
  document.querySelector("#mode-stinger").setAttribute("aria-pressed", String(promptMode === "stinger"));
  document.querySelector("#mode-action").setAttribute("aria-pressed", String(promptMode === "action"));
  elements.download.href = job.imageUrl;
  elements.download.download = `${job.name}.png`;
  elements.download.textContent = job.referenceKind === "full-body" ? "Download full-body PNG" : "Download portrait";
  elements.importCommand.textContent = `python3 tools/avatar_videos.py import ~/Downloads/downloaded-video.mp4 ${job.name}`;
  const usesFallback = status === "fallback";
  elements.primaryActions.hidden = usesFallback;
  elements.promptDetails.hidden = usesFallback;
  for (const step of elements.workflowSteps) step.hidden = usesFallback;
  elements.verified.hidden = status !== "imported" && !usesFallback;
  if (status === "imported" && job.details) {
    elements.verified.textContent = `Verified ${job.details.savedDuration}s · ${job.details.savedResolution} · ${job.details.savedFrames} frames · ${formatBytes(job.details.savedBytes)}`;
  } else if (usesFallback) {
    elements.verified.textContent = "Ready · Leader Promotion uses the approved still portrait with rank movement, portrait emphasis, and animated credit award.";
  }
  const submitted = state.requested[job.name];
  document.querySelector("#mark-submitted").textContent = submitted ? "Submitted — restart 5h timer" : "Mark submitted + start 5h timer";
}

elements.video.addEventListener("error", () => {
  if (elements.video.hidden) return;
  elements.video.hidden = true;
  elements.image.hidden = false;
  elements.previewWrap.classList.remove("has-video");
  elements.detail.classList.remove("has-video");
  setMessage("The stinger preview could not play, so the reference image is shown instead.", true);
});

function renderProgress() {
  const imported = jobs.filter(job => job.status === "imported").length;
  const fallbacks = jobs.filter(job => job.status === "fallback").length;
  const ready = imported + fallbacks;
  const requested = jobs.filter(job => state.requested[job.name] && !isReady(job)).length;
  elements.progressLabel.textContent = `${imported} videos · ${fallbacks} still fallbacks${requested ? ` · ${requested} awaiting download` : ""}`;
  elements.progressCount.textContent = `${ready} / ${jobs.length}`;
  elements.progressFill.style.width = `${(ready / jobs.length) * 100}%`;
}

function formatBytes(value) {
  const bytes = Number(value) || 0;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function copyText(text, successMessage) {
  try {
    await navigator.clipboard.writeText(text);
    setMessage(successMessage);
  } catch {
    setMessage("Clipboard access was blocked. Select and copy the text manually.", true);
  }
}

function setReset(timestamp) {
  state.nextResetAt = timestamp;
  state.notifiedResetAt = 0;
  saveState();
  renderTimer();
}

function renderTimer() {
  clearTimeout(countdownTimer);
  if (!state.nextResetAt) {
    elements.countdown.textContent = "Not scheduled";
    elements.resetTime.textContent = "Set the time Gemini displays, or start a five-hour timer after submitting.";
    elements.resetClock.classList.remove("is-ready");
    return;
  }
  const remaining = state.nextResetAt - Date.now();
  const resetDate = new Date(state.nextResetAt);
  elements.resetTime.textContent = `Scheduled for ${resetDate.toLocaleString()}`;
  if (remaining <= 0) {
    elements.countdown.textContent = "Quota window should be ready";
    elements.resetClock.classList.add("is-ready");
    notifyReady();
    return;
  }
  elements.resetClock.classList.remove("is-ready");
  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  elements.countdown.textContent = `${String(hours).padStart(2,"0")}:${String(minutes).padStart(2,"0")}:${String(seconds).padStart(2,"0")}`;
  countdownTimer = window.setTimeout(renderTimer, 1000);
}

function notifyReady() {
  if (state.notifiedResetAt === state.nextResetAt) return;
  state.notifiedResetAt = state.nextResetAt;
  saveState();
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification("Gemini quota window", {body: "The next avatar video job is ready in the Holotest queue."});
  }
}

document.querySelector("#copy-prompt").addEventListener("click", () => {
  const job = selectedJob();
  if (job) copyText(selectedPrompt(job), `${job.name} ${promptMode} prompt copied.`);
});

document.querySelector("#prepare-gemini").addEventListener("click", () => {
  const job = selectedJob();
  if (!job) return;
  window.open("https://gemini.google.com/app", "_blank", "noopener,noreferrer");
  copyText(selectedPrompt(job), `${job.name} ${promptMode} prompt copied. Download and upload the reference PNG in Gemini.`);
});

for (const [id, mode] of [["#mode-stinger", "stinger"], ["#mode-action", "action"]]) {
  document.querySelector(id).addEventListener("click", () => {
    promptMode = mode;
    state.promptMode = mode;
    saveState();
    renderDetail();
  });
}

document.querySelector("#copy-command").addEventListener("click", () => {
  copyText(elements.importCommand.textContent, "Import command copied.");
});

document.querySelector("#mark-submitted").addEventListener("click", () => {
  const job = selectedJob();
  if (!job) return;
  state.requested[job.name] = new Date().toISOString();
  setReset(Date.now() + FIVE_HOURS);
  render();
  setMessage(`${job.name} marked submitted. Five-hour countdown started.`);
});

document.querySelector("#set-reset").addEventListener("click", () => {
  const timestamp = new Date(elements.resetInput.value).getTime();
  if (!Number.isFinite(timestamp)) {
    setMessage("Choose the exact reset date and time shown by Gemini.", true);
    return;
  }
  setReset(timestamp);
  setMessage("Reset time saved in this browser.");
});

elements.notify.addEventListener("click", async () => {
  if (!("Notification" in window)) {
    setMessage("This browser does not support desktop notifications.", true);
    return;
  }
  const permission = await Notification.requestPermission();
  setMessage(permission === "granted" ? "Desktop notifications enabled." : "Notification permission was not granted.", permission !== "granted");
});

document.querySelector("#refresh").addEventListener("click", () => loadJobs({announce: true}));

loadJobs();
renderTimer();
