// The Wallet Watchdog site the extension opens (people can change it in the extension's options).
export const DEFAULT_SITE = "https://wallet-watchdog.vercel.app";

import { cleanSite } from "./detect.js";

/** The site to open: the one saved in options, else the default. */
export async function getSite() {
  const saved = await chrome.storage.sync.get("site").catch(() => ({}));
  return cleanSite(saved.site) ?? DEFAULT_SITE;
}
