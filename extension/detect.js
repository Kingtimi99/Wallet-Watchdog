// Finds the Solana coin or wallet a page is about, from its address (URL) alone.
// The extension never reads the page itself: only the address of the tab you're looking at,
// and only when you click the button or the right-click menu.

const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const ANY_ADDRESS = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;

// The SOL and dollar side of a swap: never the coin someone wants checked.
const BASE_ASSETS = new Set([
  "So11111111111111111111111111111111111111112", // wrapped SOL
  "11111111111111111111111111111111", // native SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

/** True for something shaped like a Solana address that mixes letters and digits. */
export function isAddress(s) {
  return typeof s === "string" && ADDRESS.test(s) && /[0-9]/.test(s) && /[A-Za-z]/.test(s);
}

/** The first Solana address in some text (for highlighted text), or null. */
export function firstAddress(text) {
  for (const m of String(text ?? "").matchAll(ANY_ADDRESS)) {
    const s = text[(m.index ?? 0) - 1] ?? "";
    const e = text[(m.index ?? 0) + m[0].length] ?? "";
    if (/[0-9A-Za-z]/.test(s) || /[0-9A-Za-z]/.test(e)) continue;
    if (isAddress(m[0])) return m[0];
  }
  return null;
}

/**
 * What a page is about: { address, kind: "coin" | "wallet", site } or null.
 * DexScreener and GeckoTerminal links hold a trading pool's address; the site looks up its coin.
 */
export function detect(rawUrl) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\./, "");
  const parts = u.pathname.split("/").filter(Boolean);
  const q = (k) => u.searchParams.get(k);
  const at = (i) => (isAddress(parts[i]) ? parts[i] : null);
  const coin = (address, site) => (address ? { address, kind: "coin", site } : null);
  const wallet = (address, site) => (address ? { address, kind: "wallet", site } : null);

  switch (host) {
    case "pump.fun":
      if (parts[0] === "coin") return coin(at(1), "pump.fun");
      if (parts[0] === "profile") return wallet(at(1), "pump.fun");
      return coin(at(0), "pump.fun");

    case "solscan.io":
      if (q("cluster") && q("cluster") !== "mainnet") return null;
      if (parts[0] === "token") return coin(at(1), "Solscan");
      if (parts[0] === "account") return wallet(at(1), "Solscan");
      return null;

    case "birdeye.so": {
      const chain = q("chain");
      if (chain && chain !== "solana") return null;
      const i = parts[0] === "solana" ? 1 : 0; // birdeye.so/solana/token/... and birdeye.so/token/...
      if (parts[i] === "token") return coin(at(i + 1), "Birdeye");
      if (parts[i] === "profile") return wallet(at(i + 1), "Birdeye");
      return null;
    }

    case "jup.ag": {
      if (parts[0] === "tokens") return coin(at(1), "Jupiter");
      if (parts[0] === "portfolio") return wallet(at(1), "Jupiter");
      // Swaps: jup.ag/swap/SOL-<coin>, jup.ag/swap?sell=...&buy=<coin>. The coin is whichever side isn't SOL or dollars.
      if (parts[0] === "swap") {
        const sides = [q("buy"), q("outputMint"), ...(parts[1] ?? "").split("-"), q("sell"), q("inputMint")];
        const pick = sides.find((s) => isAddress(s) && !BASE_ASSETS.has(s));
        return coin(pick ?? null, "Jupiter");
      }
      return null;
    }

    case "dexscreener.com":
      return parts[0] === "solana" ? coin(at(1), "DexScreener") : null;

    case "geckoterminal.com":
      if (parts[0] !== "solana") return null;
      if (parts[1] === "pools" || parts[1] === "tokens") return coin(at(2), "GeckoTerminal");
      return null;

    default:
      return null;
  }
}

/** The link to the full check on the Wallet Watchdog site. */
export function reportUrl(site, found) {
  const base = String(site).replace(/\/+$/, "");
  const a = encodeURIComponent(found.address);
  return found.kind === "wallet" ? `${base}/?address=${a}` : `${base}/?mode=coin&address=${a}`;
}

/** Only an https address, or this computer while testing, can be the site the extension opens. */
export function cleanSite(raw) {
  try {
    const u = new URL(String(raw ?? "").trim());
    const local = u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
    return u.protocol === "https:" || local ? u.origin : null;
  } catch {
    return null;
  }
}

/** A recovery phrase (12 to 24 plain words) or a private key: never to be sent anywhere. */
export function looksSecret(raw) {
  const text = String(raw ?? "").trim();
  const words = text.split(/[\s,]+/).filter((w) => w && !/^\d+[.)]?$/.test(w));
  if (words.length >= 12 && words.every((w) => /^[a-z]+$/i.test(w))) return true;
  return /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(text) || /^\[\s*\d{1,3}(\s*,\s*\d{1,3}){31,}\s*,?\s*\]$/.test(text);
}
