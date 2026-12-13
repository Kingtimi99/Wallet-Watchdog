import { analyze } from "./analyze";
import { analyzeCoin, type CheckStatus, type CoinVerdict } from "./coin";
import { topFlags } from "./present";
import type { CoinReport, Source, WalletReport } from "./types";

// The short version of a check, for the browser extension's popup. Pure functions (no network),
// built from the same analysis as the website and the Telegram bot, so all three agree.
// Every number here is calculated from the CoinGecko report; `sources` says where and when.

export type Tone = "bad" | "warn" | "ok" | "none";
export type SummaryLine = { tone: Tone; text: string };
type Shared = {
  ok: true;
  address: string;
  tone: Tone;
  title: string; // "Likely a scam", "Healthy"
  headline: string;
  summary: string;
  lines: SummaryLine[];
  fetchedAt: string;
  sources: Pick<Source, "label" | "endpoint" | "fetchedAt">[];
};
export type CoinSummary = Shared & {
  kind: "coin";
  symbol: string;
  name: string;
  passed: number;
  unknown: number;
  priceUsd: number | null;
  volume24hUsd: number | null;
  sell: { buyUsd: number; proceedsUsd: number | null; slidePct: number | null; note: string };
};
export type WalletSummary = Shared & {
  kind: "wallet";
  score: number | null; // null when the wallet holds nothing of value
  screenUsd: number;
  cashOutUsd: number;
};

const COIN_TONE: Record<CoinVerdict, Tone> = { scam: "bad", risky: "bad", caution: "warn", clear: "ok" };
const COIN_TITLE: Record<CoinVerdict, string> = { scam: "Likely a scam", risky: "High risk", caution: "Things to watch", clear: "No red flags" };
const CHECK_TONE: Record<CheckStatus, Tone> = { fail: "bad", warn: "warn", pass: "ok", unknown: "none" };
const WALLET_TONE = { healthy: "ok", attention: "warn", risk: "bad" } as const;
const WALLET_TITLE = { healthy: "Healthy", attention: "Needs attention", risk: "At risk" } as const;

const sourcesOf = (s: Source[]) => s.map(({ label, endpoint, fetchedAt }) => ({ label, endpoint, fetchedAt }));
const pct0 = (n: number) => `${Math.round(n)}%`;

export function coinSummary(r: CoinReport, buyUsd = 1_000): CoinSummary {
  const c = analyzeCoin(r, buyUsd);
  const issues = c.checks.filter((k) => k.status === "fail" || k.status === "warn").slice(0, 4);
  const e = c.row.exit;
  return {
    ok: true,
    kind: "coin",
    address: r.address,
    tone: COIN_TONE[c.verdict],
    title: COIN_TITLE[c.verdict],
    headline: c.headline,
    summary: c.summary,
    lines: issues.map((k) => ({ tone: CHECK_TONE[k.status], text: `${k.label}: ${k.value}` })),
    symbol: r.coin.symbol,
    name: r.coin.name,
    passed: c.checks.filter((k) => k.status === "pass").length,
    unknown: c.checks.filter((k) => k.status === "unknown").length,
    priceUsd: r.priceUsd,
    volume24hUsd: r.volume24hUsd,
    sell: { buyUsd, proceedsUsd: e.proceedsUsd, slidePct: e.slidePct, note: e.note },
    fetchedAt: r.fetchedAt,
    sources: sourcesOf(r.sources),
  };
}

export function walletSummary(r: WalletReport): WalletSummary {
  const a = analyze(r);
  const lines: SummaryLine[] = [];
  if (a.hasValue) {
    if (a.hardPct >= 10) lines.push({ tone: "warn", text: `${pct0(a.hardPct)} of it is hard to sell quickly` });
    if (a.biggest && a.biggest.pct >= 50) lines.push({ tone: "warn", text: `${pct0(a.biggest.pct)} sits in ${a.biggest.label}` });
    const flags = topFlags(a);
    for (const f of flags.slice(0, 3)) lines.push({ tone: "bad", text: `${f.names}: ${f.title}` });
    if (flags.length > 3) lines.push({ tone: "bad", text: `…and ${flags.length - 3} more warnings` });
    if (!flags.length) lines.push({ tone: "ok", text: "No scam warnings on its coins" });
  } else if (a.bait.length) {
    lines.push({ tone: "bad", text: `${a.bait.length} scam-bait ${a.bait.length === 1 ? "token" : "tokens"}: never visit the sites in their names` });
  }
  return {
    ok: true,
    kind: "wallet",
    address: r.address,
    tone: a.hasValue ? WALLET_TONE[a.status] : "none",
    title: a.hasValue ? WALLET_TITLE[a.status] : a.headline,
    headline: a.headline,
    summary: a.summary,
    lines,
    score: a.hasValue ? a.score : null,
    screenUsd: a.screenUsd,
    cashOutUsd: a.cashOutUsd,
    fetchedAt: r.fetchedAt,
    sources: sourcesOf(r.sources),
  };
}
