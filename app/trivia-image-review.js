"use strict";

const STORAGE_KEY = "holotest-trivia-image-review-v1";
const liveQuestions = Array.isArray(window.TRIVIA_BANK) ? window.TRIVIA_BANK : [];
const elements = {
  workspace: document.querySelector("#workspace"),
  error: document.querySelector("#load-error"),
  image: document.querySelector("#question-image"),
  id: document.querySelector("#question-id"),
  tier: document.querySelector("#question-tier"),
  position: document.querySelector("#queue-position"),
  question: document.querySelector("#question-text"),
  choices: document.querySelector("#choice-list"),
  answer: document.querySelector("#answer-text"),
  yes: document.querySelector("#decision-yes"),
  no: document.querySelector("#decision-no"),
  questionPlacement: document.querySelector("#placement-question"),
  answerPlacement: document.querySelector("#placement-answer"),
  placementGroup: document.querySelector(".placement-group"),
  previous: document.querySelector("#previous-item"),
  next: document.querySelector("#next-item"),
  queue: document.querySelector("#question-queue"),
  progressCount: document.querySelector("#progress-count"),
  progressDetail: document.querySelector("#progress-detail"),
  progress: document.querySelector("#review-progress"),
  saveStatus: document.querySelector("#save-status")
};

let questions = [];
let reviews = loadReviews();
let currentId = null;
let filter = "all";

function loadReviews() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

function saveReviews() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews));
    elements.saveStatus.textContent = "Saved on this device.";
  } catch {
    elements.saveStatus.textContent = "Could not save locally. Export JSON before leaving.";
  }
}

function sortQuestions(items) {
  const tierOrder = { e: 0, m: 1, d: 2, x: 3 };
  return items.sort((a, b) => {
    const aPrefix = a.id.charAt(0);
    const bPrefix = b.id.charAt(0);
    return (tierOrder[aPrefix] - tierOrder[bPrefix]) || a.id.localeCompare(b.id, undefined, { numeric: true });
  });
}

function getVisibleQuestions() {
  return questions.filter(item => {
    const decision = reviews[item.id]?.decision;
    if (filter === "pending") return !decision;
    if (filter === "yes" || filter === "no") return decision === filter;
    return true;
  });
}

function ensureCurrentVisible() {
  const visible = getVisibleQuestions();
  if (!visible.some(item => item.id === currentId)) currentId = visible[0]?.id || null;
  return visible;
}

function setReview(part, value) {
  if (!currentId) return;
  reviews[currentId] = { ...reviews[currentId], [part]: value, updatedAt: new Date().toISOString() };
  if (part === "decision" && value === "no") reviews[currentId].placement = null;
  saveReviews();
  render();
}

function updateProgress() {
  const reviewed = questions.filter(item => reviews[item.id]?.decision).length;
  const yes = questions.filter(item => reviews[item.id]?.decision === "yes").length;
  const placed = questions.filter(item => reviews[item.id]?.decision === "yes" && reviews[item.id]?.placement).length;
  elements.progressCount.textContent = `${reviewed} of ${questions.length} reviewed`;
  elements.progressDetail.textContent = `${yes} approved · ${placed} placed`;
  elements.progress.max = questions.length;
  elements.progress.value = reviewed;
}

function renderQueue(visible) {
  elements.queue.replaceChildren(...visible.map(item => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "queue-item" + (item.id === currentId ? " current" : "");
    button.dataset.id = item.id;
    const image = document.createElement("img");
    image.className = "thumb";
    image.src = `./media/trivia/${item.id}.jpg`;
    image.alt = "";
    const copy = document.createElement("span");
    copy.className = "queue-copy";
    const id = document.createElement("strong");
    id.textContent = item.id.toUpperCase();
    const question = document.createElement("small");
    question.textContent = item.question;
    copy.append(id, question);
    const state = document.createElement("span");
    const decision = reviews[item.id]?.decision;
    state.className = "queue-state" + (decision ? ` ${decision}` : "");
    state.textContent = decision === "yes" ? "✓" : decision === "no" ? "×" : "·";
    state.setAttribute("aria-label", decision ? `${decision} decision` : "pending");
    button.append(image, copy, state);
    button.addEventListener("click", () => { currentId = item.id; render(); });
    return button;
  }));
}

function render() {
  updateProgress();
  const visible = ensureCurrentVisible();
  renderQueue(visible);
  const item = questions.find(question => question.id === currentId);
  if (!item) {
    elements.workspace.hidden = true;
    elements.error.hidden = false;
    elements.error.textContent = `No questions match the ${filter} filter.`;
    return;
  }
  elements.workspace.hidden = false;
  elements.error.hidden = true;
  const visibleIndex = visible.findIndex(question => question.id === item.id);
  const review = reviews[item.id] || {};
  elements.image.src = `./media/trivia/${item.id}.jpg`;
  elements.image.alt = `Candidate image for: ${item.question}`;
  elements.id.textContent = item.id;
  elements.tier.textContent = item.difficulty;
  elements.position.textContent = `Question ${questions.indexOf(item) + 1} of ${questions.length} · ${filter === "all" ? "All images" : filter}`;
  elements.question.textContent = item.question;
  elements.choices.replaceChildren(...item.choices.map((choice, index) => {
    const entry = document.createElement("li");
    entry.textContent = choice;
    if (index === item.answer) entry.setAttribute("data-correct", "true");
    return entry;
  }));
  elements.answer.textContent = item.choices[item.answer] || "Answer unavailable";
  elements.yes.setAttribute("aria-pressed", String(review.decision === "yes"));
  elements.no.setAttribute("aria-pressed", String(review.decision === "no"));
  elements.questionPlacement.setAttribute("aria-pressed", String(review.placement === "question"));
  elements.answerPlacement.setAttribute("aria-pressed", String(review.placement === "answer"));
  const placementDisabled = review.decision !== "yes";
  elements.placementGroup.classList.toggle("is-disabled", placementDisabled);
  elements.questionPlacement.disabled = placementDisabled;
  elements.answerPlacement.disabled = placementDisabled;
  elements.previous.disabled = visibleIndex <= 0;
  elements.next.disabled = visibleIndex < 0 || visibleIndex >= visible.length - 1;
  elements.next.textContent = visibleIndex === visible.length - 1 ? "End of list" : "Next →";
  requestAnimationFrame(() => {
    const current = elements.queue.querySelector(".current");
    if (!current) return;
    const itemTop = current.offsetTop;
    const itemBottom = itemTop + current.offsetHeight;
    if (itemTop < elements.queue.scrollTop) elements.queue.scrollTop = itemTop;
    if (itemBottom > elements.queue.scrollTop + elements.queue.clientHeight) {
      elements.queue.scrollTop = itemBottom - elements.queue.clientHeight;
    }
  });
}

function move(offset) {
  const visible = getVisibleQuestions();
  const index = visible.findIndex(item => item.id === currentId);
  const next = visible[index + offset];
  if (next) { currentId = next.id; render(); }
}

function exportReviews() {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    source: "trivia-image-review",
    reviews: questions.map(item => ({
      id: item.id,
      decision: reviews[item.id]?.decision || null,
      placement: reviews[item.id]?.placement || null,
      updatedAt: reviews[item.id]?.updatedAt || null
    }))
  };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
  link.download = "trivia-image-review.json";
  link.click();
  URL.revokeObjectURL(link.href);
}

async function initialize() {
  try {
    const response = await fetch("./trivia.json", { cache: "no-store" });
    const draftQuestions = response.ok ? await response.json() : [];
    const merged = new Map(liveQuestions.map(item => [item.id, item]));
    if (Array.isArray(draftQuestions)) draftQuestions.forEach(item => { if (!merged.has(item.id)) merged.set(item.id, item); });
    questions = sortQuestions([...merged.values()].filter(item => item?.id && Array.isArray(item.choices)));
    if (!questions.length) throw new Error("No trivia questions were found.");
    currentId = questions[0].id;
    render();
  } catch (error) {
    elements.error.hidden = false;
    elements.error.textContent = `Could not load the review queue: ${error.message}`;
  }
}

document.querySelectorAll("[data-decision]").forEach(button => button.addEventListener("click", () => setReview("decision", button.dataset.decision)));
document.querySelectorAll("[data-placement]").forEach(button => button.addEventListener("click", () => setReview("placement", button.dataset.placement)));
document.querySelectorAll("[data-filter]").forEach(button => button.addEventListener("click", () => {
  filter = button.dataset.filter;
  document.querySelectorAll("[data-filter]").forEach(item => item.classList.toggle("active", item === button));
  render();
}));
elements.previous.addEventListener("click", () => move(-1));
elements.next.addEventListener("click", () => move(1));
document.querySelector("#export-review").addEventListener("click", exportReviews);
document.querySelector("#clear-review").addEventListener("click", () => {
  if (!confirm("Clear all saved image-review decisions on this device?")) return;
  reviews = {};
  saveReviews();
  render();
});
document.addEventListener("keydown", event => {
  if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) return;
  if (event.key === "ArrowLeft") move(-1);
  if (event.key === "ArrowRight") move(1);
  if (event.key.toLowerCase() === "y") setReview("decision", "yes");
  if (event.key.toLowerCase() === "n") setReview("decision", "no");
  if (event.key === "1") setReview("placement", "question");
  if (event.key === "2") setReview("placement", "answer");
});

initialize();
