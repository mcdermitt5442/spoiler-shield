// Spoiler Shield — background service worker

// ─── Install defaults ─────────────────────────────────────────────────────────
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(["enabled", "shows", "keywords"], (data) => {
    const defaults = {};
    if (data.enabled === undefined) defaults.enabled = true;
    if (data.shows === undefined) defaults.shows = [];
    if (data.keywords === undefined) defaults.keywords = [];
    if (Object.keys(defaults).length) chrome.storage.sync.set(defaults);
  });

  // Right-click context menu — %s is replaced by the selected text
  chrome.contextMenus.create({
    id: "shield-selection",
    title: "🛡️ Block \"%s\" as spoiler",
    contexts: ["selection"],
  });
});

// ─── Context menu handler ─────────────────────────────────────────────────────
chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId !== "shield-selection") return;

  const word = (info.selectionText || "").trim();
  if (!word) return;

  chrome.storage.sync.get("keywords", (data) => {
    const keywords = data.keywords || [];
    const alreadyExists = keywords.some(
      (k) => k.word.toLowerCase() === word.toLowerCase()
    );
    if (!alreadyExists) {
      keywords.push({ word, enabled: true });
      chrome.storage.sync.set({ keywords });
      // storage.onChanged in content.js triggers a re-scan automatically
    }
  });
});

// ─── Badge management ─────────────────────────────────────────────────────────
function updateBadge(tabId, count) {
  if (count > 0) {
    chrome.action.setBadgeText({ text: count > 99 ? "99+" : String(count), tabId });
    chrome.action.setBadgeBackgroundColor({ color: "#f59e0b", tabId });
    chrome.action.setBadgeTextColor({ color: "#000000", tabId });
  } else {
    chrome.action.setBadgeText({ text: "", tabId });
  }
}

// Fast path: direct message from content script when service worker is already up
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type !== "spoilerCount") return;
  if (!sender.tab) return;
  updateBadge(sender.tab.id, msg.count || 0);
});

// Fallback path: content script wrote pendingBadgeCount to local storage.
// This fires even if the service worker was killed — storage events wake it up.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || changes.pendingBadgeCount === undefined) return;
  const count = changes.pendingBadgeCount.newValue || 0;
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) updateBadge(tabs[0].id, count);
  });
});

// Note: we intentionally do NOT clear the badge on tabs.onUpdated/loading.
// YouTube is a SPA and fires "loading" events for background fetches long
// after the page has settled — clearing there would wipe the badge immediately
// after the content script sets it. The badge clears naturally when the content
// script reports a count of 0 (e.g. on a page with no matching spoilers).
