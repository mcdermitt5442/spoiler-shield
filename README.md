# 🛡️ Spoiler Shield

A Chromium extension that blurs spoilers across the entire web — YouTube recommendations, Reddit, social media, news sites, everywhere.

## How to install

Chrome and Edge support loading unpacked extensions directly from a folder:

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select the `spoiler-shield` folder (the one containing `manifest.json`)
5. The 🛡️ shield icon will appear in your toolbar

> **Edge:** go to `edge://extensions` → same steps.

---

## How to use

Click the 🛡️ icon in your toolbar to open the popup.

### Shows & Topics tab
Type a show name (e.g. *The Boys*, *Severance*, *Shogun*) and click **Add**.  
Spoiler Shield automatically expands popular shows into their character and actor names. You can also add your own comma-separated related terms for any show.

**Pre-loaded show databases include:**
The Boys · House of the Dragon · Game of Thrones · The Last of Us · Succession · Stranger Things · The Walking Dead · Breaking Bad · Better Call Saul · The Mandalorian · Andor · Wednesday · Euphoria · Severance · The White Lotus · Shogun

### Keywords tab
Add individual words or phrases to hide anywhere — e.g. `dies`, `season finale`, `killed`.

### Revealing blurred content
- **Inline text** — hover over blurred text to reveal it
- **YouTube cards** — hover over the card to unblur it

### Enable / disable
Use the toggle in the top-right of the popup to quickly turn the extension on or off without changing your settings.

---

## File structure

```
spoiler-shield/
├── manifest.json       Extension manifest (MV3)
├── content.js          Page scanner + blur engine
├── spoiler.css         Injected blur styles
├── popup.html          Toolbar popup UI
├── popup.js            Popup logic
├── popup.css           Popup styles
├── background.js       Service worker (minimal)
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## Notes & tips

- The extension watches for dynamically added content (YouTube SPA navigation, infinite scroll, etc.) using a `MutationObserver`, so new recommendations that load as you scroll are also caught.
- Keyword matching is **case-insensitive** and handles partial matches within sentences.
- Your show list and keywords sync across Chrome profiles via `chrome.storage.sync`.
- No data leaves your browser — everything runs locally.
