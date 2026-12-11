import { nameList, type Analysis, type Row, type ScorePart } from "./analyze";

// Small helpers that decide how findings are shown. Kept apart from the components so they're tested.

/** Rounds the score parts so the whole numbers shown add up to the score shown. */
export function roundedPoints(parts: ScorePart[], total: number): number[] {
  const shown = parts.map((p) => Math.floor(p.points));
  let left = total - shown.reduce((s, n) => s + n, 0);
  const order = parts.map((p, i) => ({ i, frac: p.points - Math.floor(p.points) })).sort((x, y) => y.frac - x.frac);
  for (const { i } of order) {
    if (left <= 0) break;
    if (shown[i] < parts[i].max) {
      shown[i] += 1;
      left -= 1;
    }
  }
  return shown;
}

/** 'To pass "Rule": do this' becomes { rule: "Rule", text: "do this" }. */
export function splitFix(fix: string): { rule: string | null; text: string } {
  const m = /^To pass "(.+?)": ([\s\S]*)$/.exec(fix);
  return m ? { rule: m[1], text: m[2] } : { rule: null, text: fix };
}

/**
 * Coins we rate slow or hard to sell that are also established coins traded on big exchanges.
 * Our estimate only counts Solana trading pools, so for these it can be cautious; we say so.
 */
export function alsoOnExchanges(a: Analysis): { rows: Row[]; volumeUsd: number } {
  const rows = a.rows.filter((r) => (r.sell === "hard" || r.sell === "some") && r.established && (r.h.market?.volume24hUsd ?? 0) > 0);
  return { rows, volumeUsd: rows.reduce((s, r) => s + (r.h.market?.volume24hUsd ?? 0), 0) };
}

/**
 * The red flags worth leading with, grouped so copycats of one coin show once ("WIF ×2").
 * Scam bait leads, and counts tiny and unpriced tokens too: those never reach the coin list.
 */
export function topFlags(a: Analysis): { title: string; names: string }[] {
  const byTitle = new Map<string, string[]>();
  if (a.bait.length) byTitle.set("scam bait, never visit the sites in their names", a.bait.map((b) => b.symbol));
  for (const r of a.rows) {
    for (const f of r.flags) {
      if (f.level !== "bad" || f.id === "bait") continue;
      byTitle.set(f.title, [...(byTitle.get(f.title) ?? []), r.h.symbol]);
    }
  }
  return [...byTitle.entries()].map(([title, symbols]) => ({ title, names: nameList(symbols, 3) }));
}
