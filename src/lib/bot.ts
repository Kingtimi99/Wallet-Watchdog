import { analyze, type ScorePartId } from "./analyze";
import { analyzeCoin, type CheckStatus, type CoinVerdict } from "./coin";
import { dayLabel, pct, plural, price, usd, utcStamp } from "./format";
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

/** A coin check, as a Telegram message: verdict, what we found, what selling would get you, a few facts, one tip. */
export function coinReply(r: CoinReport, site: string | null, buyUsd = 1_000): BotReply {
  const c = analyzeCoin(r, buyUsd);
  const h = r.coin;
  const lines: string[] = [];
  lines.push(`${COIN_ICON[c.verdict]} <b>${COIN_LABEL[c.verdict]}</b> · <b>${esc(h.symbol)}</b> ${esc(h.name)}`);
  lines.push(`<code>${esc(r.address)}</code>`);
  lines.push("");
  lines.push(esc(
    c.verdict === "caution" ? "No red flags, but check the warnings below before you buy."
      : c.verdict === "risky" && !c.bad.length ? "It fails a check below. Think twice."
      : c.summary,
  ));

  lines.push("", "<b>What we found</b>");
  const issues = c.checks.filter((k) => k.status === "fail" || k.status === "warn").slice(0, 5);
  for (const k of issues) lines.push(`${CHECK_ICON[k.status]} ${esc(k.label)}: ${esc(k.value)}`);
  const passed = c.checks.filter((k) => k.status === "pass").length;
  const unknown = c.checks.filter((k) => k.status === "unknown").length;
  lines.push(`✅ ${passed} ${passed === 1 ? "check" : "checks"} passed${unknown ? ` · ❔ ${unknown} not known` : ""}`);

  const e = c.row.exit;
  lines.push("", `<b>If you buy ${usd(buyUsd)}</b>`);
  if (e.proceedsUsd !== null) {
    const loss = e.slidePct !== null && e.slidePct > 0.05 ? `, a ${pct(e.slidePct, 1)} loss` : ", about what you paid";
    lines.push(`💵 Selling it all at once gets back about <b>${usd(e.proceedsUsd)}</b>${loss}.`);
  } else {
    lines.push(`💵 ${esc(e.note)}`);
  }

  const facts: string[] = [];
  if (r.priceUsd !== null) facts.push(`Price ${price(r.priceUsd)}`);
  if (r.volume24hUsd !== null) facts.push(`${usd(r.volume24hUsd, { compact: true })} traded in 24h`);
  const d = c.row.ageDays;
  if (d !== null) facts.push(d < 1 ? "less than a day old" : d < 60 ? `${plural(d, "day")} old` : d < 730 ? `${plural(Math.floor(d / 30.44), "month")} old` : `${plural(Math.floor(d / 365.25), "year")} old`);
  if (h.safety?.holders != null) facts.push(`${h.safety.holders.toLocaleString("en-US")} holders`);
  if (facts.length) lines.push("", "<b>The coin</b>", esc(facts.join(" · ")));

  const tip =
    c.verdict === "scam" ? c.bad.find((f) => f.fix)?.fix ?? "Don't buy it, and never open its links."
    : c.verdict === "risky" ? c.bad.find((f) => f.fix)?.fix ?? "If you buy at all, keep it small: only what you could afford to lose."
    : c.verdict === "caution" ? "Look closer first, and keep it small until the warnings clear."
    : "No warning signs found. Prices can still fall, so only put in what you could afford to lose.";
  lines.push("", `👉 <b>What to do:</b> ${esc(tip)}`);
  lines.push("", FOOT(r.fetchedAt));
  const url = link(site, `mode=coin&address=${encodeURIComponent(r.address)}`);
  return { text: lines.join("\n"), button: url ? { text: "Open the full check", url } : null };
}

const STATUS_ICON = { healthy: "🟢", attention: "🟡", risk: "🔴" } as const;
const STATUS_LABEL = { healthy: "Healthy", attention: "Needs attention", risk: "At risk" } as const;
// One plain tip for the score part that lost the most points.
const PART_TIP: Record<ScorePartId, string> = {
  cashout: "Sell big positions in small pieces, or move some into coins that are easy to sell.",
  spread: "Spread it out, so no single coin (or bunch of small coins) is most of the wallet.",
  cushion: "Keep some in dollar coins like USDC, as a cushion for bad days.",
  safety: "Shrink or sell the coins with warnings first.",
  clutter: "Ignore the spam tokens, and never open their links.",
};

/** A wallet check, as a Telegram message: score, money, why the score, warnings, one tip. */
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
    lines.push(esc(a.summary));

    lines.push("", "<b>The money</b>");
    const cut = a.screenUsd > 0 ? 100 - (a.cashOutUsd / a.screenUsd) * 100 : 0;
    lines.push(`💰 On screen <b>${usd(a.screenUsd)}</b> · if sold today <b>${usd(a.cashOutUsd)}</b>${cut >= 0.5 ? ` (−${pct(cut, 1)})` : ""}`);
    lines.push(a.stableUsd >= 1 ? `🛟 ${pct(a.stablePct)} in dollar coins (${usd(a.stableUsd)})` : "🛟 No dollar coins to fall back on");
    const top = a.rows.slice(0, 3).map((r) => `${esc(r.h.symbol)} ${pct(r.pct)}`);
    if (top.length) lines.push(`🪙 Biggest: ${top.join(" · ")}${a.rows.length > 3 ? ` · +${a.rows.length - 3} more` : ""}`);
    if (a.badDay) lines.push(`📉 Worst day of the last 90: ${esc(dayLabel(a.badDay.date))}, −${pct(a.badDay.lossPct, 1)} (${usd(a.badDay.lossUsd)})`);

    // Why the score: only the parts that lost real points, worst first.
    const weak = a.parts.filter((p) => p.max - p.points >= p.max * 0.2).sort((x, y) => (y.max - y.points) - (x.max - x.points)).slice(0, 3);
    lines.push("", "<b>Why this score</b>");
    if (weak.length) for (const p of weak) lines.push(`▫️ ${esc(p.label)} <b>${Math.round(p.points)}/${p.max}</b>: ${esc(p.why)}`);
    else lines.push("✅ Every part scores well.");

    const flags = topFlags(a);
    if (flags.length) {
      lines.push("", "<b>Warnings</b>");
      for (const f of flags.slice(0, 3)) lines.push(`🚩 <b>${esc(f.names)}</b>: ${esc(f.title)}`);
      if (flags.length > 3) lines.push(`…and ${flags.length - 3} more`);
    } else {
      lines.push("", "✅ No scam warnings on its coins");
    }
    if (weak.length) lines.push("", `👉 <b>First fix:</b> ${esc(PART_TIP[weak[0].id])}`);
  }
  if (!a.hasValue && a.bait.length) lines.push(`⚠️ ${a.bait.length} scam-bait ${a.bait.length === 1 ? "token" : "tokens"}: never visit the sites in their names.`);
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
