/**
 * Spoiler Shield — content script
 * Scans text nodes and YouTube cards for spoiler keywords,
 * wraps matches in blur spans that reveal on hover.
 */

// ─── Universal spoiler words — always blurred, no show selection required ────
const ALWAYS_BLUR = [
  // Death / violence
  "kills", "killed", "killer",
  "dies", "died", "death", "deaths",
  "murders", "murdered",
  "executed", "execution",
  "assassinated", "assassin",
  // Betrayal / twists
  "betrays", "betrayed", "traitor",
  "plot twist", "twist ending",
  // Resurrection / reveals
  "resurrected", "resurrection",
  "secret identity", "revealed to be",
  // Relationship spoilers
  "pregnant", "pregnancy",
  "secretly married", "affair",
];

// ─── Pre-seeded character/actor databases per show ───────────────────────────
const SHOW_EXPANSIONS = {
  "the boys": [
    "Butcher", "Homelander", "Starlight", "A-Train", "Hughie", "Queen Maeve",
    "The Deep", "Black Noir", "Soldier Boy", "Compound V", "Vought",
    "Annie January", "Billy Butcher", "Karl Urban", "Antony Starr",
    "Erin Moriarty", "Jack Quaid", "Jensen Ackles"
  ],
  "house of the dragon": [
    "Rhaenyra", "Alicent", "Daemon", "Viserys", "Aemond", "Aegon",
    "Laena", "Corlys", "Rhaenys", "Otto Hightower", "Joffrey", "Lucerys",
    "Jacaerys", "Baela", "Rhaena", "Larys", "Matt Smith", "Emma D'Arcy",
    "Olivia Cooke", "Paddy Considine"
  ],
  "game of thrones": [
    "Jon Snow", "Daenerys", "Cersei", "Tyrion", "Sansa", "Arya", "Bran",
    "Jaime", "Ned Stark", "Robb Stark", "Joffrey", "Littlefinger", "Varys",
    "The Hound", "Stannis", "Melisandre", "Drogon", "Night King",
    "Kit Harington", "Emilia Clarke", "Peter Dinklage"
  ],
  "the last of us": [
    "Joel", "Ellie", "Tess", "Bill", "Frank", "Abby", "Dina", "Jesse",
    "Tommy", "Maria", "Riley", "Sam", "Henry", "FEDRA", "Fireflies",
    "Pedro Pascal", "Bella Ramsey", "Gabriel Luna"
  ],
  "succession": [
    "Kendall Roy", "Siobhan Roy", "Roman Roy", "Logan Roy", "Tom Wambsgans",
    "Greg", "Shiv", "Connor Roy", "Gerri", "Waystar", "Royco",
    "Brian Cox", "Jeremy Strong", "Sarah Snook", "Matthew Macfadyen",
    "Nicholas Braun", "Kieran Culkin"
  ],
  "stranger things": [
    "Eleven", "Mike", "Dustin", "Lucas", "Will Byers", "Joyce", "Hopper",
    "Max", "Billy Hargrove", "Steve Harrington", "Nancy", "Jonathan",
    "Robin", "Eddie", "Vecna", "Upside Down", "Hawkins", "Demogorgon",
    "Millie Bobby Brown", "Finn Wolfhard", "Noah Schnapp", "Sadie Sink"
  ],
  "the walking dead": [
    "Rick Grimes", "Daryl", "Michonne", "Negan", "Glenn", "Maggie",
    "Carl", "Carol", "Judith", "The Governor", "Alpha", "Beta", "Whisperers",
    "Saviors", "Andrew Lincoln", "Norman Reedus", "Jeffrey Dean Morgan"
  ],
  "breaking bad": [
    "Walter White", "Jesse Pinkman", "Heisenberg", "Saul Goodman",
    "Hank Schrader", "Skyler", "Mike Ehrmantraut", "Gus Fring",
    "Tuco", "Bryan Cranston", "Aaron Paul", "Giancarlo Esposito",
    "Bob Odenkirk", "Dean Norris"
  ],
  "better call saul": [
    "Jimmy McGill", "Saul Goodman", "Kim Wexler", "Howard Hamlin",
    "Chuck McGill", "Nacho", "Lalo Salamanca", "Gus Fring",
    "Mike Ehrmantraut", "Bob Odenkirk", "Rhea Seehorn", "Patrick Fabian",
    "Michael McKean", "Tony Dalton"
  ],
  "the mandalorian": [
    "Mando", "Din Djarin", "Grogu", "Baby Yoda", "Bo-Katan",
    "Cara Dune", "Greef Karga", "Moff Gideon", "Paz Vizsla",
    "Pedro Pascal", "Katee Sackhoff", "Giancarlo Esposito"
  ],
  "andor": [
    "Cassian Andor", "Luthen", "Dedra", "Syril", "Mon Mothma",
    "Bix", "Vel", "Diego Luna", "Stellan Skarsgård", "Denise Gough",
    "Kyle Soller", "Genevieve O'Reilly"
  ],
  "wednesday": [
    "Wednesday Addams", "Enid", "Xavier", "Tyler", "Bianca", "Nevermore",
    "Jenna Ortega", "Emma Myers", "Percy Hynes White", "Hunter Doohan"
  ],
  "euphoria": [
    "Rue Bennett", "Jules", "Nate Jacobs", "Maddy", "Kat", "Cassie",
    "Lexi", "Fezco", "Ashtray", "Zendaya", "Hunter Schafer",
    "Jacob Elordi", "Sydney Sweeney", "Maude Apatow"
  ],
  "severance": [
    "Mark Scout", "Helly", "Irving", "Dylan", "Milchick", "Cobel",
    "Lumon", "Kier Eagan", "Adam Scott", "Britt Lower", "Zach Cherry",
    "John Turturro", "Patricia Arquette", "Christopher Walken"
  ],
  "white lotus": [
    "Tanya", "Shane", "Armond", "Belinda", "Nicole", "Rachel",
    "Portia", "Lucia", "Jennifer Coolidge", "Murray Bartlett",
    "Alexandra Daddario", "Sydney Sweeney", "Aubrey Plaza"
  ],
  "shogun": [
    "Toranaga", "Blackthorne", "Toda Mariko", "Yabushige", "Hiromatsu",
    "Hiroyuki Sanada", "Cosmo Jarvis", "Anna Sawai", "Tadanobu Asano"
  ]
};

// ─── State ────────────────────────────────────────────────────────────────────
let allKeywords = [];
let scanRegex = null;
let isEnabled = true;
let observer = null;
let isPaused = false;

// ─── Initialise ───────────────────────────────────────────────────────────────
function initExtension() {
  chrome.storage.local.get("pauseUntil", (localData) => {
    isPaused = localData.pauseUntil && localData.pauseUntil > Date.now();

    chrome.storage.sync.get(["shows", "keywords", "enabled"], (data) => {
      isEnabled = data.enabled !== false;
      if (!isEnabled || isPaused) return;

      buildKeywordList(data.shows || [], data.keywords || []);
      scanDocument();
      startObserver();

      if (isYouTube()) {
        [500, 1500, 3000].forEach((ms) =>
          setTimeout(() => { if (scanRegex && !isPaused) scanYouTubeCards(document.body); }, ms)
        );
      }
    });
  });
}

initExtension();

// Re-scan when settings change (sync storage = shows/keywords/enabled)
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") {
    // Pause state changed
    if (changes.pauseUntil) {
      const newVal = changes.pauseUntil.newValue;
      isPaused = newVal && newVal > Date.now();
      if (isPaused) {
        removeAllBlurs();
        if (observer) observer.disconnect();
      } else {
        // Resuming — re-init
        chrome.storage.sync.get(["shows", "keywords", "enabled"], (data) => {
          isEnabled = data.enabled !== false;
          if (!isEnabled) return;
          buildKeywordList(data.shows || [], data.keywords || []);
          scanDocument();
          startObserver();
        });
      }
    }
    return;
  }

  // Sync storage changed (shows/keywords/enabled)
  chrome.storage.sync.get(["shows", "keywords", "enabled"], (data) => {
    isEnabled = data.enabled !== false;
    if (!isEnabled || isPaused) {
      removeAllBlurs();
      return;
    }
    buildKeywordList(data.shows || [], data.keywords || []);
    removeAllBlurs();
    scanDocument();
  });
});

// ─── Keyword list builder ─────────────────────────────────────────────────────
function buildKeywordList(shows, manualKeywords) {
  const terms = new Set();

  // Universal spoiler words — only active when at least one show is being protected.
  // If all shows are marked watched (enabled: false), these stay silent too.
  const hasActiveShow = shows.some((s) => s.enabled);
  if (hasActiveShow) {
    ALWAYS_BLUR.forEach((t) => terms.add(t));
  }

  shows.forEach((show) => {
    if (!show.enabled) return;
    terms.add(show.name);

    // Add pre-seeded expansions
    const key = show.name.toLowerCase();
    const expansion = SHOW_EXPANSIONS[key];
    if (expansion) {
      expansion.forEach((t) => terms.add(t));
    }

    // Add user-defined related terms
    if (show.relatedTerms) {
      show.relatedTerms
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .forEach((t) => terms.add(t));
    }
  });

  manualKeywords.forEach((kw) => {
    if (kw.enabled && kw.word) terms.add(kw.word);
  });

  allKeywords = [...terms].filter((t) => t.length > 1);

  if (allKeywords.length === 0) {
    scanRegex = null;
    return;
  }

  // Sort longest-first so multi-word terms take priority, then wrap each in
  // word boundaries (\b) so short names like "Max", "Vel", "Bill" don't match
  // inside unrelated words (e.g. "velocity", "billboard", "maximum").
  const escaped = allKeywords.map(escapeRegex).sort((a, b) => b.length - a.length);
  scanRegex = new RegExp(`(\\b(?:${escaped.join("|")})\\b)`, "gi");
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ─── DOM scanner ─────────────────────────────────────────────────────────────
const SKIP_TAGS = new Set([
  "SCRIPT", "STYLE", "NOSCRIPT", "IFRAME", "TEXTAREA", "INPUT",
  "CODE", "PRE", "SVG", "HEAD"
]);

function scanDocument() {
  if (!scanRegex) return;
  scanNode(document.body);
  scanImages(document.body);
  if (isYouTube()) scanYouTubeCards(document.body);
  reportSpoilerCount();
}

// ─── Image scanning ───────────────────────────────────────────────────────────
// Blurs <img> elements whose alt or title attribute contains a keyword.
// Covers standalone images on Reddit, IMDb, fan wikis, etc.
function scanImages(root) {
  if (!scanRegex) return;
  const imgs = root.querySelectorAll ? root.querySelectorAll("img[alt], img[title]") : [];
  imgs.forEach((img) => {
    if (img.dataset.spoilerImg) return;
    const text = (img.getAttribute("alt") || "") + " " + (img.getAttribute("title") || "");
    scanRegex.lastIndex = 0;
    if (scanRegex.test(text)) {
      img.classList.add("spoiler-img");
      img.dataset.spoilerImg = "true";
    }
  });
}

// ─── Badge counter ────────────────────────────────────────────────────────────
function reportSpoilerCount() {
  // Count card- and image-level blocks only — individual word spans would
  // produce numbers in the hundreds and aren't meaningful for a badge.
  const count =
    document.querySelectorAll(".spoiler-card").length +
    document.querySelectorAll(".spoiler-img").length;

  // Dual-path for MV3 reliability:
  // 1. Write to local storage — this wakes the service worker even if it was
  //    killed between navigations, so the badge always gets set eventually.
  chrome.storage.local.set({ pendingBadgeCount: count });

  // 2. Direct message as a fast path for when the service worker is already up.
  chrome.runtime.sendMessage({ type: "spoilerCount", count }, () => {
    void chrome.runtime.lastError; // suppress "no receiver" console warnings
  });
}

function scanNode(root) {
  if (!root || !scanRegex) return;

  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
        if (parent.classList.contains("spoiler-shield")) return NodeFilter.FILTER_REJECT;
        if (parent.closest(".spoiler-shield")) return NodeFilter.FILTER_REJECT;
        return node.nodeValue.trim().length > 0
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      }
    }
  );

  const nodesToProcess = [];
  let node;
  while ((node = walker.nextNode())) {
    nodesToProcess.push(node);
  }

  nodesToProcess.forEach(processTextNode);
}

function processTextNode(textNode) {
  if (!scanRegex) return;
  const text = textNode.nodeValue;
  if (!scanRegex.test(text)) return;

  scanRegex.lastIndex = 0; // reset after .test()

  const fragment = document.createDocumentFragment();
  let lastIndex = 0;
  let match;

  scanRegex.lastIndex = 0;
  while ((match = scanRegex.exec(text)) !== null) {
    // Text before match
    if (match.index > lastIndex) {
      fragment.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }

    // Blurred spoiler span
    const span = document.createElement("span");
    span.className = "spoiler-shield";
    span.setAttribute("title", "Spoiler — hover to reveal");
    span.setAttribute("data-spoiler", "true");
    span.textContent = match[0];
    fragment.appendChild(span);

    lastIndex = match.index + match[0].length;
  }

  // Remaining text
  if (lastIndex < text.length) {
    fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
  }

  textNode.parentNode.replaceChild(fragment, textNode);
}

// ─── YouTube card blurring ────────────────────────────────────────────────────
function isYouTube() {
  return location.hostname.includes("youtube.com");
}

// Cast a wide net — YouTube has many card element types across pages
const YT_CARD_SELECTORS = [
  "ytd-rich-item-renderer",
  "ytd-compact-video-renderer",
  "ytd-video-renderer",
  "ytd-grid-video-renderer",
  "ytd-reel-item-renderer",
  "ytd-reel-video-renderer",
  "ytd-shelf-renderer",
  "ytd-playlist-video-renderer",
  "ytd-radio-renderer",
  "ytd-search-pyv-renderer",
  "yt-lockup-view-model",
  "ytm-compact-video-renderer",
].join(",");

/**
 * Extract the best available title text from a card element.
 * YouTube encodes the video title in several places depending on the page:
 *   1. aria-label on the thumbnail <a> tag  ← most reliable
 *   2. title attribute on the <a#video-title> link
 *   3. textContent of <h3> or <#video-title>
 *   4. Full card textContent as last resort
 */
function getCardText(card) {
  const parts = [];

  // 1. aria-label on thumbnail / title links (YouTube puts full title here)
  card.querySelectorAll("a[aria-label]").forEach((a) => {
    const v = a.getAttribute("aria-label");
    if (v) parts.push(v);
  });

  // 2. title attribute on anchor
  card.querySelectorAll("a[title]").forEach((a) => {
    const v = a.getAttribute("title");
    if (v) parts.push(v);
  });

  // 3. #video-title element text
  const titleEl = card.querySelector("#video-title");
  if (titleEl) parts.push(titleEl.textContent);

  // 4. h3 heading text
  const h3 = card.querySelector("h3");
  if (h3) parts.push(h3.textContent);

  return parts.join(" ");
}

function blurCard(card) {
  if (card.dataset.spoilerCard) return;
  card.classList.add("spoiler-card");
  card.dataset.spoilerCard = "true";
}

function scanYouTubeCards(root) {
  if (!scanRegex || !isYouTube()) return;

  // Pass 1: check known card container elements
  const cards = root.querySelectorAll ? root.querySelectorAll(YT_CARD_SELECTORS) : [];
  cards.forEach((card) => {
    if (card.dataset.spoilerCard) return;
    const text = getCardText(card);
    if (!text) return;
    scanRegex.lastIndex = 0;
    if (scanRegex.test(text)) blurCard(card);
  });

  // Pass 2: scan any <a aria-label> or <a title> whose value matches,
  // then walk up to find the nearest card container. Catches layouts
  // not in YT_CARD_SELECTORS and cards where Pass 1 found no text.
  const links = root.querySelectorAll ? root.querySelectorAll("a[aria-label], a[title]") : [];
  links.forEach((link) => {
    const text = link.getAttribute("aria-label") || link.getAttribute("title") || "";
    scanRegex.lastIndex = 0;
    if (!text || !scanRegex.test(text)) return;
    const card = link.closest(YT_CARD_SELECTORS);
    if (card) blurCard(card);
  });
}

// ─── MutationObserver — handles SPAs and dynamic content ─────────────────────
let pendingNodes = [];
let flushScheduled = false;

function scheduledFlush() {
  flushScheduled = false;
  if (!scanRegex) { pendingNodes = []; return; }

  const batch = pendingNodes.splice(0);
  batch.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      processTextNode(node);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      if (SKIP_TAGS.has(node.tagName)) return;
      scanNode(node);
      scanImages(node);
      if (isYouTube()) scanYouTubeCards(node);
    }
  });

  if (isYouTube()) scanYouTubeCards(document.body);
  reportSpoilerCount();
}

function startObserver() {
  if (observer) observer.disconnect();

  observer = new MutationObserver((mutations) => {
    if (!scanRegex) return;

    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        pendingNodes.push(node);
      });
    });

    // Coalesce rapid-fire mutations into a single flush
    if (!flushScheduled) {
      flushScheduled = true;
      setTimeout(scheduledFlush, 150);
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}

// ─── Cleanup ──────────────────────────────────────────────────────────────────
function removeAllBlurs() {
  document.querySelectorAll(".spoiler-shield").forEach((el) => {
    el.replaceWith(document.createTextNode(el.textContent));
  });
  document.querySelectorAll(".spoiler-card").forEach((card) => {
    card.classList.remove("spoiler-card");
    delete card.dataset.spoilerCard;
  });
  document.querySelectorAll(".spoiler-img").forEach((img) => {
    img.classList.remove("spoiler-img");
    delete img.dataset.spoilerImg;
  });
  reportSpoilerCount();
}
