"use strict";
const APP_VERSION = "0.7.0";
const catalog = window.HOLO_CATALOG;
const itemIds = catalog.ids;
const videoSet = new Set(catalog.videos);
const triviaBank = Array.isArray(window.TRIVIA_BANK) ? window.TRIVIA_BANK : [];
const HOLOTEST_CHOICES = ["Speeder", "Stormtrooper", "Saber", "Starfighter"];
const CHOICE_LETTERS = ["A", "B", "C", "D", "E", "F"];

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
const onboardingQrCanvas = document.querySelector("#onboarding-qr");
const onboardingQrUrl = document.querySelector("#onboarding-qr-url");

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

const triviaDisplay = document.querySelector("#trivia-display");
const triviaEyebrow = document.querySelector("#trivia-eyebrow");
const triviaQuestion = document.querySelector("#trivia-question");
const triviaResponseCounter = document.querySelector("#trivia-response-counter");
const triviaAnswerReveal = document.querySelector("#trivia-answer-reveal");
const triviaAnswerText = document.querySelector("#trivia-answer-text");
const triviaProgress = document.querySelector("#trivia-progress");
const triviaSegments = document.querySelector("#trivia-segments");
const triviaFlash = document.querySelector("#trivia-flash");
const triviaNextButton = document.querySelector("#trivia-next");
const triviaResetButton = document.querySelector("#trivia-reset");

const contestantPad = document.querySelector("#contestant-pad");
const contestantJoinForm = document.querySelector("#contestant-join");
const contestantNameInput = document.querySelector("#contestant-name-input");
const contestantJoinError = document.querySelector("#contestant-join-error");
const contestantBadge = document.querySelector("#contestant-badge");
const contestantBadgeName = document.querySelector("#contestant-badge-name");
const contestantBadgeCredits = document.querySelector("#contestant-badge-credits");
const contestantSwitchBtn = document.querySelector("#contestant-switch");
const contestantChoices = document.querySelector("#contestant-choices");
const contestantHeading = document.querySelector("#contestant-heading");
const choiceGrid = document.querySelector("#choice-grid");
const contestantWait = document.querySelector("#contestant-wait");
const contestantLinkStatus = document.querySelector("#contestant-link-status");

const cantinaModule = document.querySelector("#cantina-module");
const cantinaBriefing = document.querySelector("#cantina-briefing");
const cantinaSearch = document.querySelector("#cantina-search");
const cantinaScene = document.querySelector("#cantina-scene");
const cantinaFeedback = document.querySelector("#cantina-feedback");
const attemptCount = document.querySelector("#attempt-count");

const storeKey = "jediholotest-sequence-v1";
const triviaStoreKey = "jediholotest-trivia-sequence-v1";
const clientKey = "jediholotest-client-id-v1";
const submittedRoundKey = "jediholotest-submitted-round-v1";
const localRosterKey = "jediholotest-roster-v1";
const onboardingKey = "jediholotest-onboarding-v1";
const contestantNameKey = "jediholotest-contestant-name-v1";

let order = [];
let index = 0;
let phase = "prompt";
let triviaOrder = [];
let triviaIndex = 0;
let triviaPhase = "prompt";
let lastStepAt = -1000;
let testActive = false;
let triviaActive = false;
let contestantActive = false;
let cantinaActive = false;
let onboardingActive = false;
let scoreboardActive = false;
let cantinaAttempts = 0;
let cantinaFound = false;
let currentRoute = "";
let mediaToken = 0;
let renderedChoiceSig = "";

let syncAvailable = false;
let eventSource = null;
let pollTimer = null;
let serverState = {
  mode: "idle",
  phase: "idle",
  roundId: 0,
  choices: [...HOLOTEST_CHOICES],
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

function shuffleLength(length, avoid = -1) {
  const a = Array.from({ length }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (a.length > 1 && a[0] === avoid) {
    [a[0], a[1]] = [a[1], a[0]];
  }
  return a;
}

function shuffle(avoid = -1) {
  return shuffleLength(itemIds.length, avoid);
}

function saveTrivia() {
  try {
    localStorage.setItem(triviaStoreKey, JSON.stringify({ order: triviaOrder, index: triviaIndex, phase: triviaPhase }));
  } catch {}
}

function restoreTrivia() {
  if (!triviaBank.length) {
    triviaOrder = [];
    triviaIndex = 0;
    triviaPhase = "prompt";
    return;
  }
  try {
    const s = JSON.parse(localStorage.getItem(triviaStoreKey));
    if (
      s &&
      Array.isArray(s.order) &&
      s.order.length === triviaBank.length &&
      new Set(s.order).size === triviaBank.length &&
      s.order.every(x => Number.isInteger(x) && x >= 0 && x < triviaBank.length) &&
      Number.isInteger(s.index) &&
      s.index >= 0 &&
      s.index < triviaBank.length
    ) {
      triviaOrder = s.order;
      triviaIndex = s.index;
      triviaPhase = s.phase === "reveal" ? "reveal" : "prompt";
      return;
    }
  } catch {}
  triviaOrder = shuffleLength(triviaBank.length);
  triviaIndex = 0;
  triviaPhase = "prompt";
  saveTrivia();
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
  launcherContestantCount.textContent = n === 1 ? "1 student" : n + " students";
}

function drawOnboardingQr() {
  if (!onboardingQrCanvas) return;
  const padUrl = location.origin + location.pathname + "#/contestant";
  if (onboardingQrUrl) onboardingQrUrl.textContent = padUrl;
  const grid = buildQrMatrix(padUrl);
  if (!grid) return;
  const n = grid.length;
  const border = 2;
  const total = n + border * 2;
  const ctx = onboardingQrCanvas.getContext("2d");
  const size = onboardingQrCanvas.width;
  const cell = size / total;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#000000";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c]) {
        ctx.fillRect((c + border) * cell, (r + border) * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
}

function buildQrMatrix(text) {
  const raw = new TextEncoder().encode(text);
  const versions = [
    [2, 44, 34, 10, [6, 18]],
    [3, 70, 55, 15, [6, 22]],
    [4, 100, 80, 20, [6, 26]],
    [5, 134, 108, 26, [6, 30]]
  ];
  const spec = versions.find(v => raw.length + 2 <= v[2]);
  if (!spec) return null;
  const [ver, , dataCw, eccCw, align] = spec;
  const size = 17 + 4 * ver;

  const gfExp = new Uint8Array(512);
  const gfLog = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    gfExp[i] = x;
    gfLog[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) gfExp[i] = gfExp[i - 255];
  const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : gfExp[gfLog[a] + gfLog[b]]);

  let gen = [1];
  for (let i = 0; i < eccCw; i++) {
    const next = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], gfExp[i]);
    }
    gen = next;
  }

  const bits = [];
  const push = (val, n) => {
    for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  push(0b0100, 4);
  push(raw.length, 8);
  for (const b of raw) push(b, 8);
  push(0, Math.min(4, dataCw * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const pad = [0xec, 0x11];
  for (let pi = 0; bits.length < dataCw * 8; pi++) push(pad[pi % 2], 8);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    dataBytes.push(v);
  }
  const rs = dataBytes.concat(new Array(eccCw).fill(0));
  for (let i = 0; i < dataBytes.length; i++) {
    const coef = rs[i];
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j++) rs[i + j] ^= gfMul(gen[j], coef);
    }
  }
  const allBytes = dataBytes.concat(rs.slice(dataBytes.length));
  const stream = [];
  for (const b of allBytes) {
    for (let i = 7; i >= 0; i--) stream.push((b >> i) & 1);
  }

  const grid = Array.from({ length: size }, () => new Uint8Array(size));
  const func = Array.from({ length: size }, () => new Uint8Array(size));
  const setMod = (r, c, v) => {
    grid[r][c] = v;
    func[r][c] = 1;
  };
  const finder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr >= 0 && rr < size && cc >= 0 && cc < size) {
          const on = r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setMod(rr, cc, on ? 1 : 0);
        }
      }
    }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);

  for (const r of align) {
    for (const c of align) {
      if ((r < 9 && c < 9) || (r < 9 && c > size - 10) || (r > size - 10 && c < 9)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setMod(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) === 1 ? 0 : 1);
        }
      }
    }
  }
  for (let i = 8; i < size - 8; i++) {
    setMod(6, i, i % 2 === 0 ? 1 : 0);
    setMod(i, 6, i % 2 === 0 ? 1 : 0);
  }
  setMod(size - 8, 8, 1);
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      func[8][i] = 1;
      func[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i++) {
    func[8][size - 1 - i] = 1;
    func[size - 1 - i][8] = 1;
  }

  let idx = 0;
  let up = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = up ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = col + dc;
        if (!func[r][c]) {
          grid[r][c] = idx < stream.length ? stream[idx++] : 0;
        }
      }
    }
    up = !up;
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!func[r][c] && (r + c) % 2 === 0) grid[r][c] ^= 1;
    }
  }

  const fmt = 0x77c4;
  for (let i = 0; i < 6; i++) {
    const bit = (fmt >> (14 - i)) & 1;
    grid[8][i] = bit;
    grid[size - 1 - i][8] = bit;
  }
  grid[8][7] = (fmt >> 8) & 1;
  grid[8][8] = (fmt >> 7) & 1;
  grid[7][8] = (fmt >> 6) & 1;
  for (let i = 0; i < 6; i++) {
    const bit = (fmt >> (5 - i)) & 1;
    grid[5 - i][8] = bit;
    grid[8][size - 6 + i] = bit;
  }
  grid[8][size - 8] = (fmt >> 7) & 1;
  grid[8][size - 7] = (fmt >> 6) & 1;
  return grid;
}

function renderOnboarding() {
  const list = activeContestants();
  const n = list.length;
  onboardingCount.textContent = n === 1 ? "1 enrolled" : n + " enrolled";
  onboardingEmpty.hidden = n > 0;
  onboardingContinue.disabled = n === 0;
  onboardingSyncStatus.textContent = syncAvailable
    ? "Live Wi-Fi sync active · waiting for Student Pads"
    : "Standalone mode · local roster active";
  drawOnboardingQr();

  onboardingRoster.replaceChildren(
    ...list.map(c => {
      const li = document.createElement("li");
      li.className = "roster-row";

      const info = document.createElement("div");
      info.className = "roster-row-info";

      const nameEl = document.createElement("span");
      nameEl.className = "roster-name";
      nameEl.textContent = c.name;

      info.append(nameEl);
      if (c.source === "pad") {
        const tag = document.createElement("span");
        tag.className = "roster-tag";
        tag.textContent = "Pad";
        info.append(tag);
      }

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
    ? "Live Wi-Fi sync · +100 credits awarded automatically on Padawan Identification and Trivia Contest reveals."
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
      metaEl.textContent = c.correct === 1 ? "1 correct" : (c.correct || 0) + " correct";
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
  const countText = "Responses · " + (serverState.responseCount || 0);
  if (!syncAvailable || phase !== "prompt") {
    responseCounter.hidden = true;
  } else {
    responseCounter.hidden = false;
    responseCounter.textContent = countText;
  }
  if (!syncAvailable || triviaPhase !== "prompt") {
    triviaResponseCounter.hidden = true;
  } else {
    triviaResponseCounter.hidden = false;
    triviaResponseCounter.textContent = countText;
  }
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

  const isTriviaMode = serverState.mode === "trivia";
  const choices =
    Array.isArray(serverState.choices) && serverState.choices.length > 0
      ? serverState.choices
      : HOLOTEST_CHOICES;

  contestantHeading.textContent = isTriviaMode ? "Select your answer" : "Make your selection";
  choiceGrid.classList.toggle("is-trivia", isTriviaMode);

  const choiceSig = (isTriviaMode ? "T:" : "H:") + JSON.stringify(choices);
  if (choiceSig !== renderedChoiceSig) {
    renderedChoiceSig = choiceSig;
    choiceGrid.replaceChildren(
      ...choices.map((choiceText, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "choice-btn" + (isTriviaMode ? " choice-btn-trivia" : "");
        btn.dataset.choice = choiceText;
        if (isTriviaMode) {
          const letter = document.createElement("span");
          letter.className = "choice-letter";
          letter.textContent = CHOICE_LETTERS[idx] || String(idx + 1);
          const label = document.createElement("span");
          label.textContent = choiceText;
          btn.append(letter, label);
        } else {
          btn.textContent = choiceText;
        }
        return btn;
      })
    );
  }

  contestantChoices.hidden = !canSelect;
  contestantWait.hidden = canSelect;
  choiceGrid.querySelectorAll(".choice-btn").forEach(btn => {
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
    mode: snap.mode || serverState.mode || "idle",
    phase: snap.phase || "idle",
    roundId: Number(snap.roundId) || 0,
    choices: Array.isArray(snap.choices) && snap.choices.length ? snap.choices : serverState.choices,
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

function currentTriviaItem() {
  if (!triviaBank.length) return null;
  return triviaBank[triviaOrder[triviaIndex]] || null;
}

async function pushMainState(targetPhase, resetRound = false, modeOverride = null) {
  try {
    const mode = modeOverride || (targetPhase === "idle" ? "idle" : triviaActive ? "trivia" : "holotest");
    const payload = { mode, phase: targetPhase, reset: resetRound };
    if (mode === "holotest") {
      payload.itemId = itemIds[order[index]] || null;
      payload.choices = HOLOTEST_CHOICES;
    } else if (mode === "trivia") {
      const item = currentTriviaItem();
      if (item) {
        payload.choices = item.choices;
        payload.correctChoice = item.choices[item.answer] || null;
      }
    }
    const res = await fetch("./api/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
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
  choiceGrid.querySelectorAll(".choice-btn").forEach(btn => {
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

choiceGrid.addEventListener("click", event => {
  const btn = event.target.closest(".choice-btn");
  if (!btn || btn.disabled) return;
  submitContestantChoice(btn.dataset.choice);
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

function triggerTriviaFlash() {
  triviaFlash.classList.remove("on");
  void triviaFlash.offsetWidth;
  triviaFlash.classList.add("on");
}

function updateTrivia() {
  if (!triviaBank.length) return;
  const item = currentTriviaItem();
  const numStr = String(triviaIndex + 1).padStart(2, "0");
  triviaProgress.textContent = numStr + " / " + triviaBank.length;
  triviaSegments.replaceChildren(
    ...triviaOrder.map((_, i) => {
      const el = document.createElement("i");
      el.className = i === triviaIndex ? "now" : i < triviaIndex ? "done" : "";
      return el;
    })
  );
  triviaEyebrow.textContent = "Question " + numStr;
  triviaQuestion.textContent = item ? item.question : "";
  const isPrompt = triviaPhase === "prompt";
  triviaDisplay.classList.toggle("is-prompt", isPrompt);
  triviaAnswerReveal.hidden = isPrompt;
  if (!isPrompt && item) {
    const letter = CHOICE_LETTERS[item.answer] || "";
    const answerLabel = item.choices[item.answer] || "";
    triviaAnswerText.textContent = letter ? letter + " · " + answerLabel : answerLabel;
  }
  triviaNextButton.textContent = isPrompt ? "TAP TO REVEAL" : "TAP TO CONTINUE";
  triviaNextButton.setAttribute("aria-label", isPrompt ? "Reveal answer" : "Next trivia question");
  saveTrivia();
  renderResponseCounter();
}

function triviaStep(reset = false) {
  if (!triviaBank.length) return;
  const now = performance.now();
  if (now - lastStepAt < 215) return;
  lastStepAt = now;

  let startNewRound = false;
  if (reset) {
    const previous = triviaOrder[triviaIndex];
    triviaOrder = shuffleLength(triviaBank.length, previous);
    triviaIndex = 0;
    triviaPhase = "prompt";
    startNewRound = true;
  } else if (triviaPhase === "prompt") {
    triviaPhase = "reveal";
  } else {
    const previous = triviaOrder[triviaIndex];
    if (triviaIndex === triviaOrder.length - 1) {
      triviaOrder = shuffleLength(triviaBank.length, previous);
      triviaIndex = 0;
    } else {
      triviaIndex++;
    }
    triviaPhase = "prompt";
    startNewRound = true;
  }

  triggerTriviaFlash();
  updateTrivia();
  pushMainState(triviaPhase, startNewRound, "trivia");
}

function setView() {
  const prevRoute = currentRoute;
  const hash = location.hash;
  let nextRoute =
    hash === "#/holotest"
      ? "holotest"
      : hash === "#/trivia"
        ? "trivia"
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
  const leavingActiveTrial =
    (prevRoute === "holotest" || prevRoute === "trivia") &&
    nextRoute !== "holotest" &&
    nextRoute !== "trivia";
  currentRoute = nextRoute;
  testActive = nextRoute === "holotest";
  triviaActive = nextRoute === "trivia";
  contestantActive = nextRoute === "contestant";
  cantinaActive = nextRoute === "cantina";
  onboardingActive = nextRoute === "onboarding";
  scoreboardActive = nextRoute === "scoreboard";

  launcher.hidden = nextRoute !== "launcher";
  onboarding.hidden = !onboardingActive;
  scoreboard.hidden = !scoreboardActive;
  display.hidden = !testActive;
  triviaDisplay.hidden = !triviaActive;
  contestantPad.hidden = !contestantActive;
  cantinaModule.hidden = !cantinaActive;

  document.title = testActive
    ? "Padawan Identification · Evaluation Suite"
    : triviaActive
      ? "Trivia Contest · Evaluation Suite"
      : contestantActive
        ? "Student Pad · Evaluation Suite"
        : cantinaActive
          ? "Cantina Search · Evaluation Suite"
          : scoreboardActive
            ? "Scoreboard · Evaluation Suite"
            : onboardingActive
              ? "Enroll Students · Evaluation Suite"
              : "Evaluation Suite";

  syncMedia();
  if (triviaActive) updateTrivia();
  renderAllRosterViews();

  if (leavingActiveTrial) {
    pushMainState("idle", false, "idle");
  }
  if (testActive) {
    pushMainState(phase, false, "holotest").then(() => startSync());
  } else if (triviaActive) {
    pushMainState(triviaPhase, false, "trivia").then(() => startSync());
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

triviaDisplay.addEventListener("click", e => {
  if (e.target.closest("button,a")) return;
  triviaStep();
});
triviaNextButton.addEventListener("click", e => {
  e.stopPropagation();
  triviaStep();
});
triviaResetButton.addEventListener("click", e => {
  e.stopPropagation();
  triviaStep(true);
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
  if (e.key === "Escape" && (testActive || triviaActive || cantinaActive || contestantActive || scoreboardActive)) {
    e.preventDefault();
    location.hash = "#/";
    return;
  }
  if ((!testActive && !triviaActive) || e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return;
  if (e.code === "Space" || e.code === "ArrowRight" || e.code === "Enter") {
    e.preventDefault();
    if (triviaActive) triviaStep();
    else step();
  } else if (e.key.toLowerCase() === "r") {
    if (triviaActive) triviaStep(true);
    else step(true);
  }
});

restore();
restoreTrivia();
setView();
update();
updateTrivia();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
