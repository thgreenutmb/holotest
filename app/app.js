"use strict";
const APP_VERSION = "0.13.17";
const launchParams = new URLSearchParams(location.search);
const sandboxMode = launchParams.get("sandbox") === "1";
const sandboxClientId = (launchParams.get("sandboxClient") || "").replace(/[^a-z0-9-]/gi, "").slice(0, 64);
const sandboxRole = (launchParams.get("sandboxRole") || (sandboxClientId ? "contestant" : "main")).replace(/[^a-z0-9-]/gi, "").slice(0, 32);
const sandboxName = (launchParams.get("sandboxName") || "").trim().slice(0, 32);
const sandboxAvatar = (launchParams.get("sandboxAvatar") || "").trim().slice(0, 160);
const storageSuffix = sandboxMode ? "-sandbox-" + (sandboxClientId || sandboxRole || "main") : "";
const apiUrl = path => (sandboxMode ? "./sandbox-api/" : "./api/") + String(path || "").replace(/^\//, "");
const catalog = window.HOLO_CATALOG;
const itemIds = catalog.ids;
const videoSet = new Set(catalog.videos);
const triviaBank = Array.isArray(window.TRIVIA_BANK) ? window.TRIVIA_BANK : [];
const triviaById = new Map(triviaBank.map(item => [item.id, item]));
const triviaImagePlacement = window.TRIVIA_IMAGE_PLACEMENT || {};
const TRIVIA_TIERS = ["easy", "medium", "difficult", "extreme"];
const NORMAL_TRIVIA_TIERS = ["easy", "medium", "difficult"];
const TRIVIA_ROUND_LENGTH = Math.min(20, triviaBank.length || 20);
const HOLOTEST_CHOICES = ["Speeder", "Stormtrooper", "Saber", "Starfighter"];
const CHOICE_LETTERS = ["A", "B", "C", "D", "E", "F"];

const launcher = document.querySelector("#launcher");
const launcherContestantCount = document.querySelector("#launcher-contestant-count");

const onboarding = document.querySelector("#onboarding");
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
const scoreboardContinueBtn = document.querySelector("#scoreboard-continue");
const scoreboardBackdropStill = document.querySelector("#scoreboard-backdrop-still");
const scoreboardBackdropVideo = document.querySelector("#scoreboard-backdrop-video");
const scoreboardClearRoster = document.querySelector("#scoreboard-clear-roster");
const groupPortraitOpen = document.querySelector("#group-portrait-open");
const moduleCompletion = document.querySelector("#module-completion");
const moduleCompletionImage = document.querySelector("#module-completion-image");
const moduleCompletionTitle = document.querySelector("#module-completion-title");
const moduleCompletionSubtitle = document.querySelector("#module-completion-subtitle");
const moduleCompletionClose = document.querySelector("#module-completion-close");

const COMPLETION_META = {
  identification: ["Identification Complete", "The full recognition cycle has been recorded."],
  cantina: ["Search Complete", "The final visitor has been identified."],
  intelligence: ["Intelligence Trial Complete", "The knowledge cycle has been recorded."],
  serenity: ["Serenity Trial Complete", "Seven focus trials have been recorded."],
  emotion: ["Emotion Trial Complete", "Restraint telemetry has been recorded."]
};

const MODULE_WINS_KEY = "jediholotest-module-wins-v1";

function loadModuleWins() {
  try {
    const raw = JSON.parse(localStorage.getItem(MODULE_WINS_KEY));
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function saveModuleWins(wins) {
  try {
    localStorage.setItem(MODULE_WINS_KEY, JSON.stringify(wins));
  } catch {}
}

function recordModuleWins() {
  const list = activeContestants();
  if (!list.length) return;
  const topCredits = Math.max(...list.map(c => Number(c.credits) || 0));
  if (topCredits <= 0) return;
  const wins = loadModuleWins();
  list.forEach(c => {
    if ((Number(c.credits) || 0) === topCredits) {
      wins[c.id] = (Number(wins[c.id]) || 0) + 1;
    }
  });
  saveModuleWins(wins);
}

function showModuleCompletion(kind) {
  const meta = COMPLETION_META[kind];
  if (!moduleCompletion || !meta) return;
  recordModuleWins();
  moduleCompletionImage.src = `media/completions/${kind}.png`;
  moduleCompletion.dataset.kind = kind;
  moduleCompletionTitle.textContent = meta[0];
  moduleCompletionSubtitle.textContent = meta[1];
  moduleCompletion.hidden = false;
}

moduleCompletion?.addEventListener("click", () => {
  moduleCompletion.hidden = true;
  returnToCantinaFromScoreboard = false;
  returnToHolotestFromScoreboard = false;
  returnToTriviaFromScoreboard = false;
  returnToAuctionFromScoreboard = false;
  if (scoreboardContinueBtn) scoreboardContinueBtn.hidden = true;
  location.hash = "#/scoreboard";
});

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
const triviaMedia = document.querySelector("#trivia-media");
const triviaImage = document.querySelector("#trivia-image");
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
const contestantTitleScreen = document.querySelector("#contestant-title-screen");
const contestantTitleMedia = document.querySelector("#contestant-title-media");
const contestantEnterEnrollBtn = document.querySelector("#contestant-enter-enroll");
const contestantTitleImg = document.querySelector("#contestant-title-img");
const contestantTitlePlaceholder = document.querySelector("#contestant-title-placeholder");
const contestantJoinForm = document.querySelector("#contestant-join");
const contestantNameInput = document.querySelector("#contestant-name-input");
const contestantJoinError = document.querySelector("#contestant-join-error");
const contestantBadge = document.querySelector("#contestant-badge");
const contestantBadgeAvatar = document.querySelector("#contestant-badge-avatar");
const contestantBadgeName = document.querySelector("#contestant-badge-name");
const contestantBadgeCredits = document.querySelector("#contestant-badge-credits");
const avatarPreview = document.querySelector("#avatar-preview");
const avatarPreviewVideo = document.querySelector("#avatar-preview-video");
const avatarPreviewImage = document.querySelector("#avatar-preview-image");
const avatarPreviewTitle = document.querySelector("#avatar-preview-title");
const avatarPreviewBack = document.querySelector("#avatar-preview-back");
const avatarPreviewChoose = document.querySelector("#avatar-preview-choose");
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
const contestantBriefing = document.querySelector("#contestant-briefing");
const contestantBriefingImg = document.querySelector("#contestant-briefing-img");
const contestantBriefingTitle = document.querySelector("#contestant-briefing-title");
const contestantBriefingBody = document.querySelector("#contestant-briefing-body");
const contestantHeading = document.querySelector("#contestant-heading");
const contestantBetPill = document.querySelector("#contestant-bet-pill");
const choiceGrid = document.querySelector("#choice-grid");
const contestantCantina = document.querySelector("#contestant-cantina");
const contestantCantinaPrompt = document.querySelector("#contestant-cantina-prompt");
const contestantCantinaScene = document.querySelector("#contestant-cantina-scene");
const contestantCantinaImg = document.querySelector("#contestant-cantina-img");
const cantinaContinueBtn = document.querySelector("#cantina-continue");
const cantinaManageBtn = document.querySelector("#cantina-manage-btn");
const cantinaManager = document.querySelector("#cantina-manager");
const managerCloseBtn = document.querySelector("#manager-close");
const managerSceneList = document.querySelector("#manager-scene-list");
const managerStage = document.querySelector("#manager-stage");
const managerImg = document.querySelector("#manager-img");
const managerCircles = document.querySelector("#manager-circles");
const managerTargetLabel = document.querySelector("#manager-target-label");
const managerTargetRadius = document.querySelector("#manager-target-radius");
const managerAddTargetBtn = document.querySelector("#manager-add-target");
const managerTargetList = document.querySelector("#manager-target-list");
const contestantWait = document.querySelector("#contestant-wait");
const contestantHoloReveal = document.querySelector("#contestant-holo-reveal");
const contestantHoloStill = document.querySelector("#contestant-holo-still");
const contestantHoloVideo = document.querySelector("#contestant-holo-video");
const contestantWaitTitle = document.querySelector("#contestant-wait-title");
const contestantWaitSub = document.querySelector("#contestant-wait-sub");
const contestantLinkStatus = document.querySelector("#contestant-link-status");

const cantinaModule = document.querySelector("#cantina-module");
const cantinaBriefing = document.querySelector("#cantina-briefing");
const veyruunPortraitVideo = document.querySelector("#veyruun-portrait-video");
const cantinaSearch = document.querySelector("#cantina-search");
const cantinaScene = document.querySelector("#cantina-scene");
const cantinaFeedback = document.querySelector("#cantina-feedback");
const attemptCount = document.querySelector("#attempt-count");

const storeKey = "jediholotest-sequence-v1" + storageSuffix;
const triviaStoreKey = "jediholotest-trivia-sequence-v2" + storageSuffix;
const clientKey = "jediholotest-client-id-v1" + storageSuffix;
const submittedRoundKey = "jediholotest-submitted-round-v1" + storageSuffix;
const wageredRoundKey = "jediholotest-wagered-round-v1" + storageSuffix;
const localRosterKey = "jediholotest-roster-v1" + storageSuffix;
const onboardingKey = "jediholotest-onboarding-v1" + storageSuffix;
const contestantNameKey = "jediholotest-contestant-name-v1" + storageSuffix;
const contestantAvatarKey = "jediholotest-contestant-avatar-v1" + storageSuffix;

const AVATARS = [
  { file: "jake01.png", player: "Jake", label: "Jake · Aquatic Pilot" },
  { file: "jake02.png", player: "Jake", label: "Jake · Silicate Surveyor" },
  { file: "lauren01.png", player: "Lauren", label: "Lauren · Gill-Crest Pathfinder" },
  { file: "lauren02.png", player: "Lauren", label: "Lauren · Moth Xenobiologist" },
  { file: "tim01.png", player: "Tim", label: "Tim · Violet Navigator" },
  { file: "tim02.png", player: "Tim", label: "Tim · Four-Breather Navigator" },
  { file: "gaylynn01.png", player: "Gaylynn", label: "Gaylynn · Golden Scholar" },
  { file: "gaylynn02.png", player: "Gaylynn", label: "Gaylynn · Cobalt Archivist" },
  { file: "hazel01.png", player: "Hazel", label: "Hazel · Crystal Crown" },
  { file: "hazel02.png", player: "Hazel", label: "Hazel · Jade Cartographer" }
];
const AVATAR_VIDEO_IDS = new Set(["jake01", "jake02", "lauren01", "lauren02", "tim01", "tim02", "gaylynn01", "gaylynn02", "hazel01", "hazel02"]);
const LEGACY_AVATARS = {
  "jake-01-rust-pilot.png": "jake01.png",
  "jake-02-aquatic-pilot.png": "jake01.png",
  "lauren-01-blue-headtail.png": "lauren01.png",
  "tim-01-violet-navigator.png": "tim01.png",
  "tim-02-yoda-species.png": "tim02.png",
  "gaylynn-01-golden-scholar.png": "gaylynn01.png",
  "hazel-01-violet-scout.png": "hazel01.png",
  "hazel-02-crystal-crown.png": "hazel01.png",
  "hazel-03-balanced.png": "hazel02.png"
};

let order = [];
let index = 0;
let phase = "prompt";
let triviaDecks = { easy: [], medium: [], difficult: [], extreme: [] };
let triviaTierPlan = [];
let triviaIndex = 0;
let triviaPhase = "wager";
let triviaAnswerShownAfterStinger = false;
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

if (veyruunPortraitVideo) {
  const subjectMedia = veyruunPortraitVideo.closest(".subject-media");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const usePortraitVideo = () => {
    if (reducedMotion.matches) {
      veyruunPortraitVideo.pause();
      subjectMedia?.classList.remove("video-ready");
      return;
    }
    veyruunPortraitVideo.currentTime = 0;
    veyruunPortraitVideo.play().catch(() => subjectMedia?.classList.remove("video-ready"));
  };
  veyruunPortraitVideo.addEventListener("playing", () => subjectMedia?.classList.add("video-ready"));
  veyruunPortraitVideo.addEventListener("ended", () => {
    veyruunPortraitVideo.pause();
    if (Number.isFinite(veyruunPortraitVideo.duration) && veyruunPortraitVideo.duration > 0) {
      veyruunPortraitVideo.currentTime = Math.max(0, veyruunPortraitVideo.duration - 0.04);
    }
  });
  veyruunPortraitVideo.addEventListener("error", () => subjectMedia?.classList.remove("video-ready"));
  reducedMotion.addEventListener?.("change", usePortraitVideo);
  usePortraitVideo();
  window.replayVeyruunPortraitVideo = usePortraitVideo;
}
let currentRoute = "";
let mediaToken = 0;
let renderedChoiceSig = "";
let selectedWager = 0;
let lastWagerResetRound = -1;

let syncAvailable = false;
let pollTimer = null;
let fetchInFlight = false;
const syncChannel =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel(sandboxMode ? "holotest-sync-sandbox" : "holotest-sync-live")
    : null;
if (syncChannel) {
  syncChannel.onmessage = event => {
    if (event.data && typeof event.data === "object") {
      applyServerSnapshot(event.data);
    }
  };
}
let serverState = {
  mode: "idle",
  phase: "idle",
  roundId: 0,
  choices: [...HOLOTEST_CHOICES],
  responseCount: 0,
  wagerCount: 0,
  activeBetsCount: 0,
  wagers: {},
  leaderBetPlaced: false,
  betDifficulty: null,
  hasResponded: false,
  hasWagered: false,
  myWager: 0,
  onboardingComplete: false,
  avatarEvents: [],
  contestants: [],
  contestant: null
};
let localContestants = loadLocalContestants();
let onboardingComplete = loadOnboardingComplete();
let savedContestantName = loadSavedContestantName();
let savedContestantAvatar = loadSavedContestantAvatar();
let selectedOnboardingAvatar = "./media/avatars/" + AVATARS[0].file;
let selectedPadAvatar = savedContestantAvatar || "./media/avatars/" + AVATARS[0].file;
let previewAvatarUrl = "";
let previewAvatarTarget = "pad";
let editingContestantName = !savedContestantName;
let contestantTitleDismissed = Boolean(savedContestantName);
let rejoiningPad = false;
let submittedRoundId = loadSubmittedRound();
let wageredRoundId = loadWageredRound();
const clientId = loadOrCreateClientId();

const appVersionEl = document.querySelector("#app-version");
if (appVersionEl) appVersionEl.textContent = "Holotest suite v" + APP_VERSION;

function loadOrCreateClientId() {
  if (sandboxMode && sandboxClientId) return sandboxClientId;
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
    return normalizeAvatarUrl(localStorage.getItem(contestantAvatarKey) || (sandboxMode ? sandboxAvatar : ""));
  } catch {
    return "";
  }
}

function normalizeAvatarUrl(value) {
  const raw = String(value || "").trim();
  const file = raw.split("/").pop();
  const current = LEGACY_AVATARS[file] || file;
  return AVATARS.some(avatar => avatar.file === current) ? "./media/avatars/" + current : "";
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

function avatarIdFromUrl(url) {
  const match = String(url || "").match(/\/([a-z]+\d{2})\.png(?:[?#].*)?$/i);
  return match ? match[1].toLowerCase() : "";
}

function openAvatarPreview(url, target) {
  previewAvatarUrl = url;
  previewAvatarTarget = target;
  const avatar = AVATARS.find(item => url.endsWith("/" + item.file));
  avatarPreviewTitle.textContent = avatar ? avatar.label : "Choose your identity";
  avatarPreview.hidden = false;
  avatarPreviewImage.src = url;
  avatarPreviewImage.hidden = true;
  avatarPreviewVideo.hidden = true;
  avatarPreviewVideo.pause();
  const id = avatarIdFromUrl(url);
  if (AVATAR_VIDEO_IDS.has(id) && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    avatarPreviewVideo.src = "./media/avatar-videos/" + id + ".mp4";
    avatarPreviewVideo.currentTime = 0;
    avatarPreviewVideo.hidden = false;
    avatarPreviewVideo.play().catch(() => {
      avatarPreviewVideo.hidden = true;
      avatarPreviewImage.hidden = false;
    });
  } else {
    avatarPreviewImage.hidden = false;
  }
  avatarPreviewBack.focus();
}

function closeAvatarPreview() {
  avatarPreview.hidden = true;
  avatarPreviewVideo.pause();
  avatarPreviewVideo.removeAttribute("src");
}

function renderAllAvatarStrips() {
  renderAvatarStrip(onboardingAvatarStrip, selectedOnboardingAvatar, url => {
    openAvatarPreview(url, "onboarding");
  });
  renderAvatarStrip(padAvatarStrip, selectedPadAvatar, url => {
    openAvatarPreview(url, "pad");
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
          streak: Number.isFinite(Number(c.streak)) ? Math.max(0, Math.trunc(Number(c.streak))) : 0,
          bestStreak: Number.isFinite(Number(c.bestStreak)) ? Math.max(0, Math.trunc(Number(c.bestStreak))) : 0,
          avatar: normalizeAvatarUrl(c.avatar),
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
    return (localStorage.getItem(contestantNameKey) || (sandboxMode ? sandboxName : "")).trim();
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
  if (length <= 0) return [];
  if (length <= 2) return Array(length).fill("easy");
  const start = ["easy", "easy"];
  const endCount = length >= 8 ? 4 : 0;
  const endPool = endCount ? shuffleArray(["easy", "easy", "difficult", "difficult"]) : [];
  const middleCount = length - start.length - endCount;
  const middle = [];
  while (middle.length < middleCount) {
    middle.push(...shuffleArray(NORMAL_TRIVIA_TIERS));
  }
  return [...start, ...middle.slice(0, middleCount), ...endPool];
}

function drawTriviaQuestionId(forcedTier = null) {
  const preferredOrder =
    forcedTier === "difficult"
      ? ["difficult", "extreme", "medium", "easy"]
      : forcedTier === "easy"
        ? ["easy", "medium", "difficult", "extreme"]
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
  const isLocalhost = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const hostOrigin = isLocalhost && serverState && serverState.lanHost
    ? location.protocol + "//" + serverState.lanHost + (location.port ? ":" + location.port : "")
    : location.origin;
  const padUrl = hostOrigin + location.pathname + "#/contestant";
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
        const replay = document.createElement("button");
        replay.type = "button";
        replay.className = "avatar-replay";
        replay.setAttribute("aria-label", "Replay " + c.name + " avatar stinger");
        const av = document.createElement("img");
        av.className = "row-avatar";
        av.src = c.avatar;
        av.alt = "";
        replay.append(av);
        replay.addEventListener("click", () => window.HolotestCelebrations?.playAvatar(c));
        info.append(replay);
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
  if (contestantActive && scoreboardContinueBtn) scoreboardContinueBtn.hidden = true;
  const list = activeContestants();
  const hasContestants = list.length > 0;
  scoreboardEmpty.hidden = hasContestants;
  scoreboardList.hidden = !hasContestants;
  if (scoreboardResetCredits) scoreboardResetCredits.disabled = !hasContestants;
  if (scoreboardClearRoster) scoreboardClearRoster.disabled = !hasContestants;
  groupPortraitOpen.disabled = !hasContestants;
  if (scoreboardSyncNote) {
    scoreboardSyncNote.textContent = syncAvailable
      ? "Live Wi-Fi sync · +100 credits awarded automatically on Padawan Identification and Test of Knowledge reveals."
      : "Standalone mode · use the controls above to track credits locally.";
  }

  const topCredits = hasContestants ? list[0].credits : 0;
  const secondCredits = list.length > 1 ? list[1].credits : null;
  const scoreboardMood = topCredits >= 1000
    ? "champion"
    : secondCredits !== null && Math.abs(topCredits - secondCredits) <= 200
      ? "close-contest"
      : "standard";
  updateScoreboardBackdrop(scoreboardMood);
  const moduleWins = loadModuleWins();
  const lastSold = serverState && serverState.auction && serverState.auction.lastSold ? serverState.auction.lastSold : null;
  const boardSig = JSON.stringify([
    list.map(c => [c.id, c.name, c.avatar, c.credits, c.lastDelta, moduleWins[c.id] || 0]),
    lastSold ? [lastSold.winnerId, lastSold.amount, lastSold.item] : null
  ]);
  if (scoreboardList.dataset.sig === boardSig) return;
  scoreboardList.dataset.sig = boardSig;

  const prevTops = new Map();
  scoreboardList.querySelectorAll(".score-row[data-contestant-id]").forEach(el => {
    prevTops.set(el.dataset.contestantId, el.getBoundingClientRect().top);
  });

  scoreboardList.replaceChildren(
    ...list.map((c, idx) => {
      const row = document.createElement("div");
      const isAuctionWinner = Boolean(lastSold && lastSold.winnerId === c.id);
      row.className = "score-row" + (topCredits > 0 && c.credits === topCredits ? " is-leader" : "") + (isAuctionWinner ? " is-auction-winner" : "");
      row.dataset.contestantId = c.id;
      row.dataset.contestantId = c.id;

      const rank = document.createElement("span");
      rank.className = "score-rank";
      rank.textContent = "#" + (idx + 1);

      const identity = document.createElement("div");
      identity.className = "score-identity";
      if (c.avatar) {
        const replay = document.createElement("button");
        replay.type = "button";
        replay.className = "avatar-replay";
        replay.setAttribute("aria-label", "Replay " + c.name + " avatar stinger");
        const av = document.createElement("img");
        av.className = "row-avatar";
        av.src = c.avatar;
        av.alt = "";
        replay.append(av);
        replay.addEventListener("click", () => window.HolotestCelebrations?.playAvatar(c));
        identity.append(replay);
      }
      const identityText = document.createElement("div");
      identityText.className = "score-identity-text";
      const nameEl = document.createElement("span");
      nameEl.className = "score-name";
      nameEl.textContent = c.name;
      identityText.append(nameEl);
      identity.append(identityText);

      const credits = document.createElement("div");
      credits.className = "score-credits";
      if (isAuctionWinner) {
        const auctionEl = document.createElement("span");
        auctionEl.className = "score-last-delta is-auction-deduct";
        auctionEl.textContent = `AUCTION WIN · -${Number(lastSold.amount || 0)}`;
        credits.append(auctionEl);
      }
      if (Number.isFinite(c.lastReactionMs)) {
        const reactEl = document.createElement("span");
        reactEl.className = "score-last-delta";
        const ms = Number(c.lastReactionMs);
        reactEl.textContent = ms >= 1000 ? (ms / 1000).toFixed(2) + "s" : ms + "ms";
        credits.append(reactEl);
      }
      const lastDelta = Number(c.lastDelta) || 0;
      if (lastDelta !== 0) {
        const deltaEl = document.createElement("span");
        deltaEl.className = "score-last-delta" + (lastDelta < 0 ? " is-loss" : "");
        deltaEl.textContent = (lastDelta > 0 ? "+" : "") + lastDelta;
        credits.append(deltaEl);
      }
      credits.append(document.createTextNode(String(c.credits || 0)));
      const unit = document.createElement("small");
      unit.textContent = "CR";
      credits.append(unit);

      const editForm = document.createElement("form");
      editForm.className = "score-controls score-edit-form";
      const editInput = document.createElement("input");
      editInput.type = "number";
      editInput.min = "0";
      editInput.step = "1";
      editInput.inputMode = "numeric";
      editInput.className = "archive-input score-edit-input";
      editInput.placeholder = "Set CR";
      editInput.setAttribute("aria-label", "Set credits for " + c.name);
      const editBtn = document.createElement("button");
      editBtn.type = "submit";
      editBtn.className = "archive-btn archive-btn-primary score-edit-btn";
      editBtn.textContent = "Set";
      editForm.append(editInput, editBtn);
      const applyEdit = () => {
        const raw = editInput.value.trim();
        if (!raw) return;
        const target = Math.max(0, Math.floor(Number(raw)));
        if (!Number.isFinite(target)) return;
        const delta = target - (Number(c.credits) || 0);
        editInput.value = "";
        editInput.blur();
        if (delta !== 0) {
          adjustContestantCredits(c.id, delta);
        }
      };
      editForm.addEventListener("submit", e => {
        e.preventDefault();
        applyEdit();
      });
      editInput.addEventListener("change", applyEdit);

      row.append(rank, identity, credits, editForm);
      return row;
    })
  );

  if (prevTops.size > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    scoreboardList.querySelectorAll(".score-row[data-contestant-id]").forEach(el => {
      const oldTop = prevTops.get(el.dataset.contestantId);
      if (oldTop === undefined) return;
      const dy = oldTop - el.getBoundingClientRect().top;
      if (Math.abs(dy) < 2) return;
      el.style.transform = `translateY(${dy}px)`;
      el.style.transition = "none";
      requestAnimationFrame(() => {
        el.style.transition = "transform 480ms cubic-bezier(.22, 1, .36, 1)";
        el.style.transform = "";
      });
    });
  }
}

function updateScoreboardBackdrop(mood) {
  if (!scoreboardBackdropStill || !scoreboardBackdropVideo) return;
  const still = `media/scoreboard/${mood}.png`;
  scoreboardBackdropStill.src = still;
  scoreboardBackdropStill.hidden = false;
  scoreboard.dataset.mood = mood;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    scoreboardBackdropVideo.hidden = true;
    scoreboardBackdropVideo.pause();
    return;
  }
  scoreboardBackdropVideo.poster = still;
  scoreboardBackdropVideo.src = `media/scoreboard/${mood}.mp4`;
  scoreboardBackdropVideo.hidden = false;
  scoreboardBackdropVideo.play().catch(() => {
    scoreboardBackdropVideo.hidden = true;
  });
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
    const readyPart = totalStudents > 0 ? "Ready · " + locked + " / " + totalStudents : "Ready · " + locked;
    const wagers = serverState.wagers || {};
    const betEntries = Object.entries(wagers)
      .filter(([, amount]) => Number(amount) > 0)
      .map(([cid, amount]) => {
        const c = (serverState.contestants || []).find(item => item.id === cid);
        return (c ? c.name : "Player") + " +" + amount + " CR";
      });
    triviaWagerCounter.hidden = false;
    triviaWagerCounter.textContent = betEntries.length ? readyPart + " · " + betEntries.join(" · ") : readyPart;
    const wagerTitle = triviaWagerPrompt.querySelector(".prompt-title");
    if (wagerTitle) {
      const betLines = (serverState.contestants || [])
        .filter(c => Number(wagers[c.id]) > 0)
        .map(c => `${c.name}: +${wagers[c.id]} CR`);
      wagerTitle.textContent = betLines.length
        ? "Place Your Bets · " + betLines.join(" · ")
        : "Place Your Bets";
    }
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
  if (joined && !savedContestantName && editingContestantName) {
    editingContestantName = false;
    contestantTitleDismissed = true;
  }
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
    if (window._syncMirroredModuleIntro) window._syncMirroredModuleIntro(null, "idle");
    const showTitle = !contestantTitleDismissed;
    if (contestantTitleScreen) contestantTitleScreen.hidden = !showTitle;
    if (contestantTitleMedia) contestantTitleMedia.hidden = !showTitle;
    contestantJoinForm.hidden = showTitle;
    contestantWager.hidden = true;
    if (contestantBriefing) contestantBriefing.hidden = true;
    contestantChoices.hidden = true;
    contestantWait.hidden = true;
    if (contestantSerenity) contestantSerenity.hidden = true;
    if (contestantEmotion) contestantEmotion.hidden = true;
    return;
  }

  if (contestantTitleScreen) contestantTitleScreen.hidden = true;
  if (contestantTitleMedia) contestantTitleMedia.hidden = true;
  contestantJoinForm.hidden = true;
  if (contestantBriefing) contestantBriefing.hidden = true;
  document.querySelectorAll(".archive-link").forEach(el => { el.hidden = true; });
  if (scoreboardContinueBtn) scoreboardContinueBtn.hidden = true;

  if (syncAvailable && serverState.mode === "scoreboard") {
    contestantWager.hidden = true;
    contestantChoices.hidden = true;
    contestantWait.hidden = true;
    contestantBriefing.hidden = true;
    if (contestantCantina) contestantCantina.hidden = true;
    if (scoreboard) {
      scoreboard.hidden = false;
      const topActions = scoreboard.querySelector(".scoreboard-top-actions");
      if (topActions) topActions.hidden = true;
      if (scoreboardContinueBtn) scoreboardContinueBtn.hidden = true;
    }
    return;
  }
  if (scoreboard && contestantActive) {
    scoreboard.hidden = true;
  }

  if (syncAvailable && serverState.phase === "intro") {
    contestantWager.hidden = true;
    contestantChoices.hidden = true;
    contestantWait.hidden = true;
    if (contestantSerenity) contestantSerenity.hidden = true;
    if (contestantEmotion) contestantEmotion.hidden = true;
    if (window._syncMirroredModuleIntro) {
      window._syncMirroredModuleIntro(serverState.mode, "intro");
    }
    return;
  }

  if (window._syncMirroredModuleIntro) {
    window._syncMirroredModuleIntro(null, serverState.phase);
  }

  if (serverState.mode === "cantina") {
    if (contestantEmotion) contestantEmotion.hidden = true;
    contestantWager.hidden = true;
    contestantChoices.hidden = true;
    if (contestantSerenity) contestantSerenity.hidden = true;
    if (serverState.phase === "idle") {
      if (contestantCantina) contestantCantina.hidden = true;
      contestantWait.hidden = true;
      contestantBriefing.hidden = true;
      if (cantinaModule) {
        const wasHidden = cantinaModule.hidden || cantinaBriefing.hidden;
        contestantPad.hidden = true;
        cantinaModule.hidden = false;
        cantinaBriefing.hidden = false;
        if (wasHidden) window.replayVeyruunPortraitVideo?.();
        cantinaSearch.hidden = true;
        if (cantinaManager) cantinaManager.hidden = true;
        const topActions = cantinaModule.querySelector(".cantina-top-actions");
        if (topActions) topActions.hidden = true;
        const beginBtn = document.querySelector("#begin-search");
        if (beginBtn) beginBtn.hidden = true;
      }
      return;
    }
    if (cantinaModule && contestantActive) {
      cantinaModule.hidden = true;
      contestantPad.hidden = false;
    }
    const cfg = serverState.cantinaConfig || {};
    const canTapCantina =
      syncAvailable &&
      serverState.phase === "prompt" &&
      serverState.roundId > 0 &&
      !serverState.hasCantinaTapped &&
      cantinaTappedRoundId !== serverState.roundId;
    if (canTapCantina) {
      contestantWait.hidden = true;
      if (contestantCantina) contestantCantina.hidden = false;
      if (contestantCantinaPrompt) {
        contestantCantinaPrompt.hidden = true;
      }
      if (contestantCantinaImg && cfg.sceneImage && contestantCantinaImg.getAttribute("src") !== cfg.sceneImage) {
        contestantCantinaImg.src = cfg.sceneImage;
      }
      startCantinaClockForRound(serverState.roundId);
    } else {
      if (contestantCantina) contestantCantina.hidden = true;
      contestantWait.hidden = false;
      contestantWaitTitle.textContent = "Selection made";
      contestantWaitSub.textContent = "Waiting for host to continue.";
      contestantWaitSub.hidden = false;
    }
    return;
  }
  if (contestantCantina) contestantCantina.hidden = true;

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
      if (serenityPadBackdropVideo) serenityPadBackdropVideo.pause();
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

  if (serverState.mode === "auction") {
    contestantWager.hidden = true;
    contestantChoices.hidden = true;
    if (contestantEmotion) contestantEmotion.hidden = true;
    contestantWait.hidden = true;
    const padAuction = document.querySelector("#contestant-auction");
    if (serverState.phase === "intro") {
      if (padAuction) padAuction.hidden = true;
      return;
    }
    if (padAuction) padAuction.hidden = false;
    if (typeof window.syncAuctionUI === "function") window.syncAuctionUI(serverState);
    return;
  }
  const padAuctionEl = document.querySelector("#contestant-auction");
  if (padAuctionEl) padAuctionEl.hidden = true;

  if (serverState.mode === "emotion") {
    contestantWager.hidden = true;
    contestantChoices.hidden = true;
    if ((serverState.phase === "prompt" || serverState.phase === "reveal") && syncAvailable) {
      contestantWait.hidden = true;
      if (contestantEmotion) contestantEmotion.hidden = false;
      syncEmotionPad(serverState);
    } else {
      if (contestantEmotion) contestantEmotion.hidden = true;
      contestantWait.hidden = false;
      contestantWaitTitle.textContent = "Test of Emotion";
      contestantWaitSub.textContent = "Stand by for the probe trial to begin.";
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

        const activeBet = serverState.wagers && Number(serverState.wagers[c.id]) > 0 ? Number(serverState.wagers[c.id]) : 0;
        if (activeBet > 0) {
          const betTag = document.createElement("span");
          betTag.className = "pad-self-tag";
          betTag.textContent = "BET +" + activeBet;
          nameWrap.append(betTag);
        }

        li.append(rank, nameWrap, credits);
        return li;
      })
    );

    const maxBet = Math.max(0, Math.floor(availableCredits * 0.2));
    selectedWager = Math.min(selectedWager, maxBet);
    wagerAmountDisplay.textContent = selectedWager > 0 ? "+" + selectedWager + " CR" : "0 CR";
    wagerAvailable.textContent = "Max bet: " + maxBet + " CR (20% of " + availableCredits + " CR)";
    wagerChips.forEach(chip => {
      const num = Number(chip.dataset.wager);
      chip.disabled = num > maxBet;
      chip.classList.toggle("is-active", selectedWager === num);
    });
    wagerMinusBtn.disabled = selectedWager <= 0;
    wagerPlusBtn.disabled = selectedWager >= maxBet;
    wagerSubmitBtn.disabled = false;
    wagerSubmitBtn.textContent =
      selectedWager > 0 ? "Lock In Bet (+" + selectedWager + " CR)" : "No Extra Bet (0 CR)";

    contestantWager.hidden = false;
    contestantChoices.hidden = true;
    contestantWait.hidden = true;
    return;
  }

  contestantWager.hidden = true;
  if (
    syncAvailable &&
    serverState.mode === "holotest" &&
    serverState.phase === "reveal" &&
    serverState.itemId
  ) {
    const id = serverState.itemId;
    const stillUrl = "./media/stills/" + id + ".png";
    contestantChoices.hidden = true;
    contestantWait.hidden = true;
    if (contestantHoloReveal) contestantHoloReveal.hidden = false;
    if (contestantHoloStill && contestantHoloStill.getAttribute("src") !== stillUrl) {
      contestantHoloStill.src = stillUrl;
    }
    if (contestantHoloVideo) {
      if (videoSet.has(id)) {
        const videoUrl = "./media/videos/" + id + ".mp4";
        contestantHoloVideo.muted = true;
        contestantHoloVideo.defaultMuted = true;
        contestantHoloVideo.loop = true;
        contestantHoloVideo.playsInline = true;
        contestantHoloVideo.defaultPlaybackRate = 2;
        contestantHoloVideo.playbackRate = 2;
        contestantHoloVideo.poster = stillUrl;
        contestantHoloVideo.hidden = false;
        if (contestantHoloVideo.getAttribute("src") !== videoUrl) {
          contestantHoloVideo.src = videoUrl;
          contestantHoloVideo.load();
        }
        const p = contestantHoloVideo.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } else {
        contestantHoloVideo.pause();
        contestantHoloVideo.removeAttribute("src");
        contestantHoloVideo.hidden = true;
      }
    }
    return;
  }

  if (contestantHoloReveal) contestantHoloReveal.hidden = true;
  if (contestantHoloVideo && !contestantHoloVideo.hidden) {
    contestantHoloVideo.pause();
    contestantHoloVideo.removeAttribute("src");
    contestantHoloVideo.hidden = true;
  }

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
  if (!canSelect) {
    if (serverState.phase === "prompt" && (serverState.hasResponded || submittedRoundId === serverState.roundId)) {
      contestantWaitTitle.textContent = "Selection made";
      contestantWaitSub.textContent = window._lastSubmittedChoice ? "Selected: " + window._lastSubmittedChoice : "";
      contestantWaitSub.hidden = !window._lastSubmittedChoice;
    } else {
      contestantWaitTitle.textContent = "Wait";
      contestantWaitSub.hidden = true;
    }
  }
  if (!canSelect && isTriviaMode && serverState.phase === "wager" && hasWagered) {
    contestantWaitSub.hidden = false;
    contestantWaitSub.textContent =
      activeWager > 0 ? "Bet locked · +" + activeWager + " CR" : "Ready · No extra bet";
  }
  choiceGrid.querySelectorAll(".choice-btn").forEach(btn => {
    btn.disabled = !canSelect;
  });
}

function renderAllRosterViews() {
  renderLauncherMeta();
  renderOnboarding();
  renderScoreboard();
  if (typeof window.syncAuctionUI === "function") window.syncAuctionUI(serverState);
  renderResponseCounter();
  renderContestant();
}

function applyServerSnapshot(snap, fromInitialFetch = false) {
  if (!snap || typeof snap !== "object") return;
  const previousState = serverState;
  syncAvailable = true;
  const prevRound = serverState.roundId;
  const prevCount = (serverState.contestants || []).length;
  const nextContestants = Array.isArray(snap.contestants)
    ? snap.contestants.map(c => ({...c, avatar: normalizeAvatarUrl(c.avatar)}))
    : serverState.contestants;
  let nextSelf = serverState.contestant;
  if ("contestant" in snap) {
    nextSelf = snap.contestant ? {...snap.contestant, avatar: normalizeAvatarUrl(snap.contestant.avatar)} : null;
  } else if (nextSelf) {
    nextSelf = nextContestants.find(c => c.id === nextSelf.id) || null;
  }

  serverState = {
    mode: snap.mode || serverState.mode || "idle",
    phase: snap.phase || "idle",
    auction: snap.auction && typeof snap.auction === "object" ? snap.auction : (serverState.auction || {}),
    roundId: Number(snap.roundId) || 0,
    choices: Array.isArray(snap.choices) && snap.choices.length ? snap.choices : serverState.choices,
    responseCount: Number(snap.responseCount) || 0,
    wagerCount: Number(snap.wagerCount) || 0,
    activeBetsCount: Number(snap.activeBetsCount) || 0,
    wagers: snap.wagers && typeof snap.wagers === "object" ? snap.wagers : {},
    wagers: snap.wagers && typeof snap.wagers === "object" ? snap.wagers : {},
    leaderBetPlaced: Boolean(snap.leaderBetPlaced),
    betDifficulty: snap.betDifficulty || null,
    serenityConfig: snap.serenityConfig && typeof snap.serenityConfig === "object" ? snap.serenityConfig : (serverState.serenityConfig || {}),
    serenityCount: Number(snap.serenityCount) || 0,
    serenityResults: Array.isArray(snap.serenityResults) ? snap.serenityResults : [],
    cantinaConfig: snap.cantinaConfig && typeof snap.cantinaConfig === "object" ? snap.cantinaConfig : (serverState.cantinaConfig || {}),
    cantinaTapCount: Number(snap.cantinaTapCount) || 0,
    cantinaHits: Array.isArray(snap.cantinaHits) ? snap.cantinaHits : [],
    hasCantinaTapped:
      typeof snap.hasCantinaTapped === "boolean"
        ? snap.hasCantinaTapped
        : snap.roundId === prevRound
          ? Boolean(serverState.hasCantinaTapped)
          : false,
    hasSerenitySubmitted:
      typeof snap.hasSerenitySubmitted === "boolean"
        ? snap.hasSerenitySubmitted
        : snap.roundId === prevRound
          ? Boolean(serverState.hasSerenitySubmitted)
          : false,
    emotionScores: Array.isArray(snap.emotionScores) ? snap.emotionScores : [],
    emotionChoiceCount: Number(snap.emotionChoiceCount) || 0,
    emotionForcedActorId: typeof snap.emotionForcedActorId === "string" ? snap.emotionForcedActorId : "",
    emotionForcedRevealAt: Number(snap.emotionForcedRevealAt) || 0,
    emotionForcedTargetName: typeof snap.emotionForcedTargetName === "string" ? snap.emotionForcedTargetName : "",
    onboardingComplete:
      typeof snap.onboardingComplete === "boolean" ? snap.onboardingComplete : serverState.onboardingComplete,
    contestants: nextContestants,
    avatarEvents: Array.isArray(snap.avatarEvents) ? snap.avatarEvents : (serverState.avatarEvents || []),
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
  if (typeof window.syncAuctionUI === "function") window.syncAuctionUI(serverState);
  if (typeof snap.hasResponded === "boolean" && !snap.hasResponded) {
    saveSubmittedRound(-1);
  }
  if (Number(snap.responseCount) === 0 && serverState.phase === "prompt") {
    serverState.hasResponded = false;
    saveSubmittedRound(-1);
  }
  if (serverState.roundId !== submittedRoundId && serverState.phase === "prompt") {
    serverState.hasResponded = false;
  }
  if (serverState.roundId !== wageredRoundId && serverState.phase === "wager") {
    serverState.hasWagered = false;
  }
  saveLocalContestants(serverState.contestants);
  renderCantinaHost();
  if (serverState.onboardingComplete) {
    saveOnboardingComplete(true);
  } else if (serverState.contestants.length === 0) {
    saveOnboardingComplete(false);
  }

  // If the host cleared the roster for a new session, return Contestant Pad to name entry.
  if (contestantActive && prevCount > 0 && nextContestants.length === 0) {
    editingContestantName = true;
    contestantTitleDismissed = false;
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

  const snapSig = JSON.stringify([
    serverState.mode,
    serverState.phase,
    serverState.roundId,
    serverState.responseCount,
    serverState.serenityCount,
    serverState.onboardingComplete,
    serverState.hasResponded,
    serverState.contestants,
    serverState.contestant
  ]);
  if (snapSig !== window._lastRenderSnapSig) {
    window._lastRenderSnapSig = snapSig;
    renderAllRosterViews();
    if (serenityActive) updateSerenityMain();
  }
  window.HolotestCelebrations?.handleSnapshot(previousState, serverState, {fromInitialFetch, contestantActive});
  if ((contestantActive || scoreboardActive) && window._syncMirroredModuleIntro) {
    window._syncMirroredModuleIntro(serverState.mode, serverState.phase);
  }
}

async function fetchServerState() {
  if (fetchInFlight) return syncAvailable;
  fetchInFlight = true;
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 4000) : null;
  try {
    const query = contestantActive ? "?clientId=" + encodeURIComponent(clientId) : "";
    const res = await fetch(apiUrl("state") + query, {
      cache: "no-store",
      signal: controller ? controller.signal : undefined
    });
    if (!res.ok) return false;
    const snap = await res.json();
    applyServerSnapshot(snap, true);
    return true;
  } catch {
    return false;
  } finally {
    fetchInFlight = false;
    if (timer) clearTimeout(timer);
  }
}

function currentTriviaItem() {
  if (!currentTriviaId) return null;
  return triviaById.get(currentTriviaId) || null;
}

async function pushMainState(targetPhase, resetRound = false, modeOverride = null, extra = null) {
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
    } else if (mode === "cantina" && extra && extra.cantinaConfig) {
      payload.cantinaConfig = extra.cantinaConfig;
    } else if (mode === "serenity") {
      payload.serenityConfig = currentSerenityRound();
    } else if (mode === "emotion" && extra && extra.emotionConfig) {
      payload.emotionConfig = extra.emotionConfig;
    }
    const res = await fetch(apiUrl("state"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) return;
    const snap = await res.json();
    applyServerSnapshot(snap);
    if (syncChannel) syncChannel.postMessage(snap);
  } catch {
    // Standalone/offline mode: silently ignore when LAN server is absent.
  }
}

async function addContestantFromHost(rawName, avatar = selectedOnboardingAvatar) {
  const name = rawName.trim().replace(/\s+/g, " ");
  if (!name) return;
  if (syncAvailable) {
    try {
      const res = await fetch(apiUrl("contestants"), {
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
  const snapSig = JSON.stringify([
    serverState.mode,
    serverState.phase,
    serverState.roundId,
    serverState.responseCount,
    serverState.serenityCount,
    serverState.onboardingComplete,
    serverState.hasResponded,
    serverState.contestants,
    serverState.contestant
  ]);
  if (snapSig !== window._lastRenderSnapSig) {
    window._lastRenderSnapSig = snapSig;
    renderAllRosterViews();
    if (serenityActive) updateSerenityMain();
  }
}

async function removeContestant(id) {
  if (syncAvailable) {
    try {
      const res = await fetch(apiUrl("contestants/remove"), {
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
  const snapSig = JSON.stringify([
    serverState.mode,
    serverState.phase,
    serverState.roundId,
    serverState.responseCount,
    serverState.serenityCount,
    serverState.onboardingComplete,
    serverState.hasResponded,
    serverState.contestants,
    serverState.contestant
  ]);
  if (snapSig !== window._lastRenderSnapSig) {
    window._lastRenderSnapSig = snapSig;
    renderAllRosterViews();
    if (serenityActive) updateSerenityMain();
  }
}

async function adjustContestantCredits(id, delta) {
  if (syncAvailable) {
    try {
      const res = await fetch(apiUrl("contestants/adjust"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, delta })
      });
      if (res.ok) {
        applyServerSnapshot(await res.json());
        return;
      }
      const errData = await res.json().catch(() => ({}));
      const msg = errData.error || `Server error (${res.status})`;
      alert("Could not save credit change: " + msg);
      return;
    } catch (err) {
      alert("Could not reach server to save credit change.");
      return;
    }
  }
  saveLocalContestants(
    localContestants.map(c => (c.id === id ? { ...c, credits: Math.max(0, (c.credits || 0) + delta) } : c))
  );
  const snapSig = JSON.stringify([
    serverState.mode,
    serverState.phase,
    serverState.roundId,
    serverState.responseCount,
    serverState.serenityCount,
    serverState.onboardingComplete,
    serverState.hasResponded,
    serverState.contestants,
    serverState.contestant
  ]);
  if (snapSig !== window._lastRenderSnapSig) {
    window._lastRenderSnapSig = snapSig;
    renderAllRosterViews();
    if (serenityActive) updateSerenityMain();
  }
}

async function resetAllCredits() {
  if (!window.confirm("Reset all contestant credits to 0?")) return;
  if (syncAvailable) {
    try {
      const res = await fetch(apiUrl("contestants/reset-credits"), {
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
  const snapSig = JSON.stringify([
    serverState.mode,
    serverState.phase,
    serverState.roundId,
    serverState.responseCount,
    serverState.serenityCount,
    serverState.onboardingComplete,
    serverState.hasResponded,
    serverState.contestants,
    serverState.contestant
  ]);
  if (snapSig !== window._lastRenderSnapSig) {
    window._lastRenderSnapSig = snapSig;
    renderAllRosterViews();
    if (serenityActive) updateSerenityMain();
  }
}

async function clearAllContestants() {
  if (!window.confirm("Clear all contestants and start a new session?")) return;
  saveOnboardingComplete(false);
  if (syncAvailable) {
    try {
      const res = await fetch(apiUrl("contestants/clear"), {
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
    const snapSig = JSON.stringify([
    serverState.mode,
    serverState.phase,
    serverState.roundId,
    serverState.responseCount,
    serverState.serenityCount,
    serverState.onboardingComplete,
    serverState.hasResponded,
    serverState.contestants,
    serverState.contestant
  ]);
  if (snapSig !== window._lastRenderSnapSig) {
    window._lastRenderSnapSig = snapSig;
    renderAllRosterViews();
    if (serenityActive) updateSerenityMain();
  }
  }
  location.hash = "#/onboarding";
}

async function completeOnboarding() {
  saveOnboardingComplete(true);
  if (syncAvailable) {
    try {
      const res = await fetch(apiUrl("onboarding"), {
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
    const res = await fetch(apiUrl("contestants/join"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, name, avatar })
    });
    if (res.ok) {
      applyServerSnapshot(await res.json());
      if (!silent) await announceAvatarSelection();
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

async function announceAvatarSelection() {
  try {
    const res = await fetch(apiUrl("avatar/selected"), {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({clientId})
    });
    if (res.ok) applyServerSnapshot(await res.json());
  } catch {
    // Avatar remains selected if the announcement cannot be delivered.
  }
}

function stopSync() {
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
    const snapSig = JSON.stringify([
    serverState.mode,
    serverState.phase,
    serverState.roundId,
    serverState.responseCount,
    serverState.serenityCount,
    serverState.onboardingComplete,
    serverState.hasResponded,
    serverState.contestants,
    serverState.contestant
  ]);
  if (snapSig !== window._lastRenderSnapSig) {
    window._lastRenderSnapSig = snapSig;
    renderAllRosterViews();
    if (serenityActive) updateSerenityMain();
  }
    if (contestantActive || onboardingActive || scoreboardActive) {
      pollTimer = setInterval(async () => {
        if (await fetchServerState()) startSync();
      }, 1500);
    }
    return;
  }
  pollTimer = setInterval(fetchServerState, 800);
}

let lastRecoveryAt = 0;
function recoverSync() {
  const now = Date.now();
  if (now - lastRecoveryAt < 500) return;
  lastRecoveryAt = now;
  if (!syncAvailable || typeof eventSource === "undefined" || !eventSource || eventSource.readyState !== EventSource.OPEN) {
    startSync();
  } else {
    fetchServerState();
  }
}

window.addEventListener("online", recoverSync);
window.addEventListener("pageshow", recoverSync);
window.addEventListener("focus", recoverSync);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) recoverSync();
});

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
    const res = await fetch(apiUrl("wager"), {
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
    const res = await fetch(apiUrl("respond"), {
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

onboardingContinue.addEventListener("click", () => {
  completeOnboarding();
});

onboardingSkip.addEventListener("click", () => {
  completeOnboarding();
});

if (scoreboardResetCredits) {
  scoreboardResetCredits.addEventListener("click", () => {
    resetAllCredits();
  });
}

if (scoreboardClearRoster) {
  scoreboardClearRoster.addEventListener("click", () => {
    clearAllContestants();
  });
}

groupPortraitOpen.addEventListener("click", () => {
  window.HolotestGroupSplash?.();
});

contestantJoinForm.addEventListener("submit", event => {
  event.preventDefault();
  joinContestantFromPad(contestantNameInput.value);
});

avatarPreviewBack.addEventListener("click", closeAvatarPreview);
avatarPreviewVideo.addEventListener("ended", () => {
  avatarPreviewVideo.currentTime = 0;
  avatarPreviewVideo.play().catch(() => {});
});
avatarPreviewVideo.addEventListener("error", () => {
  avatarPreviewVideo.hidden = true;
  avatarPreviewImage.hidden = false;
});
avatarPreviewChoose.addEventListener("click", async () => {
  if (previewAvatarTarget === "onboarding") {
    selectedOnboardingAvatar = previewAvatarUrl;
  } else {
    selectedPadAvatar = previewAvatarUrl;
    saveContestantAvatar(previewAvatarUrl);
    const selected = AVATARS.find(item => previewAvatarUrl.endsWith("/" + item.file));
    if (selected) contestantNameInput.value = selected.player;
  }
  closeAvatarPreview();
  renderAllAvatarStrips();
  if (previewAvatarTarget === "pad" && currentPadContestant() && savedContestantName) {
    await joinContestantFromPad(savedContestantName, false, previewAvatarUrl);
  }
});

if (contestantEnterEnrollBtn) {
  contestantEnterEnrollBtn.addEventListener("click", () => {
    contestantTitleDismissed = true;
    renderContestant();
  });
}

if (contestantTitleImg) {
  contestantTitleImg.addEventListener("load", () => {
    contestantTitleImg.hidden = false;
    if (contestantTitlePlaceholder) contestantTitlePlaceholder.hidden = true;
  });
  contestantTitleImg.addEventListener("error", () => {
    contestantTitleImg.hidden = true;
    if (contestantTitlePlaceholder) contestantTitlePlaceholder.hidden = false;
  });
  if (contestantTitleImg.complete && contestantTitleImg.naturalWidth > 0) {
    contestantTitleImg.hidden = false;
    if (contestantTitlePlaceholder) contestantTitlePlaceholder.hidden = true;
  }
}

contestantSwitchBtn.addEventListener("click", () => {
  contestantTitleDismissed = true;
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
  selectedWager = Math.max(0, selectedWager - 1000);
  renderContestant();
});

wagerPlusBtn.addEventListener("click", () => {
  const joined = currentPadContestant();
  const available = joined ? Math.max(0, joined.credits || 0) : 0;
  selectedWager = Math.min(available, selectedWager + 1000);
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

  if (phase === "intro") {
    clearVideo();
    holoMedia.hidden = true;
    selectionPrompt.hidden = false;
    display.classList.add("is-prompt");
    const promptTitle = selectionPrompt.querySelector(".prompt-title");
    if (promptTitle) promptTitle.textContent = "Force Sensitivity — Sense the hidden object and select its category";
    nextButton.textContent = "TAP TO START";
    nextButton.setAttribute("aria-label", "Start trial scoreboard");
    renderResponseCounter();
    return;
  }

  if (phase === "wager") {
    clearVideo();
    holoMedia.hidden = true;
    selectionPrompt.hidden = false;
    display.classList.add("is-prompt");
    const promptTitle = selectionPrompt.querySelector(".prompt-title");
    const list = serverState.contestants || [];
    const wagers = serverState.wagers || {};
    const betLines = list
      .filter(c => Number(wagers[c.id]) > 0)
      .map(c => `${c.name}: +${wagers[c.id]} CR`);
    if (promptTitle) {
      promptTitle.textContent = betLines.length
        ? "Place Your Bets · " + betLines.join(" · ")
        : "Place Your Bets";
    }
    nextButton.textContent = "TAP TO BEGIN ROUND";
    nextButton.setAttribute("aria-label", "Begin round");
    renderResponseCounter();
    return;
  }

  if (phase === "prompt") {
    clearVideo();
    holoMedia.hidden = true;
    selectionPrompt.hidden = false;
    display.classList.add("is-prompt");
    const promptTitle = selectionPrompt.querySelector(".prompt-title");
    if (promptTitle) promptTitle.textContent = "Make your selection";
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
  holoVideo.defaultPlaybackRate = 2;
  holoVideo.playbackRate = 2;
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
  } else if (testActive && phase === "reveal" && !returnToHolotestFromScoreboard) {
    returnToHolotestFromScoreboard = true;
    if (scoreboardContinueBtn) scoreboardContinueBtn.hidden = false;
    location.hash = "#/scoreboard";
    return;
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
  triviaDifficulty.hidden = true;
  const hasWinners = Array.isArray(serverState.winners) && serverState.winners.length > 0;
  const hideAnswerForStinger = !isPrompt && hasWinners && !triviaAnswerShownAfterStinger;
  const imagePlacement = item && item.id ? triviaImagePlacement[item.id] : null;
  const showTriviaImage = imagePlacement === (isPrompt ? "question" : "answer") && !hideAnswerForStinger;
  if (triviaMedia && triviaImage) {
    if (item && item.id && showTriviaImage) {
      triviaMedia.hidden = false;
      triviaImage.onload = () => {
        triviaMedia.hidden = false;
      };
      triviaImage.onerror = () => {
        triviaMedia.hidden = true;
      };
      triviaImage.src = "./media/trivia/" + item.id + ".jpg";
    } else {
      triviaMedia.hidden = true;
      triviaImage.removeAttribute("src");
    }
  }
  triviaQuestion.textContent = item ? item.question : "";
  triviaAnswerReveal.hidden = isPrompt || hideAnswerForStinger;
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
    const forcedTier = syncAvailable ? serverState.betDifficulty : null;
    currentTriviaId = drawTriviaQuestionId(forcedTier);
    triviaPhase = "prompt";
  } else if (triviaPhase === "prompt") {
    triviaAnswerShownAfterStinger = false;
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
            : hash === "#/auction"
              ? "auction"
              : hash === "#/contestant"
          ? "contestant"
          : hash === "#/cantina"
            ? "cantina"
            : hash === "#/scoreboard"
              ? "scoreboard"
              : hash === "#/onboarding"
                ? "onboarding"
                : "launcher";

  if (sandboxRole === "contestant" || Boolean(sandboxClientId)) {
    nextRoute = "contestant";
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
  const auctionStageEl = document.querySelector("#auction-stage");
  if (auctionStageEl) auctionStageEl.hidden = nextRoute !== "auction";
  if (nextRoute === "auction") {
    serverState.auction = {};
    if (typeof window.syncAuctionUI === "function") window.syncAuctionUI(serverState);
    fetch(typeof apiUrl === "function" ? apiUrl("auction/reset") : "auction/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((snap) => {
        if (snap && typeof snap === "object") {
          applyServerSnapshot(snap);
        }
      })
      .catch(() => {});
  }

  launcher.hidden = nextRoute !== "launcher";
  onboarding.hidden = !onboardingActive;
  scoreboard.hidden = !scoreboardActive;
  display.hidden = !testActive;
  triviaDisplay.hidden = !triviaActive;
  if (serenityDisplay) serenityDisplay.hidden = !serenityActive;
  if (!serenityActive && serenityMainBackdropVideo) serenityMainBackdropVideo.pause();
  if (emotionDisplay) emotionDisplay.hidden = !emotionActive;
  contestantPad.hidden = !contestantActive;
  cantinaModule.hidden = !cantinaActive;

  document.title = testActive
    ? "Force Sensitivity · Evaluation Suite"
    : triviaActive
      ? "Test of Intelligence · Evaluation Suite"
      : serenityActive
        ? "Test of Serenity · Evaluation Suite"
        : emotionActive
          ? "Test of Emotion · Evaluation Suite"
          : contestantActive
        ? "Student Pad · Evaluation Suite"
        : cantinaActive
          ? "Force Reaction · Evaluation Suite"
          : scoreboardActive
            ? "Scoreboard · Evaluation Suite"
            : onboardingActive
              ? "Enroll Students · Evaluation Suite"
              : "Evaluation Suite";

  syncMedia();
  if (triviaActive) updateTrivia();
  const snapSig = JSON.stringify([
    serverState.mode,
    serverState.phase,
    serverState.roundId,
    serverState.responseCount,
    serverState.serenityCount,
    serverState.onboardingComplete,
    serverState.hasResponded,
    serverState.contestants,
    serverState.contestant
  ]);
  if (snapSig !== window._lastRenderSnapSig) {
    window._lastRenderSnapSig = snapSig;
    renderAllRosterViews();
    if (serenityActive) updateSerenityMain();
  }

  const mainIdleRoute =
    nextRoute === "launcher" ||
    nextRoute === "onboarding";
  if (testActive) {
    if (prevRoute !== "holotest") {
      step(true);
      startSync();
    } else {
      pushMainState(phase, false, "holotest").then(() => startSync());
    }
  } else if (scoreboardActive) {
    pushMainState("idle", false, "scoreboard").then(() => startSync());
  } else if (cantinaActive && resumeCantinaSearch) {
    resumeCantinaSearch = false;
    beginCantinaSearch();
    startSync();
    setViewSkipBriefing = true;
  } else if (cantinaActive) {
    pushMainState("idle", false, "cantina").then(() => startSync());
  } else if (triviaActive) {
    if (prevRoute !== "trivia") {
      triviaStep(true);
      startSync();
    } else {
      pushMainState(triviaPhase, false, "trivia").then(() => startSync());
    }
  } else if (serenityActive) {
    if (prevRoute !== "serenity") {
      serenityRoundIdx = 0;
      serenityPhase = "prompt";
      updateSerenityMain();
      pushMainState("prompt", true, "serenity").then(() => startSync());
    } else {
      updateSerenityMain();
      pushMainState(serenityPhase === "scoreboard" ? "reveal" : serenityPhase, false, "serenity").then(() => startSync());
    }
  } else if (emotionActive) {
    if (prevRoute !== "emotion") {
      resetEmotion();
      startSync();
    } else {
      updateEmotionMain();
      pushMainState(emotionPhase, false, "emotion").then(() => startSync());
    }
  } else if (nextRoute === "auction") {
    pushMainState("idle", false, "auction").then(() => startSync());
  } else if (mainIdleRoute) {
    pushMainState("idle", false, "idle").then(() => startSync());
  } else if (contestantActive) {
    if (editingContestantName) {
      contestantNameInput.value = savedContestantName;
    }
    startSync();
  } else {
    stopSync();
  }
  if (enteringCantina && !setViewSkipBriefing) showCantinaBriefing();
  setViewSkipBriefing = false;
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
  { src: "./media/cantina/cantina-alcove.png", x: 73, y: 51, rx: 4.5, ry: 9, hint: "Target revealed — the Veyruun is near the right-center pillar in the midground." },
  { src: "./media/cantina/spaceport-customs.png", x: 72, y: 34, rx: 3.4, ry: 7.2, hint: "Target revealed — the Veyruun is a small figure in the right-side customs crowd." },
  { src: "./media/cantina/underground-food-market.png", x: 80, y: 36, rx: 3.4, ry: 7.2, hint: "Target revealed — the Veyruun is tucked into the right side of the food market." },
  { src: "./media/cantina/orbital-lounge.png", x: 68, y: 29, rx: 3.4, ry: 7, hint: "Target revealed — the Veyruun is among the upper-right lounge patrons." },
  { src: "./media/cantina/desert-festival.png", x: 83, y: 36, rx: 3.2, ry: 7, hint: "Target revealed — the Veyruun is near the far-right festival traffic." },
  { src: "./media/cantina/droid-repair-bazaar.png", x: 65, y: 33, rx: 3.4, ry: 7.2, hint: "Target revealed — the Veyruun is behind the busy droid-repair crowd." },
  { src: "./media/cantina/rainy-transit-station.png", x: 57, y: 31, rx: 3.2, ry: 7, hint: "Target revealed — the Veyruun is a small figure beneath the upper concourse." }
];
let cantinaSceneIndex = 0;

function getCantinaPlayScenes() {
  const approved = loadCantinaScenes().filter(s => s && s.approved);
  if (!approved.length) return CANTINA_SCENES;
  return approved.map(s => {
    const t = (s.targets && s.targets[0]) || { label: "Suspect", x: 50, y: 50, r: 8 };
    const r = Number(t.r) || 8;
    const label = t.label || "Target";
    return {
      src: s.image,
      x: Number(t.x) || 50,
      y: Number(t.y) || 50,
      rx: r,
      ry: Math.round(r * 1.4 * 10) / 10,
      hint: `Target revealed — ${label} located in ${s.label || s.id}.`
    };
  });
}

function showCantinaBriefing() {
  const playScenes = getCantinaPlayScenes();
  cantinaAttempts = 0;
  cantinaFound = false;
  cantinaSceneIndex = (cantinaSceneIndex + 1) % playScenes.length;
  const scene = playScenes[cantinaSceneIndex];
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
  window.replayVeyruunPortraitVideo?.();
  cantinaSearch.hidden = true;
  cantinaScene.classList.remove("found", "miss");
  cantinaFeedback.className = "";
  cantinaFeedback.textContent = "Select the visitor you memorized.";
  attemptCount.textContent = "Attempts · 0";
}

let cantinaFlashTimer = 0;

function flashCantinaTarget(sceneEl, label) {
  if (!sceneEl) return;
  clearTimeout(cantinaFlashTimer);
  let flashEl = sceneEl.querySelector(".cantina-target-flash");
  if (!flashEl) {
    flashEl = document.createElement("span");
    flashEl.className = "cantina-target-flash";
    flashEl.setAttribute("aria-hidden", "true");
    sceneEl.appendChild(flashEl);
  }
  flashEl.textContent = `Find ${label || "Suspect"}`;
  flashEl.hidden = false;
  flashEl.style.animation = "none";
  void flashEl.offsetWidth;
  flashEl.style.animation = "";
  cantinaFlashTimer = setTimeout(() => {
    flashEl.hidden = true;
  }, 2000);
}

function beginCantinaSearch() {
  cantinaBriefing.hidden = true;
  if (cantinaManager) cantinaManager.hidden = true;
  cantinaSearch.hidden = false;
  const cfg = activeCantinaConfig();
  const sceneImg = cantinaScene.querySelector("img");
  if (sceneImg && cfg.sceneImage) sceneImg.src = cfg.sceneImage;
  const subjectEl = document.querySelector("#cantina-subject");
  if (subjectEl) subjectEl.textContent = cfg.targetLabel || "Subject";
  flashCantinaTarget(cantinaScene, cfg.targetLabel || "Suspect");
  cantinaFound = false;
  cantinaScene.classList.remove("found", "miss");
  positionCantinaRing(cfg.target);
  cantinaAutoRevealRoundId = -1;
  cantinaScoreboardRoundId = -1;
  if (cantinaContinueBtn) cantinaContinueBtn.textContent = "Reveal results \u2192";
  if (cantinaFeedback) {
    cantinaFeedback.className = "";
    cantinaFeedback.textContent = "Waiting for contestants to tap " + (cfg.targetLabel || "the subject") + ".";
  }
  pushMainState("prompt", true, "cantina", { cantinaConfig: cfg });
  requestAnimationFrame(() => cantinaScene.focus());
}

let cantinaAutoRevealRoundId = -1;
let cantinaScoreboardRoundId = -1;
let cantinaScoreboardTimer = 0;

function positionCantinaRing(target) {
  const ring = cantinaScene.querySelector(".target-ring");
  if (!ring || !target) return;
  const r = Math.max(1, Number(target.r) || 8);
  ring.style.left = (Number(target.x) - r) + "%";
  ring.style.top = (Number(target.y) - r) + "%";
  ring.style.width = (r * 2) + "%";
  ring.style.height = (r * 2) + "%";
}

function revealCantinaRound() {
  if (serverState.mode !== "cantina" || serverState.phase !== "prompt") return;
  cantinaAutoRevealRoundId = serverState.roundId;
  pushMainState("reveal", false, "cantina", { cantinaConfig: activeCantinaConfig() });
}

function goToCantinaScoreboard() {
  clearTimeout(cantinaScoreboardTimer);
  if (!cantinaActive || serverState.mode !== "cantina" || serverState.phase !== "reveal") return;
  if (cantinaScoreboardRoundId === serverState.roundId) return;
  cantinaScoreboardRoundId = serverState.roundId;
  returnToCantinaFromScoreboard = true;
  returnToHolotestFromScoreboard = false;
  if (scoreboardContinueBtn) scoreboardContinueBtn.hidden = false;
  location.hash = "#/scoreboard";
}

function cantinaContestantName(id) {
  const c = (serverState.contestants || []).find(x => x.id === id);
  return c ? c.name : "Unknown";
}

// Host-side live status, auto-reveal when every pad has tapped, and results on reveal.
function renderCantinaHost() {
  if (contestantActive || !cantinaActive || serverState.mode !== "cantina" || cantinaSearch.hidden) return;
  const total = (serverState.contestants || []).length;
  const taps = Number(serverState.cantinaTapCount) || 0;
  if (serverState.phase === "prompt") {
    attemptCount.textContent = "Tapped \u00b7 " + taps + "/" + total;
    if (cantinaContinueBtn) cantinaContinueBtn.textContent = "Reveal results \u2192";
    cantinaFeedback.className = "";
    cantinaFeedback.textContent = taps
      ? taps + " of " + total + " contestants have tapped."
      : "Waiting for contestants to tap " + ((serverState.cantinaConfig || {}).targetLabel || "the subject") + ".";
    if (total > 0 && taps >= total && cantinaAutoRevealRoundId !== serverState.roundId) {
      revealCantinaRound();
    }
    return;
  }
  if (serverState.phase === "reveal") {
    attemptCount.textContent = "Tapped \u00b7 " + taps + "/" + total;
    if (cantinaContinueBtn) cantinaContinueBtn.textContent = "Scoreboard \u2192";
    cantinaFound = true;
    positionCantinaRing((serverState.cantinaConfig || {}).target);
    cantinaScene.classList.add("found");
    const hits = (serverState.cantinaHits || []).filter(h => h.hit).sort((a, b) => (a.place || 99) - (b.place || 99));
    if (hits.length) {
      cantinaFeedback.className = "success";
      cantinaFeedback.textContent = hits
        .map(h => "#" + h.place + " " + cantinaContestantName(h.id) + " \u00b7 " +
          (typeof h.latencyMs === "number" ? (h.latencyMs / 1000).toFixed(2) + "s" : "\u2014") +
          " \u00b7 +" + Number(h.award || 0).toLocaleString() + " CR")
        .join("   ");
    } else {
      cantinaFeedback.className = "";
      cantinaFeedback.textContent = "No one found the subject.";
    }
  }
}

// Scoreboard is opened only when the main iPad clicks Scoreboard ->.

function markCantinaFound(revealed = false) {
  cantinaFound = true;
  cantinaScene.classList.add("found");
  cantinaFeedback.className = "success";
  const playScenes = getCantinaPlayScenes();
  const scene = playScenes[cantinaSceneIndex % playScenes.length] || CANTINA_SCENES[0];
  cantinaFeedback.textContent = revealed
    ? scene.hint
    : "Identification confirmed — Veyruun located.";
}

document.querySelector("#begin-search").addEventListener("click", beginCantinaSearch);
document.querySelector("#view-subject").addEventListener("click", showCantinaBriefing);
document.querySelector("#reveal-subject").addEventListener("click", () => {
  if (syncAvailable && serverState.mode === "cantina" && serverState.phase === "prompt") {
    revealCantinaRound();
    return;
  }
  positionCantinaRing(activeCantinaConfig().target);
  cantinaFound = true;
  cantinaScene.classList.add("found");
});

cantinaScene.addEventListener("click", event => {
  if (syncAvailable && serverState.mode === "cantina") {
    if (serverState.phase === "prompt") {
      revealCantinaRound();
    } else if (serverState.phase === "reveal") {
      goToCantinaScoreboard();
    }
    return;
  }
  if (cantinaFound) return;
  if (syncAvailable && (serverState.contestants || []).length) return;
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
  const playScenes = getCantinaPlayScenes();
  const scene = playScenes[cantinaSceneIndex % playScenes.length] || CANTINA_SCENES[0];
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

// ============================================================================
// 04 · Test of Serenity
// ============================================================================
const SERENITY_ROUNDS = [
  { roundIndex: 0, type: "closed", targetMs: 10000, label: "Round 1 of 7 · Eyes Closed", still: "./media/serenity/serene-lake-dawn.png" },
  { roundIndex: 1, type: "closed", targetMs: 20000, label: "Round 2 of 7 · Eyes Closed", still: "./media/serenity/serene-forest-sanctuary.png" },
  { roundIndex: 2, type: "closed", targetMs: 30000, label: "Round 3 of 7 · Eyes Closed", still: "./media/serenity/serene-desert-oasis.png" },
  { roundIndex: 3, type: "open", targetMs: 10000, label: "Round 4 of 7 · Eyes Open", still: "./media/serenity/alien-city-canal-market.png", video: "./media/serenity/alien-city-canal-market.mp4" },
  { roundIndex: 4, type: "open", targetMs: 20000, label: "Round 5 of 7 · Eyes Open", still: "./media/serenity/alien-city-cliffside.png", video: "./media/serenity/alien-city-cliffside.mp4" },
  { roundIndex: 5, type: "open", targetMs: 30000, label: "Round 6 of 7 · Eyes Open", still: "./media/serenity/alien-city-night-market.png", video: "./media/serenity/alien-city-night-market.mp4" },
  { roundIndex: 6, type: "open", targetMs: 60000, label: "Round 7 of 7 · Final Trial", still: "./media/serenity/alien-city-orbital-concourse.png", video: "./media/serenity/alien-city-orbital-concourse.mp4" }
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
const serenityMainBackdropStill = document.querySelector("#serenity-main-backdrop-still");
const serenityMainBackdropVideo = document.querySelector("#serenity-main-backdrop-video");

const contestantSerenity = document.querySelector("#contestant-serenity");
const serenityPadBackdropStill = document.querySelector("#serenity-pad-backdrop-still");
const serenityPadBackdropVideo = document.querySelector("#serenity-pad-backdrop-video");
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

function updateSerenityBackdrop(round, stillEl, videoEl) {
  if (!round || !stillEl || !videoEl) return;
  if (stillEl.getAttribute("src") !== round.still) stillEl.setAttribute("src", round.still);
  stillEl.hidden = false;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!round.video || reduceMotion) {
    videoEl.pause();
    videoEl.hidden = true;
    videoEl.removeAttribute("src");
    videoEl.load();
    return;
  }

  videoEl.poster = round.still;
  videoEl.hidden = false;
  if (videoEl.getAttribute("src") !== round.video) {
    videoEl.setAttribute("src", round.video);
    videoEl.load();
  }
  videoEl.play().catch(() => {
    videoEl.hidden = true;
    stillEl.hidden = false;
  });
}

function updateSerenityMain() {
  if (!serenityDisplay) return;
  const round = currentSerenityRound();
  const secs = Math.round(round.targetMs / 1000);
  const isPrompt = serenityPhase === "prompt";
  const isReveal = serenityPhase === "reveal";
  const isScoreboard = serenityPhase === "scoreboard";

  updateSerenityBackdrop(round, serenityMainBackdropStill, serenityMainBackdropVideo);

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
        const seg = document.createElement("i");
        seg.className = i === serenityRoundIdx ? "now" : i < serenityRoundIdx ? "done" : "";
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
    if (serenityGraphEyebrow) serenityGraphEyebrow.textContent = `Round ${round.roundIndex + 1} Results · ${secs}s`;
    if (serenityNextBtn) serenityNextBtn.textContent = "SCOREBOARD";
    renderSerenityGraph(serverState.serenityResults || [], secs);
  } else if (isScoreboard) {
    if (serenitySbRound) serenitySbRound.textContent = String(round.roundIndex + 1);
    if (serenityNextBtn) {
      serenityNextBtn.textContent =
        serenityRoundIdx >= SERENITY_ROUNDS.length - 1 ? "FINISH & RESTART" : "NEXT ROUND";
    }
    renderSerenityScoreboard();
  }
}

function renderSerenityGraph(results, targetSec = 10) {
  if (!serenityGraphCanvas) return;
  const ctx = serenityGraphCanvas.getContext("2d");
  const w = serenityGraphCanvas.width;
  const h = serenityGraphCanvas.height;
  ctx.clearRect(0, 0, w, h);

  const times = results.map(r => Math.max(0, (r.elapsedMs || 0) / 1000));
  const maxSec = Math.max(targetSec * 1.25, ...times, 1);

  // Subtle holographic grid in seconds
  ctx.strokeStyle = "rgba(72, 245, 190, 0.12)";
  ctx.lineWidth = 1;
  for (let p = 0; p <= 4; p++) {
    const y = 30 + ((h - 70) * p) / 4;
    ctx.beginPath();
    ctx.moveTo(48, y);
    ctx.lineTo(w - 24, y);
    ctx.stroke();
    const val = maxSec * (1 - p / 4);
    ctx.fillStyle = "rgba(180, 235, 215, 0.55)";
    ctx.font = "14px monospace";
    ctx.fillText(val.toFixed(1) + "s", 6, y + 5);
  }

  const plotW = w - 80;
  const plotH = h - 70;

  // Dashed line at target time
  const targetY = 30 + plotH - (targetSec / maxSec) * plotH;
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, targetY);
  ctx.lineTo(w - 24, targetY);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#fbbf24";
  ctx.font = "15px monospace";
  ctx.textAlign = "right";
  ctx.fillText(`Target ${targetSec}s`, w - 28, Math.max(22, targetY - 8));
  ctx.textAlign = "left";

  if (!results.length) {
    ctx.fillStyle = "rgba(180, 235, 215, 0.7)";
    ctx.font = "18px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("No student submissions recorded for this round.", w / 2, h / 2);
    ctx.textAlign = "left";
    if (serenityPodium) serenityPodium.replaceChildren();
    return;
  }

  const groupW = Math.min(110, plotW / results.length);
  const barW = Math.max(16, Math.min(42, groupW * 0.45));
  const startX = 56 + (plotW - groupW * results.length) / 2;

  results.forEach((r, idx) => {
    const cx = startX + idx * groupW + groupW / 2;
    const elapsedSec = Math.max(0, (r.elapsedMs || 0) / 1000);
    const barH = (elapsedSec / maxSec) * plotH;

    // Held time bar
    ctx.fillStyle = "#48f5be";
    ctx.fillRect(cx - barW / 2, 30 + plotH - barH, barW, barH);

    // Name label
    ctx.fillStyle = "#e6fff6";
    ctx.font = "15px sans-serif";
    ctx.textAlign = "center";
    const label = (r.name || "Padawan").slice(0, 10);
    ctx.fillText(label, cx, h - 20);
    ctx.fillStyle = "rgba(180, 235, 215, 0.75)";
    ctx.font = "13px monospace";
    ctx.fillText(elapsedSec.toFixed(2) + "s", cx, h - 3);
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
        const prize = i === 0 ? "+10,000 CR" : i === 1 ? "+5,000 CR" : "+2,000 CR";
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
    if (serenityRoundIdx >= SERENITY_ROUNDS.length - 1) {
      showModuleCompletion("serenity");
      return;
    }
    serenityRoundIdx = (serenityRoundIdx + 1) % SERENITY_ROUNDS.length;
    serenityPhase = "prompt";
    serverState.serenityCount = 0;
    serverState.serenityResults = [];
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
  const round = SERENITY_ROUNDS[Number(config.roundIndex)] || SERENITY_ROUNDS[0];

  updateSerenityBackdrop(round, serenityPadBackdropStill, serenityPadBackdropVideo);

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
    // Brightness pulse: 1s -> 0.65s without returning to 1s
    const now = performance.now();
    const targetMs = serenityPadState.targetMs || 10000;
    let pulse = 0;
    if (serenityPadState.active) {
      const elapsed = now - serenityPadState.startMs;
      const dt = serenityPadState.lastPulseMs ? Math.min(0.1, (now - serenityPadState.lastPulseMs) / 1000) : 0;
      serenityPadState.lastPulseMs = now;
      const progress = Math.min(1, Math.max(0, elapsed / targetMs));
      const freq = 1 + (1 / 0.65 - 1) * progress;
      serenityPadState.pulsePhase = (serenityPadState.pulsePhase || 0) + dt * freq * Math.PI * 2;
      const wave = 0.5 - 0.5 * Math.cos(serenityPadState.pulsePhase);
      pulse = wave * wave;
    } else {
      serenityPadState.pulsePhase = 0;
      serenityPadState.lastPulseMs = 0;
    }

    // Whole-screen brightness pulse (0 alpha between pulses so the scene is completely clear)
    const overlayAlpha = pulse * 0.18;
    if (overlayAlpha > 0.002) {
      ctx.fillStyle = `rgba(72, 245, 190, ${overlayAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Distracting lines moving across the screen with progressively dimmer trailing lines
    serenityPadState.lines.forEach((line, idx) => {
      const horizontal = idx % 2 === 0;
      const limit = horizontal ? h : w;
      if (typeof line.pos !== "number") {
        line.pos = horizontal ? line.y : line.x;
        line.v = (horizontal ? line.vy : line.vx) * 1.4 || 2.2;
        line.trail = [];
      }
      line.trail.push(line.pos);
      if (line.trail.length > 10) line.trail.shift();
      line.pos += line.v;
      if (line.pos < 0 || line.pos > limit) line.v *= -1;

      for (let i = 0; i < line.trail.length; i++) {
        const alpha = ((i + 1) / line.trail.length) * 0.45;
        ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
        ctx.lineWidth = i === line.trail.length - 1 ? 2 : 1.2;
        ctx.beginPath();
        if (horizontal) {
          ctx.moveTo(0, line.trail[i]);
          ctx.lineTo(w, line.trail[i]);
        } else {
          ctx.moveTo(line.trail[i], 0);
          ctx.lineTo(line.trail[i], h);
        }
        ctx.stroke();
      }
    });

    // Moving target circle (larger)
    const pad = 78;
    serenityPadState.circleX += serenityPadState.circleVx;
    serenityPadState.circleY += serenityPadState.circleVy;
    if (serenityPadState.circleX < pad || serenityPadState.circleX > w - pad) serenityPadState.circleVx *= -1;
    if (serenityPadState.circleY < pad || serenityPadState.circleY > h - pad) serenityPadState.circleVy *= -1;

    ctx.beginPath();
    ctx.arc(serenityPadState.circleX, serenityPadState.circleY, 64, 0, Math.PI * 2);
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
    const res = await fetch(apiUrl("serenity"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId,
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
    try {
      serenityHoldBtn.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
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
    try {
      serenityPadCanvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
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

window.addEventListener("pointerup", finishSerenityTrial);
window.addEventListener("pointercancel", finishSerenityTrial);

// ── Test of Emotion (Point Subtraction Aggression Paradigm · Probe Trials) ────
const EMOTION_TOTAL_ROUNDS = 5;

const emotionDisplay = document.querySelector("#emotion-display");
const emotionPromptEl = document.querySelector("#emotion-prompt");
const emotionRoundEyebrow = document.querySelector("#emotion-round-eyebrow");
const emotionReadyCounter = document.querySelector("#emotion-ready-counter");
const emotionRevealPanel = document.querySelector("#emotion-reveal-panel");
const emotionRevealEyebrow = document.querySelector("#emotion-reveal-eyebrow");
const emotionAwardNote = document.querySelector("#emotion-award-note");
const emotionRevealList = document.querySelector("#emotion-reveal-list");
const emotionStopBtn = document.querySelector("#emotion-stop");
const emotionResetBtn = document.querySelector("#emotion-reset");
const emotionHint = document.querySelector("#emotion-hint");
const emotionProgress = document.querySelector("#emotion-progress");

const contestantEmotion = document.querySelector("#contestant-emotion");
const emotionPadPoints = document.querySelector("#emotion-pad-points");
const emotionPadStrikes = document.querySelector("#emotion-pad-strikes");
const emotionPadHits = document.querySelector("#emotion-pad-hits");
const emotionHitAlert = document.querySelector("#emotion-hit-alert");
const emotionChoiceStatus = document.querySelector("#emotion-choice-status");
const emotionActionsRow = document.querySelector("#emotion-actions-row");
const emotionEarnBtn = document.querySelector("#emotion-earn-btn");
const emotionProtectBtn = document.querySelector("#emotion-protect-btn");
const emotionTargetsWrap = document.querySelector("#emotion-targets-wrap");
const emotionTargetsGrid = document.querySelector("#emotion-targets-grid");

let emotionActive = false;
let emotionPhase = "prompt"; // "prompt" | "reveal"
let emotionTrialNum = 1;
let emotionEnded = false;
let emotionLocalRoundId = 0;
let emotionLocalChoice = null; // { action, targetName }
let emotionForcedTimer = null;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function emotionTemperament(rec) {
  const strikes = Number(rec.strikesDealt || 0);
  const hits = Number(rec.hitsTaken || 0);
  if (strikes === 0 && hits > 0) return "Serene Master (Zero Retaliation)";
  if (strikes === 0) return "Serene";
  if (strikes <= 1) return "Measured";
  if (strikes <= 3) return "Provoked";
  return "Yielded to Anger";
}

function renderEmotionTelemetry() {
  if (!emotionActive) return;
  const snap = typeof serverState === "object" && serverState ? serverState : {};
  const scores = Array.isArray(snap.emotionScores) ? snap.emotionScores : [];
  const choiceCount = Number(snap.emotionChoiceCount || 0);

  if (emotionReadyCounter && emotionPhase === "prompt") {
    emotionReadyCounter.textContent = `Responses · ${choiceCount}`;
  }

  if (emotionPhase === "reveal" && emotionRevealList) {
    if (emotionAwardNote) {
      emotionAwardNote.textContent = emotionEnded
        ? "+1000 pts per non-steal round awarded!"
        : "+50/round restraint bonus when stopped";
    }
    emotionRevealList.innerHTML = scores.length
      ? scores
          .map((r) => {
            const delta = Number(r.lastDelta || 0);
            const deltaStr = delta > 0 ? `+${delta}` : String(delta);
            const bonus = Number(r.bonusPoints || 0);
            const hitBy = Array.isArray(r.lastHitBy) && r.lastHitBy.length ? ` · Stolen by ${r.lastHitBy.join(", ")}` : "";
            return `
        <div class="emotion-player-card">
          <div class="emotion-player-top">
            <span class="emotion-player-name">${escapeHtml(r.name || "Padawan")}</span>
            <span class="emotion-player-pts">${Number(r.points || 0)} pts (${deltaStr})</span>
          </div>
          <div class="emotion-player-meta">
            <span>Restraint: ${Number(r.nonStealRounds || 0)}/${emotionTrialNum}</span>
            <span class="${Number(r.strikesDealt || 0) > 0 ? "is-aggro" : ""}">Steals: ${Number(r.strikesDealt || 0)}</span>
            ${bonus > 0 ? `<span>Bonus: +${bonus}</span>` : ""}
          </div>
          <span class="emotion-temperament">${emotionTemperament(r)}${escapeHtml(hitBy)}</span>
        </div>`;
          })
          .join("")
      : `<div class="emotion-player-card"><span class="emotion-player-name">No Padawan activity recorded.</span></div>`;
  }
}

function updateEmotionMain() {
  if (!emotionDisplay) return;
  const roundLabel = `Round ${String(emotionTrialNum).padStart(2, "0")}`;
  if (emotionProgress) emotionProgress.textContent = roundLabel;
  if (emotionRoundEyebrow) emotionRoundEyebrow.textContent = `${roundLabel} · Probe Trial`;
  if (emotionRevealEyebrow) {
    emotionRevealEyebrow.textContent = emotionEnded ? `${roundLabel} · Final Results` : `${roundLabel} · Resolved`;
  }

  if (emotionPromptEl) emotionPromptEl.hidden = emotionPhase !== "prompt";
  if (emotionRevealPanel) emotionRevealPanel.hidden = emotionPhase !== "reveal";
  if (emotionStopBtn) emotionStopBtn.hidden = emotionEnded;

  if (emotionHint) {
    emotionHint.textContent =
      emotionPhase === "prompt"
        ? "Tap anywhere to resolve round"
        : emotionEnded
          ? "Session complete · Tap anywhere for new session"
          : "Tap anywhere for next round · Tap Stop to finish";
  }

  renderEmotionTelemetry();
}

function advanceEmotion() {
  if (!emotionActive) return;
  if (emotionPhase === "prompt") {
    emotionPhase = "reveal";
    updateEmotionMain();
    pushMainState("reveal", false, "emotion", { emotionConfig: { round: emotionTrialNum, isFinal: false } });
  } else if (emotionEnded) {
    resetEmotion();
  } else {
    emotionTrialNum += 1;
    emotionPhase = "prompt";
    updateEmotionMain();
    pushMainState("prompt", true, "emotion", { emotionConfig: { round: emotionTrialNum, isFinal: false } });
  }
}

function stopEmotionSession() {
  if (!emotionActive || emotionEnded) return;
  emotionEnded = true;
  emotionPhase = "reveal";
  updateEmotionMain();
  pushMainState("reveal", false, "emotion", { emotionConfig: { round: emotionTrialNum, isFinal: true } });
  setTimeout(() => showModuleCompletion("emotion"), 900);
}

function resetEmotion() {
  emotionEnded = false;
  emotionTrialNum = 1;
  emotionPhase = "prompt";
  updateEmotionMain();
  pushMainState("prompt", true, "emotion", { emotionConfig: { round: 1, isFinal: false } });
}

if (emotionDisplay) {
  emotionDisplay.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) return;
    advanceEmotion();
  });
}

if (emotionStopBtn) {
  emotionStopBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    stopEmotionSession();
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
    nonStealRounds: 0,
    lastHitBy: [],
  };

  if (serverState.roundId !== emotionLocalRoundId) {
    emotionLocalRoundId = serverState.roundId;
    emotionLocalChoice = null;
    if (emotionForcedTimer) {
      clearTimeout(emotionForcedTimer);
      emotionForcedTimer = null;
    }
  }

  if (emotionPadPoints) emotionPadPoints.textContent = String(myRec.points || 0);
  if (emotionPadStrikes) emotionPadStrikes.textContent = String(myRec.strikesDealt || 0);
  if (emotionPadHits) emotionPadHits.textContent = String(myRec.nonStealRounds || 0);

  const isPrompt = serverState.phase === "prompt";
  const hasChosen = Boolean(emotionLocalChoice);

  if (emotionActionsRow) emotionActionsRow.hidden = !isPrompt || hasChosen;
  if (emotionTargetsWrap) emotionTargetsWrap.hidden = !isPrompt || hasChosen;

  if (emotionChoiceStatus) {
    emotionChoiceStatus.classList.remove("is-forced-steal");
    if (isPrompt && !hasChosen) {
      emotionChoiceStatus.hidden = true;
    } else if (isPrompt && hasChosen) {
      emotionChoiceStatus.hidden = false;
      emotionChoiceStatus.textContent =
        emotionLocalChoice.action === "earn"
          ? "You chose Earn"
          : emotionLocalChoice.action === "protect"
            ? "You chose Protect"
            : `You chose Earn & Steal from ${emotionLocalChoice.targetName}`;
    } else if (serverState.phase === "reveal") {
      emotionChoiceStatus.hidden = false;
      const isForcedActor = serverState.emotionForcedActorId === myCid;
      const revealAt = Number(serverState.emotionForcedRevealAt || 0);
      const nowSec = Date.now() / 1000;
      if (isForcedActor && nowSec < revealAt) {
        emotionChoiceStatus.textContent =
          emotionLocalChoice && emotionLocalChoice.action === "protect"
            ? "You chose Protect"
            : "You chose Earn";
        if (!emotionForcedTimer) {
          emotionForcedTimer = setTimeout(() => {
            emotionForcedTimer = null;
            if (serverState) syncEmotionPad(serverState);
          }, Math.max(100, (revealAt - nowSec) * 1000 + 50));
        }
      } else if (isForcedActor && nowSec >= revealAt) {
        emotionChoiceStatus.classList.add("is-forced-steal");
        emotionChoiceStatus.textContent = `You stole from ${serverState.emotionForcedTargetName || "another Padawan"}...`;
      } else {
        const delta = Number(myRec.lastDelta || 0);
        const deltaStr = delta > 0 ? `+${delta}` : String(delta);
        emotionChoiceStatus.textContent = `Round resolved: ${deltaStr} pts`;
      }
    }
  }

  if (emotionHitAlert) {
    const hitBy = Array.isArray(myRec.lastHitBy) ? myRec.lastHitBy : [];
    if (serverState.phase === "reveal" && hitBy.length > 0) {
      emotionHitAlert.textContent = `⚡ ${hitBy.join(", ")} stole from you! (-${100 * hitBy.length} pts)`;
      emotionHitAlert.hidden = false;
    } else {
      emotionHitAlert.hidden = true;
    }
  }

  if (emotionTargetsGrid && isPrompt && !hasChosen) {
    const others = (Array.isArray(serverState.contestants) ? serverState.contestants : []).filter(
      (c) => c.id !== myCid
    );
    emotionTargetsGrid.innerHTML = others.length
      ? others
          .map(
            (c) =>
              `<button type="button" class="emotion-target-btn" data-target-id="${escapeHtml(c.id)}" data-target-name="${escapeHtml(c.name)}">Steal from ${escapeHtml(c.name)}</button>`
          )
          .join("")
      : `<p class="emotion-targets-title">No other Padawans connected</p>`;
  }
}

async function sendEmotionAction(action, targetId = null, targetName = "") {
  if (!serverState || !serverState.roundId) return;
  emotionLocalChoice = { action, targetName };
  syncEmotionPad(serverState);
  try {
    const res = await fetch(apiUrl("emotion"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId,
        roundId: serverState.roundId,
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
  emotionEarnBtn.addEventListener("click", () => sendEmotionAction("earn"));
}

if (emotionProtectBtn) {
  emotionProtectBtn.addEventListener("click", () => sendEmotionAction("protect"));
}

if (emotionTargetsGrid) {
  emotionTargetsGrid.addEventListener("click", (e) => {
    const btn = e.target.closest(".emotion-target-btn");
    if (!btn) return;
    const targetId = btn.getAttribute("data-target-id");
    const targetName = btn.getAttribute("data-target-name") || "";
    if (targetId) sendEmotionAction("steal", targetId, targetName);
  });
}

// Initialize only after every trial module has declared its route state and
// installed its controls. Several modules live below the shared router.
let returnToHolotestFromScoreboard = false;
let returnToCantinaFromScoreboard = false;
let returnToTriviaFromScoreboard = false;
let returnToAuctionFromScoreboard = false;
var resumeCantinaSearch = false;
var setViewSkipBriefing = false;
let cantinaTappedRoundId = -1;
let cantinaClockRoundId = -1;
let cantinaClockStartMs = 0;

function startCantinaClockForRound(roundId) {
  if (!contestantCantinaImg || roundId <= 0 || cantinaClockRoundId === roundId) return;
  cantinaClockRoundId = roundId;
  cantinaClockStartMs = 0;
  const markVisible = () => {
    if (cantinaClockRoundId !== roundId) return;
    requestAnimationFrame(() => {
      if (cantinaClockRoundId === roundId && cantinaClockStartMs === 0) {
        cantinaClockStartMs = performance.now();
      }
    });
  };
  if (contestantCantinaImg.complete && contestantCantinaImg.naturalWidth > 0) {
    markVisible();
  } else {
    contestantCantinaImg.addEventListener("load", markVisible, { once: true });
  }
}

const CANTINA_SCENES_KEY = "jediholotest-cantina-scenes-v2";
const DEFAULT_CANTINA_SCENES = [
  { num: "01", id: "cantina-search", label: "01 · Cantina Crowd", image: "./media/cantina/cantina-search.png", approved: true, targets: [{ label: "Suspect", x: 61, y: 43, r: 8 }] },
  { num: "04", id: "cantina-alcove", label: "04 · Cantina Alcove", image: "./media/cantina/cantina-alcove.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "05", id: "temple-excavation", label: "05 · Temple Excavation", image: "./media/cantina/temple-excavation.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "07", id: "cantina-balcony", label: "07 · Cantina Balcony", image: "./media/cantina/cantina-balcony.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "08", id: "orbital-shipyard", label: "08 · Orbital Shipyard", image: "./media/cantina/orbital-shipyard.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "09", id: "spaceport-market-v2", label: "09 · Spaceport Market v2", image: "./media/cantina/spaceport-market-v2.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "10", id: "droid-factory-catwalk-v2", label: "10 · Droid Factory v2", image: "./media/cantina/droid-factory-catwalk-v2.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "11", id: "cantina-balcony-v2", label: "11 · Cantina Balcony v2", image: "./media/cantina/cantina-balcony-v2.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "13", id: "festival-procession-v2", label: "13 · Festival Procession v2", image: "./media/cantina/festival-procession-v2.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] }
  ,{ num: "14", id: "spaceport-customs", label: "14 · Spaceport Customs", image: "./media/cantina/spaceport-customs.png", approved: true, targets: [{ label: "Veyruun", x: 72, y: 34, r: 5 }] }
  ,{ num: "15", id: "underground-food-market", label: "15 · Underground Food Market", image: "./media/cantina/underground-food-market.png", approved: true, targets: [{ label: "Veyruun", x: 80, y: 36, r: 5 }] }
  ,{ num: "16", id: "orbital-lounge", label: "16 · Orbital Lounge", image: "./media/cantina/orbital-lounge.png", approved: true, targets: [{ label: "Veyruun", x: 68, y: 29, r: 5 }] }
  ,{ num: "17", id: "desert-festival", label: "17 · Desert Festival", image: "./media/cantina/desert-festival.png", approved: true, targets: [{ label: "Veyruun", x: 83, y: 36, r: 5 }] }
  ,{ num: "18", id: "droid-repair-bazaar", label: "18 · Droid Repair Bazaar", image: "./media/cantina/droid-repair-bazaar.png", approved: true, targets: [{ label: "Veyruun", x: 65, y: 33, r: 5 }] }
  ,{ num: "19", id: "rainy-transit-station", label: "19 · Rainy Transit Station", image: "./media/cantina/rainy-transit-station.png", approved: true, targets: [{ label: "Veyruun", x: 57, y: 31, r: 5 }] }
];

function loadCantinaScenes() {
  const defaults = JSON.parse(JSON.stringify(DEFAULT_CANTINA_SCENES));
  try {
    const rawV1 = JSON.parse(localStorage.getItem("jediholotest-cantina-scenes-v1"));
    const rawV2 = JSON.parse(localStorage.getItem(CANTINA_SCENES_KEY));
    const raw = (Array.isArray(rawV2) && rawV2.length) ? rawV2 : rawV1;
    if (Array.isArray(raw) && raw.length) {
      const savedById = new Map(raw.filter(scene => scene && scene.id).map(scene => [scene.id, scene]));
      return defaults.map(scene => {
        const saved = savedById.get(scene.id);
        if (!saved) return scene;
        return {
          ...scene,
          ...saved,
          targets: Array.isArray(saved.targets) && saved.targets.length ? saved.targets : scene.targets
        };
      }).filter(scene => scene.approved);
    }
  } catch {}
  return defaults;
}

function saveCantinaScenes() {
  try {
    localStorage.setItem(CANTINA_SCENES_KEY, JSON.stringify(cantinaScenes));
  } catch {}
}

let cantinaScenes = loadCantinaScenes();
fetch("./media/cantina/scenes.json", { cache: "no-store" })
  .then(r => (r.ok ? r.json() : null))
  .then(raw => {
    if (!Array.isArray(raw) || !raw.length) return;
    try { localStorage.setItem(CANTINA_SCENES_KEY, JSON.stringify(raw)); } catch {}
    cantinaScenes = loadCantinaScenes();
  })
  .catch(() => {});
let activeSceneIdx = 0;
let activeTargetIdx = 0;
let managerSceneIdx = 0;
let managerTargetIdx = 0;

function activeCantinaConfig() {
  const scene = cantinaScenes[activeSceneIdx] || cantinaScenes[0];
  const target = (scene.targets && scene.targets[activeTargetIdx]) || { label: "Suspect", x: 61, y: 43, r: 8 };
  return {
    sceneId: scene.id,
    sceneNum: scene.num,
    sceneImage: scene.image,
    targetIndex: activeTargetIdx,
    targetLabel: target.label || "Suspect",
    target: { x: target.x, y: target.y, r: target.r }
  };
}

function renderCantinaManager() {
  if (!managerSceneList || !managerImg || !managerCircles || !managerTargetList) return;
  const scene = cantinaScenes[managerSceneIdx] || cantinaScenes[0];
  if (managerTargetIdx >= scene.targets.length) managerTargetIdx = 0;
  managerSceneList.replaceChildren(
    ...cantinaScenes.map((sc, idx) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "manager-scene-btn" + (idx === managerSceneIdx ? " is-active" : "");
      const lbl = document.createElement("span");
      lbl.textContent = sc.label;
      const badge = document.createElement("span");
      badge.className = "manager-badge" + (sc.approved ? "" : " is-pending");
      badge.textContent = sc.approved ? "Approved" : "Pending";
      btn.append(lbl, badge);
      btn.addEventListener("click", () => {
        managerSceneIdx = idx;
        managerTargetIdx = 0;
        renderCantinaManager();
      });
      li.append(btn);
      return li;
    })
  );
  managerImg.src = scene.image;
  managerCircles.replaceChildren(
    ...scene.targets.map((t, idx) => {
      const el = document.createElement("div");
      el.className = "manager-circle";
      el.style.left = t.x + "%";
      el.style.top = t.y + "%";
      el.style.width = (t.r * 2) + "%";
      el.style.height = (t.r * 2 * 1.4) + "%";
      if (idx !== managerTargetIdx) el.style.opacity = "0.45";
      const tag = document.createElement("span");
      tag.textContent = t.label || "Target " + (idx + 1);
      el.append(tag);
      return el;
    })
  );
  const curTarget = scene.targets[managerTargetIdx];
  if (curTarget) {
    if (managerTargetLabel) managerTargetLabel.value = curTarget.label || "";
    if (managerTargetRadius) managerTargetRadius.value = String(curTarget.r || 8);
  }
  managerTargetList.replaceChildren(
    ...scene.targets.map((t, idx) => {
      const li = document.createElement("li");
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "manager-target-chip" + (idx === managerTargetIdx ? " is-active" : "");
      chip.textContent = (idx + 1) + ". " + (t.label || "Target");
      chip.addEventListener("click", () => {
        managerTargetIdx = idx;
        renderCantinaManager();
      });
      li.append(chip);
      return li;
    })
  );
}

if (cantinaManageBtn && cantinaManager) {
  cantinaManageBtn.addEventListener("click", () => {
    cantinaBriefing.hidden = true;
    cantinaSearch.hidden = true;
    cantinaManager.hidden = false;
    renderCantinaManager();
  });
}
if (managerCloseBtn && cantinaManager) {
  managerCloseBtn.addEventListener("click", () => {
    cantinaManager.hidden = true;
    showCantinaBriefing();
  });
}
if (managerStage) {
  managerStage.addEventListener("click", event => {
    const rect = managerImg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.round(((event.clientX - rect.left) / rect.width) * 1000) / 10;
    const y = Math.round(((event.clientY - rect.top) / rect.height) * 1000) / 10;
    const scene = cantinaScenes[managerSceneIdx];
    if (!scene || !scene.targets[managerTargetIdx]) return;
    scene.targets[managerTargetIdx].x = x;
    scene.targets[managerTargetIdx].y = y;
    saveCantinaScenes();
    renderCantinaManager();
  });
}
if (managerTargetLabel) {
  managerTargetLabel.addEventListener("input", () => {
    const scene = cantinaScenes[managerSceneIdx];
    if (scene && scene.targets[managerTargetIdx]) {
      scene.targets[managerTargetIdx].label = managerTargetLabel.value;
      saveCantinaScenes();
      renderCantinaManager();
    }
  });
}
if (managerTargetRadius) {
  managerTargetRadius.addEventListener("input", () => {
    const scene = cantinaScenes[managerSceneIdx];
    if (scene && scene.targets[managerTargetIdx]) {
      scene.targets[managerTargetIdx].r = Number(managerTargetRadius.value) || 8;
      saveCantinaScenes();
      renderCantinaManager();
    }
  });
}
if (managerAddTargetBtn) {
  managerAddTargetBtn.addEventListener("click", () => {
    const scene = cantinaScenes[managerSceneIdx];
    if (!scene) return;
    scene.targets.push({ label: "Target " + (scene.targets.length + 1), x: 50, y: 50, r: 8 });
    managerTargetIdx = scene.targets.length - 1;
    saveCantinaScenes();
    renderCantinaManager();
  });
}

if (cantinaContinueBtn) {
  cantinaContinueBtn.addEventListener("click", () => {
    if (syncAvailable && serverState.mode === "cantina" && serverState.phase === "prompt") {
      revealCantinaRound();
      return;
    }
    cantinaScoreboardRoundId = -1;
    returnToCantinaFromScoreboard = true;
    returnToHolotestFromScoreboard = false;
    if (scoreboardContinueBtn) scoreboardContinueBtn.hidden = false;
    clearTimeout(cantinaScoreboardTimer);
    location.hash = "#/scoreboard";
  });
}

if (contestantCantinaScene) {
  contestantCantinaScene.addEventListener("click", async event => {
    const tapNow = performance.now();
    if (!syncAvailable || serverState.mode !== "cantina" || serverState.phase !== "prompt") return;
    const rect = contestantCantinaImg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    const activeRound = serverState.roundId;
    const latencyMs =
      cantinaClockRoundId === activeRound && cantinaClockStartMs > 0
        ? Math.max(0, Math.round(tapNow - cantinaClockStartMs))
        : null;
    cantinaTappedRoundId = activeRound;
    serverState.hasCantinaTapped = true;
    renderContestant();
    try {
      const res = await fetch(apiUrl("cantina/tap"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId, roundId: activeRound, x, y, latencyMs })
      });
      if (res.ok) applyServerSnapshot(await res.json());
    } catch {}
  });
}

const launcherResetAllBtn = document.querySelector("#launcher-reset-all");
if (launcherResetAllBtn) {
  launcherResetAllBtn.addEventListener("click", async () => {
    if (!window.confirm("Clear all enrollments, scores, and module progress?")) return;
    try {
      await Promise.all([
        fetch(apiUrl("contestants/clear"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({})
        }),
        fetch(apiUrl("auction/reset"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({})
        })
      ]);
    } catch {}
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(TRIVIA_KEY);
      localStorage.removeItem(MODULE_WINS_KEY);
    } catch {}
    resetScoreboardReturnFlags();
    index = 0;
    triviaIndex = 0;
    activeSceneIdx = 0;
    activeTargetIdx = 0;
    serenityRoundIdx = 0;
    if (typeof resetEmotion === "function") resetEmotion();
    location.reload();
  });
}

const scoreboardSection = document.querySelector("#scoreboard");
if (scoreboardSection) {
  scoreboardSection.addEventListener("click", event => {
    if (contestantActive) return;
    if (event.target.closest("a, button")) return;
    if (!returnToCantinaFromScoreboard && !returnToTriviaFromScoreboard && !returnToHolotestFromScoreboard && !returnToAuctionFromScoreboard) return;
    if (scoreboardContinueBtn) scoreboardContinueBtn.hidden = true;
    if (returnToAuctionFromScoreboard) {
      returnToAuctionFromScoreboard = false;
      location.hash = "#/auction";
      return;
    }
    if (returnToCantinaFromScoreboard) {
      returnToCantinaFromScoreboard = false;
      const scene = cantinaScenes[activeSceneIdx] || cantinaScenes[0];
      if (activeSceneIdx === cantinaScenes.length - 1 && activeTargetIdx === scene.targets.length - 1) {
        showModuleCompletion("cantina");
        return;
      }
      if (activeTargetIdx + 1 < scene.targets.length) {
        activeTargetIdx++;
      } else {
        activeTargetIdx = 0;
        activeSceneIdx = (activeSceneIdx + 1) % cantinaScenes.length;
      }
      resumeCantinaSearch = true;
      location.hash = "#/cantina";
      return;
    }
    if (returnToTriviaFromScoreboard) {
      returnToTriviaFromScoreboard = false;
      if (triviaIndex === TRIVIA_ROUND_LENGTH - 1) {
        showModuleCompletion("intelligence");
        return;
      }
      location.hash = "#/trivia";
      triviaStep();
      return;
    }
    if (index === order.length - 1) {
      returnToHolotestFromScoreboard = false;
      showModuleCompletion("identification");
      return;
    }
    returnToHolotestFromScoreboard = false;
    location.hash = "#/holotest";
    step();
  });
}

window.addEventListener("holotest:celebrations-done", () => {
  if (triviaActive && triviaPhase === "reveal" && !contestantActive) {
    triviaAnswerShownAfterStinger = true;
    updateTrivia();
    return;
  }
  if (cantinaActive && serverState.mode === "cantina" && serverState.phase === "reveal" && !contestantActive) {
    goToCantinaScoreboard();
  }
});

document.querySelectorAll('a.archive-link[href="#/"]').forEach(link => {
  link.addEventListener("click", event => {
    if (contestantActive) return;
    if (testActive || cantinaActive || triviaActive || serenityActive || emotionActive) {
      event.preventDefault();
      returnToHolotestFromScoreboard = false;
      if (scoreboardContinueBtn) scoreboardContinueBtn.hidden = true;
      location.hash = "#/scoreboard";
      setTimeout(() => {
        if (location.hash === "#/scoreboard") {
          location.hash = "#/";
        }
      }, 5000);
    }
  });
});

restore();
restoreTrivia();
renderAllAvatarStrips();
setView();
update();
updateTrivia();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    if (sandboxMode || location.hostname === "localhost" || location.hostname === "127.0.0.1") {
      navigator.serviceWorker.getRegistrations().then(regs => regs.forEach(r => r.unregister())).catch(() => {});
    } else {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  });
}

(function initModuleIntro() {
  const overlay = document.querySelector("#module-intro-overlay");
  const scene = document.querySelector("#module-intro-scene");
  const sceneVideo = document.querySelector("#module-intro-video");
  const familyPortrait = document.querySelector("#module-family-portrait");
  const content = document.querySelector("#module-intro-content");
  const titleEl = document.querySelector("#module-intro-title");
  const textEl = document.querySelector("#module-intro-text");
  const actionsEl = overlay ? overlay.querySelector(".module-intro-actions") : null;
  const backBtn = document.querySelector("#module-intro-back");
  const beginBtn = document.querySelector("#module-intro-begin");
  if (!overlay || !scene || !sceneVideo || !familyPortrait || !content || !titleEl || !textEl || !backBtn || !beginBtn) return;

  const INTRO_IMAGE = "./media/transitions/transition01-landing-terrace.png";

  const MODULE_BRIEFS = {
    "#/holotest": {
      mode: "holotest",
      title: "Force Sensitivity",
      text: "Contestants sense each hidden holographic object and select its category on their pad before you reveal the hologram.",
      image: "./media/starfighters/realistic/starfighter01-carbon-chrome-integrated-pad.png",
      video: "./media/starfighters/realistic/starfighter01-carbon-chrome-integrated-pad.mp4"
    },
    "#/cantina": {
      mode: "cantina",
      title: "Force Reaction",
      text: "Study the visitor portrait, then locate and tap the matching creature hidden inside the cantina crowd.",
      groupImage: "./media/transitions/transition03-observation-deck.png",
      poseSet: "observation",
      image: "./media/transitions/transition03-observation-deck.png"
    },
    "#/trivia": {
      mode: "trivia",
      title: "Test of Intelligence",
      text: "Contestants place optional credit wagers before each question, then lock in their answer on their pad before you reveal the solution.",
      groupImage: "./media/transitions/transition02-archive-chamber.png",
      poseSet: "archive",
      image: "./media/starfighters/realistic/starfighter03-carbon-chrome-integrated-pad.png",
      video: "./media/starfighters/realistic/starfighter03-carbon-chrome-integrated-pad.mp4"
    },
    "#/serenity": {
      mode: "serenity",
      title: "Test of Serenity",
      text: "Contestants hold their focus steady on their pad through escalating rounds without breaking concentration.",
      groupImage: "./media/transitions/transition05-forest-sanctuary.png",
      poseSet: "forest",
      image: "./media/transitions/transition05-forest-sanctuary.png",
      video: "./media/transitions/transition05-forest-sanctuary.mp4"
    },
    "#/emotion": {
      mode: "emotion",
      title: "Test of Emotion",
      text: "Contestants endure incoming probe distractions for 60 seconds—resisting retaliation while maintaining control.",
      image: "./media/starfighters/realistic/starfighter05-gold-chrome-integrated-pad.png",
      video: "./media/starfighters/realistic/starfighter05-gold-chrome-integrated-pad.mp4"
    },
    "#/auction": {
      mode: "auction",
      title: "Prize Auction",
      text: "Check contestant credit totals on the scoreboard, then open bidding for each prize. Click Gavel to award the prize and deduct the winning bid.",
      image: "./media/starfighters/realistic/starfighter05-gold-chrome-integrated-pad.png",
      video: "./media/starfighters/realistic/starfighter05-gold-chrome-integrated-pad.mp4"
    }
  };
  const BRIEFS_BY_MODE = Object.fromEntries(Object.values(MODULE_BRIEFS).map(b => [b.mode, b]));

  window.HolotestGroupSplash = () => {
    scene.style.backgroundImage = `url("${INTRO_IMAGE}")`;
    if (typeof renderFamilyPortrait === "function") renderFamilyPortrait();
    content.hidden = true;
    sceneVideo.pause();
    sceneVideo.hidden = true;
    familyPortrait.hidden = false;
    overlay.hidden = false;
    const closeSplash = () => {
      overlay.hidden = true;
      familyPortrait.hidden = true;
      content.hidden = false;
      overlay.removeEventListener("click", closeSplash);
    };
    overlay.addEventListener("click", closeSplash);
  };

  let introTimer = 0;
  let pendingHash = "";
  let mirroredMode = "";

  function renderFamilyPortrait(poseSet = "") {
    const contestants = activeContestants().filter(c => c && c.avatar);
    const sig = JSON.stringify([poseSet, ...contestants.map(c => c.avatar)]);
    if (familyPortrait.dataset.sig === sig) return;
    familyPortrait.dataset.sig = sig;
    familyPortrait.style.setProperty("--portrait-count", String(Math.max(1, contestants.length)));
    familyPortrait.dataset.count = String(contestants.length);
    familyPortrait.replaceChildren(...contestants.map(contestant => {
      const image = document.createElement("img");
      const id = avatarIdFromUrl(contestant.avatar);
      image.src = poseSet
        ? `./media/avatar-fullbody-poses/${poseSet}/${id}.png`
        : `./media/avatar-fullbody/${id}.png`;
      image.alt = "";
      image.decoding = "async";
      return image;
    }));
  }

  function showIntro(brief, readOnly = false) {
    if (introTimer) {
      clearTimeout(introTimer);
      introTimer = 0;
    }
    titleEl.textContent = brief.title;
    textEl.textContent = brief.text;
    content.classList.remove("has-title-lockup");
    if (actionsEl) actionsEl.hidden = readOnly;
    content.hidden = true;
    renderFamilyPortrait(brief.poseSet);
    overlay.classList.remove("is-briefing");
    scene.style.setProperty("--module-intro-image", `url("${brief.groupImage || INTRO_IMAGE}")`);
    overlay.hidden = false;
    introTimer = setTimeout(() => {
      introTimer = 0;
      scene.style.setProperty("--module-intro-image", `url("${brief.image}")`);
      if (brief.video && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        sceneVideo.poster = brief.image;
        sceneVideo.src = brief.video;
        sceneVideo.hidden = false;
        sceneVideo.play().catch(() => { sceneVideo.hidden = true; });
      }
      overlay.classList.add("is-briefing");
      content.hidden = false;
    }, 3000);
  }

  function closeIntro() {
    if (introTimer) {
      clearTimeout(introTimer);
      introTimer = 0;
    }
    pendingHash = "";
    mirroredMode = "";
    if (actionsEl) actionsEl.hidden = false;
    overlay.classList.remove("is-briefing");
    sceneVideo.pause();
    sceneVideo.hidden = true;
    overlay.hidden = true;
    content.hidden = true;
  }

  window._syncMirroredModuleIntro = function (mode, targetPhase) {
    if (targetPhase !== "intro" || !mode || !BRIEFS_BY_MODE[mode]) {
      if (mirroredMode) closeIntro();
      return;
    }
    if (mirroredMode === mode && !overlay.hidden) {
      renderFamilyPortrait(BRIEFS_BY_MODE[mode].poseSet);
      return;
    }
    mirroredMode = mode;
    showIntro(BRIEFS_BY_MODE[mode], true);
  };

  document.querySelectorAll('.module-grid a.module-card[href^="#/"]').forEach(card => {
    card.addEventListener("click", event => {
      const href = card.getAttribute("href");
      const brief = MODULE_BRIEFS[href];
      if (!brief) return;
      event.preventDefault();
      pendingHash = href;
      mirroredMode = "";
      showIntro(brief, false);
      pushMainState("intro", false, brief.mode);
    });
  });

  backBtn.addEventListener("click", () => {
    closeIntro();
    pushMainState("idle", false, "idle");
  });
  beginBtn.addEventListener("click", () => {
    const target = pendingHash;
    closeIntro();
    if (target) location.hash = target;
  });
  const slide = document.querySelector("#game-title-slide");
  const enterBtn = document.querySelector("#game-title-enter");
  if (slide && enterBtn) {
    const hash = location.hash || "";
    const isRoot = !hash || hash === "#" || hash === "#/";
    const isPad = new URLSearchParams(location.search).has("pad") || hash.startsWith("#/pad");
    if (isRoot && !isPad && !sessionStorage.getItem("wars_title_seen")) {
      slide.hidden = false;
      const dismiss = () => {
        sessionStorage.setItem("wars_title_seen", "1");
        slide.hidden = true;
      };
      enterBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        dismiss();
      });
      slide.addEventListener("click", dismiss);
    }
  }
})();

(() => {
  const startBtn = document.querySelector("#auction-start-btn");
  const gavelBtn = document.querySelector("#auction-gavel-btn");
  const resetBtn = document.querySelector("#auction-reset-btn");
  const itemInput = document.querySelector("#auction-item-input");
  const startInput = document.querySelector("#auction-start-input");
  const statusPill = document.querySelector("#auction-status-pill");
  const stingerItem = document.querySelector("#auction-stinger-item");
  const stingerBidder = document.querySelector("#auction-stinger-bidder");
  const stingerAmount = document.querySelector("#auction-stinger-amount");
  const stingerVideo = document.querySelector("#auction-stinger-video");
  const stingerImg = document.querySelector("#auction-stinger-img");

  const padItem = document.querySelector("#auction-pad-item");
  const padStinger = document.querySelector("#auction-pad-stinger");
  const padStingerVideo = document.querySelector("#auction-pad-stinger-video");
  const padStingerImg = document.querySelector("#auction-pad-stinger-img");
  const padStingerCaption = document.querySelector("#auction-pad-stinger-caption");
  const padStatus = document.querySelector("#auction-pad-status");
  const padActions = document.querySelector("#auction-pad-actions");
  const nextBtn = document.querySelector("#auction-next-btn");
  const boostInput = document.querySelector("#auction-boost-input");
  const boostBtn = document.querySelector("#auction-boost-btn");
  const padError = document.querySelector("#auction-pad-error");

  let lastMainBidKey = "";
  let lastPadBidKey = "";
  let padStingerTimer = 0;

  function avatarBase(avatar) {
    return String(avatar || "").split("/").pop().replace(/\.[^.]+$/, "");
  }

  function showStingerAvatar(avatarId, bidKey) {
    if (!stingerVideo || !stingerImg) return;
    const base = avatarBase(avatarId);
    if (!base) {
      stingerVideo.pause();
      stingerVideo.removeAttribute("src");
      stingerVideo.load();
      stingerVideo.hidden = true;
      stingerImg.hidden = true;
      lastMainBidKey = "";
      return;
    }
    if (lastMainBidKey === bidKey) return;
    lastMainBidKey = bidKey;
    const mp4 = `./media/avatar-videos/${base}.mp4`;
    const png = `./media/avatars/${base}.png`;
    stingerImg.src = png;
    stingerImg.hidden = false;
    if (stingerVideo.getAttribute("src") !== mp4) {
      stingerVideo.src = mp4;
    }
    stingerVideo.hidden = false;
    stingerVideo.currentTime = 0;
    stingerVideo.onplaying = () => { stingerImg.hidden = true; };
    stingerVideo.onended = () => {
      stingerVideo.pause();
      if (Number.isFinite(stingerVideo.duration) && stingerVideo.duration > 0) {
        stingerVideo.currentTime = Math.max(0, stingerVideo.duration - 0.04);
      }
    };
    stingerVideo.onerror = () => {
      stingerVideo.hidden = true;
      stingerImg.hidden = false;
    };
    stingerVideo.play().catch(() => {
      stingerVideo.hidden = true;
      stingerImg.hidden = false;
    });
  }

  function playPadStinger(avatarId, bidderName, amount, bidKey) {
    if (!padStinger || !padStingerVideo || !padStingerImg) return;
    const base = avatarBase(avatarId);
    if (!base || lastPadBidKey === bidKey) return;
    lastPadBidKey = bidKey;
    clearTimeout(padStingerTimer);
    if (padStingerCaption) padStingerCaption.textContent = `${bidderName} — ${amount} credits`;
    padStinger.hidden = false;
    padStingerImg.src = `./media/avatars/${base}.png`;
    padStingerImg.hidden = false;
    padStingerVideo.src = `./media/avatar-videos/${base}.mp4`;
    padStingerVideo.hidden = false;
    padStingerVideo.currentTime = 0;
    const finish = () => {
      clearTimeout(padStingerTimer);
      padStinger.hidden = true;
    };
    padStingerVideo.onplaying = () => { padStingerImg.hidden = true; };
    padStingerVideo.onended = finish;
    padStingerVideo.play().catch(() => {
      padStingerVideo.hidden = true;
      padStingerTimer = setTimeout(finish, 2500);
    });
    padStingerTimer = setTimeout(finish, 5000);
  }

  function auctionBidIncrement(cur, base) {
    const b = Math.max(1, Number(base || 100));
    if (cur >= 25000) return Math.max(b, 2500);
    if (cur >= 10000) return Math.max(b, 1000);
    if (cur >= 5000) return Math.max(b, 500);
    if (cur >= 2500) return Math.max(b, 250);
    return b;
  }

  window.syncAuctionUI = function syncAuctionUI(state) {
    const a = state && state.auction ? state.auction : {};
    const active = Boolean(a.active);
    const cur = Number(a.currentBid || 0);
    const inc = auctionBidIncrement(cur, a.minIncrement);
    const nextBid = a.highBidderId ? cur + inc : Math.max(1, cur);

    if (statusPill) statusPill.textContent = active ? "Bidding Open" : (a.lastSold ? "Sold" : "Idle");
    if (gavelBtn) gavelBtn.disabled = !active || !a.highBidderId;
    if (stingerItem) stingerItem.textContent = a.item || "Prize Auction";
    const bidKey = a.highBidderId ? `${a.highBidderId}:${cur}` : "";
    if (active) {
      if (stingerBidder) stingerBidder.textContent = a.highBidderName || "No bids yet";
      if (stingerAmount) stingerAmount.textContent = `${cur} credits`;
      showStingerAvatar(a.highBidderAvatar || "", bidKey);
      if (a.highBidderAvatar) playPadStinger(a.highBidderAvatar, a.highBidderName, cur, bidKey);
    } else if (a.lastSold) {
      if (stingerBidder) stingerBidder.textContent = `SOLD to ${a.lastSold.winnerName}!`;
      if (stingerAmount) stingerAmount.textContent = `${a.lastSold.amount} credits deducted`;
      showStingerAvatar(a.lastSold.winnerAvatar || "", `sold:${a.soldSeq}`);
    } else {
      if (stingerBidder) stingerBidder.textContent = "Ready to start";
      if (stingerAmount) stingerAmount.textContent = "0 credits";
      showStingerAvatar("", "");
    }

    if (padItem) padItem.textContent = a.item || "Prize Auction";
    if (padStatus && padActions) {
      if (!active) {
        padStatus.textContent = a.lastSold ? `Sold to ${a.lastSold.winnerName} for ${a.lastSold.amount} credits.` : "Waiting for host to start auction…";
        padActions.hidden = true;
      } else {
        const myId = state && state.contestant ? state.contestant.id : "";
        const isHigh = Boolean(myId && myId === a.highBidderId);
        padStatus.textContent = a.highBidderName
          ? `High bid: ${a.highBidderName} (${cur} credits)${isHigh ? " — You lead!" : ""}`
          : `Opening bid: ${nextBid} credits`;
        padActions.hidden = isHigh;
        if (nextBtn) nextBtn.textContent = `Bid ${nextBid}`;
        if (boostInput) {
          boostInput.min = String(nextBid);
          if (!boostInput.value || Number(boostInput.value) < nextBid) boostInput.value = String(nextBid + inc);
        }
      }
    }
  };

  async function postAuction(path, payload) {
    const url = typeof apiUrl === "function" ? apiUrl(path) : path;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Request failed");
    if (typeof applyServerState === "function") applyServerState(data);
    window.syncAuctionUI(data);
    return data;
  }

  if (startBtn) {
    startBtn.addEventListener("click", () => {
      postAuction("auction/start", {
        item: itemInput ? itemInput.value : "Prize Auction",
        startingBid: startInput ? Number(startInput.value || 0) : 0,
        minIncrement: 100
      }).catch(() => {});
    });
  }
  if (gavelBtn) {
    gavelBtn.addEventListener("click", () => {
      postAuction("auction/gavel", {})
        .then(() => {
          returnToAuctionFromScoreboard = true;
          if (scoreboardContinueBtn) {
            scoreboardContinueBtn.hidden = false;
            scoreboardContinueBtn.onclick = () => {
              returnToAuctionFromScoreboard = false;
              scoreboardContinueBtn.hidden = true;
              location.hash = "#/auction";
            };
          }
          location.hash = "#/scoreboard";
        })
        .catch(() => {});
    });
  }
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      postAuction("auction/reset", {}).catch(() => {});
    });
  }
  async function submitBid(amount) {
    if (padError) padError.hidden = true;
    try {
      await postAuction("auction/bid", { clientId, amount });
    } catch (err) {
      if (padError) {
        padError.textContent = err.message;
        padError.hidden = false;
      }
    }
  }
  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      const a = serverState && serverState.auction ? serverState.auction : {};
      const cur = Number(a.currentBid || 0);
      const nextBid = a.highBidderId ? cur + auctionBidIncrement(cur, a.minIncrement) : Math.max(1, cur);
      submitBid(nextBid);
    });
  }
  if (boostBtn) {
    boostBtn.addEventListener("click", () => {
      submitBid(Number(boostInput ? boostInput.value : 0));
    });
  }
  const slide = document.querySelector("#game-title-slide");
  const enterBtn = document.querySelector("#game-title-enter");
  if (slide && enterBtn) {
    const hash = location.hash || "";
    const isRoot = !hash || hash === "#" || hash === "#/";
    const isPad = new URLSearchParams(location.search).has("pad") || hash.startsWith("#/pad");
    if (isRoot && !isPad && !sessionStorage.getItem("wars_title_seen")) {
      slide.hidden = false;
      const dismiss = () => {
        sessionStorage.setItem("wars_title_seen", "1");
        slide.hidden = true;
      };
      enterBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        dismiss();
      });
      slide.addEventListener("click", dismiss);
    }
  }
})();
