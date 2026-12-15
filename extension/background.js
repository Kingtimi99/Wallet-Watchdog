// Two jobs:
// 1. The right-click menu: "Check with Wallet Watchdog" on a page, a link or highlighted text.
//    It shows the verdict in the toolbar popup; if the browser won't open the popup, it opens the
//    full check on the site in a new tab. Nothing is read from the page itself.
// 2. Price alerts: every 30 minutes, re-check the coins and wallets you chose to watch and show a
//    notification if one fell past your limit or got a red flag. Read-only: it only warns you.
import { getSite } from "./config.js";
import { detect, firstAddress, reportUrl } from "./detect.js";
import { summaryUrl } from "./verdict.js";
import { EVERY_MINUTES, judge } from "./watch.js";

const MENU = "ww-check";

const ALARM = "ww-watch";
const startAlarm = () => chrome.alarms.create(ALARM, { periodInMinutes: EVERY_MINUTES });

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU, title: "Check with Wallet Watchdog", contexts: ["selection", "link", "page"] });
  });
  startAlarm();
});
chrome.runtime.onStartup.addListener(startAlarm);

async function checkWatched() {
  const { watch = [] } = await chrome.storage.local.get("watch");
  if (!Array.isArray(watch) || !watch.length) return;
  const site = await getSite();
  const out = [];
  // One at a time, so a few watched items never trip the site's rate limit.
  for (const entry of watch) {
    let summary = null;
    try {
      const res = await fetch(summaryUrl(site, entry), { credentials: "omit", signal: AbortSignal.timeout(35_000) });
      if (res.ok) summary = await res.json();
    } catch {
      // offline or busy: try again next time
    }
    const { entry: next, alert } = judge(entry, summary);
    out.push(next);
    if (alert) {
      chrome.notifications.create(`ww|${entry.kind}|${entry.address}|${Date.now()}`, {
        type: "basic", iconUrl: "icons/128.png", title: alert.title.slice(0, 80), message: alert.message.slice(0, 200), priority: 2,
      });
    }
  }
  // Keep any change the popup made while we were checking (an item added or removed).
  const { watch: now = [] } = await chrome.storage.local.get("watch");
  const fresh = new Map(out.map((e) => [e.address, e]));
  await chrome.storage.local.set({ watch: now.map((e) => (fresh.has(e.address) && fresh.get(e.address).at >= (e.at ?? 0) ? fresh.get(e.address) : e)) });
}

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === ALARM) checkWatched();
});
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "watch-changed") startAlarm();
});

// Clicking an alert opens the full check on the site.
chrome.notifications.onClicked.addListener(async (id) => {
  const [tag, kind, address] = id.split("|");
  if (tag !== "ww") return;
  const site = await getSite();
  chrome.tabs.create({ url: reportUrl(site, { kind: kind === "wallet" ? "wallet" : "coin", address }) });
  chrome.notifications.clear(id);
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU) return;
  // Highlighted text first, then the link, then the page itself. A bare address could be a coin
  // or a wallet, so the popup tries it as a coin first, then as a wallet ("guess").
  const fromText = firstAddress(info.selectionText);
  const linkAddr = info.linkUrl ? firstAddress(info.linkUrl) : null;
  const found =
    (fromText && { address: fromText, kind: "coin", guess: true }) ||
    (info.linkUrl && (detect(info.linkUrl) || (linkAddr && { address: linkAddr, kind: "coin", guess: true }))) ||
    detect(info.pageUrl ?? tab?.url ?? "");
  if (found) {
    // Handed to the popup through session storage (kept in memory, cleared when the browser closes).
    await chrome.storage.session.set({ pending: { ...found, at: Date.now() } });
    try {
      await chrome.action.openPopup();
      return;
    } catch {
      await chrome.storage.session.remove("pending");
    }
  }
  const site = await getSite();
  const url = found ? reportUrl(site, found) : `${site}/`;
  chrome.tabs.create({ url, index: tab ? tab.index + 1 : undefined });
});
