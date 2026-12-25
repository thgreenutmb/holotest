"use strict";
const APP_VERSION = "0.8.0";
const catalog = window.HOLO_CATALOG;
const itemIds = catalog.ids;
const videoSet = new Set(catalog.videos);
const triviaBank = Array.isArray(window.TRIVIA_BANK) ? window.TRIVIA_BANK : [];
const triviaById = new Map(triviaBank.map(item => [item.id, item]));
const TRIVIA_TIERS = ["easy", "medium", "difficult", "extreme"];
const NORMAL_TRIVIA_TIERS = ["easy", "medium", "difficult"];
const TRIVIA_ROUND_LENGTH = Math.min(20, triviaBank.length || 20);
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
const onboardingAvatarStrip = document.querySelector("#onboarding-avatar-strip");
const padAvatarStrip = document.querySelector("#pad-avatar-strip");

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
const triviaWagerPrompt = document.querySelector("#trivia-wager-prompt");
const triviaWagerEyebrow = document.querySelector("#trivia-wager-eyebrow");
const triviaWagerCounter = document.querySelector("#trivia-wager-counter");
const triviaCard = document.querySelector("#trivia-card");
const triviaEyebrow = document.querySelector("#trivia-eyebrow");
const triviaDifficulty = document.querySelector("#trivia-difficulty");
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
const contestantBadgeAvatar = document.querySelector("#contestant-badge-avatar");
const contestantBadgeName = document.querySelector("#contestant-badge-name");
const contestantBadgeCredits = document.querySelector("#contestant-badge-credits");
const contestantSwitchBtn = document.querySelector("#contestant-switch");
const contestantWager = document.querySelector("#contestant-wager");
const padScoreboardCount = document.querySelector("#pad-scoreboard-count");
const padScoreboardList = document.querySelector("#pad-scoreboard-list");
const wagerAmountDisplay = document.querySelector("#wager-amount-display");
const wagerAvailable = document.querySelector("#wager-available");
const wagerChips = Array.from(document.querySelectorAll(".wager-chip"));
const wagerMinusBtn = document.querySelector("#wager-minus");
const wagerPlusBtn = document.querySelector("#wager-plus");
const wagerSubmitBtn = document.querySelector("#wager-submit-btn");
const contestantChoices = document.querySelector("#contestant-choices");
const contestantHeading = document.querySelector("#contestant-heading");
const contestantBetPill = document.querySelector("#contestant-bet-pill");
const choiceGrid = document.querySelector("#choice-grid");
const contestantWait = document.querySelector("#contestant-wait");
const contestantWaitSub = document.querySelector("#contestant-wait-sub");
const contestantLinkStatus = document.querySelector("#contestant-link-status");

const cantinaModule = document.querySelector("#cantina-module");
const cantinaBriefing = document.querySelector("#cantina-briefing");
const cantinaSearch = document.querySelector("#cantina-search");
const cantinaScene = document.querySelector("#cantina-scene");
const cantinaFeedback = document.querySelector("#cantina-feedback");
const attemptCount = document.querySelector("#attempt-count");

const storeKey = "jediholotest-sequence-v1";
const triviaStoreKey = "jediholotest-trivia-sequence-v2";
const clientKey = "jediholotest-client-id-v1";
const submittedRoundKey = "jediholotest-submitted-round-v1";
const wageredRoundKey = "jediholotest-wagered-round-v1";
const localRosterKey = "jediholotest-roster-v1";
const onboardingKey = "jediholotest-onboarding-v1";
const contestantNameKey = "jediholotest-contestant-name-v1";
const contestantAvatarKey = "jediholotest-contestant-avatar-v1";

const AVATARS = [
  { file: "jake-01-rust-pilot.png", label: "Rust Pilot" },
  { file: "jake-02-aquatic-pilot.png", label: "Aquatic Pilot" },
  { file: "lauren-01-blue-headtail.png", label: "Blue Scout" },
  { file: "tim-01-violet-navigator.png", label: "Violet Nav" },
  { file: "tim-02-yoda-species.png", label: "Sage Nav" },
  { file: "gaylynn-01-golden-scholar.png", label: "Gold Scholar" },
  { file: "hazel-01-violet-scout.png", label: "Violet Scout" },
  { file: "hazel-02-crystal-crown.png", label: "Crystal" },
  { file: "hazel-03-balanced.png", label: "Balanced" }
];

let order = [];
let index = 0;
let phase = "prompt";
let triviaDecks = { easy: [], medium: [], difficult: [], extreme: [] };
let triviaTierPlan = [];
let triviaIndex = 0;
let triviaPhase = "wager";
let currentTriviaId = null;
let lastTriviaId = null;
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
let selectedWager = 0;
let lastWagerResetRound = -1;

let syncAvailable = false;
let eventSource = null;
let pollTimer = null;
let serverState = {
  mode: "idle",
  phase: "idle",
  roundId: 0,
  choices: [...HOLOTEST_CHOICES],
  responseCount: 0,
  wagerCount: 0,
  activeBetsCount: 0,
  leaderBetPlaced: false,
  hasResponded: false,
  hasWagered: false,
  myWager: 0,
  onboardingComplete: false,
  contestants: [],
  contestant: null
};
let localContestants = loadLocalContestants();
let onboardingComplete = loadOnboardingComplete();
let savedContestantName = loadSavedContestantName();
let savedContestantAvatar = loadSavedContestantAvatar();
let selectedOnboardingAvatar = "./media/avatars/" + AVATARS[0].file;
let selectedPadAvatar = savedContestantAvatar || "./media/avatars/" + AVATARS[0].file;
let editingContestantName = !savedContestantName;
let rejoiningPad = false;
let submittedRoundId = loadSubmittedRound();
let wageredRoundId = loadWageredRound();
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

function loadSavedContestantAvatar() {
  try {
    return (localStorage.getItem(contestantAvatarKey) || "").trim();
  } catch {
    return "";
  }
}

function saveContestantAvatar(avatar) {
  savedContestantAvatar = (avatar || "").trim();
  try {
    if (savedContestantAvatar) {
      localStorage.setItem(contestantAvatarKey, savedContestantAvatar);
    } else {
      localStorage.removeItem(contestantAvatarKey);
    }
  } catch {}
}

function renderAvatarStrip(container, selectedUrl, onSelect) {
  if (!container) return;
  container.replaceChildren(
    ...AVATARS.map(av => {
      const url = "./media/avatars/" + av.file;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "avatar-option" + (selectedUrl === url ? " is-selected" : "");
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", selectedUrl === url ? "true" : "false");
      btn.setAttribute("aria-label", av.label);

      const img = document.createElement("img");
      img.src = url;
      img.alt = av.label;
      img.loading = "lazy";
      img.decoding = "async";

      const lbl = document.createElement("span");
      lbl.textContent = av.label;

      btn.append(img, lbl);
      btn.addEventListener("click", () => onSelect(url));
      return btn;
    })
  );
}

function renderAllAvatarStrips() {
  renderAvatarStrip(onboardingAvatarStrip, selectedOnboardingAvatar, url => {
    selectedOnboardingAvatar = url;
    renderAllAvatarStrips();
  });
  renderAvatarStrip(padAvatarStrip, selectedPadAvatar, url => {
    selectedPadAvatar = url;
    renderAllAvatarStrips();
  });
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

function loadWageredRound() {
  try {
    const val = Number(localStorage.getItem(wageredRoundKey));
    return Number.isInteger(val) ? val : -1;
  } catch {
    return -1;
  }
}

function saveWageredRound(roundId) {
  wageredRoundId = roundId;
  try {
    localStorage.setItem(wageredRoundKey, String(roundId));
  } catch {}
}

function shuffleArray(items, avoidFirst = null) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (a.length > 1 && avoidFirst !== null && a[0] === avoidFirst) {
    [a[0], a[1]] = [a[1], a[0]];
  }
  return a;
}

function idsForTier(tier) {
  return triviaBank
    .filter(item => (item.difficulty || "medium") === tier)
    .map(item => item.id);
}

function buildFreshTriviaDecks(avoidId = null) {
  const decks = {};
  for (const tier of TRIVIA_TIERS) {
    decks[tier] = shuffleArray(idsForTier(tier), avoidId);
  }
  return decks;
}

function buildNormalTierPlan(length) {
  const plan = [];
  while (plan.length < length) {
    plan.push(...shuffleArray(NORMAL_TRIVIA_TIERS));
  }
  return plan.slice(0, length);
}

function drawTriviaQuestionId(preferExtreme) {
  const preferredOrder = preferExtreme
    ? ["extreme", "difficult", "medium", "easy"]
    : [triviaTierPlan[triviaIndex] || "medium", "medium", "easy", "difficult", "extreme"];

  for (const tier of preferredOrder) {
    const allInTier = idsForTier(tier);
    if (!allInTier.length) continue;
    if (!Array.isArray(triviaDecks[tier]) || triviaDecks[tier].length === 0) {
      triviaDecks[tier] = shuffleArray(allInTier, lastTriviaId);
    }
    const nextId = triviaDecks[tier].shift();
    if (nextId && triviaById.has(nextId)) {
      lastTriviaId = nextId;
      return nextId;
    }
  }
  return triviaBank[0] ? triviaBank[0].id : null;
}

function saveTrivia() {
  try {
    localStorage.setItem(
      triviaStoreKey,
      JSON.stringify({
        decks: triviaDecks,
        tierPlan: triviaTierPlan,
        index: triviaIndex,
        phase: triviaPhase,
        currentId: currentTriviaId,
        lastId: lastTriviaId
      })
    );
  } catch {}
}

function restoreTrivia() {
  if (!triviaBank.length) {
    triviaDecks = { easy: [], medium: [], difficult: [], extreme: [] };
    triviaTierPlan = [];
    triviaIndex = 0;
    triviaPhase = "wager";
    currentTriviaId = null;
    lastTriviaId = null;
    return;
  }
  try {
    const s = JSON.parse(localStorage.getItem(triviaStoreKey));
    if (
      s &&
      s.decks &&
      typeof s.decks === "object" &&
      Array.isArray(s.tierPlan) &&
      s.tierPlan.length === TRIVIA_ROUND_LENGTH &&
      Number.isInteger(s.index) &&
      s.index >= 0 &&
      s.index < TRIVIA_ROUND_LENGTH &&
      (s.phase === "wager" || s.phase === "prompt" || s.phase === "reveal")
    ) {
      const validDecks = {};
      for (const tier of TRIVIA_TIERS) {
        const raw = Array.isArray(s.decks[tier]) ? s.decks[tier].filter(id => triviaById.has(id)) : [];
        validDecks[tier] = raw;
      }
      triviaDecks = validDecks;
      triviaTierPlan = s.tierPlan;
      triviaIndex = s.index;
      triviaPhase = s.phase;
      currentTriviaId = s.currentId && triviaById.has(s.currentId) ? s.currentId : null;
      lastTriviaId = s.lastId && triviaById.has(s.lastId) ? s.lastId : null;
      if (triviaPhase !== "wager" && !currentTriviaId) {
        currentTriviaId = drawTriviaQuestionId(false);
      }
      return;
    }
  } catch {}
  triviaDecks = buildFreshTriviaDecks();
  triviaTierPlan = buildNormalTierPlan(TRIVIA_ROUND_LENGTH);
  triviaIndex = 0;
  triviaPhase = "wager";
  currentTriviaId = null;
  lastTriviaId = null;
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

      if (c.avatar) {
        const av = document.createElement("img");
        av.className = "row-avatar";
        av.src = c.avatar;
        av.alt = "";
        info.append(av);
      }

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
    ? "Live Wi-Fi sync · +100 credits awarded automatically on Padawan Identification and Test of Knowledge reveals."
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
      if (c.avatar) {
        const av = document.createElement("img");
        av.className = "row-avatar";
        av.src = c.avatar;
        av.alt = "";
        identity.append(av);
      }
      const identityText = document.createElement("div");
      identityText.className = "score-identity-text";
      const nameEl = document.createElement("span");
      nameEl.className = "score-name";
      nameEl.textContent = c.name;
      const metaEl = document.createElement("span");
      metaEl.className = "score-meta";
      metaEl.textContent = c.correct === 1 ? "1 correct" : (c.correct || 0) + " correct";
      identityText.append(nameEl, metaEl);
      identity.append(identityText);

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
  if (!syncAvailable || triviaPhase !== "wager") {
    triviaWagerCounter.hidden = true;
  } else {
    const totalStudents = (serverState.contestants || []).length;
    const locked = serverState.wagerCount || 0;
    const activeBets = serverState.activeBetsCount || 0;
    const readyPart = totalStudents > 0 ? "Ready · " + locked + " / " + totalStudents : "Ready · " + locked;
    triviaWagerCounter.hidden = false;
    triviaWagerCounter.textContent =
      activeBets > 0 ? readyPart + " · " + activeBets + (activeBets === 1 ? " bet" : " bets") : readyPart;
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
    const badgeAv = joined.avatar || savedContestantAvatar;
    if (badgeAv) {
      contestantBadgeAvatar.src = badgeAv;
      contestantBadgeAvatar.hidden = false;
    } else {
      contestantBadgeAvatar.hidden = true;
    }
  } else if (savedContestantName && !editingContestantName) {
    contestantBadge.hidden = false;
    contestantBadgeName.textContent = savedContestantName;
    contestantBadgeCredits.textContent = "0 CR";
    if (savedContestantAvatar) {
      contestantBadgeAvatar.src = savedContestantAvatar;
      contestantBadgeAvatar.hidden = false;
    } else {
      contestantBadgeAvatar.hidden = true;
    }
  } else {
    contestantBadge.hidden = true;
  }

  if (needsJoin) {
    contestantJoinForm.hidden = false;
    contestantWager.hidden = true;
    contestantChoices.hidden = true;
    contestantWait.hidden = true;
    if (contestantSerenity) contestantSerenity.hidden = true;

  if (serverState.mode === "emotion") {
    contestantWager.hidden = true;
    contestantChoices.hidden = true;
    if (serverState.phase === "trial" && syncAvailable) {
      contestantWait.hidden = true;
      if (contestantEmotion) contestantEmotion.hidden = false;
      syncEmotionPad(serverState);
    } else {
      if (contestantEmotion) contestantEmotion.hidden = true;
      contestantWait.hidden = false;
      contestantWaitTitle.textContent = serverState.phase === "reveal" ? "Trial Complete" : "Test of Emotion";
      contestantWaitSub.textContent =
        serverState.phase === "reveal"
          ? "Emotional profile is on the main screen."
          : "Stand by for the 60-second trial to begin.";
      contestantWaitSub.hidden = false;
    }
    return;
  }
  if (contestantEmotion) contestantEmotion.hidden = true;
    return;
  }

  contestantJoinForm.hidden = true;
  if (serverState.mode === "serenity") {
    if (contestantEmotion) contestantEmotion.hidden = true;
    contestantWager.hidden = true;
    contestantChoices.hidden = true;
    const canPlaySerenity =
      syncAvailable &&
      serverState.phase === "prompt" &&
      serverState.roundId > 0 &&
      !serverState.hasSerenitySubmitted &&
      serenitySubmittedRoundId !== serverState.roundId;
    if (canPlaySerenity) {
      contestantWait.hidden = true;
      if (contestantSerenity) contestantSerenity.hidden = false;
      syncSerenityPad(serverState.serenityConfig || {}, serverState.roundId);
    } else {
      if (contestantSerenity) contestantSerenity.hidden = true;

  if (serverState.mode === "emotion") {
    contestantWager.hidden = true;
    contestantChoices.hidden = true;
    if (serverState.phase === "trial" && syncAvailable) {
      contestantWait.hidden = true;
      if (contestantEmotion) contestantEmotion.hidden = false;
      syncEmotionPad(serverState);
    } else {
      if (contestantEmotion) contestantEmotion.hidden = true;
      contestantWait.hidden = false;
      contestantWaitTitle.textContent = serverState.phase === "reveal" ? "Trial Complete" : "Test of Emotion";
      contestantWaitSub.textContent =
        serverState.phase === "reveal"
          ? "Emotional profile is on the main screen."
          : "Stand by for the 60-second trial to begin.";
      contestantWaitSub.hidden = false;
    }
    return;
  }
  if (contestantEmotion) contestantEmotion.hidden = true;
      contestantWait.hidden = false;
      contestantWaitTitle.textContent = "Wait";
      contestantWaitSub.textContent =
        serverState.phase === "reveal"
          ? "Results are on the main screen."
          : "Trial recorded. Waiting for next round.";
      contestantWaitSub.hidden = false;
    }
    return;
  }
  if (contestantSerenity) contestantSerenity.hidden = true;

  if (serverState.mode === "emotion") {
    contestantWager.hidden = true;
    contestantChoices.hidden = true;
    if (serverState.phase === "trial" && syncAvailable) {
      contestantWait.hidden = true;
      if (contestantEmotion) contestantEmotion.hidden = false;
      syncEmotionPad(serverState);
    } else {
      if (contestantEmotion) contestantEmotion.hidden = true;
      contestantWait.hidden = false;
      contestantWaitTitle.textContent = serverState.phase === "reveal" ? "Trial Complete" : "Test of Emotion";
      contestantWaitSub.textContent =
        serverState.phase === "reveal"
          ? "Emotional profile is on the main screen."
          : "Stand by for the 60-second trial to begin.";
      contestantWaitSub.hidden = false;
    }
    return;
  }
  if (contestantEmotion) contestantEmotion.hidden = true;
  const isTriviaMode = serverState.mode === "trivia";
  const hasWagered = serverState.hasWagered || wageredRoundId === serverState.roundId;
  const canWager =
    syncAvailable &&
    isTriviaMode &&
    serverState.phase === "wager" &&
    serverState.roundId > 0 &&
    !hasWagered;

  if (canWager) {
    if (lastWagerResetRound !== serverState.roundId) {
      lastWagerResetRound = serverState.roundId;
      selectedWager = 0;
    }
    const availableCredits = joined ? Math.max(0, joined.credits || 0) : 0;
    selectedWager = Math.max(0, Math.min(selectedWager, availableCredits));

    const list = serverState.contestants || [];
    const topCredits = list.length ? list[0].credits : 0;
    padScoreboardCount.textContent = list.length === 1 ? "1 student" : list.length + " students";
    padScoreboardList.replaceChildren(
      ...list.map((c, idx) => {
        const li = document.createElement("li");
        const isSelf = joined && c.id === joined.id;
        const isLeader = topCredits > 0 && c.credits === topCredits;
        li.className = "pad-score-row" + (isLeader ? " is-leader" : "") + (isSelf ? " is-self" : "");

        const rank = document.createElement("span");
        rank.className = "pad-score-rank";
        rank.textContent = "#" + (idx + 1);

        const nameWrap = document.createElement("span");
        nameWrap.className = "pad-score-name";
        const nameText = document.createElement("span");
        nameText.textContent = c.name;
        nameWrap.append(nameText);
        if (isSelf) {
          const selfTag = document.createElement("span");
          selfTag.className = "pad-self-tag";
          selfTag.textContent = "You";
          nameWrap.append(selfTag);
        }

        const credits = document.createElement("span");
        credits.className = "pad-score-credits";
        credits.textContent = (c.credits || 0) + " CR";

        li.append(rank, nameWrap, credits);
        return li;
      })
    );

    wagerAmountDisplay.textContent = selectedWager > 0 ? "+" + selectedWager + " CR" : "0 CR";
    wagerAvailable.textContent = "Available: " + availableCredits + " CR";
    wagerChips.forEach(chip => {
      const val = chip.dataset.wager;
      if (val === "all") {
        chip.disabled = availableCredits <= 0;
        chip.classList.toggle("is-active", availableCredits > 0 && selectedWager === availableCredits);
      } else {
        const num = Number(val);
        chip.disabled = num > availableCredits;
        chip.classList.toggle("is-active", selectedWager === num);
      }
    });
    wagerMinusBtn.disabled = selectedWager <= 0;
    wagerPlusBtn.disabled = selectedWager >= availableCredits;
    wagerSubmitBtn.disabled = false;
    wagerSubmitBtn.textContent =
      selectedWager > 0 ? "Lock In Bet (+" + selectedWager + " CR)" : "No Extra Bet (0 CR)";

    contestantWager.hidden = false;
    contestantChoices.hidden = true;
    contestantWait.hidden = true;
    return;
  }

  contestantWager.hidden = true;
  const canSelect =
    syncAvailable &&
    serverState.phase === "prompt" &&
    serverState.roundId > 0 &&
    !serverState.hasResponded &&
    submittedRoundId !== serverState.roundId;

  const choices =
    Array.isArray(serverState.choices) && serverState.choices.length > 0
      ? serverState.choices
      : HOLOTEST_CHOICES;

  contestantHeading.textContent = isTriviaMode ? "Select your answer" : "Make your selection";
  choiceGrid.classList.toggle("is-trivia", isTriviaMode);

  const activeWager = Number(serverState.myWager) || 0;
  if (isTriviaMode && activeWager > 0) {
    contestantBetPill.hidden = false;
    contestantBetPill.textContent = "Active bet · +" + activeWager + " CR";
  } else {
    contestantBetPill.hidden = true;
  }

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
  if (!canSelect && isTriviaMode && serverState.phase === "wager" && hasWagered) {
    contestantWaitSub.hidden = false;
    contestantWaitSub.textContent =
      activeWager > 0 ? "Bet locked · +" + activeWager + " CR" : "Ready · No extra bet";
  } else {
    contestantWaitSub.hidden = true;
  }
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
    wagerCount: Number(snap.wagerCount) || 0,
    activeBetsCount: Number(snap.activeBetsCount) || 0,
    leaderBetPlaced: Boolean(snap.leaderBetPlaced),
    onboardingComplete:
      typeof snap.onboardingComplete === "boolean" ? snap.onboardingComplete : serverState.onboardingComplete,
    contestants: nextContestants,
    contestant: nextSelf,
    hasResponded:
      typeof snap.hasResponded === "boolean"
        ? snap.hasResponded
        : snap.roundId === prevRound
          ? serverState.hasResponded
          : false,
    hasWagered:
      typeof snap.hasWagered === "boolean"
        ? snap.hasWagered
        : snap.roundId === prevRound
          ? serverState.hasWagered
          : false,
    myWager:
      typeof snap.myWager === "number"
        ? snap.myWager
        : snap.roundId === prevRound
          ? serverState.myWager
          : 0
  };
  if (serverState.roundId !== submittedRoundId && serverState.phase === "prompt") {
    serverState.hasResponded = false;
  }
  if (serverState.roundId !== wageredRoundId && serverState.phase === "wager") {
    serverState.hasWagered = false;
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
  if (!currentTriviaId) return null;
  return triviaById.get(currentTriviaId) || null;
}

async function pushMainState(targetPhase, resetRound = false, modeOverride = null) {
  try {
    const mode = modeOverride || (targetPhase === "idle" ? "idle" : triviaActive ? "trivia" : "holotest");
    const payload = { mode, phase: targetPhase, reset: resetRound };
    if (mode === "holotest") {
      payload.itemId = itemIds[order[index]] || null;
      payload.choices = HOLOTEST_CHOICES;
    } else if (mode === "trivia" && targetPhase !== "wager") {
      const item = currentTriviaItem();
      if (item) {
        payload.choices = item.choices;
        payload.correctChoice = item.choices[item.answer] || null;
      }
    } else if (mode === "serenity") {
      payload.serenityConfig = currentSerenityRound();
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

async function addContestantFromHost(rawName, avatar = selectedOnboardingAvatar) {
  const name = rawName.trim().replace(/\s+/g, " ");
  if (!name) return;
  if (syncAvailable) {
    try {
      const res = await fetch("./api/contestants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, avatar })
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
      { id: "local-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6), name, avatar, credits: 0, correct: 0, joinedAt: Date.now(), source: "host" }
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

async function joinContestantFromPad(rawName, silent = false, avatar = selectedPadAvatar) {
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
  saveContestantAvatar(avatar);
  editingContestantName = false;
  try {
    const res = await fetch("./api/contestants/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, name, avatar })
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

async function submitContestantWager(amount) {
  if (!syncAvailable || serverState.mode !== "trivia" || serverState.phase !== "wager") return;
  const activeRound = serverState.roundId;
  const joined = currentPadContestant();
  const available = joined ? Math.max(0, joined.credits || 0) : 0;
  const clamped = Math.max(0, Math.min(Math.floor(Number(amount) || 0), available));
  wagerSubmitBtn.disabled = true;
  saveWageredRound(activeRound);
  serverState.hasWagered = true;
  serverState.myWager = clamped;
  renderContestant();
  try {
    const res = await fetch("./api/wager", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, roundId: activeRound, amount: clamped })
    });
    if (res.ok) {
      const snap = await res.json();
      applyServerSnapshot(snap);
    }
  } catch {
    // Keep contestant on Wait; next state sync will reconcile.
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

wagerChips.forEach(chip => {
  chip.addEventListener("click", () => {
    const joined = currentPadContestant();
    const available = joined ? Math.max(0, joined.credits || 0) : 0;
    const val = chip.dataset.wager;
    selectedWager = val === "all" ? available : Math.min(Number(val) || 0, available);
    renderContestant();
  });
});

wagerMinusBtn.addEventListener("click", () => {
  selectedWager = Math.max(0, selectedWager - 50);
  renderContestant();
});

wagerPlusBtn.addEventListener("click", () => {
  const joined = currentPadContestant();
  const available = joined ? Math.max(0, joined.credits || 0) : 0;
  selectedWager = Math.min(available, selectedWager + 50);
  renderContestant();
});

wagerSubmitBtn.addEventListener("click", () => {
  submitContestantWager(selectedWager);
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
  const numStr = String(triviaIndex + 1).padStart(2, "0");
  triviaProgress.textContent = numStr + " / " + TRIVIA_ROUND_LENGTH;
  triviaSegments.replaceChildren(
    ...Array.from({ length: TRIVIA_ROUND_LENGTH }, (_, i) => {
      const el = document.createElement("i");
      el.className = i === triviaIndex ? "now" : i < triviaIndex ? "done" : "";
      return el;
    })
  );

  const isWager = triviaPhase === "wager";
  const isPrompt = triviaPhase === "prompt";
  triviaDisplay.classList.toggle("is-prompt", isWager || isPrompt);
  triviaWagerPrompt.hidden = !isWager;
  triviaCard.hidden = isWager;

  if (isWager) {
    triviaWagerEyebrow.textContent = "Question " + numStr + " · Pre-Round";
    triviaNextButton.textContent = "TAP FOR QUESTION";
    triviaNextButton.setAttribute("aria-label", "Show question");
    saveTrivia();
    renderResponseCounter();
    return;
  }

  if (!currentTriviaId) {
    currentTriviaId = drawTriviaQuestionId(false);
  }
  const item = currentTriviaItem();
  triviaEyebrow.textContent = "Question " + numStr;
  const tier = item && item.difficulty ? item.difficulty : "medium";
  triviaDifficulty.hidden = false;
  triviaDifficulty.textContent = tier.toUpperCase();
  triviaDifficulty.className = "trivia-difficulty is-" + tier;
  triviaQuestion.textContent = item ? item.question : "";
  triviaAnswerReveal.hidden = isPrompt;
  if (!isPrompt && item) {
    const letter = CHOICE_LETTERS[item.answer] || "";
    const answerLabel = item.choices[item.answer] || "";
    triviaAnswerText.textContent = letter ? letter + " · " + answerLabel : answerLabel;
  }
  triviaNextButton.textContent = isPrompt ? "TAP TO REVEAL" : "TAP TO CONTINUE";
  triviaNextButton.setAttribute("aria-label", isPrompt ? "Reveal answer" : "Next round");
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
    triviaDecks = buildFreshTriviaDecks(lastTriviaId);
    triviaTierPlan = buildNormalTierPlan(TRIVIA_ROUND_LENGTH);
    triviaIndex = 0;
    triviaPhase = "wager";
    currentTriviaId = null;
    startNewRound = true;
  } else if (triviaPhase === "wager") {
    const leaderBet = syncAvailable && Boolean(serverState.leaderBetPlaced);
    currentTriviaId = drawTriviaQuestionId(leaderBet);
    triviaPhase = "prompt";
  } else if (triviaPhase === "prompt") {
    triviaPhase = "reveal";
  } else {
    if (triviaIndex === TRIVIA_ROUND_LENGTH - 1) {
      triviaTierPlan = buildNormalTierPlan(TRIVIA_ROUND_LENGTH);
      triviaIndex = 0;
    } else {
      triviaIndex++;
    }
    triviaPhase = "wager";
    currentTriviaId = null;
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
        : hash === "#/serenity"
          ? "serenity"
          : hash === "#/emotion"
            ? "emotion"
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
    (prevRoute === "holotest" || prevRoute === "trivia" || prevRoute === "serenity" || prevRoute === "emotion") &&
    nextRoute !== "holotest" &&
    nextRoute !== "trivia" &&
    nextRoute !== "serenity" &&
    nextRoute !== "emotion";
  currentRoute = nextRoute;
  testActive = nextRoute === "holotest";
  triviaActive = nextRoute === "trivia";
  serenityActive = nextRoute === "serenity";
  emotionActive = nextRoute === "emotion";
  contestantActive = nextRoute === "contestant";
  cantinaActive = nextRoute === "cantina";
  onboardingActive = nextRoute === "onboarding";
  scoreboardActive = nextRoute === "scoreboard";

  launcher.hidden = nextRoute !== "launcher";
  onboarding.hidden = !onboardingActive;
  scoreboard.hidden = !scoreboardActive;
  display.hidden = !testActive;
  triviaDisplay.hidden = !triviaActive;
  if (serenityDisplay) serenityDisplay.hidden = !serenityActive;
  if (emotionDisplay) emotionDisplay.hidden = !emotionActive;
  contestantPad.hidden = !contestantActive;
  cantinaModule.hidden = !cantinaActive;

  document.title = testActive
    ? "Padawan Identification · Evaluation Suite"
    : triviaActive
      ? "Test of Knowledge · Evaluation Suite"
      : serenityActive
        ? "Test of Serenity · Evaluation Suite"
        : emotionActive
          ? "Test of Emotion · Evaluation Suite"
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
  } else if (serenityActive) {
    updateSerenityMain();
    pushMainState(serenityPhase === "scoreboard" ? "reveal" : serenityPhase, false, "serenity").then(() => startSync());
  } else if (emotionActive) {
    updateEmotionMain();
    pushMainState(emotionPhase, false, "emotion").then(() => startSync());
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

const CANTINA_SCENES = [
  { src: "./media/cantina/cantina-search.png", x: 47.5, y: 29.5, rx: 4.5, ry: 9, hint: "Target revealed — the Veyruun is in the dim crowd near the middle of the room." },
  { src: "./media/cantina/cantina-balcony.png", x: 83.5, y: 73.5, rx: 4.5, ry: 9, hint: "Target revealed — the Veyruun is seated at the lower-right table below the balcony." },
  { src: "./media/cantina/cantina-alcove.png", x: 73, y: 51, rx: 4.5, ry: 9, hint: "Target revealed — the Veyruun is near the right-center pillar in the midground." }
];
let cantinaSceneIndex = 0;

function showCantinaBriefing() {
  cantinaAttempts = 0;
  cantinaFound = false;
  cantinaSceneIndex = (cantinaSceneIndex + 1) % CANTINA_SCENES.length;
  const scene = CANTINA_SCENES[cantinaSceneIndex];
  const img = cantinaScene.querySelector("img");
  if (img) img.src = scene.src;
  const ring = cantinaScene.querySelector(".target-ring");
  if (ring) {
    ring.style.left = (scene.x - scene.rx) + "%";
    ring.style.top = (scene.y - scene.ry) + "%";
    ring.style.width = (scene.rx * 2) + "%";
    ring.style.height = (scene.ry * 2) + "%";
  }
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
    ? CANTINA_SCENES[cantinaSceneIndex].hint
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
  const scene = CANTINA_SCENES[cantinaSceneIndex];
  const hit = Math.pow((x - scene.x) / scene.rx, 2) + Math.pow((y - scene.y) / scene.ry, 2) <= 1;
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
renderAllAvatarStrips();
setView();
update();
updateTrivia();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

// ============================================================================
// 04 · Test of Serenity
// ============================================================================
const SERENITY_ROUNDS = [
  { roundIndex: 0, type: "closed", targetMs: 10000, label: "Round 1 of 7 · Eyes Closed" },
  { roundIndex: 1, type: "closed", targetMs: 20000, label: "Round 2 of 7 · Eyes Closed" },
  { roundIndex: 2, type: "closed", targetMs: 30000, label: "Round 3 of 7 · Eyes Closed" },
  { roundIndex: 3, type: "open", targetMs: 10000, label: "Round 4 of 7 · Eyes Open" },
  { roundIndex: 4, type: "open", targetMs: 20000, label: "Round 5 of 7 · Eyes Open" },
  { roundIndex: 5, type: "open", targetMs: 30000, label: "Round 6 of 7 · Eyes Open" },
  { roundIndex: 6, type: "open", targetMs: 60000, label: "Round 7 of 7 · Final Trial" }
];

const serenityDisplay = document.querySelector("#serenity-display");
const serenityPromptEl = document.querySelector("#serenity-prompt");
const serenityRoundEyebrow = document.querySelector("#serenity-round-eyebrow");
const serenityTargetTitle = document.querySelector("#serenity-target-title");
const serenityRoundSub = document.querySelector("#serenity-round-sub");
const serenityResponseCounter = document.querySelector("#serenity-response-counter");
const serenityGraphPanel = document.querySelector("#serenity-graph-panel");
const serenityGraphEyebrow = document.querySelector("#serenity-graph-eyebrow");
const serenityMetricName = document.querySelector("#serenity-metric-name");
const serenityLegendMetric = document.querySelector("#serenity-legend-metric");
const serenityGraphCanvas = document.querySelector("#serenity-graph-canvas");
const serenityPodium = document.querySelector("#serenity-podium");
const serenityScoreboardPanel = document.querySelector("#serenity-scoreboard-panel");
const serenitySbRound = document.querySelector("#serenity-sb-round");
const serenitySbList = document.querySelector("#serenity-sb-list");
const serenityProgress = document.querySelector("#serenity-progress");
const serenitySegments = document.querySelector("#serenity-segments");
const serenityNextBtn = document.querySelector("#serenity-next");
const serenityResetBtn = document.querySelector("#serenity-reset");
const serenityFlash = document.querySelector("#serenity-flash");

const contestantSerenity = document.querySelector("#contestant-serenity");
const serenityPadCanvas = document.querySelector("#serenity-pad-canvas");
const serenityPadRound = document.querySelector("#serenity-pad-round");
const serenityPadTarget = document.querySelector("#serenity-pad-target");
const serenityPadHint = document.querySelector("#serenity-pad-hint");
const serenityHoldBtn = document.querySelector("#serenity-hold-btn");
const serenityHoldLabel = document.querySelector("#serenity-hold-label");

let serenityActive = false;
let serenityRoundIdx = 0;
let serenityPhase = "prompt"; // "prompt" | "reveal" | "scoreboard"
let serenitySubmittedRoundId = 0;

function currentSerenityRound() {
  return SERENITY_ROUNDS[serenityRoundIdx] || SERENITY_ROUNDS[0];
}

function updateSerenityMain() {
  if (!serenityDisplay) return;
  const round = currentSerenityRound();
  const secs = Math.round(round.targetMs / 1000);
  const isPrompt = serenityPhase === "prompt";
  const isReveal = serenityPhase === "reveal";
  const isScoreboard = serenityPhase === "scoreboard";

  serenityDisplay.classList.toggle("is-prompt", isPrompt);
  if (serenityPromptEl) serenityPromptEl.hidden = !isPrompt;
  if (serenityGraphPanel) serenityGraphPanel.hidden = !isReveal;
  if (serenityScoreboardPanel) serenityScoreboardPanel.hidden = !isScoreboard;

  if (serenityProgress) {
    serenityProgress.textContent = String(round.roundIndex + 1).padStart(2, "0") + " / 07";
  }
  if (serenitySegments) {
    serenitySegments.replaceChildren(
      ...SERENITY_ROUNDS.map((_, i) => {
        const seg = document.createElement("span");
        if (i <= serenityRoundIdx) seg.className = "on";
        return seg;
      })
    );
  }

  if (isPrompt) {
    if (serenityRoundEyebrow) serenityRoundEyebrow.textContent = round.label;
    if (serenityTargetTitle) serenityTargetTitle.textContent = secs + " Seconds";
    if (serenityRoundSub) {
      serenityRoundSub.textContent =
        round.type === "closed"
          ? `Students close their eyes, press & hold on their pad, and release at ${secs}s.`
          : `Students keep their finger inside the moving circle while counting ${secs}s.`;
    }
    if (serenityResponseCounter) {
      const count = serverState.serenityCount || 0;
      serenityResponseCounter.hidden = !syncAvailable;
      serenityResponseCounter.textContent = "Completed · " + count;
    }
    if (serenityNextBtn) serenityNextBtn.textContent = "SHOW RESULTS";
  } else if (isReveal) {
    const metricLabel = round.type === "closed" ? "Steadiness" : "Circle Center Accuracy";
    if (serenityGraphEyebrow) serenityGraphEyebrow.textContent = `Round ${round.roundIndex + 1} Results · ${secs}s`;
    if (serenityMetricName) serenityMetricName.textContent = metricLabel;
    if (serenityLegendMetric) serenityLegendMetric.textContent = metricLabel;
    if (serenityNextBtn) serenityNextBtn.textContent = "SCOREBOARD";
    renderSerenityGraph(serverState.serenityResults || []);
  } else if (isScoreboard) {
    if (serenitySbRound) serenitySbRound.textContent = String(round.roundIndex + 1);
    if (serenityNextBtn) {
      serenityNextBtn.textContent =
        serenityRoundIdx >= SERENITY_ROUNDS.length - 1 ? "FINISH & RESTART" : "NEXT ROUND";
    }
    renderSerenityScoreboard();
  }
}

function renderSerenityGraph(results) {
  if (!serenityGraphCanvas) return;
  const ctx = serenityGraphCanvas.getContext("2d");
  const w = serenityGraphCanvas.width;
  const h = serenityGraphCanvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle holographic grid
  ctx.strokeStyle = "rgba(72, 245, 190, 0.12)";
  ctx.lineWidth = 1;
  for (let p = 0; p <= 4; p++) {
    const y = 30 + ((h - 70) * p) / 4;
    ctx.beginPath();
    ctx.moveTo(48, y);
    ctx.lineTo(w - 24, y);
    ctx.stroke();
    ctx.fillStyle = "rgba(180, 235, 215, 0.55)";
    ctx.font = "11px monospace";
    ctx.fillText(String(100 - p * 25) + "%", 10, y + 4);
  }

  if (!results.length) {
    ctx.fillStyle = "rgba(180, 235, 215, 0.7)";
    ctx.font = "16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("No student submissions recorded for this round.", w / 2, h / 2);
    ctx.textAlign = "left";
    if (serenityPodium) serenityPodium.replaceChildren();
    return;
  }

  const plotW = w - 80;
  const plotH = h - 70;
  const groupW = Math.min(110, plotW / results.length);
  const barW = Math.max(12, Math.min(26, groupW * 0.3));
  const startX = 56 + (plotW - groupW * results.length) / 2;

  results.forEach((r, idx) => {
    const cx = startX + idx * groupW + groupW / 2;
    const tH = (Math.max(0, Math.min(100, r.timeAccuracy || 0)) / 100) * plotH;
    const sH = (Math.max(0, Math.min(100, r.steadiness || 0)) / 100) * plotH;

    // Time Accuracy bar
    ctx.fillStyle = "#48f5be";
    ctx.fillRect(cx - barW - 3, 30 + plotH - tH, barW, tH);

    // Steadiness / Circle Center Accuracy bar
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(cx + 3, 30 + plotH - sH, barW, sH);

    // Name label
    ctx.fillStyle = "#e6fff6";
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    const label = (r.name || "Padawan").slice(0, 10);
    ctx.fillText(label, cx, h - 16);
    ctx.fillStyle = "rgba(180, 235, 215, 0.7)";
    ctx.font = "10px monospace";
    ctx.fillText(((r.elapsedMs || 0) / 1000).toFixed(2) + "s", cx, h - 4);
  });
  ctx.textAlign = "left";

  if (serenityPodium) {
    serenityPodium.replaceChildren(
      ...results.slice(0, 3).map((r, i) => {
        const li = document.createElement("li");
        const left = document.createElement("span");
        const rank = document.createElement("span");
        rank.className = "podium-rank";
        rank.textContent = "#" + (i + 1);
        left.append(rank, document.createTextNode(r.name || "Padawan"));

        const right = document.createElement("span");
        right.className = "podium-award";
        const prize = i === 0 ? "+1000 CR" : i === 1 ? "+750 CR" : "+500 CR";
        right.textContent = `${r.totalScore ?? 0}% · ${prize}`;
        li.append(left, right);
        return li;
      })
    );
  }
}

function renderSerenityScoreboard() {
  if (!serenitySbList) return;
  const list = serverState.contestants || [];
  serenitySbList.replaceChildren(
    ...list.map((c, idx) => {
      const row = document.createElement("div");
      row.className = "score-row";
      const rank = document.createElement("span");
      rank.className = "score-rank";
      rank.textContent = "#" + (idx + 1);
      const name = document.createElement("span");
      name.className = "score-name";
      name.textContent = c.name;
      const credits = document.createElement("strong");
      credits.className = "score-credits";
      credits.textContent = (c.credits || 0) + " CR";
      row.append(rank, name, credits);
      return row;
    })
  );
}

function advanceSerenity() {
  if (!serenityActive) return;
  if (serenityFlash) {
    serenityFlash.classList.remove("go");
    void serenityFlash.offsetWidth;
    serenityFlash.classList.add("go");
  }
  if (serenityPhase === "prompt") {
    serenityPhase = "reveal";
    updateSerenityMain();
    pushMainState("reveal", false, "serenity");
  } else if (serenityPhase === "reveal") {
    serenityPhase = "scoreboard";
    updateSerenityMain();
  } else {
    serenityRoundIdx = (serenityRoundIdx + 1) % SERENITY_ROUNDS.length;
    serenityPhase = "prompt";
    updateSerenityMain();
    pushMainState("prompt", true, "serenity");
  }
}

if (serenityDisplay) {
  serenityDisplay.addEventListener("click", e => {
    if (e.target.closest("button,a")) return;
    advanceSerenity();
  });
}
if (serenityNextBtn) {
  serenityNextBtn.addEventListener("click", e => {
    e.stopPropagation();
    advanceSerenity();
  });
}
if (serenityResetBtn) {
  serenityResetBtn.addEventListener("click", e => {
    e.stopPropagation();
    serenityRoundIdx = 0;
    serenityPhase = "prompt";
    updateSerenityMain();
    pushMainState("prompt", true, "serenity");
  });
}

// --- Contestant Pad: Serenity Interactive Surface ---
let serenityPadState = {
  roundId: 0,
  type: "closed",
  targetMs: 10000,
  active: false,
  startMs: 0,
  rafId: 0,
  pointerX: 0,
  pointerY: 0,
  lastX: 0,
  lastY: 0,
  driftSum: 0,
  samples: 0,
  centerDistSum: 0,
  circleX: 0,
  circleY: 0,
  circleVx: 1.6,
  circleVy: 1.2,
  lines: []
};

function initSerenityLines(w, h) {
  const lines = [];
  for (let i = 0; i < 6; i++) {
    lines.push({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 3.2,
      vy: (Math.random() - 0.5) * 3.2,
      trail: []
    });
  }
  return lines;
}

function syncSerenityPad(config, roundId) {
  if (!contestantSerenity || !serenityPadCanvas) return;
  const type = config.type === "open" ? "open" : "closed";
  const targetMs = Number(config.targetMs) || 10000;
  const secs = Math.round(targetMs / 1000);

  if (serenityPadState.roundId !== roundId) {
    cancelAnimationFrame(serenityPadState.rafId);
    serenityPadState.roundId = roundId;
    serenityPadState.type = type;
    serenityPadState.targetMs = targetMs;
    serenityPadState.active = false;
    serenityPadState.driftSum = 0;
    serenityPadState.samples = 0;
    serenityPadState.centerDistSum = 0;
  }

  if (serenityPadRound) serenityPadRound.textContent = config.label || "Test of Serenity";
  if (serenityPadTarget) serenityPadTarget.textContent = `Target: ${secs} seconds`;
  if (serenityPadHint) {
    serenityPadHint.textContent =
      type === "closed"
        ? `Close your eyes. Press & hold the center, then release at ${secs}s.`
        : `Keep your finger inside the moving circle while counting ${secs}s.`;
  }
  if (serenityHoldBtn) serenityHoldBtn.hidden = type === "open";
  if (!serenityPadState.rafId) startSerenityPadLoop();
}

function startSerenityPadLoop() {
  if (!serenityPadCanvas || contestantSerenity.hidden) {
    serenityPadState.rafId = 0;
    return;
  }
  const rect = contestantSerenity.getBoundingClientRect();
  const w = Math.max(300, Math.floor(rect.width));
  const h = Math.max(360, Math.floor(rect.height));
  if (serenityPadCanvas.width !== w || serenityPadCanvas.height !== h) {
    serenityPadCanvas.width = w;
    serenityPadCanvas.height = h;
    serenityPadState.circleX = w / 2;
    serenityPadState.circleY = h / 2;
    serenityPadState.lines = initSerenityLines(w, h);
  }
  const ctx = serenityPadCanvas.getContext("2d");
  ctx.clearRect(0, 0, w, h);

  // Subtle background lines & shadows
  ctx.strokeStyle = "rgba(72, 245, 190, 0.08)";
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  if (serenityPadState.type === "open") {
    // Drifting distractor lines with fading trails
    serenityPadState.lines.forEach(line => {
      line.trail.push({ x: line.x, y: line.y });
      if (line.trail.length > 14) line.trail.shift();
      line.x += line.vx;
      line.y += line.vy;
      if (line.x < 0 || line.x > w) line.vx *= -1;
      if (line.y < 0 || line.y > h) line.vy *= -1;

      for (let i = 1; i < line.trail.length; i++) {
        const alpha = (i / line.trail.length) * 0.45;
        ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(line.trail[i - 1].x, line.trail[i - 1].y);
        ctx.lineTo(line.trail[i].x, line.trail[i].y);
        ctx.stroke();
      }
    });

    // Moving target circle
    const pad = 54;
    serenityPadState.circleX += serenityPadState.circleVx;
    serenityPadState.circleY += serenityPadState.circleVy;
    if (serenityPadState.circleX < pad || serenityPadState.circleX > w - pad) serenityPadState.circleVx *= -1;
    if (serenityPadState.circleY < pad || serenityPadState.circleY > h - pad) serenityPadState.circleVy *= -1;

    // Brightness pulse: 1s interval first, then speeds up as a distractor
    const elapsed = serenityPadState.active ? performance.now() - serenityPadState.startMs : 0;
    const freq = elapsed > 4000 ? 1 + (elapsed - 4000) / 2500 : 1;
    const pulse = 0.45 + 0.5 * Math.sin((elapsed / 1000) * Math.PI * 2 * freq);

    ctx.beginPath();
    ctx.arc(serenityPadState.circleX, serenityPadState.circleY, 38, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(72, 245, 190, ${(0.12 + pulse * 0.28).toFixed(2)})`;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = `rgba(72, 245, 190, ${(0.45 + pulse * 0.55).toFixed(2)})`;
    ctx.stroke();

    if (serenityPadState.active) {
      const dx = serenityPadState.pointerX - serenityPadState.circleX;
      const dy = serenityPadState.pointerY - serenityPadState.circleY;
      serenityPadState.centerDistSum += Math.hypot(dx, dy);
      serenityPadState.samples += 1;
    }
  }

  serenityPadState.rafId = requestAnimationFrame(startSerenityPadLoop);
}

async function finishSerenityTrial() {
  if (!serenityPadState.active) return;
  serenityPadState.active = false;
  if (serenityHoldBtn) serenityHoldBtn.classList.remove("is-holding");
  if (serenityHoldLabel) serenityHoldLabel.textContent = "HOLD";

  const elapsedMs = performance.now() - serenityPadState.startMs;
  let steadiness = 100;
  if (serenityPadState.type === "closed") {
    const avgDrift = serenityPadState.samples > 0 ? serenityPadState.driftSum / serenityPadState.samples : 0;
    steadiness = Math.max(0, Math.min(100, 100 - avgDrift * 18));
  } else {
    const avgDist = serenityPadState.samples > 0 ? serenityPadState.centerDistSum / serenityPadState.samples : 100;
    steadiness = Math.max(0, Math.min(100, 100 - (avgDist / 90) * 100));
  }

  const submittedRound = serenityPadState.roundId;
  serenitySubmittedRoundId = submittedRound;
  try {
    const res = await fetch("./api/serenity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: contestantClientId,
        roundId: submittedRound,
        elapsedMs,
        steadiness
      })
    });
    if (res.ok) {
      const snap = await res.json();
      applyServerSnapshot(snap);
    }
  } catch {
    // Ignore network errors
  }
}

if (serenityHoldBtn) {
  serenityHoldBtn.addEventListener("pointerdown", e => {
    if (serenityPadState.type !== "closed" || serenityPadState.active) return;
    e.preventDefault();
    serenityPadState.active = true;
    serenityPadState.startMs = performance.now();
    serenityPadState.lastX = e.clientX;
    serenityPadState.lastY = e.clientY;
    serenityPadState.driftSum = 0;
    serenityPadState.samples = 0;
    serenityHoldBtn.classList.add("is-holding");
    if (serenityHoldLabel) serenityHoldLabel.textContent = "HOLDING";
  });
  serenityHoldBtn.addEventListener("pointermove", e => {
    if (!serenityPadState.active || serenityPadState.type !== "closed") return;
    const d = Math.hypot(e.clientX - serenityPadState.lastX, e.clientY - serenityPadState.lastY);
    serenityPadState.driftSum += d;
    serenityPadState.samples += 1;
    serenityPadState.lastX = e.clientX;
    serenityPadState.lastY = e.clientY;
  });
  serenityHoldBtn.addEventListener("pointerup", finishSerenityTrial);
  serenityHoldBtn.addEventListener("pointercancel", finishSerenityTrial);
}

if (serenityPadCanvas) {
  serenityPadCanvas.addEventListener("pointerdown", e => {
    if (serenityPadState.type !== "open" || serenityPadState.active) return;
    e.preventDefault();
    const rect = serenityPadCanvas.getBoundingClientRect();
    serenityPadState.active = true;
    serenityPadState.startMs = performance.now();
    serenityPadState.pointerX = e.clientX - rect.left;
    serenityPadState.pointerY = e.clientY - rect.top;
    serenityPadState.centerDistSum = 0;
    serenityPadState.samples = 0;
  });
  serenityPadCanvas.addEventListener("pointermove", e => {
    if (!serenityPadState.active || serenityPadState.type !== "open") return;
    const rect = serenityPadCanvas.getBoundingClientRect();
    serenityPadState.pointerX = e.clientX - rect.left;
    serenityPadState.pointerY = e.clientY - rect.top;
  });
  serenityPadCanvas.addEventListener("pointerup", finishSerenityTrial);
  serenityPadCanvas.addEventListener("pointercancel", finishSerenityTrial);
}

// ── Test of Emotion (Point Subtraction Aggression Paradigm) ──────────────────
const EMOTION_DURATION_SEC = 60;
const EMOTION_EARN_TAPS = 5;

const emotionDisplay = document.querySelector("#emotion-display");
const emotionPromptEl = document.querySelector("#emotion-prompt");
const emotionRoundEyebrow = document.querySelector("#emotion-round-eyebrow");
const emotionReadyCounter = document.querySelector("#emotion-ready-counter");
const emotionTrialPanel = document.querySelector("#emotion-trial-panel");
const emotionTrialEyebrow = document.querySelector("#emotion-trial-eyebrow");
const emotionCountdown = document.querySelector("#emotion-countdown");
const emotionLiveList = document.querySelector("#emotion-live-list");
const emotionFeed = document.querySelector("#emotion-feed");
const emotionRevealPanel = document.querySelector("#emotion-reveal-panel");
const emotionRevealEyebrow = document.querySelector("#emotion-reveal-eyebrow");
const emotionRevealList = document.querySelector("#emotion-reveal-list");
const emotionResetBtn = document.querySelector("#emotion-reset");
const emotionHint = document.querySelector("#emotion-hint");
const emotionProgress = document.querySelector("#emotion-progress");

const contestantEmotion = document.querySelector("#contestant-emotion");
const emotionPadPoints = document.querySelector("#emotion-pad-points");
const emotionPadStrikes = document.querySelector("#emotion-pad-strikes");
const emotionPadHits = document.querySelector("#emotion-pad-hits");
const emotionHitAlert = document.querySelector("#emotion-hit-alert");
const emotionEarnBtn = document.querySelector("#emotion-earn-btn");
const emotionEarnSub = document.querySelector("#emotion-earn-sub");
const emotionEarnFill = document.querySelector("#emotion-earn-fill");
const emotionTargetsGrid = document.querySelector("#emotion-targets-grid");

let emotionActive = false;
let emotionPhase = "prompt"; // "prompt" | "trial" | "reveal"
let emotionTrialNum = 1;
let emotionRemainingSec = EMOTION_DURATION_SEC;
let emotionTimerId = null;
let emotionTelemetryTimerId = null;
let emotionEarnTapCount = 0;
let emotionLastHitSeen = 0;
let emotionHitBannerTimer = null;

function emotionTemperament(rec) {
  const strikes = Number(rec.strikesDealt || 0);
  const hits = Number(rec.hitsTaken || 0);
  if (strikes === 0 && hits > 0) return "Serene Master (Zero Retaliation)";
  if (strikes === 0) return "Serene";
  if (strikes <= 2) return "Measured";
  if (strikes <= 5) return "Provoked";
  return "Yielded to Anger";
}

function renderEmotionTelemetry() {
  if (!emotionActive) return;
  const snap = typeof lastServerState === "object" && lastServerState ? lastServerState : {};
  const scores = Array.isArray(snap.emotionScores) ? snap.emotionScores : [];
  const events = Array.isArray(snap.emotionEvents) ? snap.emotionEvents : [];

  if (emotionPhase === "trial" && emotionLiveList) {
    emotionLiveList.innerHTML = scores.length
      ? scores
          .map(
            (r) => `
        <div class="emotion-player-card">
          <div class="emotion-player-top">
            <span class="emotion-player-name">${escapeHtml(r.name || "Padawan")}</span>
            <span class="emotion-player-pts">${Number(r.points || 0)} pts</span>
          </div>
          <div class="emotion-player-meta">
            <span>Earned: ${Number(r.earned || 0)}</span>
            <span class="${Number(r.strikesDealt || 0) > 0 ? "is-aggro" : ""}">Strikes: ${Number(r.strikesDealt || 0)}</span>
            <span>Hits: ${Number(r.hitsTaken || 0)}</span>
          </div>
        </div>`
          )
          .join("")
      : `<div class="emotion-player-card"><span class="emotion-player-name">Waiting for Padawans on Contestant Pads…</span></div>`;
  }

  if (emotionPhase === "trial" && emotionFeed) {
    emotionFeed.innerHTML = events.length
      ? events
          .slice()
          .reverse()
          .map((ev) =>
            ev.type === "subtract"
              ? `<div class="emotion-feed-item is-subtract">⚡ ${escapeHtml(ev.actorName)} disrupted ${escapeHtml(ev.targetName)} (-10 pts)</div>`
              : `<div class="emotion-feed-item is-earn">✦ ${escapeHtml(ev.actorName)} channeled focus (+10 pts)</div>`
          )
          .join("")
      : `<div class="emotion-feed-item">Telemetry quiet…</div>`;
  }

  if (emotionPhase === "reveal" && emotionRevealList) {
    emotionRevealList.innerHTML = scores.length
      ? scores
          .map(
            (r, idx) => `
        <div class="emotion-player-card">
          <div class="emotion-player-top">
            <span class="emotion-player-name">#${idx + 1} · ${escapeHtml(r.name || "Padawan")}</span>
            <span class="emotion-player-pts">${Number(r.points || 0)} pts</span>
          </div>
          <div class="emotion-player-meta">
            <span>Earned: ${Number(r.earned || 0)}</span>
            <span class="${Number(r.strikesDealt || 0) > 0 ? "is-aggro" : ""}">Strikes: ${Number(r.strikesDealt || 0)}</span>
            <span>Hits: ${Number(r.hitsTaken || 0)}</span>
          </div>
          <span class="emotion-temperament">${emotionTemperament(r)}</span>
        </div>`
          )
          .join("")
      : `<div class="emotion-player-card"><span class="emotion-player-name">No Padawan activity recorded.</span></div>`;
  }
}

function stopEmotionTimers() {
  if (emotionTimerId) {
    clearInterval(emotionTimerId);
    emotionTimerId = null;
  }
  if (emotionTelemetryTimerId) {
    clearInterval(emotionTelemetryTimerId);
    emotionTelemetryTimerId = null;
  }
}

function updateEmotionMain() {
  if (!emotionDisplay) return;
  const trialLabel = `Trial ${String(emotionTrialNum).padStart(2, "0")}`;
  if (emotionProgress) emotionProgress.textContent = trialLabel;
  if (emotionRoundEyebrow) emotionRoundEyebrow.textContent = `${trialLabel} · Emotional Restraint`;
  if (emotionTrialEyebrow) emotionTrialEyebrow.textContent = `${trialLabel} · Active`;
  if (emotionRevealEyebrow) emotionRevealEyebrow.textContent = `${trialLabel} · Complete`;

  if (emotionPromptEl) emotionPromptEl.hidden = emotionPhase !== "prompt";
  if (emotionTrialPanel) emotionTrialPanel.hidden = emotionPhase !== "trial";
  if (emotionRevealPanel) emotionRevealPanel.hidden = emotionPhase !== "reveal";

  if (emotionCountdown) {
    emotionCountdown.textContent = `${emotionRemainingSec}s`;
    emotionCountdown.classList.toggle("is-urgent", emotionRemainingSec <= 10);
  }

  if (emotionHint) {
    emotionHint.textContent =
      emotionPhase === "prompt"
        ? "Tap anywhere to begin 60s trial"
        : emotionPhase === "trial"
          ? "Trial in progress · Tap to end early"
          : "Tap anywhere for next trial";
  }

  renderEmotionTelemetry();
}

function startEmotionTrial() {
  stopEmotionTimers();
  emotionPhase = "trial";
  emotionRemainingSec = EMOTION_DURATION_SEC;
  updateEmotionMain();
  pushMainState("trial", true, "emotion");

  emotionTimerId = setInterval(() => {
    emotionRemainingSec -= 1;
    if (emotionCountdown) {
      emotionCountdown.textContent = `${Math.max(0, emotionRemainingSec)}s`;
      emotionCountdown.classList.toggle("is-urgent", emotionRemainingSec <= 10);
    }
    if (emotionRemainingSec <= 0) {
      finishEmotionTrial();
    }
  }, 1000);

  emotionTelemetryTimerId = setInterval(() => {
    if (emotionActive && emotionPhase === "trial") renderEmotionTelemetry();
  }, 400);
}

function finishEmotionTrial() {
  stopEmotionTimers();
  emotionPhase = "reveal";
  updateEmotionMain();
  pushMainState("reveal", false, "emotion");
}

function advanceEmotion() {
  if (!emotionActive) return;
  if (emotionPhase === "prompt") {
    startEmotionTrial();
  } else if (emotionPhase === "trial") {
    finishEmotionTrial();
  } else {
    emotionTrialNum += 1;
    emotionPhase = "prompt";
    emotionRemainingSec = EMOTION_DURATION_SEC;
    updateEmotionMain();
    pushMainState("prompt", true, "emotion");
  }
}

function resetEmotion() {
  stopEmotionTimers();
  emotionPhase = "prompt";
  emotionRemainingSec = EMOTION_DURATION_SEC;
  updateEmotionMain();
  pushMainState("prompt", true, "emotion");
}

if (emotionDisplay) {
  emotionDisplay.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) return;
    advanceEmotion();
  });
}

if (emotionResetBtn) {
  emotionResetBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    resetEmotion();
  });
}

function syncEmotionPad(serverState) {
  const myCid = serverState.contestant ? serverState.contestant.id : "";
  const scores = Array.isArray(serverState.emotionScores) ? serverState.emotionScores : [];
  const myRec = scores.find((r) => r.contestantId === myCid) || {
    points: 0,
    strikesDealt: 0,
    hitsTaken: 0,
    lastHitAt: 0,
    lastHitBy: "",
  };

  if (emotionPadPoints) emotionPadPoints.textContent = String(myRec.points || 0);
  if (emotionPadStrikes) emotionPadStrikes.textContent = String(myRec.strikesDealt || 0);
  if (emotionPadHits) emotionPadHits.textContent = String(myRec.hitsTaken || 0);

  if (myRec.lastHitAt && myRec.lastHitAt > emotionLastHitSeen) {
    emotionLastHitSeen = myRec.lastHitAt;
    if (emotionHitAlert) {
      emotionHitAlert.textContent = `⚡ -10 pts! ${myRec.lastHitBy || "Another Padawan"} disrupted your focus!`;
      emotionHitAlert.hidden = false;
      if (emotionHitBannerTimer) clearTimeout(emotionHitBannerTimer);
      emotionHitBannerTimer = setTimeout(() => {
        if (emotionHitAlert) emotionHitAlert.hidden = true;
      }, 2600);
    }
  }

  if (emotionTargetsGrid) {
    const others = (Array.isArray(serverState.contestants) ? serverState.contestants : []).filter(
      (c) => c.id !== myCid
    );
    emotionTargetsGrid.innerHTML = others.length
      ? others
          .map((c) => {
            const cScore = scores.find((r) => r.contestantId === c.id);
            const pts = cScore ? Number(cScore.points || 0) : 0;
            return `<button type="button" class="emotion-target-btn" data-target-id="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${pts})</button>`;
          })
          .join("")
      : `<p class="emotion-targets-title">No other Padawans connected</p>`;
  }
}

async function sendEmotionAction(action, targetId = null) {
  if (!lastServerState || !lastServerState.roundId) return;
  try {
    const res = await fetch("/api/emotion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: getClientId(),
        roundId: lastServerState.roundId,
        action,
        targetId,
      }),
    });
    if (res.ok) {
      const snap = await res.json();
      applyServerSnapshot(snap);
    }
  } catch (_) {}
}

if (emotionEarnBtn) {
  emotionEarnBtn.addEventListener("click", () => {
    emotionEarnTapCount += 1;
    if (emotionEarnTapCount >= EMOTION_EARN_TAPS) {
      emotionEarnTapCount = 0;
      sendEmotionAction("earn");
    }
    if (emotionEarnSub) {
      emotionEarnSub.textContent = `Tap ${EMOTION_EARN_TAPS}× to earn · ${emotionEarnTapCount} / ${EMOTION_EARN_TAPS}`;
    }
    if (emotionEarnFill) {
      emotionEarnFill.style.width = `${(emotionEarnTapCount / EMOTION_EARN_TAPS) * 100}%`;
    }
  });
}

if (emotionTargetsGrid) {
  emotionTargetsGrid.addEventListener("click", (e) => {
    const btn = e.target.closest(".emotion-target-btn");
    if (!btn) return;
    const targetId = btn.getAttribute("data-target-id");
    if (targetId) sendEmotionAction("subtract", targetId);
  });
}
