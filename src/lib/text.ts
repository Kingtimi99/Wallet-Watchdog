import type { CoinReport, Holding, WalletReport } from "./types";

// Token names and symbols are written by whoever created the token, so they're untrusted.
// Scam tokens hide characters in them: zero-width spaces, right-to-left overrides and invisible
// "tag" letters can make a fake coin display exactly like a famous one, or smuggle hidden text.
// Everything shown goes through cleanText, and copycat checks compare tickerSkeleton, which
// also folds look-alike letters from other alphabets.

// Line breaks and tabs become spaces; other control and format characters (zero-width,
// bidi overrides, tags) are removed.
const BREAKS = new RegExp("[\\t\\n\\v\\f\\r\\x85\\p{Zl}\\p{Zp}]", "gu");
const HIDDEN = new RegExp("[\\p{Cc}\\p{Cf}]", "gu");

/** Text that's safe to show: compatibility forms (like full-width letters) folded, hidden characters removed. */
export function cleanText(s: string): string {
  return s.normalize("NFKC").replace(BREAKS, " ").replace(HIDDEN, "").replace(/\s+/g, " ").trim();
}

// Upper-case Cyrillic and Greek letters that look like Latin ones, plus digits used as letters.
const LOOKALIKE = new Map<string, string>([
  ["А", "A"], ["В", "B"], ["Е", "E"], ["К", "K"], ["М", "M"], ["Н", "H"], ["О", "O"], ["Р", "P"], ["С", "C"],
  ["Т", "T"], ["У", "Y"], ["Х", "X"], ["Ѕ", "S"], ["І", "I"], ["Ј", "J"], ["Ԛ", "Q"], ["Ԝ", "W"], ["Ү", "Y"], ["Ӏ", "I"],
  ["Α", "A"], ["Β", "B"], ["Ε", "E"], ["Ζ", "Z"], ["Η", "H"], ["Ι", "I"], ["Κ", "K"], ["Μ", "M"], ["Ν", "N"],
  ["Ο", "O"], ["Ρ", "P"], ["Τ", "T"], ["Υ", "Y"], ["Χ", "X"],
  ["0", "O"], ["1", "I"],
]);

/** What a ticker reads as: hidden characters removed, look-alike letters folded, letters and digits only, upper case. */
export function tickerSkeleton(symbol: string): string {
  let out = "";
  for (const ch of cleanText(symbol).toUpperCase()) out += LOOKALIKE.get(ch) ?? ch;
  return out.replace(/[^A-Z0-9]/g, "");
}

function cleanHolding(h: Holding): Holding {
  return {
    ...h,
    symbol: cleanText(h.symbol) || "?",
    name: cleanText(h.name) || "Unknown token",
    exit: h.exit
      ? { ...h.exit, pools: h.exit.pools.map((p) => ({ ...p, name: cleanText(p.name) || "Pool", dex: cleanText(p.dex) || "unknown" })) }
      : h.exit,
  };
}

/** Cleans every creator-written text field in a report. Also applied to the saved examples. */
export function cleanReport(report: WalletReport): WalletReport {
  return { ...report, holdings: report.holdings.map(cleanHolding) };
}

/** The same for a coin check. */
export function cleanCoinReport(report: CoinReport): CoinReport {
  return { ...report, coin: cleanHolding(report.coin) };
}
