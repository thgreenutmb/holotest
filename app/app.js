"use strict";
const APP_VERSION = "0.6.0";
const catalog = window.HOLO_CATALOG;
const itemIds = catalog.ids;
const videoSet = new Set(catalog.videos);

const launcher = document.querySelector("#launcher");
const launcherContestantCount = document.querySelector("#launcher-contestant-count");

const onboarding = document.querySelector("#onboarding");
const onboardingForm = document.querySelector("#onboarding-form");
const onboardingNameInput = document.querySelector("#onboarding-name");
const onboardingCount = document.querySelector("#onboarding-count");
const onboardingRoster = document.querySelector("#onboarding-roster");
const onboardingEmpty = document.querySelector("#onboarding-empty");
const onboardingContinue = document.querySelector("#onboarding-continue");
const onboardingSkip = document.querySelector("#onboarding-skip");
const onboardingSyncStatus = document.querySelector("#onboarding-sync-status");

const scoreboard = document.querySelector("#scoreboard");
const scoreboardList = document.querySelector("#scoreboard-list");
const scoreboardEmpty = document.querySelector("#scoreboard-empty");
const scoreboardSyncNote = document.querySelector("#scoreboard-sync-note");
const scoreboardResetCredits = document.querySelector("#scoreboard-reset-credits");
const scoreboardClearRoster = document.querySelector("#scoreboard-clear-roster");

const display = document.querySelector("#display");
const selectionPrompt = document.querySelector("#selection-prompt");
const responseCounter = document.querySelector("#response-counter");
const holoMedia = document.querySelector("#holo-media");
const holoStill = document.querySelector("#holo-still");
const holoVideo = document.querySelector("#holo-video");
const progress = document.querySelector("#progress");
const segments = document.querySelector("#segments");
const flash = document.querySelector("#flash");
const nextButton = document.querySelector("#next");
const resetButton = document.querySelector("#reset");

const contestantPad = document.querySelector("#contestant-pad");
const contestantJoinForm = document.querySelector("#contestant-join");
const contestantNameInput = document.querySelector("#contestant-name-input");
const contestantJoinError = document.querySelector("#contestant-join-error");
const contestantBadge = document.querySelector("#contestant-badge");
const contestantBadgeName = document.querySelector("#contestant-badge-name");
const contestantBadgeCredits = document.querySelector("#contestant-badge-credits");
const contestantSwitchBtn = document.querySelector("#contestant-switch");
const contestantChoices = document.querySelector("#contestant-choices");
const contestantWait = document.querySelector("#contestant-wait");
const contestantLinkStatus = document.querySelector("#contestant-link-status");
const choiceButtons = Array.from(document.querySelectorAll(".choice-btn"));

const cantinaModule = document.querySelector("#cantina-module");
const cantinaBriefing = document.querySelector("#cantina-briefing");
const cantinaSearch = document.querySelector("#cantina-search");
const cantinaScene = document.querySelector("#cantina-scene");
const cantinaFeedback = document.querySelector("#cantina-feedback");
const attemptCount = document.querySelector("#attempt-count");

const storeKey = "jediholotest-sequence-v1";
const clientKey = "jediholotest-client-id-v1";
const submittedRoundKey = "jediholotest-submitted-round-v1";
const localRosterKey = "jediholotest-roster-v1";
const onboardingKey = "jediholotest-onboarding-v1";
const contestantNameKey = "jediholotest-contestant-name-v1";

let order = [];
let index = 0;
let phase = "prompt";
let lastStepAt = -1000;
let testActive = false;
let contestantActive = false;
let cantinaActive = false;
let onboardingActive = false;
let scoreboardActive = false;
let cantinaAttempts = 0;
let cantinaFound = false;
let currentRoute = "";
let mediaToken = 0;

let syncAvailable = false;
let eventSource = null;
let pollTimer = null;
let serverState = {
  phase: "idle",
  roundId: 0,
  responseCount: 0,
  hasResponded: false,
  onboardingComplete: false,
  contestants: [],
  contestant: null
};
let localContestants = loadLocalContestants();
let onboardingComplete = loadOnboardingComplete();
let savedContestantName = loadSavedContestantName();
let editingContestantName = !savedContestantName;
let rejoiningPad = false;
let submittedRoundId = loadSubmittedRound();
const clientId = loadOrCreateClientId();

document.querySelector("#app-version").textContent = "Holotest suite v" + APP_VERSION;

function loadOrCreateClientId() {
  try {
    let id = localStorage.getItem(clientKey);
    if (!id) {
      id = "pad-" + Math.random().toString(36).slice(2, 10) + "-" + Date.now().toString(36);
      localStorage.setItem(clientKey, id);
    }
    return id;
  } catch {
    return "pad-" + Math.random().toString(36).slice(2, 10);
  }
}

function loadSubmittedRound() {
  try {
    const val = Number(localStorage.getItem(submittedRoundKey));
    return Number.isInteger(val) ? val : -1;
  } catch {
    return -1;
  }
}

function saveSubmittedRound(roundId) {
  submittedRoundId = roundId;
  try {
    localStorage.setItem(submittedRoundKey, String(roundId));
  } catch {}
}

function loadLocalContestants() {
  try {
    const raw = JSON.parse(localStorage.getItem(localRosterKey));
    if (Array.isArray(raw)) {
      return raw
        .filter(c => c && typeof c.name === "string" && c.name.trim())
        .map((c, idx) => ({
          id: typeof c.id === "string" ? c.id : "local-" + idx,
          name: c.name.trim(),
          credits: Number.isFinite(Number(c.credits)) ? Math.max(0, Math.trunc(Number(c.credits))) : 0,
          correct: Number.isFinite(Number(c.correct)) ? Math.max(0, Math.trunc(Number(c.correct))) : 0,
          joinedAt: Number(c.joinedAt) || idx,
          source: c.source === "pad" ? "pad" : "host"
        }));
    }
  } catch {}
  return [];
}

function saveLocalContestants(list) {
  localContestants = sortContestants(list);
  try {
    localStorage.setItem(localRosterKey, JSON.stringify(localContestants));
  } catch {}
}

function loadOnboardingComplete() {
  try {
    return localStorage.getItem(onboardingKey) === "1";
  } catch {
    return false;
  }
}

function saveOnboardingComplete(done) {
  onboardingComplete = Boolean(done);
  try {
    localStorage.setItem(onboardingKey, onboardingComplete ? "1" : "0");
  } catch {}
}

function loadSavedContestantName() {
  try {
    return (localStorage.getItem(contestantNameKey) || "").trim();
  } catch {
    return "";
  }
}

function saveContestantName(name) {
  savedContestantName = (name || "").trim();
  try {
    if (savedContestantName) {
      localStorage.setItem(contestantNameKey, savedContestantName);
    } else {
      localStorage.removeItem(contestantNameKey);
    }
  } catch {}
}

function sortContestants(list) {
  return [...list].sort((a, b) => {
    if (b.credits !== a.credits) return b.credits - a.credits;
    if ((a.joinedAt || 0) !== (b.joinedAt || 0)) return (a.joinedAt || 0) - (b.joinedAt || 0);
    return a.name.localeCompare(b.name);
  });
}

function activeContestants() {
  return syncAvailable ? sortContestants(serverState.contestants || []) : sortContestants(localContestants);
}

function isOnboardingDone() {
  if (syncAvailable) {
    return Boolean(serverState.onboardingComplete || onboardingComplete);
  }
  return Boolean(onboardingComplete);
}

function shuffle(avoid = -1) {
  const a = itemIds.map((_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (a[0] === avoid) {
    [a[0], a[1]] = [a[1], a[0]];
  }
  return a;
}

function save() {
  try {
    localStorage.setItem(storeKey, JSON.stringify({ order, index, phase }));
  } catch {}
}

function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(storeKey));
    if (
      s &&
      Array.isArray(s.order) &&
      s.order.length === itemIds.length &&
      new Set(s.order).size === itemIds.length &&
      s.order.every(x => Number.isInteger(x) && x >= 0 && x < itemIds.length) &&
      Number.isInteger(s.index) &&
      s.index >= 0 &&
      s.index < itemIds.length
    ) {
      order = s.order;
      index = s.index;
      phase = s.phase === "reveal" ? "reveal" : "prompt";
      return;
    }
  } catch {}
  order = shuffle();
  index = 0;
  phase = "prompt";
  save();
}

function renderLauncherMeta() {
  const list = activeContestants();
  const n = list.length;
  launcherContestantCount.textContent = n === 1 ? "1 contestant" : n + " contestants";
}

function renderOnboarding() {
  const list = activeContestants();
  const n = list.length;
  onboardingCount.textContent = n === 1 ? "1 joined" : n + " joined";
  onboardingEmpty.hidden = n > 0;
  onboardingContinue.disabled = n === 0;
  onboardingSyncStatus.textContent = syncAvailable
    ? "Live Wi-Fi sync active · waiting for Contestant Pads"
    : "Standalone mode · local roster active";

  onboardingRoster.replaceChildren(
    ...list.map(c => {
      const li = document.createElement("li");
      li.className = "roster-row";

      const info = document.createElement("div");
      info.className = "roster-row-info";

      const nameEl = document.createElement("span");
      nameEl.className = "roster-name";
      nameEl.textContent = c.name;

      const tag = document.createElement("span");
      tag.className = "roster-tag";
      tag.textContent = c.source === "pad" ? "Pad" : "Host";

      info.append(nameEl, tag);

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "roster-remove";
      removeBtn.textContent = "×";
      removeBtn.setAttribute("aria-label", "Remove " + c.name);
      removeBtn.addEventListener("click", () => removeContestant(c.id));

      li.append(info, removeBtn);
      return li;
    })
  );
}

function renderScoreboard() {
  const list = activeContestants();
  const hasContestants = list.length > 0;
  scoreboardEmpty.hidden = hasContestants;
  scoreboardList.hidden = !hasContestants;
  scoreboardResetCredits.disabled = !hasContestants;
  scoreboardClearRoster.disabled = !hasContestants;
  scoreboardSyncNote.textContent = syncAvailable
    ? "Live Wi-Fi sync · +100 credits awarded automatically on Padawan Identification reveals."
    : "Standalone mode · use the controls above to track credits locally.";

  const topCredits = hasContestants ? list[0].credits : 0;

  scoreboardList.replaceChildren(
    ...list.map((c, idx) => {
      const row = document.createElement("div");
      row.className = "score-row" + (topCredits > 0 && c.credits === topCredits ? " is-leader" : "");

      const rank = document.createElement("span");
      rank.className = "score-rank";
      rank.textContent = "#" + (idx + 1);

      const identity = document.createElement("div");
      identity.className = "score-identity";
      const nameEl = document.createElement("span");
      nameEl.className = "score-name";
      nameEl.textContent = c.name;
      const metaEl = document.createElement("span");
      metaEl.className = "score-meta";
      metaEl.textContent = c.correct === 1 ? "1 holotest match" : (c.correct || 0) + " holotest matches";
      identity.append(nameEl, metaEl);

      const credits = document.createElement("div");
      credits.className = "score-credits";
      credits.textContent = String(c.credits || 0);
      const unit = document.createElement("small");
      unit.textContent = "CR";
      credits.append(unit);

      const controls = document.createElement("div");
      controls.className = "score-controls";
      for (const delta of [-100, -50, 50, 100]) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "credit-btn" + (delta < 0 ? " is-minus" : "");
        btn.textContent = delta > 0 ? "+" + delta : String(delta);
        btn.setAttribute("aria-label", (delta > 0 ? "Add " : "Subtract ") + Math.abs(delta) + " credits for " + c.name);
        btn.addEventListener("click", () => adjustContestantCredits(c.id, delta));
        controls.append(btn);
      }

      row.append(rank, identity, credits, controls);
      return row;
    })
  );
}

function renderResponseCounter() {
  if (!syncAvailable || phase !== "prompt") {
    responseCounter.hidden = true;
    return;
  }
  responseCounter.hidden = false;
  responseCounter.textContent = "Responses · " + (serverState.responseCount || 0);
}

function currentPadContestant() {
  if (serverState.contestant) {
    const match = (serverState.contestants || []).find(c => c.id === serverState.contestant.id);
    return match || serverState.contestant;
  }
  if (savedContestantName) {
    const target = savedContestantName.toLowerCase();
    const match = (serverState.contestants || []).find(c => c.name.toLowerCase() === target);
    if (match) return match;
  }
  return null;
}

function renderContestant() {
  if (!contestantActive) return;

  const joined = currentPadContestant();
  const needsJoin = editingContestantName || (!joined && !savedContestantName);

  contestantLinkStatus.textContent = syncAvailable ? "Linked" : "Offline";

  if (joined && !editingContestantName) {
    contestantBadge.hidden = false;
    contestantBadgeName.textContent = joined.name;
    contestantBadgeCredits.textContent = (joined.credits || 0) + " CR";
  } else if (savedContestantName && !editingContestantName) {
    contestantBadge.hidden = false;
    contestantBadgeName.textContent = savedContestantName;
    contestantBadgeCredits.textContent = "0 CR";
  } else {
    contestantBadge.hidden = true;
  }

  if (needsJoin) {
    contestantJoinForm.hidden = false;
    contestantChoices.hidden = true;
    contestantWait.hidden = true;
    return;
  }

  contestantJoinForm.hidden = true;
  const canSelect =
    syncAvailable &&
    serverState.phase === "prompt" &&
    serverState.roundId > 0 &&
    !serverState.hasResponded &&
    submittedRoundId !== serverState.roundId;

  contestantChoices.hidden = !canSelect;
  contestantWait.hidden = canSelect;
  choiceButtons.forEach(btn => {
    btn.disabled = !canSelect;
  });
}

function renderAllRosterViews() {
  renderLauncherMeta();
  renderOnboarding();
  renderScoreboard();
  renderResponseCounter();
  renderContestant();
}

function applyServerSnapshot(snap, fromInitialFetch = false) {
  if (!snap || typeof snap !== "object") return;
  syncAvailable = true;
  const prevRound = serverState.roundId;
  const prevCount = (serverState.contestants || []).length;
  const nextContestants = Array.isArray(snap.contestants) ? snap.contestants : serverState.contestants;
  let nextSelf = serverState.contestant;
  if ("contestant" in snap) {
    nextSelf = snap.contestant;
  } else if (nextSelf) {
    nextSelf = nextContestants.find(c => c.id === nextSelf.id) || null;
  }

  serverState = {
    phase: snap.phase || "idle",
    roundId: Number(snap.roundId) || 0,
    responseCount: Number(snap.responseCount) || 0,
    onboardingComplete:
      typeof snap.onboardingComplete === "boolean" ? snap.onboardingComplete : serverState.onboardingComplete,
    contestants: nextContestants,
    contestant: nextSelf,
    hasResponded:
      typeof snap.hasResponded === "boolean"
        ? snap.hasResponded
        : snap.roundId === prevRound
          ? serverState.hasResponded
          : false
  };
  if (serverState.roundId !== submittedRoundId && serverState.phase === "prompt") {
    serverState.hasResponded = false;
  }
  saveLocalContestants(serverState.contestants);
  if (serverState.onboardingComplete) {
    saveOnboardingComplete(true);
  } else if (serverState.contestants.length === 0) {
    saveOnboardingComplete(false);
  }

  // If the host cleared the roster for a new session, return Contestant Pad to name entry.
  if (contestantActive && prevCount > 0 && nextContestants.length === 0) {
    editingContestantName = true;
    contestantNameInput.value = "";
  } else if (
    fromInitialFetch &&
    contestantActive &&
    savedContestantName &&
    !editingContestantName &&
    !serverState.contestant &&
    !rejoiningPad
  ) {
    // Auto-rejoin Contestant Pad after a server restart or page refresh.
    rejoiningPad = true;
    joinContestantFromPad(savedContestantName, true).finally(() => {
      rejoiningPad = false;
    });
  }

  if (onboardingActive && location.hash !== "#/onboarding" && isOnboardingDone()) {
    setView();
    return;
  }

  renderAllRosterViews();
}

async function fetchServerState() {
  try {
    const query = contestantActive ? "?clientId=" + encodeURIComponent(clientId) : "";
    const res = await fetch("./api/state" + query, { cache: "no-store" });
    if (!res.ok) return false;
    const snap = await res.json();
    applyServerSnapshot(snap, true);
    return true;
  } catch {
    return false;
  }
}

async function pushMainState(targetPhase, resetRound = false) {
  try {
    const currentItemId = itemIds[order[index]] || null;
    const res = await fetch("./api/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phase: targetPhase, reset: resetRound, itemId: currentItemId })
    });
    if (!res.ok) return;
    const snap = await res.json();
    applyServerSnapshot(snap);
  } catch {
    // Standalone/offline mode: silently ignore when LAN server is absent.
  }
}

async function addContestantFromHost(rawName) {
  const name = rawName.trim().replace(/\s+/g, " ");
  if (!name) return;
  if (syncAvailable) {
    try {
      const res = await fetch("./api/contestants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name })
      });
      if (res.ok) {
        applyServerSnapshot(await res.json());
        return;
      }
    } catch {}
  }
  const exists = localContestants.some(c => c.name.toLowerCase() === name.toLowerCase());
  if (!exists) {
    saveLocalContestants([
      ...localContestants,
      { id: "local-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6), name, credits: 0, correct: 0, joinedAt: Date.now(), source: "host" }
    ]);
  }
  renderAllRosterViews();
}

async function removeContestant(id) {
  if (syncAvailable) {
    try {
      const res = await fetch("./api/contestants/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        applyServerSnapshot(await res.json());
        return;
      }
    } catch {}
  }
  const remaining = localContestants.filter(c => c.id !== id);
  saveLocalContestants(remaining);
  if (remaining.length === 0) saveOnboardingComplete(false);
  renderAllRosterViews();
}

async function adjustContestantCredits(id, delta) {
  if (syncAvailable) {
    try {
      const res = await fetch("./api/contestants/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, delta })
      });
      if (res.ok) {
        applyServerSnapshot(await res.json());
        return;
      }
    } catch {}
  }
  saveLocalContestants(
    localContestants.map(c => (c.id === id ? { ...c, credits: Math.max(0, (c.credits || 0) + delta) } : c))
  );
  renderAllRosterViews();
}

async function resetAllCredits() {
  if (!window.confirm("Reset all contestant credits to 0?")) return;
  if (syncAvailable) {
    try {
      const res = await fetch("./api/contestants/reset-credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
      if (res.ok) {
        applyServerSnapshot(await res.json());
        return;
      }
    } catch {}
  }
  saveLocalContestants(localContestants.map(c => ({ ...c, credits: 0, correct: 0 })));
  renderAllRosterViews();
}

async function clearAllContestants() {
  if (!window.confirm("Clear all contestants and start a new session?")) return;
  saveOnboardingComplete(false);
  if (syncAvailable) {
    try {
      const res = await fetch("./api/contestants/clear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
      if (res.ok) {
        applyServerSnapshot(await res.json());
      }
    } catch {}
  } else {
    saveLocalContestants([]);
    renderAllRosterViews();
  }
  location.hash = "#/onboarding";
}

async function completeOnboarding() {
  saveOnboardingComplete(true);
  if (syncAvailable) {
    try {
      const res = await fetch("./api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ complete: true })
      });
      if (res.ok) {
        applyServerSnapshot(await res.json());
      }
    } catch {}
  }
  location.hash = "#/";
}

async function joinContestantFromPad(rawName, silent = false) {
  const name = rawName.trim().replace(/\s+/g, " ");
  if (!name) {
    if (!silent) {
      contestantJoinError.textContent = "Please enter your name.";
      contestantJoinError.hidden = false;
    }
    return false;
  }
  contestantJoinError.hidden = true;
  saveContestantName(name);
  editingContestantName = false;
  try {
    const res = await fetch("./api/contestants/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, name })
    });
    if (res.ok) {
      applyServerSnapshot(await res.json());
      return true;
    }
    if (!silent) {
      contestantJoinError.textContent = "Could not join session. Try again.";
      contestantJoinError.hidden = false;
      editingContestantName = true;
    }
  } catch {
    if (!silent) {
      contestantJoinError.textContent = "Wi-Fi server not reachable yet. Waiting to reconnect...";
      contestantJoinError.hidden = false;
    }
  }
  renderContestant();
  return false;
}

function stopSync() {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function startSync() {
  stopSync();
  const ok = await fetchServerState();
  if (!ok) {
    syncAvailable = false;
    renderAllRosterViews();
    if (contestantActive || onboardingActive || scoreboardActive) {
      pollTimer = setInterval(async () => {
        if (await fetchServerState()) startSync();
      }, 2500);
    }
    return;
  }

  if (typeof EventSource !== "undefined") {
    eventSource = new EventSource("./api/events");
    eventSource.onmessage = event => {
      try {
        applyServerSnapshot(JSON.parse(event.data));
      } catch {}
    };
    eventSource.onerror = () => {
      if (!pollTimer) {
        pollTimer = setInterval(fetchServerState, 2500);
      }
    };
    eventSource.onopen = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      fetchServerState();
    };
  } else {
    pollTimer = setInterval(fetchServerState, 1500);
  }
}

async function submitContestantChoice(choice) {
  if (!syncAvailable || serverState.phase !== "prompt") return;
  const activeRound = serverState.roundId;
  choiceButtons.forEach(btn => {
    btn.disabled = true;
  });
  saveSubmittedRound(activeRound);
  serverState.hasResponded = true;
  renderContestant();
  try {
    const res = await fetch("./api/respond", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, roundId: activeRound, choice })
    });
    if (res.ok) {
      const snap = await res.json();
      applyServerSnapshot(snap);
    }
  } catch {
    // Keep contestant on Wait; next state sync will reconcile.
  }
}

onboardingForm.addEventListener("submit", event => {
  event.preventDefault();
  addContestantFromHost(onboardingNameInput.value);
  onboardingNameInput.value = "";
  onboardingNameInput.focus();
});

onboardingContinue.addEventListener("click", () => {
  completeOnboarding();
});

onboardingSkip.addEventListener("click", () => {
  completeOnboarding();
});

scoreboardResetCredits.addEventListener("click", () => {
  resetAllCredits();
});

scoreboardClearRoster.addEventListener("click", () => {
  clearAllContestants();
});

contestantJoinForm.addEventListener("submit", event => {
  event.preventDefault();
  joinContestantFromPad(contestantNameInput.value);
});

contestantSwitchBtn.addEventListener("click", () => {
  editingContestantName = true;
  contestantNameInput.value = savedContestantName;
  contestantJoinError.hidden = true;
  renderContestant();
  requestAnimationFrame(() => contestantNameInput.focus());
});

choiceButtons.forEach(btn => {
  btn.addEventListener("click", () => {
    submitContestantChoice(btn.dataset.choice);
  });
});

function clearVideo() {
  holoVideo.pause();
  holoVideo.hidden = true;
  if (holoVideo.hasAttribute("src")) {
    holoVideo.removeAttribute("src");
    holoVideo.load();
  }
}

function syncMedia() {
  mediaToken++;
  const token = mediaToken;

  if (!testActive) {
    holoVideo.pause();
    return;
  }

  if (phase === "prompt") {
    clearVideo();
    holoMedia.hidden = true;
    selectionPrompt.hidden = false;
    display.classList.add("is-prompt");
    nextButton.textContent = "TAP TO REVEAL";
    nextButton.setAttribute("aria-label", "Reveal object");
    renderResponseCounter();
    return;
  }

  const id = itemIds[order[index]];
  const stillUrl = "./media/stills/" + id + ".png";
  selectionPrompt.hidden = true;
  holoMedia.hidden = false;
  display.classList.remove("is-prompt");
  nextButton.textContent = "TAP TO CONTINUE";
  nextButton.setAttribute("aria-label", "Return to selection prompt");
  renderResponseCounter();

  if (holoStill.getAttribute("src") !== stillUrl) {
    holoStill.src = stillUrl;
  }

  if (!videoSet.has(id)) {
    clearVideo();
    return;
  }

  const videoUrl = "./media/videos/" + id + ".mp4";
  holoVideo.muted = true;
  holoVideo.defaultMuted = true;
  holoVideo.loop = true;
  holoVideo.playsInline = true;
  holoVideo.poster = stillUrl;
  holoVideo.hidden = false;

  if (holoVideo.getAttribute("src") !== videoUrl) {
    holoVideo.src = videoUrl;
    holoVideo.load();
  }

  const playPromise = holoVideo.play();
  if (playPromise && typeof playPromise.catch === "function") {
    playPromise.catch(() => {
      if (token !== mediaToken || phase !== "reveal") return;
    });
  }
}

holoVideo.addEventListener("error", () => {
  if (phase === "reveal") {
    holoVideo.hidden = true;
  }
});

function triggerFlash() {
  flash.classList.remove("on");
  void flash.offsetWidth;
  flash.classList.add("on");
}

function update() {
  progress.textContent = String(index + 1).padStart(2, "0") + " / " + itemIds.length;
  segments.replaceChildren(
    ...order.map((_, i) => {
      const el = document.createElement("i");
      el.className = i === index ? "now" : i < index ? "done" : "";
      return el;
    })
  );
  save();
  syncMedia();
}

function step(reset = false) {
  const now = performance.now();
  if (now - lastStepAt < 215) return;
  lastStepAt = now;

  let startNewRound = false;
  if (reset) {
    const previous = order[index];
    order = shuffle(previous);
    index = 0;
    phase = "prompt";
    startNewRound = true;
  } else if (phase === "prompt") {
    phase = "reveal";
  } else {
    const previous = order[index];
    if (index === order.length - 1) {
      order = shuffle(previous);
      index = 0;
    } else {
      index++;
    }
    phase = "prompt";
    startNewRound = true;
  }

  triggerFlash();
  update();
  pushMainState(phase, startNewRound);
}

function setView() {
  const prevRoute = currentRoute;
  const hash = location.hash;
  let nextRoute =
    hash === "#/holotest"
      ? "holotest"
      : hash === "#/contestant"
        ? "contestant"
        : hash === "#/cantina"
          ? "cantina"
          : hash === "#/scoreboard"
            ? "scoreboard"
            : hash === "#/onboarding"
              ? "onboarding"
              : "launcher";

  if (nextRoute === "launcher" && !isOnboardingDone() && activeContestants().length === 0) {
    nextRoute = "onboarding";
  }

  const enteringCantina = nextRoute === "cantina" && prevRoute !== "cantina";
  const leavingHolotest = prevRoute === "holotest" && nextRoute !== "holotest";
  currentRoute = nextRoute;
  testActive = nextRoute === "holotest";
  contestantActive = nextRoute === "contestant";
  cantinaActive = nextRoute === "cantina";
  onboardingActive = nextRoute === "onboarding";
  scoreboardActive = nextRoute === "scoreboard";

  launcher.hidden = nextRoute !== "launcher";
  onboarding.hidden = !onboardingActive;
  scoreboard.hidden = !scoreboardActive;
  display.hidden = !testActive;
  contestantPad.hidden = !contestantActive;
  cantinaModule.hidden = !cantinaActive;

  document.title = testActive
    ? "Padawan Identification · Jedi Training Archive"
    : contestantActive
      ? "Contestant Pad · Jedi Training Archive"
      : cantinaActive
        ? "Cantina Search · Jedi Training Archive"
        : scoreboardActive
          ? "Scoreboard · Jedi Training Archive"
          : onboardingActive
            ? "Contestant Setup · Jedi Training Archive"
            : "Jedi Training Archive";

  syncMedia();
  renderAllRosterViews();

  if (leavingHolotest) {
    pushMainState("idle", false);
  }
  if (testActive) {
    pushMainState(phase, false).then(() => startSync());
  } else if (contestantActive || onboardingActive || scoreboardActive || nextRoute === "launcher") {
    if (contestantActive && editingContestantName) {
      contestantNameInput.value = savedContestantName;
    }
    startSync();
  } else {
    stopSync();
  }
  if (enteringCantina) showCantinaBriefing();
}

window.addEventListener("hashchange", setView);
display.addEventListener("click", e => {
  if (e.target.closest("button,a")) return;
  step();
});
nextButton.addEventListener("click", e => {
  e.stopPropagation();
  step();
});
resetButton.addEventListener("click", e => {
  e.stopPropagation();
  step(true);
});

function showCantinaBriefing() {
  cantinaAttempts = 0;
  cantinaFound = false;
  cantinaBriefing.hidden = false;
  cantinaSearch.hidden = true;
  cantinaScene.classList.remove("found", "miss");
  cantinaFeedback.className = "";
  cantinaFeedback.textContent = "Select the visitor you memorized.";
  attemptCount.textContent = "Attempts · 0";
}

function beginCantinaSearch() {
  cantinaBriefing.hidden = true;
  cantinaSearch.hidden = false;
  requestAnimationFrame(() => cantinaScene.focus());
}

function markCantinaFound(revealed = false) {
  cantinaFound = true;
  cantinaScene.classList.add("found");
  cantinaFeedback.className = "success";
  cantinaFeedback.textContent = revealed
    ? "Target revealed — the Veyruun is seated near the middle of the room."
    : "Identification confirmed — Veyruun located.";
}

document.querySelector("#begin-search").addEventListener("click", beginCantinaSearch);
document.querySelector("#view-subject").addEventListener("click", showCantinaBriefing);
document.querySelector("#reveal-subject").addEventListener("click", () => markCantinaFound(true));

cantinaScene.addEventListener("click", event => {
  if (cantinaFound) return;
  if (event.detail === 0) {
    cantinaFeedback.textContent = "Use touch or pointer selection, or choose Reveal target.";
    return;
  }
  const image = cantinaScene.querySelector("img");
  const rect = image.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 100;
  const y = ((event.clientY - rect.top) / rect.height) * 100;
  cantinaAttempts++;
  attemptCount.textContent = "Attempts · " + cantinaAttempts;
  const hit = Math.pow((x - 61) / 6, 2) + Math.pow((y - 43) / 13, 2) <= 1;
  if (hit) {
    markCantinaFound(false);
    return;
  }
  cantinaScene.classList.remove("miss");
  void cantinaScene.offsetWidth;
  cantinaScene.classList.add("miss");
  cantinaFeedback.className = "";
  cantinaFeedback.textContent = "Not that visitor. Keep looking.";
});

document.addEventListener("keydown", e => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if (e.key === "Escape" && (testActive || cantinaActive || contestantActive || scoreboardActive)) {
    e.preventDefault();
    location.hash = "#/";
    return;
  }
  if (!testActive || e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return;
  if (e.code === "Space" || e.code === "ArrowRight" || e.code === "Enter") {
    e.preventDefault();
    step();
  } else if (e.key.toLowerCase() === "r") {
    step(true);
  }
});

restore();
setView();
update();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
