// The right-click menu: "Check with Wallet Watchdog" on a page, a link or highlighted text.
// It opens the full check on the site in a new tab. Nothing is read from the page itself.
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
  // Highlighted text first, then the link, then the page itself.
  const fromText = firstAddress(info.selectionText);
  const found =
    (fromText && { address: fromText, kind: "coin" }) ||
    (info.linkUrl && (detect(info.linkUrl) || (firstAddress(info.linkUrl) && { address: firstAddress(info.linkUrl), kind: "coin" }))) ||
    detect(info.pageUrl ?? tab?.url ?? "");
  const site = await getSite();
  const url = found ? reportUrl(site, found) : `${site}/`;
  chrome.tabs.create({ url, index: tab ? tab.index + 1 : undefined });
});
