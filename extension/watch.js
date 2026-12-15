// Price alerts: the coins and wallets you asked the extension to watch, and when to warn you.
// Pure functions (no chrome.*, no network), so they can be tested. background.js re-checks each
// watched item through the site's /api/summary every 30 minutes and calls `judge` on the answer.
// Read-only like everything else: an alert only warns you. It never sells or moves anything.

export const MAX_WATCH = 5;
export const DROPS = [10, 20, 30];
export const EVERY_MINUTES = 30;

const RANK = { ok: 0, none: 1, warn: 2, bad: 3 };
const num = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

/** The number an alert follows: a coin's price, or a wallet's value on screen. */
export function valueOf(s) {
  return s?.kind === "wallet" ? num(s.screenUsd) : num(s?.priceUsd);
}

/** A short name for notifications: "$WIF" or "Wallet 9K2h…mKoX". */
export function labelOf(s, address) {
  const short = `${address.slice(0, 4)}…${address.slice(-4)}`;
  if (s?.kind === "wallet") return `Wallet ${short}`;
  const sym = typeof s?.symbol === "string" ? s.symbol.slice(0, 20) : "";
  return sym || `Coin ${short}`;
}

/** A new watch entry, from a summary the popup just showed. Null when it can't be watched. */
export function newEntry(s, dropPct, now = Date.now()) {
  if (!s || s.ok !== true || (s.kind !== "coin" && s.kind !== "wallet") || typeof s.address !== "string") return null;
  return {
    address: s.address,
    kind: s.kind,
    label: labelOf(s, s.address),
    dropPct: DROPS.includes(dropPct) ? dropPct : 20,
    base: valueOf(s), // the value when you started watching (reset after each alert)
    last: valueOf(s),
    tone: RANK[s.tone] !== undefined ? s.tone : "none",
    title: typeof s.title === "string" ? s.title.slice(0, 60) : "",
    since: "watch", // "alert" once the base has been reset by an alert
    at: now,
  };
}

/** Adds or replaces an entry, newest first, at most MAX_WATCH. */
export function addEntry(list, entry) {
  const rest = (Array.isArray(list) ? list : []).filter((e) => e.address !== entry.address);
  return [entry, ...rest].slice(0, MAX_WATCH);
}

const money = (n) => (n >= 1 ? `$${Math.round(n).toLocaleString("en-US")}` : `$${n.toPrecision(3)}`);

/**
 * Compares a fresh summary with a watched entry.
 * Returns the updated entry and, when something is worth a warning, the notification to show.
 */
export function judge(entry, s, now = Date.now()) {
  if (!s || s.ok !== true) return { entry, alert: null };
  const value = valueOf(s);
  const tone = RANK[s.tone] !== undefined ? s.tone : "none";
  const title = typeof s.title === "string" ? s.title.slice(0, 60) : entry.title;
  const next = { ...entry, last: value ?? entry.last, tone, title, at: now, base: entry.base ?? value };
  let alert = null;

  // Got riskier: a new red flag matters more than any price move.
  if (RANK[tone] === RANK.bad && RANK[entry.tone] < RANK.bad) {
    alert = { title: `${entry.label}: ${title}`, message: "It just got a red flag. Open the check to see what changed." };
  } else if (entry.base && value) {
    const fall = ((entry.base - value) / entry.base) * 100;
    if (fall >= entry.dropPct) {
      const what = entry.kind === "wallet" ? "Wallet value" : "Price";
      alert = {
        title: `${entry.label} is down ${Math.round(fall)}%`,
        message: `${what}: ${money(entry.base)} → ${money(value)} since ${entry.since === "alert" ? "the last alert" : "you started watching"}. You set an alert at ${entry.dropPct}%.`,
      };
      next.base = value; // the next alert counts from here
      next.since = "alert";
    }
  }
  return { entry: next, alert };
}

/** "−12% since you started watching", or "" when there's nothing to compare. */
export function changeText(entry) {
  if (!entry.base || !entry.last) return "";
  const ch = ((entry.last - entry.base) / entry.base) * 100;
  if (Math.abs(ch) < 0.5) return "no change yet";
  return `${ch > 0 ? "+" : "−"}${Math.abs(ch).toFixed(Math.abs(ch) < 9.95 ? 1 : 0).replace(/\.0$/, "")}% since ${entry.since === "alert" ? "last alert" : "watching"}`;
}
