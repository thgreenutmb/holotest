"use strict";
const KEY = "jediholotest-cantina-scenes-v2";
const LEGACY_KEY = "jediholotest-cantina-scenes-v1";
const DEFAULTS = [
  { num: "01", id: "cantina-search", label: "01 · Cantina Crowd", image: "./media/cantina/cantina-search.png", approved: true, targets: [{ label: "Suspect", x: 61, y: 43, r: 8 }] },
  { num: "04", id: "cantina-alcove", label: "04 · Cantina Alcove", image: "./media/cantina/cantina-alcove.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "05", id: "temple-excavation", label: "05 · Temple Excavation", image: "./media/cantina/temple-excavation.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "07", id: "cantina-balcony", label: "07 · Cantina Balcony", image: "./media/cantina/cantina-balcony.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "08", id: "orbital-shipyard", label: "08 · Orbital Shipyard", image: "./media/cantina/orbital-shipyard.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "09", id: "spaceport-market-v2", label: "09 · Spaceport Market v2", image: "./media/cantina/spaceport-market-v2.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "10", id: "droid-factory-catwalk-v2", label: "10 · Droid Factory v2", image: "./media/cantina/droid-factory-catwalk-v2.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "11", id: "cantina-balcony-v2", label: "11 · Cantina Balcony v2", image: "./media/cantina/cantina-balcony-v2.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "13", id: "festival-procession-v2", label: "13 · Festival Procession v2", image: "./media/cantina/festival-procession-v2.png", approved: true, targets: [{ label: "Suspect", x: 50, y: 50, r: 8 }] },
  { num: "14", id: "spaceport-customs", label: "14 · Spaceport Customs", image: "./media/cantina/spaceport-customs.png", approved: true, targets: [{ label: "Veyruun", x: 72, y: 34, r: 5 }] },
  { num: "15", id: "underground-food-market", label: "15 · Underground Food Market", image: "./media/cantina/underground-food-market.png", approved: true, targets: [{ label: "Veyruun", x: 80, y: 36, r: 5 }] },
  { num: "16", id: "orbital-lounge", label: "16 · Orbital Lounge", image: "./media/cantina/orbital-lounge.png", approved: true, targets: [{ label: "Veyruun", x: 68, y: 29, r: 5 }] },
  { num: "17", id: "desert-festival", label: "17 · Desert Festival", image: "./media/cantina/desert-festival.png", approved: true, targets: [{ label: "Veyruun", x: 83, y: 36, r: 5 }] },
  { num: "18", id: "droid-repair-bazaar", label: "18 · Droid Repair Bazaar", image: "./media/cantina/droid-repair-bazaar.png", approved: true, targets: [{ label: "Veyruun", x: 65, y: 33, r: 5 }] },
  { num: "19", id: "rainy-transit-station", label: "19 · Rainy Transit Station", image: "./media/cantina/rainy-transit-station.png", approved: true, targets: [{ label: "Veyruun", x: 57, y: 31, r: 5 }] }
];

function mergeWithDefaults(raw) {
  const defaults = JSON.parse(JSON.stringify(DEFAULTS));
  if (!Array.isArray(raw) || !raw.length) return defaults;
  const savedById = new Map(raw.filter((s) => s && s.id).map((s) => [s.id, s]));
  return defaults.map((d) => {
    const saved = savedById.get(d.id);
    if (!saved) return d;
    return {
      ...d,
      ...saved,
      targets: Array.isArray(saved.targets) && saved.targets.length ? saved.targets : d.targets
    };
  });
}

let scenes = (() => {
  try {
    const rawV2 = JSON.parse(localStorage.getItem(KEY));
    const rawV1 = JSON.parse(localStorage.getItem(LEGACY_KEY));
    const raw = (Array.isArray(rawV2) && rawV2.length) ? rawV2 : rawV1;
    if (Array.isArray(raw) && raw.length) {
      return mergeWithDefaults(raw);
    }
  } catch {}
  return JSON.parse(JSON.stringify(DEFAULTS));
})();
let sceneIdx = Math.max(0, scenes.findIndex((s) => !s.approved));
let targetIdx = 0;

const sceneList = document.querySelector("#sm-scene-list");
const stage = document.querySelector("#sm-stage");
const img = document.querySelector("#sm-img");
const circles = document.querySelector("#sm-circles");
const labelInput = document.querySelector("#sm-label");
const radiusInput = document.querySelector("#sm-radius");
const addBtn = document.querySelector("#sm-add");
const delBtn = document.querySelector("#sm-del");
const approveBtn = document.querySelector("#sm-approve-btn");
const targetList = document.querySelector("#sm-target-list");

let saveTimer = null;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(scenes)); } catch {}
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fetch("./api/cantina-scenes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenes })
    }).catch(() => {});
  }, 200);
}

fetch("./api/cantina-scenes", { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null))
  .then((data) => {
    if (data && Array.isArray(data.scenes) && data.scenes.length) {
      scenes = mergeWithDefaults(data.scenes);
      try { localStorage.setItem(KEY, JSON.stringify(scenes)); } catch {}
      render();
    }
  })
  .catch(() => {});

function render() {
  const sc = scenes[sceneIdx] || scenes[0];
  if (targetIdx >= sc.targets.length) targetIdx = 0;
  approveBtn.textContent = sc.approved ? "Approved ✓ (Click to unapprove)" : "Approve scene";
  sceneList.replaceChildren(...scenes.map((s, idx) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.className = "manager-scene-btn" + (idx === sceneIdx ? " is-active" : "");
    const t = document.createElement("span");
    t.textContent = s.label;
    const badge = document.createElement("span");
    badge.className = "manager-badge" + (s.approved ? "" : " is-pending");
    badge.textContent = s.approved ? "Approved" : "Pending";
    b.append(t, badge);
    b.addEventListener("click", () => { sceneIdx = idx; targetIdx = 0; render(); });
    li.append(b);
    return li;
  }));
  img.src = sc.image;
  circles.replaceChildren(...sc.targets.map((t, idx) => {
    const el = document.createElement("div");
    el.className = "manager-circle";
    el.style.left = t.x + "%";
    el.style.top = t.y + "%";
    el.style.width = (t.r * 2) + "%";
    el.style.height = (t.r * 2 * 1.4) + "%";
    if (idx !== targetIdx) el.style.opacity = "0.45";
    const s = document.createElement("span");
    s.textContent = t.label || "Target " + (idx + 1);
    el.append(s);
    return el;
  }));
  const cur = sc.targets[targetIdx];
  if (cur) {
    labelInput.value = cur.label || "";
    radiusInput.value = String(cur.r || 8);
  }
  targetList.replaceChildren(...sc.targets.map((t, idx) => {
    const li = document.createElement("li");
    const c = document.createElement("button");
    c.type = "button";
    c.className = "manager-target-chip" + (idx === targetIdx ? " is-active" : "");
    c.textContent = (idx + 1) + ". " + (t.label || "Target");
    c.addEventListener("click", () => { targetIdx = idx; render(); });
    li.append(c);
    return li;
  }));
}

let dragging = false;
function placeAt(e) {
  const rect = img.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const sc = scenes[sceneIdx];
  if (!sc || !sc.targets[targetIdx]) return;
  sc.targets[targetIdx].x = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10));
  sc.targets[targetIdx].y = Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10));
  save();
  render();
}
stage.style.touchAction = "none";
stage.addEventListener("pointerdown", e => { dragging = true; placeAt(e); });
stage.addEventListener("pointermove", e => { if (dragging) placeAt(e); });
window.addEventListener("pointerup", () => { dragging = false; });
labelInput.addEventListener("input", () => {
  const sc = scenes[sceneIdx];
  if (sc && sc.targets[targetIdx]) { sc.targets[targetIdx].label = labelInput.value; save(); render(); }
});
radiusInput.addEventListener("input", () => {
  const sc = scenes[sceneIdx];
  if (sc && sc.targets[targetIdx]) { sc.targets[targetIdx].r = Number(radiusInput.value) || 8; save(); render(); }
});
addBtn.addEventListener("click", () => {
  const sc = scenes[sceneIdx];
  sc.targets.push({ label: "Target " + (sc.targets.length + 1), x: 50, y: 50, r: 8 });
  targetIdx = sc.targets.length - 1;
  save();
  render();
});
delBtn.addEventListener("click", () => {
  const sc = scenes[sceneIdx];
  if (sc.targets.length <= 1) return;
  sc.targets.splice(targetIdx, 1);
  targetIdx = Math.max(0, targetIdx - 1);
  save();
  render();
});
approveBtn.addEventListener("click", () => {
  scenes[sceneIdx].approved = !scenes[sceneIdx].approved;
  save();
  render();
});
render();
