import { STABLE_ADDRESSES } from "./normalize";
import type { Comfort, Holding, Sellability } from "./types";

export type Concern = {
  id: string;
  level: "bad" | "note";
  title: string;
  text: string;
  tip: string;
};

export type MainRow = {
  symbol: string;
  name: string;
  valueUsd: number;
  pct: number;
  sellability: Sellability;
  steady: boolean;
};

export type Analysis = {
  hasValue: boolean;
  totalUsd: number;
  steadyUsd: number;
  steadyPct: number;
  biggest: { symbol: string; pct: number; steady: boolean } | null;
  hardPct: number;
  main: MainRow[];
  tinyCount: number;
  tinyUsd: number;
  unknownCount: number;
  concerns: Concern[];
  status: "healthy" | "attention" | "risk";
  headline: string;
  summary: string;
  health: number;
};

export function sellability(h: Holding): Sellability {
  if (h.valueUsd === null || h.reserveUsd === null || h.reserveUsd <= 0) return "unknown";
  if (h.reserveUsd < 10_000) return "hard";
  const ratio = h.valueUsd / h.reserveUsd;
  if (ratio > 0.05) return "hard";
  if (ratio > 0.01) return "moderate";
  return "easy";
}

export function badDay(a: Analysis, dropPct: number) {
  const loss = ((a.totalUsd - a.steadyUsd) * dropPct) / 100;
  return { loss, left: a.totalUsd - loss };
}

export function analyze(holdings: Holding[], comfort: Comfort): Analysis {
  const priced = holdings.filter((h) => (h.valueUsd ?? 0) > 0);
  const unknownCount = holdings.filter((h) => h.valueUsd === null).length;
  const totalUsd = priced.reduce((s, h) => s + (h.valueUsd ?? 0), 0);

  if (totalUsd <= 0) {
    return {
      hasValue: false, totalUsd: 0, steadyUsd: 0, steadyPct: 0, biggest: null, hardPct: 0,
      main: [], tinyCount: 0, tinyUsd: 0, unknownCount, concerns: [], status: "risk",
      headline: "We couldn't find any priced coins",
      summary: "Nothing in this wallet has a market price, so there is nothing to check.",
      health: 0.1,
    };
  }

  const rows = priced
    .map((h) => ({
      h,
      v: h.valueUsd as number,
      pct: ((h.valueUsd as number) / totalUsd) * 100,
      steady: STABLE_ADDRESSES.has(h.address),
      sell: sellability(h),
    }))
    .sort((a, b) => b.v - a.v);

  const steadyUsd = rows.filter((r) => r.steady).reduce((s, r) => s + r.v, 0);
  const steadyPct = (steadyUsd / totalUsd) * 100;
  const hardPct = rows.filter((r) => r.sell === "hard").reduce((s, r) => s + r.pct, 0);

  const main: MainRow[] = rows
    .filter((r) => r.v >= 1)
    .map((r) => ({
      symbol: r.h.symbol,
      name: r.h.name,
      valueUsd: r.v,
      pct: r.pct,
      sellability: r.sell,
      steady: r.steady,
    }));

  const tiny = rows.filter((r) => r.v < 1);
  const tinyCount = tiny.length;
  const tinyUsd = tiny.reduce((s, r) => s + r.v, 0);

  const top = rows[0];
  const biggest = { symbol: top.h.symbol, pct: top.pct, steady: top.steady };

  const concerns: Concern[] = [];

  if (!biggest.steady && biggest.pct > comfort.maxSinglePct) {
    concerns.push({
      id: "one-coin",
      level: "bad",
      title: "Too much of your money is in one coin",
      text: `${biggest.symbol} is about ${Math.round(biggest.pct)} out of every 100 dollars here. If its price drops, your wallet drops with it. For your comfort level, we flag anything above ${comfort.maxSinglePct}.`,
      tip: "People often spread money across a few different things so one bad day can't hurt as much. Your call.",
    });
  }

  if (steadyPct < comfort.minSteadyPct) {
    concerns.push({
      id: "no-cushion",
      level: "bad",
      title: "Not much in steady money",
      text: `Only about ${Math.round(steadyPct)} out of every 100 dollars is in coins built to stay near $1, like USDC. Those act as a cushion when prices swing.`,
      tip: "Some people keep a slice in steady coins so they always have something stable to fall back on.",
    });
  }

  if (hardPct > comfort.maxHardPct) {
    concerns.push({
      id: "hard-to-sell",
      level: "bad",
      title: "Some coins may be hard to cash out",
      text: `About ${Math.round(hardPct)} out of every 100 dollars is in coins that hardly anyone is trading. The price on your screen may not be the price you'd get if you tried to sell.`,
      tip: "Selling in small pieces over time usually hurts the price less than selling all at once.",
    });
  }

  const junk = tinyCount + unknownCount;
  if (junk > 0) {
    concerns.push({
      id: "junk",
      level: "note",
      title: `${junk} small or unknown ${junk === 1 ? "token" : "tokens"}`,
      text: `These look like freebies that showed up uninvited${unknownCount > 0 ? ` (${unknownCount} couldn't even be identified)` : ""}. They're usually spam, and some are traps.`,
      tip: "Safe move: ignore them, and never click links or connect to websites attached to them.",
    });
  }

  const bad = concerns.filter((c) => c.level === "bad").length;
  const status = bad === 0 ? "healthy" : bad === 1 ? "attention" : "risk";
  const headline =
    status === "healthy"
      ? "This wallet looks healthy"
      : status === "attention"
        ? "Mostly fine, with one thing to look at"
        : "A few things need attention";
  const summary =
    status === "healthy"
      ? "Nothing here goes against your comfort level."
      : status === "attention"
        ? "Steady overall, but one area is riskier than you'd like."
        : "Some areas are riskier than your comfort level.";
  const health = Math.max(0.12, 1 - bad * 0.32 - (junk > 0 ? 0.04 : 0));

  return {
    hasValue: true, totalUsd, steadyUsd, steadyPct, biggest, hardPct, main,
    tinyCount, tinyUsd, unknownCount, concerns, status, headline, summary, health,
  };
}