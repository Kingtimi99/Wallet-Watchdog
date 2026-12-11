import { cleanText } from "./text";

// Scam "bait" tokens: someone sends a free token whose name is an advert, like
// "Visit sol-rewards.app to claim" or "$5000 USDC airdrop | claim at jup-drop.xyz".
// The token itself is harmless; the website is not. It asks you to connect your wallet and
// sign something, and that signature empties the wallet. So any token that carries a web
// address or a "claim your prize" message in its name gets a plain warning.
//
// Kept deliberately narrow so real coins aren't accused: a dot alone ("Bonk 2.0") isn't a
// web address, and a lone word like "Reward" or "Free" inside a name isn't bait.

export type BaitKind = "link" | "lure";
export type Bait = { kind: BaitKind; match: string };

// Dots that scammers use instead of "." so a filter misses the address. Full-width and
// one-dot-leader forms are already folded to "." by cleanText (NFKC); these two are not.
const ODD_DOTS = new RegExp(`[${String.fromCodePoint(0x3002, 0xff61)}]`, "g");

// Endings seen on scam links, plus the common ones. Letters only, so "2.0" never matches.
const TLDS = [
  "com", "net", "org", "io", "xyz", "app", "gg", "fun", "site", "top", "cc", "vip", "pro", "info", "me", "co",
  "live", "online", "club", "link", "click", "lol", "art", "ai", "so", "to", "sh", "tech", "store", "shop",
  "world", "claim", "claims", "money", "finance", "cash", "space", "website", "bet", "win", "us", "biz", "dev",
  "network", "digital", "events", "gift", "promo", "today", "zone", "tokens", "exchange", "foundation", "fi",
];

const URL_START = /\b(?:https?:\/\/|www\.)[^\s|]+/i;
// "name.tld", or with the dot in brackets: "claim[.]app", "claim (.) app". A plain dot must touch
// both sides, so "J. Money" or "Dr. Pepe" is not an address.
const DOMAIN = new RegExp(`(?<![a-z0-9-])([a-z0-9][a-z0-9-]{0,62})(?:\\s?(?:\\[\\.\\]|\\(\\.\\))\\s?|\\.)(${TLDS.join("|")})(?![a-z0-9])`, "i");
// Phrases that only make sense as an advert. Whole words, so "BartSimpsonGordonFreeman" is fine.
const LURES: RegExp[] = [
  /\bclaim(?:s|ing|ed)?\b/i,
  /\bvisit\b/i,
  /\bredeem\b/i,
  /\bvouchers?\b/i,
  /\beligible\b/i,
  /\bairdrops?\b/i,
  /\bfree\s+(?:sol|usdc|usdt|tokens?|nfts?|mint|money|crypto|drop)\b/i,
  /\byou(?:'ve|\s+have)?\s+(?:won|received|been\s+selected)\b/i,
  /\bcongrat(?:s|ulations)?\b/i,
];

/** Returns why a token's name or symbol looks like scam bait, or null. */
export function baitIn(name: string, symbol: string): Bait | null {
  const text = cleanText(`${name} ${symbol}`).replace(ODD_DOTS, ".");
  const url = URL_START.exec(text);
  if (url) return { kind: "link", match: url[0].slice(0, 60) };
  const dom = DOMAIN.exec(text);
  if (dom) return { kind: "link", match: dom[0].replace(/\s/g, "").slice(0, 60) };
  for (const re of LURES) {
    const m = re.exec(text);
    if (m) return { kind: "lure", match: m[0] };
  }
  return null;
}
