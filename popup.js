/**
 * Spoiler Shield — popup script
 */

// ─── Helpers ──────────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);

function saveSync(key, value) {
  return new Promise((resolve) => chrome.storage.sync.set({ [key]: value }, resolve));
}
function loadSync(key) {
  return new Promise((resolve) =>
    chrome.storage.sync.get(key, (data) => resolve(data[key]))
  );
}
function saveLocal(key, value) {
  return new Promise((resolve) => chrome.storage.local.set({ [key]: value }, resolve));
}
function loadLocal(key) {
  return new Promise((resolve) =>
    chrome.storage.local.get(key, (data) => resolve(data[key]))
  );
}
function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => (p.hidden = true));
    tab.classList.add("active");
    $(`tab-${tab.dataset.tab}`).hidden = false;
  });
});

// ─── Master toggle ────────────────────────────────────────────────────────────
const masterToggle = $("masterToggle");
loadSync("enabled").then((val) => { masterToggle.checked = val !== false; });
masterToggle.addEventListener("change", () => saveSync("enabled", masterToggle.checked));

// ─── Pause timer ──────────────────────────────────────────────────────────────
const PAUSE_DURATION_MS = 30 * 60 * 1000; // 30 minutes
let countdownInterval = null;

async function initPauseUI() {
  const pauseUntil = await loadLocal("pauseUntil");
  const paused = pauseUntil && pauseUntil > Date.now();
  setPauseUI(paused, pauseUntil);
}

function setPauseUI(paused, pauseUntil) {
  const banner = $("pauseBanner");
  const pauseBtn = $("pauseBtn");

  clearInterval(countdownInterval);

  if (paused) {
    banner.hidden = false;
    pauseBtn.hidden = true;
    tickCountdown(pauseUntil);
    countdownInterval = setInterval(() => {
      if (Date.now() >= pauseUntil) {
        clearInterval(countdownInterval);
        saveLocal("pauseUntil", null).then(() => setPauseUI(false));
      } else {
        tickCountdown(pauseUntil);
      }
    }, 1000);
  } else {
    banner.hidden = true;
    pauseBtn.hidden = false;
  }
}

function tickCountdown(pauseUntil) {
  const remaining = Math.max(0, pauseUntil - Date.now());
  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  $("pauseCountdown").textContent =
    `Paused — ${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")} remaining`;
}

$("pauseBtn").addEventListener("click", async () => {
  const pauseUntil = Date.now() + PAUSE_DURATION_MS;
  await saveLocal("pauseUntil", pauseUntil);
  setPauseUI(true, pauseUntil);
});

$("resumeBtn").addEventListener("click", async () => {
  await saveLocal("pauseUntil", null);
  setPauseUI(false);
});

// ─── Shows ────────────────────────────────────────────────────────────────────
let shows = [];

async function loadShows() {
  shows = (await loadSync("shows")) || [];
  renderShows();
}

function renderShows() {
  const list = $("showList");
  const empty = $("showEmpty");
  list.innerHTML = "";
  empty.hidden = shows.length > 0;

  shows.forEach((show, i) => {
    const isWatched = !!show.watched;
    const li = document.createElement("li");
    li.className = `item${isWatched ? " item-watched" : ""}`;
    li.innerHTML = `
      ${isWatched ? "" : `<input type="checkbox" class="item-check" ${show.enabled ? "checked" : ""} title="Enable this show" />`}
      <div class="item-body">
        <div class="item-name">${escapeHtml(show.name)}</div>
        ${!isWatched ? `<button class="item-related-toggle" type="button">${show.relatedTerms ? "edit related terms" : "+ related terms"}</button>` : ""}
        ${!isWatched ? `
          <div class="item-related-edit ${show.relatedTerms ? "open" : ""}">
            <input type="text"
              placeholder="Comma-separated: Butcher, Homelander, …"
              value="${escapeHtml(show.relatedTerms || "")}"
            />
            <div class="item-related-hint">Added on top of auto-detected terms.</div>
          </div>` : `<div class="item-watched-label">✓ Finished watching</div>`}
      </div>
      <button class="item-watched-btn btn-watched ${isWatched ? "is-watched" : ""}"
        title="${isWatched ? "Re-protect this show" : "Mark as watched — stop blocking spoilers"}">
        ${isWatched ? "↺ Rewatch" : "✓ Watched"}
      </button>
      <button class="item-del" title="Remove">&times;</button>
    `;

    // Enable checkbox (only rendered when not watched)
    if (!isWatched) {
      li.querySelector(".item-check").addEventListener("change", (e) => {
        shows[i].enabled = e.target.checked;
        saveSync("shows", shows);
      });

      // Related terms toggle
      li.querySelector(".item-related-toggle").addEventListener("click", () => {
        li.querySelector(".item-related-edit").classList.toggle("open");
      });

      // Related terms input
      li.querySelector(".item-related-edit input").addEventListener("input", (e) => {
        shows[i].relatedTerms = e.target.value;
        saveSync("shows", shows);
      });
    }

    // Watched toggle
    li.querySelector(".item-watched-btn").addEventListener("click", () => {
      shows[i].watched = !shows[i].watched;
      shows[i].enabled = !shows[i].watched; // disable when watched, re-enable on rewatch
      saveSync("shows", shows).then(renderShows);
    });

    // Delete
    li.querySelector(".item-del").addEventListener("click", () => {
      shows.splice(i, 1);
      saveSync("shows", shows).then(renderShows);
    });

    list.appendChild(li);
  });
}

$("addShowBtn").addEventListener("click", addShow);
$("showInput").addEventListener("keydown", (e) => { if (e.key === "Enter") addShow(); });

function addShow() {
  const input = $("showInput");
  const name = input.value.trim();
  if (!name) return;
  if (shows.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
    flash(input);
    return;
  }
  shows.push({ name, enabled: true, relatedTerms: "", watched: false });
  saveSync("shows", shows).then(() => { input.value = ""; renderShows(); });
}

// ─── Keywords ─────────────────────────────────────────────────────────────────
let keywords = [];

async function loadKeywords() {
  keywords = (await loadSync("keywords")) || [];
  renderKeywords();
}

function renderKeywords() {
  const list = $("keywordList");
  const empty = $("keywordEmpty");
  list.innerHTML = "";
  empty.hidden = keywords.length > 0;

  keywords.forEach((kw, i) => {
    const li = document.createElement("li");
    li.className = "item";
    li.innerHTML = `
      <input type="checkbox" class="item-check" ${kw.enabled ? "checked" : ""} title="Enable this keyword" />
      <div class="item-body">
        <div class="item-name">${escapeHtml(kw.word)}</div>
      </div>
      <button class="item-del" title="Remove">&times;</button>
    `;
    li.querySelector(".item-check").addEventListener("change", (e) => {
      keywords[i].enabled = e.target.checked;
      saveSync("keywords", keywords);
    });
    li.querySelector(".item-del").addEventListener("click", () => {
      keywords.splice(i, 1);
      saveSync("keywords", keywords).then(renderKeywords);
    });
    list.appendChild(li);
  });
}

$("addKeywordBtn").addEventListener("click", addKeyword);
$("keywordInput").addEventListener("keydown", (e) => { if (e.key === "Enter") addKeyword(); });

function addKeyword() {
  const input = $("keywordInput");
  const word = input.value.trim();
  if (!word) return;
  if (keywords.some((k) => k.word.toLowerCase() === word.toLowerCase())) {
    flash(input);
    return;
  }
  keywords.push({ word, enabled: true });
  saveSync("keywords", keywords).then(() => { input.value = ""; renderKeywords(); });
}

// ─── Export ───────────────────────────────────────────────────────────────────
$("exportBtn").addEventListener("click", async () => {
  const data = {
    version: 1,
    exported: new Date().toISOString(),
    shows: (await loadSync("shows")) || [],
    keywords: (await loadSync("keywords")) || [],
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `spoiler-shield-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

// ─── Import ───────────────────────────────────────────────────────────────────
$("importBtn").addEventListener("click", () => $("importFile").click());

$("importFile").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      // Merge imported shows (skip duplicates)
      const existingShows = (await loadSync("shows")) || [];
      const existingNames = new Set(existingShows.map((s) => s.name.toLowerCase()));
      const newShows = (data.shows || []).filter((s) => !existingNames.has(s.name.toLowerCase()));
      const mergedShows = [...existingShows, ...newShows];

      // Merge imported keywords
      const existingKw = (await loadSync("keywords")) || [];
      const existingWords = new Set(existingKw.map((k) => k.word.toLowerCase()));
      const newKw = (data.keywords || []).filter((k) => !existingWords.has(k.word.toLowerCase()));
      const mergedKw = [...existingKw, ...newKw];

      await saveSync("shows", mergedShows);
      await saveSync("keywords", mergedKw);
      shows = mergedShows;
      keywords = mergedKw;
      renderShows();
      renderKeywords();
    } catch {
      alert("Could not read that file — make sure it's a valid Spoiler Shield export.");
    }
    e.target.value = ""; // reset so the same file can be re-imported
  };
  reader.readAsText(file);
});

// ─── Utility ──────────────────────────────────────────────────────────────────
function flash(input) {
  input.classList.add("error");
  setTimeout(() => input.classList.remove("error"), 800);
}

// ─── Init ─────────────────────────────────────────────────────────────────────
loadShows();
loadKeywords();
initPauseUI();
