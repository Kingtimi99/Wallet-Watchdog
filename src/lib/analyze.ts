import { baitIn, type BaitKind } from "./bait";
import { proceeds, safeChunk, slidePct } from "./exit";
import { pct, plural, usd } from "./format";
import { copycatOf, shortAddress } from "./tokens";
import type { ExitData, Holding, PriceHistory, SourceId, WalletReport } from "./types";

// Turns a WalletReport into plain-English findings. Pure functions only: no fetching, no
// randomness, so the same report always gives the same answer (and it's easy to test).

const DAY = 86_400;
const TINY_USD = 1; // below this a holding is dust
const ESTABLISHED_RANK = 500; // CoinGecko market-cap rank that counts as an established coin
export const isEstablished = (h: Holding) => h.market?.rank != null && h.market.rank <= ESTABLISHED_RANK;

export type Level = "bad" | "note";
export type Evidence = { label: string; value: string; src?: SourceId[] };
export type FlagId =
  | "copycat" | "honeypot" | "no-buyers" | "launchpad" | "freeze" | "mint"
  | "young" | "whales" | "dev" | "low-trust" | "selling" | "bait";
export type Flag = { id: FlagId; level: Level; title: string; text: string; evidence: Evidence[]; fix?: string };

export type ExitBasis = "cash" | "deep" | "pools" | "none" | "unknown";
export type ExitEstimate = {
  basis: ExitBasis;
  proceedsUsd: number | null; // what selling it all at once would likely bring
  slidePct: number | null; // how far below the screen price that is
  buyerUsd: number | null; // SOL + dollar coins waiting to buy it
  safeChunkUsd: number | null; // biggest single sale that keeps the slide under 1%
  note: string;
  src: SourceId[];
};
export type Sellability = "easy" | "some" | "hard" | "none" | "unknown";

export type Trend = {
  change30dPct: number | null;
  change90dPct: number | null;
  worstDay: { date: string; pct: number } | null;
  src: SourceId;
};

export type Row = {
  h: Holding;
  value: number;
  pct: number;
  group: "USD" | "SOL" | "token";
  exit: ExitEstimate;
  sell: Sellability;
  flags: Flag[];
  ageDays: number | null;
  trend: Trend | null;
  established: boolean;
};

export type Exposure = { key: string; label: string; value: number; pct: number; symbols: string[] };

export type ScorePartId = "cashout" | "spread" | "cushion" | "safety" | "clutter";
export type ScorePart = { id: ScorePartId; label: string; points: number; max: number; why: string; src: SourceId[] };

export type BadDay = {
  date: string; // the UTC day it happened (YYYY-MM-DD)
  lossPct: number; // what this wallet, as it is today, would have lost that day
  lossUsd: number;
  coveragePct: number; // share of the value we had price history for
  typicalPct: number; // a normal day's move, for context
  days: number; // how many days we compared
  movers: { symbol: string; pct: number }[];
  src: SourceId[];
};

export type Status = "healthy" | "attention" | "risk";

/** A token whose name is an advert for a scam website. Found among all holdings, dust included. */
export type BaitToken = { address: string; symbol: string; name: string; kind: BaitKind; match: string; valueUsd: number | null; src: SourceId };

export type Analysis = {
  hasValue: boolean;
  screenUsd: number;
  cashOutUsd: number;
  haircutUsd: number;
  haircutPct: number;
  unknownExitUsd: number;
  stableUsd: number;
  stablePct: number;
  solUsd: number;
  rows: Row[]; // holdings worth $1 or more, biggest first
  tiny: { count: number; usd: number };
  unpriced: number;
  bait: BaitToken[]; // scam-bait tokens anywhere in the wallet, including tiny and unpriced ones
  exposures: Exposure[];
  biggest: Exposure | null; // largest exposure that isn't dollar coins
  hardUsd: number;
  hardPct: number;
  riskyUsd: number; // value in coins with at least one red flag
  riskyPct: number;
  youngUsd: number;
  youngPct: number;
  uncheckedSafetyPct: number; // share of value in coins we couldn't safety-check
  score: number;
  parts: ScorePart[];
  status: Status;
  headline: string;
  summary: string;
  badDay: BadDay | null;
  valueHistory: ValueHistory | null;
  balancesSrc: SourceId;
};

/** Today's coins valued at each day's closing price: what this wallet would have been worth. */
export type ValueHistory = {
  points: [number, number][]; // [unix seconds, USD], oldest first; the last point is today's screen value
  changePct: number; // first point to today
  coveragePct: number; // share of today's value with price history (or dollar coins); the rest is held flat
  src: SourceId[];
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const money = (n: number) => usd(n, { compact: n >= 10_000_000 });

/** "WEN, WIF ×2, ZEUS": names in order, repeats counted (copycats often share a ticker). */
export function nameList(symbols: string[], max = 4): string {
  const counts = new Map<string, number>();
  for (const s of symbols) counts.set(s, (counts.get(s) ?? 0) + 1);
  const names = [...counts.entries()].map(([s, n]) => (n > 1 ? `${s} ×${n}` : s));
  return names.length > max ? `${names.slice(0, max).join(", ")} and ${names.length - max} more` : names.join(", ");
}
const isoDay = (unix: number) => new Date(unix * 1000).toISOString().slice(0, 10);

// ---------- per-coin pieces ----------

export function estimateExit(h: Holding, value: number, report: Pick<WalletReport, "solMarket">): ExitEstimate {
  const base = { buyerUsd: null, safeChunkUsd: null };
  if (h.kind === "stable") {
    return { ...base, basis: "cash", proceedsUsd: value, slidePct: 0, note: "A dollar coin: as good as cash.", src: [h.src] };
  }
  if (h.kind === "sol" || h.kind === "staked-sol") {
    const m = report.solMarket;
    const why =
      h.kind === "staked-sol"
        ? "Staked SOL swaps back to SOL, so it counts at full value."
        : m?.volume24hUsd
          ? `SOL trades about ${usd(m.volume24hUsd, { compact: true })} a day, so it counts at full value.`
          : "SOL is one of the most traded coins, so it counts at full value.";
    return { ...base, basis: "deep", proceedsUsd: value, slidePct: 0, note: why, src: m ? [h.src, m.src] : [h.src] };
  }
  const e: ExitData | null | undefined = h.exit;
  if (e === undefined) {
    return { ...base, basis: "unknown", proceedsUsd: null, slidePct: null, note: "Not checked: only the largest coins are.", src: [h.src] };
  }
  if (e === null) {
    return { ...base, basis: "unknown", proceedsUsd: null, slidePct: null, note: "Its trading pools couldn't be loaded.", src: [h.src] };
  }
  if (e.pools.length === 0) {
    if (e.unreadPools > 0) {
      return { ...base, basis: "unknown", proceedsUsd: null, slidePct: null, note: "Its trading pools couldn't be read right now.", src: [h.src, ...e.src] };
    }
    return {
      buyerUsd: 0, safeChunkUsd: 0, basis: "none", proceedsUsd: 0, slidePct: 100,
      note: "Nobody is waiting to buy it with SOL or dollar coins.", src: [h.src, ...e.src],
    };
  }
  const buyer = sum(e.pools.map((p) => p.buyerUsd));
  return {
    basis: "pools",
    buyerUsd: buyer,
    proceedsUsd: proceeds(value, buyer),
    slidePct: slidePct(value, buyer),
    safeChunkUsd: safeChunk(buyer, 1),
    note: `${usd(buyer)} in SOL and dollar coins is waiting to buy it, across ${plural(e.pools.length, "pool")}.`,
    src: [h.src, ...e.src],
  };
}

export function sellabilityOf(exit: ExitEstimate): Sellability {
  if (exit.basis === "cash" || exit.basis === "deep") return "easy";
  if (exit.basis === "none") return "none";
  if (exit.basis === "unknown" || exit.slidePct === null) return "unknown";
  if (exit.slidePct < 2) return "easy";
  if (exit.slidePct < 10) return "some";
  return "hard";
}

export function trendOf(hist: PriceHistory | null | undefined): Trend | null {
  if (!hist || hist.closes.length < 2) return null;
  const c = hist.closes;
  const last = c[c.length - 1];
  const before = (days: number) => {
    const target = last[0] - days * DAY;
    let best: [number, number] | null = null;
    for (const p of c) if (p[0] <= target) best = p;
    return best;
  };
  const p30 = before(30);
  const span = (last[0] - c[0][0]) / DAY;
  let worst: { date: string; pct: number } | null = null;
  for (let i = 1; i < c.length; i++) {
    if (c[i][0] - c[i - 1][0] !== DAY) continue; // only whole, back-to-back days
    const r = (c[i][1] / c[i - 1][1] - 1) * 100;
    if (!worst || r < worst.pct) worst = { date: isoDay(c[i - 1][0]), pct: r };
  }
  return {
    change30dPct: p30 ? (last[1] / p30[1] - 1) * 100 : null,
    change90dPct: span >= 80 ? (last[1] / c[0][1] - 1) * 100 : null,
    worstDay: worst && worst.pct < 0 ? worst : null,
    src: hist.src,
  };
}

export function ageInDays(iso: string | null | undefined, nowMs: number): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, Math.floor((nowMs - t) / 86_400_000)) : null;
}

export function flagsFor(h: Holding, exit: ExitEstimate, ageDays: number | null, established: boolean): Flag[] {
  if (h.kind !== "token") return [];
  const flags: Flag[] = [];
  const s = h.safety;
  const sym = h.symbol;

  const bait = baitIn(h.name, h.symbol);
  if (bait) {
    flags.push({
      id: "bait", level: "bad", title: bait.kind === "link" ? "Scam bait: a website in its name" : "Scam bait: a prize message",
      text: bait.kind === "link"
        ? `Its name points to a website (${bait.match}): a lure to a fake site that empties wallets when you connect and sign.`
        : `Its name reads like an advert ("${bait.match}"): a lure to a fake site that empties wallets when you connect and sign.`,
      fix: "Never visit the site in its name or connect your wallet there. Just ignore the token.",
      evidence: [
        { label: "Found in its name", value: bait.match, src: [h.src] },
        { label: "Token address", value: shortAddress(h.address), src: [h.src] },
      ],
    });
  }

  const famous = copycatOf(h.address, h.symbol, h.coingeckoId);
  if (famous) {
    flags.push({
      id: "copycat", level: "bad", title: `Not the real ${famous}`,
      text: `It uses the ${sym} ticker but isn't ${famous}: a different, much smaller coin. Don't trust its price or links.`,
      fix: `Don't count it as ${famous}, and never open its links.`,
      evidence: [
        { label: "Token address", value: shortAddress(h.address), src: [h.src] },
        { label: "Listed on CoinGecko", value: h.coingeckoId ? `yes (${h.coingeckoId})` : "no", src: [h.src] },
      ],
    });
  }
  if (s?.honeypot === true) {
    flags.push({
      id: "honeypot", level: "bad", title: "Flagged as a honeypot",
      text: "CoinGecko flags it as a honeypot: you can buy it but may not be able to sell.",
      fix: "Don't buy more, and never open its links.",
      evidence: [{ label: "Honeypot check", value: "flagged", src: [s.src] }],
    });
  }
  if (exit.basis === "none") {
    flags.push({
      id: "no-buyers", level: "bad", title: "No buyers found",
      text: "Nobody is waiting to buy it with SOL or dollar coins, so it may not be sellable.",
      fix: "Count it as worth nothing for now.",
      evidence: [
        { label: "Pools listed by CoinGecko", value: String(h.exit?.poolsSeen ?? 0), src: exit.src },
        { label: "Pools paired with SOL or dollar coins", value: "0", src: exit.src },
      ],
    });
  }
  // (Established coins are skipped: a top-500 coin with deep pools isn't really on a launchpad,
  // whatever the metadata says.)
  if (s?.launchpadDone === false && !established) {
    flags.push({
      id: "launchpad", level: "bad", title: "Still on its launchpad",
      text: "It hasn't left its launchpad for open trading. Most never do.",
      fix: "Keep it small, like a lottery ticket.",
      evidence: [{ label: "Launchpad finished", value: "no", src: [s.src] }],
    });
  }
  if (s?.freezeAuthority === "yes") {
    flags.push({
      id: "freeze", level: established ? "note" : "bad", title: "Can be frozen",
      text: established
        ? "Someone can still freeze it in wallets. Some big projects keep this power for legal reasons."
        : "Someone can still freeze it in your wallet. Then you can't sell or move it.",
      evidence: [{ label: "Freeze authority", value: "still active", src: [s.src] }],
    });
  }
  if (s?.mintAuthority === "yes") {
    flags.push({
      id: "mint", level: established ? "note" : "bad", title: "More can be created",
      text: "Someone can still create more of it, which can push the price down.",
      evidence: [{ label: "Mint authority", value: "still active", src: [s.src] }],
    });
  }
  if (ageDays !== null && ageDays < 30) {
    flags.push({
      id: "young", level: "note", title: ageDays < 2 ? "Brand new" : `Only ${ageDays} days old`,
      text: "Its first trading pool is very recent. New coins swing wildly and many fade.",
      evidence: [{ label: "Oldest pool created", value: h.exit?.oldestPoolAt?.slice(0, 10) ?? "—", src: h.exit?.src }],
    });
  }
  if (s && s.top10Pct !== null && s.top10Pct >= 50 && !established) {
    flags.push({
      id: "whales", level: "note", title: `Top 10 wallets hold ${pct(s.top10Pct)}`,
      text: "A few wallets own most of it. If they sell, the price can drop fast.",
      evidence: [{ label: "Supply held by the 10 biggest wallets", value: pct(s.top10Pct, 1), src: [s.src] }],
    });
  }
  if (s && s.devPct !== null && s.devPct >= 5) {
    flags.push({
      id: "dev", level: "note", title: `Creator holds ${pct(s.devPct)}`,
      text: "The creator still holds a big slice. Creators selling is a common way small coins crash.",
      evidence: [{ label: "Creator's share of supply", value: pct(s.devPct, 1), src: [s.src] }],
    });
  }
  if (s && s.gtScore !== null && s.gtScore < 25) {
    flags.push({
      id: "low-trust", level: "note", title: `Low trust score (${Math.round(s.gtScore)}/100)`,
      text: "GeckoTerminal's trust score (pools, trading, age, holders) is low.",
      evidence: [{ label: "GeckoTerminal score", value: `${Math.round(s.gtScore)}/100`, src: [s.src] }],
    });
  }
  const pools = h.exit?.pools ?? [];
  const buys = sum(pools.map((p) => p.buys24h ?? 0));
  const sells = sum(pools.map((p) => p.sells24h ?? 0));
  if (sells >= 50 && sells > buys * 1.5) {
    flags.push({
      id: "selling", level: "note", title: "More sellers than buyers today",
      text: `${sells.toLocaleString("en-US")} sells and ${buys.toLocaleString("en-US")} buys in its main pools in 24 hours.`,
      evidence: [{ label: "24h sells vs buys", value: `${sells} vs ${buys}`, src: [...new Set(pools.map((p) => p.src))] }],
    });
  }
  return flags;
}

// ---------- whole-wallet pieces ----------

/** Replays every day of the last ~90 on today's holdings and returns the worst one. */
export function replayWorstDay(rows: { h: Holding; value: number; group: Row["group"] }[], total: number, report: WalletReport): BadDay | null {
  if (total <= 0) return null;
  type Series = { w: number; symbol: string; ret: Map<string, number>; src: SourceId };
  const returns = (hist: PriceHistory) => {
    const m = new Map<string, number>();
    const c = hist.closes;
    for (let i = 1; i < c.length; i++) {
      if (c[i][0] - c[i - 1][0] === DAY) m.set(isoDay(c[i - 1][0]), c[i][1] / c[i - 1][1] - 1);
    }
    return m;
  };
  let stableW = 0;
  let solW = 0;
  const series: Series[] = [];
  for (const r of rows) {
    const w = r.value / total;
    if (r.group === "USD") stableW += w;
    else if (r.group === "SOL") solW += w;
    else if (r.h.history) series.push({ w, symbol: r.h.symbol, ret: returns(r.h.history), src: r.h.history.src });
  }
  if (solW > 0 && report.solHistory) {
    series.push({ w: solW, symbol: "SOL", ret: returns(report.solHistory), src: report.solHistory.src });
  }
  if (series.length === 0) return null;

  const dates = [...new Set(series.flatMap((s) => [...s.ret.keys()]))].sort();
  const daily: { date: string; r: number; cover: number }[] = [];
  for (const date of dates) {
    let r = 0;
    let cover = stableW;
    for (const s of series) {
      const x = s.ret.get(date);
      if (x !== undefined) {
        r += s.w * x;
        cover += s.w;
      }
    }
    if (cover >= 0.6) daily.push({ date, r, cover });
  }
  if (daily.length === 0) return null;
  const worst = daily.reduce((a, b) => (b.r < a.r ? b : a));
  if (worst.r >= 0) return null;
  const moves = daily.map((d) => Math.abs(d.r)).sort((a, b) => a - b);
  const median = moves[Math.floor(moves.length / 2)];
  const movers = series
    .filter((s) => s.ret.has(worst.date))
    .map((s) => ({ symbol: s.symbol, pct: (s.ret.get(worst.date) ?? 0) * 100, hit: s.w * (s.ret.get(worst.date) ?? 0) }))
    .sort((a, b) => a.hit - b.hit)
    .slice(0, 3)
    .map(({ symbol, pct }) => ({ symbol, pct }));
  return {
    date: worst.date,
    lossPct: -worst.r * 100,
    lossUsd: -worst.r * total,
    coveragePct: worst.cover * 100,
    typicalPct: median * 100,
    days: daily.length,
    movers,
    src: series.map((s) => s.src),
  };
}

/**
 * Values today's holdings at each daily close of the last ~90 days. Dollar coins count at face value;
 * coins with no price history are held at today's value (and reported in coveragePct). Returns null
 * when less than 60% of the value can be traced.
 */
export function replayValue(rows: { h: Holding; value: number; group: Row["group"] }[], total: number, report: WalletReport): ValueHistory | null {
  if (total <= 0) return null;
  type Series = { usd: number; closes: [number, number][]; src: SourceId };
  let flat = 0;
  let solUsd = 0;
  let stable = 0;
  const series: Series[] = [];
  for (const r of rows) {
    if (r.group === "USD") stable += r.value;
    else if (r.group === "SOL") solUsd += r.value;
    else if (r.h.history && r.h.history.closes.length > 1) series.push({ usd: r.value, closes: r.h.history.closes, src: r.h.history.src });
    else flat += r.value;
  }
  if (solUsd > 0) {
    if (report.solHistory && report.solHistory.closes.length > 1) series.push({ usd: solUsd, closes: report.solHistory.closes, src: report.solHistory.src });
    else flat += solUsd;
  }
  const traced = stable + sum(series.map((x) => x.usd));
  if (series.length === 0 || traced / total < 0.6) return null;

  // Start where every sizeable coin (5% or more of the wallet) has a price.
  const start = Math.max(...series.filter((x) => x.usd >= total * 0.05).map((x) => x.closes[0][0]), series[0].closes[0][0]);
  const times = [...new Set(series.flatMap((x) => x.closes.map((c) => c[0])))].filter((t) => t >= start).sort((a, b) => a - b);
  if (times.length < 2) return null;
  const cursor = series.map(() => 0);
  const points: [number, number][] = times.map((t) => {
    let v = stable + flat;
    series.forEach((x, i) => {
      while (cursor[i] + 1 < x.closes.length && x.closes[cursor[i] + 1][0] <= t) cursor[i]++;
      const last = x.closes[x.closes.length - 1][1];
      const c = x.closes[cursor[i]][0] <= t ? x.closes[cursor[i]][1] : x.closes[0][1];
      v += last > 0 ? x.usd * (c / last) : x.usd;
    });
    return [t, v];
  });
  // Close on today's screen value, so the chart ends where the rest of the page starts.
  points[points.length - 1] = [points[points.length - 1][0], total];
  return {
    points,
    changePct: points[0][1] > 0 ? (total / points[0][1] - 1) * 100 : 0,
    coveragePct: (traced / total) * 100,
    src: [...new Set(series.map((x) => x.src))],
  };
}

function exposuresOf(rows: Row[], total: number): Exposure[] {
  const groups = new Map<string, Exposure>();
  for (const r of rows) {
    const key = r.group === "token" ? r.h.address : r.group;
    const label = r.group === "USD" ? "Dollar coins" : r.group === "SOL" ? "SOL & staked SOL" : r.h.symbol;
    const g = groups.get(key) ?? { key, label, value: 0, pct: 0, symbols: [] };
    g.value += r.value;
    g.symbols.push(r.h.symbol);
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({ ...g, pct: (g.value / total) * 100 })).sort((a, b) => b.value - a.value);
}

const EMPTY_PARTS: ScorePart[] = [];

/** Every scam-bait token in the wallet, whatever it's worth. Biggest value first. */
export function baitTokens(report: WalletReport): BaitToken[] {
  const out: BaitToken[] = [];
  for (const h of report.holdings) {
    if (h.kind !== "token") continue;
    const b = baitIn(h.name, h.symbol);
    if (b) out.push({ address: h.address, symbol: h.symbol, name: h.name, kind: b.kind, match: b.match, valueUsd: h.valueUsd, src: h.src });
  }
  return out.sort((x, y) => (y.valueUsd ?? 0) - (x.valueUsd ?? 0));
}

export function analyze(report: WalletReport, nowMs: number = Date.parse(report.fetchedAt) || Date.now()): Analysis {
  const bait = baitTokens(report);
  const priced = report.holdings.filter((h) => (h.valueUsd ?? 0) > 0);
  const unpriced = report.holdings.filter((h) => h.valueUsd === null).length;
  const screenUsd = sum(priced.map((h) => h.valueUsd as number));
  const balancesSrc = report.holdings[0]?.src ?? report.sources[0]?.id ?? "";

  if (screenUsd <= 0) {
    return {
      hasValue: false, screenUsd: 0, cashOutUsd: 0, haircutUsd: 0, haircutPct: 0, unknownExitUsd: 0,
      stableUsd: 0, stablePct: 0, solUsd: 0, rows: [], tiny: { count: 0, usd: 0 }, unpriced, bait,
      exposures: [], biggest: null, hardUsd: 0, hardPct: 0, riskyUsd: 0, riskyPct: 0, youngUsd: 0, youngPct: 0,
      uncheckedSafetyPct: 0, score: 0, parts: EMPTY_PARTS, status: "risk",
      headline: "Nothing to check here",
      summary: unpriced > 0
        ? `This wallet only holds ${plural(unpriced, "token")} with no market price, which usually means spam.`
        : "This wallet is empty on Solana.",
      badDay: null, valueHistory: null, balancesSrc,
    };
  }

  const all: Row[] = priced
    .map((h) => {
      const value = h.valueUsd as number;
      const exit = estimateExit(h, value, report);
      const ageDays = ageInDays(h.exit?.oldestPoolAt, nowMs);
      const established = isEstablished(h);
      const group: Row["group"] = h.kind === "stable" ? "USD" : h.kind === "token" ? "token" : "SOL";
      return {
        h, value, pct: (value / screenUsd) * 100, group, exit, sell: sellabilityOf(exit),
        flags: flagsFor(h, exit, ageDays, established), ageDays,
        trend: group === "SOL" && !h.history ? trendOf(report.solHistory) : trendOf(h.history),
        established,
      };
    })
    .sort((a, b) => b.value - a.value);

  const rows = all.filter((r) => r.value >= TINY_USD);
  const dust = all.filter((r) => r.value < TINY_USD);
  const valueWhere = (pick: (r: Row) => boolean) => sum(all.filter(pick).map((r) => r.value));

  const unknownExitUsd = valueWhere((r) => r.exit.basis === "unknown");
  const cashOutUsd = sum(all.map((r) => r.exit.proceedsUsd ?? r.value));
  const haircutUsd = Math.max(0, screenUsd - cashOutUsd);
  const haircutPct = (haircutUsd / screenUsd) * 100;
  const stableUsd = valueWhere((r) => r.group === "USD");
  const solUsd = valueWhere((r) => r.group === "SOL");
  const hardUsd = valueWhere((r) => r.sell === "hard" || r.sell === "none");
  const riskyUsd = valueWhere((r) => r.flags.some((f) => f.level === "bad"));
  const youngUsd = valueWhere((r) => r.ageDays !== null && r.ageDays < 30);
  const uncheckedSafetyUsd = sum(rows.filter((r) => r.group === "token" && !r.h.safety).map((r) => r.value));

  const exposures = exposuresOf(rows, screenUsd);
  const biggest = exposures.find((e) => e.key !== "USD") ?? null;
  const stablePct = (stableUsd / screenUsd) * 100;
  const riskyPct = (riskyUsd / screenUsd) * 100;
  const junk = dust.length + unpriced;

  // Score: five plain parts adding up to 100. Each part says why it got its points.
  const knownUsd = screenUsd - unknownExitUsd;
  const knownHaircutPct = knownUsd > 0 ? (Math.max(0, knownUsd - sum(all.filter((r) => r.exit.basis !== "unknown").map((r) => r.exit.proceedsUsd ?? 0))) / knownUsd) * 100 : 0;
  const unknownShare = (unknownExitUsd / screenUsd) * 100;
  const redFlagged = rows.filter((r) => r.flags.some((f) => f.level === "bad")).map((r) => r.h.symbol);
  // Small coins (outside CoinGecko's top 500) tend to fall together, so for "Not all in one coin"
  // they count as one group: five meme coins aren't really spread out.
  const small = rows.filter((r) => r.group === "token" && !r.established);
  const smallPct = (sum(small.map((r) => r.value)) / screenUsd) * 100;
  const top = small.length >= 2 && smallPct > (biggest?.pct ?? 0)
    ? { label: `small coins (${small.length})`, pct: smallPct, small: true }
    : biggest ? { label: biggest.label, pct: biggest.pct, small: false } : null;
  // Warnings short of a red flag (a few wallets own most of it, a big creator stake, low trust score) count half.
  const WATCH_IDS = new Set(["whales", "dev", "low-trust"]);
  const watchRows = rows.filter((r) => !r.flags.some((f) => f.level === "bad") && r.flags.some((f) => WATCH_IDS.has(f.id)));
  const watchPct = (sum(watchRows.map((r) => r.value)) / screenUsd) * 100;
  const safetyHit = riskyPct + watchPct / 2;
  const parts: ScorePart[] = [
    {
      id: "cashout", label: "Easy to cash out", max: 30,
      points: 30 * clamp01(1 - knownHaircutPct / 25),
      why: knownHaircutPct < 0.5
        ? "Everything sells at about the screen price."
        : `Selling it all at once loses about ${pct(haircutPct)} (${money(haircutUsd)}).${unknownShare > 10 ? ` ${pct(unknownShare)} couldn't be estimated.` : ""}`,
      src: [...new Set(all.flatMap((r) => r.exit.src))],
    },
    {
      id: "spread", label: "Not all in one coin", max: 20,
      points: 20 * clamp01((90 - (top?.pct ?? 0)) / 60),
      why: !top ? "All in dollar coins."
        : top.small ? `${pct(top.pct)} is in small coins (${nameList(small.map((r) => r.h.symbol))}). They tend to fall together.`
        : `${top.label} is ${pct(top.pct)} of the wallet.`,
      src: [balancesSrc],
    },
    {
      id: "cushion", label: "Steady money cushion", max: 15,
      points: 15 * clamp01(stablePct / 25),
      why: stableUsd > 0 ? `${pct(stablePct)} in dollar coins (${money(stableUsd)}).` : "Nothing in dollar coins.",
      src: [balancesSrc],
    },
    {
      id: "safety", label: "No red-flag coins", max: 30,
      points: 30 * clamp01(1 - safetyHit / 40),
      why: [
        riskyUsd > 0 ? `${pct(riskyPct)} in red-flag coins: ${nameList(redFlagged)}.` : "No red flags in the coins we checked.",
        watchPct >= 1 ? `${pct(watchPct)} in coins with warnings (${nameList(watchRows.map((r) => r.h.symbol))}): a few wallets or the creator own a lot, or the trust score is low.` : "",
      ].filter(Boolean).join(" "),
      src: [...new Set(rows.flatMap((r) => (r.h.safety ? [r.h.safety.src] : [])))],
    },
    {
      id: "clutter", label: "No junk tokens", max: 5,
      points: 5 * clamp01(1 - junk / 40),
      why: junk > 0 ? `${plural(junk, "tiny or unknown token")}, usually spam.` : "None.",
      src: [balancesSrc],
    },
  ];
  const score = Math.round(sum(parts.map((p) => p.points)));
  const status: Status = score >= 75 ? "healthy" : score >= 50 ? "attention" : "risk";

  const weakest = [...parts].sort((a, b) => b.max - b.points - (a.max - a.points))[0];
  const lost = weakest.max - weakest.points;
  const summary =
    lost < weakest.max * 0.2
      ? "Nothing serious stands out."
      : weakest.id === "cashout"
        ? `Selling it all today would likely get ${money(cashOutUsd)}, not ${money(screenUsd)}.`
        : weakest.id === "spread" && top
          ? `${pct(top.pct)} of the money rides on ${top.label}.`
          : weakest.id === "cushion"
            ? "Little or nothing in steady dollar coins to fall back on."
            : weakest.id === "safety"
              ? riskyPct >= 1 ? `${pct(riskyPct)} is in coins with red flags.` : `${pct(watchPct)} is in coins with warnings.`
              : "Mostly small things to tidy up.";
  // A healthy wallet can still have one weak spot: label it, so the reassurance and the warning don't clash.
  const shownSummary = status === "healthy" && lost >= weakest.max * 0.2
    ? `One thing to watch: ${summary.charAt(0).toLowerCase()}${summary.slice(1)}`
    : summary;
  const headline =
    status === "healthy" ? "This wallet looks healthy" : status === "attention" ? "Mostly okay, with things to watch" : "This wallet is at risk";

  return {
    hasValue: true,
    screenUsd, cashOutUsd, haircutUsd, haircutPct, unknownExitUsd,
    stableUsd, stablePct, solUsd,
    rows, tiny: { count: dust.length, usd: sum(dust.map((r) => r.value)) }, unpriced, bait,
    exposures, biggest,
    hardUsd, hardPct: (hardUsd / screenUsd) * 100,
    riskyUsd, riskyPct,
    youngUsd, youngPct: (youngUsd / screenUsd) * 100,
    uncheckedSafetyPct: (uncheckedSafetyUsd / screenUsd) * 100,
    score, parts, status, headline, summary: shownSummary,
    badDay: replayWorstDay(all, screenUsd, report),
    valueHistory: replayValue(all, screenUsd, report),
    balancesSrc,
  };
}

/** The value of the wallet if every coin that isn't a dollar coin fell by `dropPct`. */
export function afterDrop(a: Analysis, dropPct: number): number {
  return a.screenUsd - ((a.screenUsd - a.stableUsd) * dropPct) / 100;
}
