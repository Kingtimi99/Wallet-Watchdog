// The Wallet Watchdog site the extension opens. Change this to the live address once the site
// is deployed (people can also change it in the extension's options).
export const DEFAULT_SITE = "http://localhost:3000";

import { cleanSite } from "./detect.js";

/** The site to open: the one saved in options, else the default. */
export async function getSite() {
  const saved = await chrome.storage.sync.get("site").catch(() => ({}));
  return cleanSite(saved.site) ?? DEFAULT_SITE;
}
