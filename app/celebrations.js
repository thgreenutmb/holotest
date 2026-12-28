"use strict";

(() => {
  const VIDEO_IDS = new Set(["jake01", "jake02", "lauren01", "lauren02", "tim01", "tim02", "gaylynn01", "gaylynn02", "hazel01", "hazel02"]);
  const stage = document.querySelector("#result-stage");
  const video = document.querySelector("#result-video");
  const image = document.querySelector("#result-image");
  const kicker = document.querySelector("#result-kicker");
  const name = document.querySelector("#result-name");
  const delta = document.querySelector("#result-delta");
  const streak = document.querySelector("#result-streak");
  const detail = document.querySelector("#result-detail");
  const skip = document.querySelector("#result-skip");
  const modal = document.querySelector("#group-portrait-modal");
  const canvas = document.querySelector("#group-portrait-canvas");
  const closeGroup = document.querySelector("#group-portrait-close");
  const downloadGroup = document.querySelector("#group-portrait-download");
  const queue = [];
  let activeTimer = 0;
  let currentContestant = null;
  let currentRoster = [];
  let lastAvatarEventId = 0;

  function avatarId(url) {
    const match = String(url || "").match(/\/([a-z]+\d{2})\.png(?:[?#].*)?$/i);
    return match ? match[1].toLowerCase() : "";
  }

  function resultCopy(contestant) {
    if (contestant.celebrationType === "avatar-selection") {
      return {kicker: "New player", detail: "Avatar confirmed", loss: false};
    }
    const amount = Number(contestant.lastDelta) || 0;
    const wager = Number(contestant.lastWager) || 0;
    if (contestant.lastResult === "wager-win") {
      return {kicker: "Wager won", detail: `Base +100 · wager returned +${wager} CR`, loss: false};
    }
    if (contestant.lastResult === "wager-loss") {
      return {kicker: "Wager lost", detail: `Incorrect answer · ${wager} CR at risk`, loss: true};
    }
    return {kicker: "Round winner", detail: "Correct response confirmed", loss: amount < 0};
  }

  function useStill(contestant) {
    video.onended = null;
    video.pause();
    video.removeAttribute("src");
    video.hidden = true;
    image.src = contestant.avatar;
    image.hidden = false;
    stage.classList.remove("is-video");
    stage.classList.add("is-still");
  }

  function playNext() {
    clearTimeout(activeTimer);
    const contestant = queue.shift();
    if (!contestant) {
      const hadWinner = currentContestant && currentContestant.celebrationType !== "avatar-selection";
      currentContestant = null;
      stage.hidden = true;
      video.pause();
      if (hadWinner) {
        window.dispatchEvent(new CustomEvent("holotest:celebrations-done"));
      }
      return;
    }
    currentContestant = contestant;

    const copy = resultCopy(contestant);
    const amount = Number(contestant.lastDelta) || 0;
    kicker.textContent = copy.kicker;
    name.textContent = contestant.name;
    delta.textContent = contestant.celebrationType === "avatar-selection" ? "" : `${amount >= 0 ? "+" : "−"}${Math.abs(amount)} CR`;
    streak.textContent = "";
    detail.textContent = copy.detail;
    stage.className = `result-stage${copy.loss ? " is-loss" : ""}`;
    stage.hidden = false;

    const id = avatarId(contestant.avatar);
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    image.src = contestant.avatar;
    image.hidden = true;
    video.hidden = true;
    if (VIDEO_IDS.has(id) && !reduceMotion && !copy.loss) {
      stage.classList.add("is-video");
      video.onended = () => {
        clearTimeout(activeTimer);
        playNext();
      };
      video.src = `./media/avatar-videos/${id}.mp4`;
      video.currentTime = 0;
      video.hidden = false;
      video.play().catch(() => useStill(contestant));
    } else {
      useStill(contestant);
    }
    const copyEl = stage.querySelector(".result-copy");
    if (copyEl) copyEl.hidden = true;
    clearTimeout(window._stingerTextTimer);
    window._stingerTextTimer = window.setTimeout(() => {
      if (copyEl) copyEl.hidden = false;
    }, 4000);
    activeTimer = window.setTimeout(playNext, reduceMotion ? 5200 : 7500);
  }

  function animateScoreChanges(previous, next) {
    const oldCredits = new Map((previous.contestants || []).map(c => [c.id, Number(c.credits) || 0]));
    for (const contestant of next.contestants || []) {
      if (!oldCredits.has(contestant.id)) continue;
      const change = (Number(contestant.credits) || 0) - oldCredits.get(contestant.id);
      if (!change) continue;
      const row = [...document.querySelectorAll(".score-row")].find(item => item.dataset.contestantId === contestant.id);
      if (!row) continue;
      row.classList.add(change > 0 ? "is-score-up" : "is-score-down");
      const badge = document.createElement("span");
      badge.className = `score-delta${change < 0 ? " is-loss" : ""}`;
      badge.textContent = `${change > 0 ? "+" : "−"}${Math.abs(change)}`;
      row.append(badge);
    }
  }

  function handleSnapshot(previous, next, options = {}) {
    animateScoreChanges(previous, next);
    const avatarEvents = Array.isArray(next.avatarEvents) ? next.avatarEvents : [];
    if (options.fromInitialFetch) {
      lastAvatarEventId = avatarEvents.reduce((max, event) => Math.max(max, Number(event.id) || 0), lastAvatarEventId);
    } else if (!options.contestantActive) {
      const fresh = avatarEvents.filter(event => (Number(event.id) || 0) > lastAvatarEventId);
      fresh.sort((a, b) => Number(a.id) - Number(b.id));
      for (const event of fresh) {
        lastAvatarEventId = Math.max(lastAvatarEventId, Number(event.id) || 0);
        if (event.contestant) queue.push({...event.contestant, celebrationType: "avatar-selection"});
      }
      if (stage.hidden && queue.length) playNext();
    }
    if (options.fromInitialFetch || next.phase !== "reveal") return;
    if (previous.phase === "reveal" && previous.roundId === next.roundId) return;
    let results = (next.contestants || []).filter(c => Number(c.resultRoundId) === Number(next.roundId) && c.lastResult !== "miss" && (Number(c.lastDelta) || 0) > 0);
    results.sort((a, b) => (Number(b.lastDelta) || 0) - (Number(a.lastDelta) || 0));
    if (results.length) {
      queue.push(results[0]);
      if (stage.hidden && queue.length) playNext();
    }
  }

  function loadImage(src) {
    return new Promise(resolve => {
      const item = new Image();
      item.onload = () => resolve(item);
      item.onerror = () => resolve(null);
      item.src = src;
    });
  }

  async function drawGroup(contestants) {
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    const bg = ctx.createRadialGradient(width / 2, 230, 80, width / 2, height / 2, 1050);
    bg.addColorStop(0, "#183125");
    bg.addColorStop(.48, "#08120d");
    bg.addColorStop(1, "#020403");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "rgba(91,181,126,.12)";
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
    for (let y = 0; y < height; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }

    ctx.textAlign = "center";
    ctx.fillStyle = "#e7cf79";
    ctx.font = "600 76px Georgia";
    ctx.fillText("JEDI TRAINING CLASS", width / 2, 112);
    ctx.fillStyle = "#87a596";
    ctx.font = "24px ui-monospace, monospace";
    ctx.fillText("CURRENT ROSTER · HOLOTEST ARCHIVE", width / 2, 158);

    const roster = contestants.slice(0, 10);
    if (!roster.length) {
      ctx.fillStyle = "#93a29c";
      ctx.font = "36px ui-monospace, monospace";
      ctx.fillText("ENROLL CONTESTANTS TO ASSEMBLE PORTRAIT", width / 2, height / 2);
      return;
    }
    const images = await Promise.all(roster.map(c => loadImage(c.avatar)));
    const rows = roster.length > 5 ? 2 : 1;
    const size = rows === 1 ? 280 : 250;
    const gapX = 42;
    const gapY = 72;
    const rowGroups = rows === 1 ? [roster] : [roster.slice(0, Math.ceil(roster.length / 2)), roster.slice(Math.ceil(roster.length / 2))];
    let sourceIndex = 0;
    rowGroups.forEach((group, rowIndex) => {
      const total = group.length * size + (group.length - 1) * gapX;
      const startX = (width - total) / 2;
      const y = rows === 1 ? 312 : 236 + rowIndex * (size + gapY + 38);
      group.forEach((contestant, colIndex) => {
        const x = startX + colIndex * (size + gapX);
        const portrait = images[sourceIndex++];
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, size, size, 22);
        ctx.clip();
        if (portrait) {
          const crop = Math.min(portrait.naturalWidth, portrait.naturalHeight);
          const sx = (portrait.naturalWidth - crop) / 2;
          const sy = (portrait.naturalHeight - crop) / 2;
          ctx.drawImage(portrait, sx, sy, crop, crop, x, y, size, size);
        } else {
          ctx.fillStyle = "#102019";
          ctx.fillRect(x, y, size, size);
        }
        ctx.restore();
        ctx.strokeStyle = "#b49e55";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(x, y, size, size, 22);
        ctx.stroke();
        ctx.fillStyle = "#f0f5f1";
        ctx.font = "600 32px Georgia";
        ctx.fillText(contestant.name, x + size / 2, y + size + 43, size + 24);
      });
    });
    ctx.fillStyle = "#60776b";
    ctx.font = "20px ui-monospace, monospace";
    ctx.fillText(new Date().toLocaleDateString(undefined, {year: "numeric", month: "long", day: "numeric"}).toUpperCase(), width / 2, height - 34);
  }

  async function showGroup(contestants) {
    currentRoster = Array.isArray(contestants) ? contestants : [];
    modal.hidden = false;
    await drawGroup(currentRoster);
    closeGroup.focus();
  }

  skip.addEventListener("click", playNext);
  video.addEventListener("error", () => {
    if (currentContestant) useStill(currentContestant);
  });
  closeGroup.addEventListener("click", () => { modal.hidden = true; });
  modal.addEventListener("click", event => { if (event.target === modal) modal.hidden = true; });
  downloadGroup.addEventListener("click", () => {
    canvas.toBlob(blob => {
      if (!blob) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "holotest-group-portrait.png";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }, "image/png");
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !modal.hidden) modal.hidden = true;
  });

  function playAvatar(contestant) {
    if (!contestant || !contestant.avatar) return;
    queue.push({...contestant, celebrationType: "avatar-selection"});
    if (stage.hidden) playNext();
  }

  window.HolotestCelebrations = {handleSnapshot, showGroup, playAvatar};
})();
