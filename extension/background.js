// The right-click menu: "Check with Wallet Watchdog" on a page, a link or highlighted text.
// It shows the verdict in the toolbar popup; if the browser won't open the popup, it opens the
// full check on the site in a new tab. Nothing is read from the page itself.
import { getSite } from "./config.js";
import { detect, firstAddress, reportUrl } from "./detect.js";

const MENU = "ww-check";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU, title: "Check with Wallet Watchdog", contexts: ["selection", "link", "page"] });
  });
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
