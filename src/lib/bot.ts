import { analyze } from "./analyze";
import { analyzeCoin, type CheckStatus, type CoinVerdict } from "./coin";
import { pct, price, usd, utcStamp } from "./format";
import { SOLANA_ADDRESS } from "./input";
import { topFlags } from "./present";
import { shortAddress } from "./tokens";
import type { CoinReport, WalletReport } from "./types";

// What the Telegram bot says. Pure functions only (no network), so they can be tested.
// Replies use Telegram's HTML mode: only <b>, <i>, <code> and <a> are used, and every piece of
// text that comes from data (coin names, symbols) is escaped first.

/** Escapes text for Telegram's HTML mode: &, < and > (and quotes, for attributes). */
export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const MAX_PER_MESSAGE = 3;

/**
 * The Solana addresses in a message, in order, without repeats (at most 3).
 * Addresses inside links count too (e.g. a pump.fun or Solscan link), since people paste those.
 */
export function findAddresses(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/[1-9A-HJ-NP-Za-km-z]{32,44}/g)) {
    const a = m[0];
    const before = text[(m.index ?? 0) - 1] ?? "";
    const after = text[(m.index ?? 0) + a.length] ?? "";
    // Part of a longer run of letters (a hash, a signature): not an address.
    if (/[0-9A-Za-z]/.test(before) || /[0-9A-Za-z]/.test(after)) continue;
    // Real addresses mix letters and digits; this skips long words that happen to fit.
    if (!/[0-9]/.test(a) || !/[A-Za-z]/.test(a)) continue;
    if (!SOLANA_ADDRESS.test(a) || out.includes(a)) continue;
    out.push(a);
    if (out.length === MAX_PER_MESSAGE) break;
  }
  return out;
}

/** "/check@WalletWatchdogBot abc" -> { name: "check", rest: "abc" }. Null if it isn't a command. */
export function parseCommand(text: string, botUsername: string | null): { name: string; rest: string } | null {
  const m = /^\/([a-z_]{1,32})(?:@([A-Za-z0-9_]{3,64}))?(?:\s+([\s\S]*))?$/.exec(text.trim());
  if (!m) return null;
  // A command addressed to a different bot isn't ours.
  if (m[2] && botUsername && m[2].toLowerCase() !== botUsername.toLowerCase()) return null;
  return { name: m[1], rest: (m[3] ?? "").trim() };
}

const COIN_ICON: Record<CoinVerdict, string> = { scam: "🚨", risky: "🔴", caution: "🟡", clear: "🟢" };
const COIN_LABEL: Record<CoinVerdict, string> = { scam: "Likely a scam", risky: "High risk", caution: "Things to watch", clear: "No red flags" };
const CHECK_ICON: Record<CheckStatus, string> = { fail: "❌", warn: "⚠️", pass: "✅", unknown: "❔" };
const FOOT = (fetchedAt: string) => `<i>Data: CoinGecko API (on-chain data from GeckoTerminal), ${esc(utcStamp(fetchedAt))}. Not financial advice.</i>`;

export type BotReply = { text: string; button: { text: string; url: string } | null };

const link = (site: string | null, q: string) => (site ? `${site.replace(/\/+$/, "")}/?${q}` : null);

/** A coin check, as a Telegram message. */
export function coinReply(r: CoinReport, site: string | null, buyUsd = 1_000): BotReply {
  const c = analyzeCoin(r, buyUsd);
  const h = r.coin;
  const lines: string[] = [];
  lines.push(`${COIN_ICON[c.verdict]} <b>${COIN_LABEL[c.verdict]}</b> · <b>${esc(h.symbol)}</b> ${esc(h.name)}`);
  lines.push(`<code>${esc(r.address)}</code>`);
  lines.push("");
  lines.push(`${esc(c.headline)}. ${esc(c.summary)}`);
  const issues = c.checks.filter((k) => k.status === "fail" || k.status === "warn").slice(0, 5);
  if (issues.length) {
    lines.push("");
    for (const k of issues) lines.push(`${CHECK_ICON[k.status]} ${esc(k.label)}: ${esc(k.value)}`);
  }
  const passed = c.checks.filter((k) => k.status === "pass").length;
  const unknown = c.checks.filter((k) => k.status === "unknown").length;
  lines.push(`✅ ${passed} passed${unknown ? ` · ❔ ${unknown} not known` : ""}`);
  const e = c.row.exit;
  lines.push("");
  if (e.proceedsUsd !== null) {
    const slide = e.slidePct !== null && e.slidePct > 0.05 ? ` (−${pct(e.slidePct, 1)})` : "";
    lines.push(`💵 Buy ${usd(buyUsd)} and sell it all at once: about <b>${usd(e.proceedsUsd)}</b>${slide}`);
  } else {
    lines.push(`💵 ${esc(e.note)}`);
  }
  if (r.priceUsd !== null) lines.push(`Price ${price(r.priceUsd)}${r.volume24hUsd !== null ? ` · ${usd(r.volume24hUsd, { compact: true })} traded in 24h` : ""}`);
  lines.push("");
  lines.push(FOOT(r.fetchedAt));
  const url = link(site, `mode=coin&address=${encodeURIComponent(r.address)}`);
  return { text: lines.join("\n"), button: url ? { text: "Open the full check", url } : null };
}

const STATUS_ICON = { healthy: "🟢", attention: "🟡", risk: "🔴" } as const;
const STATUS_LABEL = { healthy: "Healthy", attention: "Needs attention", risk: "At risk" } as const;

/** A wallet check, as a Telegram message. */
export function walletReply(r: WalletReport, site: string | null): BotReply {
  const a = analyze(r);
  const lines: string[] = [];
  if (!a.hasValue) {
    lines.push(`⚪️ <b>${esc(a.headline)}</b>`);
    lines.push(`<code>${esc(r.address)}</code>`);
    lines.push("");
    lines.push(esc(a.summary));
  } else {
    lines.push(`${STATUS_ICON[a.status]} <b>${STATUS_LABEL[a.status]}</b> · health score <b>${a.score}/100</b>`);
    lines.push(`<code>${esc(r.address)}</code>`);
    lines.push("");
    lines.push(`${esc(a.headline)}. ${esc(a.summary)}`);
    lines.push("");
    const cut = a.screenUsd > 0 ? 100 - (a.cashOutUsd / a.screenUsd) * 100 : 0;
    lines.push(`💰 On screen <b>${usd(a.screenUsd)}</b> · if sold today <b>${usd(a.cashOutUsd)}</b>${cut >= 0.5 ? ` (−${pct(cut, 1)})` : ""}`);
    // Why the score is what it is, in the wallet's own numbers.
    if (a.hardPct >= 10) lines.push(`🐢 ${pct(a.hardPct)} of it is hard to sell quickly`);
    if (a.biggest && a.biggest.pct >= 50) lines.push(`⚖️ ${pct(a.biggest.pct)} sits in ${esc(a.biggest.label)}`);
    const flags = topFlags(a);
    if (flags.length) {
      for (const f of flags.slice(0, 3)) lines.push(`🚩 <b>${esc(f.names)}</b>: ${esc(f.title)}`);
      if (flags.length > 3) lines.push(`…and ${flags.length - 3} more`);
    } else {
      lines.push("✅ No scam warnings on its coins");
    }
  }
  if (a.bait.length) lines.push(`⚠️ ${a.bait.length} scam-bait ${a.bait.length === 1 ? "token" : "tokens"}: never visit the sites in their names.`);
  lines.push("");
  lines.push(FOOT(r.fetchedAt));
  const url = link(site, `address=${encodeURIComponent(r.address)}`);
  return { text: lines.join("\n"), button: url ? { text: "Open the full report", url } : null };
}

export function helpReply(inGroup: boolean, site: string | null): BotReply {
  const lines = [
    "🐕 <b>Wallet Watchdog</b> checks Solana coins and wallets before you trust them.",
    "",
    inGroup
      ? "In this group I check every coin address that's posted and reply with a verdict: copycats, honeypots, who controls the coin, and what you'd really get back if you sold."
      : "Send me a coin or wallet address (or a pump.fun, DexScreener or Solscan link) and I'll reply with a verdict.",
    "",
    "<b>/check</b> &lt;address&gt; checks a coin or a wallet.",
    "",
    "Read-only: I never ask for keys or connect to wallets. Never share your recovery phrase with anyone, including bots.",
    "<i>Data: CoinGecko API. Not financial advice.</i>",
  ];
  return { text: lines.join("\n"), button: site ? { text: "Open Wallet Watchdog", url: site.replace(/\/+$/, "") + "/" } : null };
}

/**
 * A stricter recovery-phrase test for group chats, where people write ordinary sentences:
 * exactly 12, 15, 18, 21 or 24 lowercase words of 3 to 8 letters (the shape of real phrases),
 * or a private key on its own.
 */
export function looksSecretInGroup(raw: string): boolean {
  const text = raw.trim();
  const words = text.split(/[\s,]+/).filter((w) => w && !/^\d+[.)]?$/.test(w));
  if ([12, 15, 18, 21, 24].includes(words.length) && words.every((w) => /^[a-z]{3,8}$/.test(w))) return true;
  return /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(text);
}

export const SECRET_WARNING_BOT =
  "⚠️ That looks like a recovery phrase or private key. Delete that message now: whoever has it can take your money. I only ever need public addresses.";

export function failReply(reason: string, address: string): BotReply {
  const short = `<code>${esc(shortAddress(address))}</code>`;
  const text =
    reason === "notfound" ? `I couldn't find a coin or wallet at ${short} on Solana.`
    : reason === "busy" || reason === "cg-busy" || reason === "limited" ? `I'm busy right now. Please try ${short} again in a minute.`
    : reason === "nokey" || reason === "unavailable" ? "Live checks are switched off right now. Please try again later."
    : `I couldn't reach CoinGecko to check ${short}. Please try again in a moment.`;
  return { text, button: null };
}
