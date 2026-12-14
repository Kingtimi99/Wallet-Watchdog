import { describe, expect, it } from "vitest";
import { analyze, afterDrop, replayWorstDay } from "@/lib/analyze";
import { history, holding, jitoSol, report, safety, sol, stable, token } from "./fixtures";

describe("analyze", () => {
  it("handles an empty or worthless wallet", () => {
    const a = analyze(report([holding("SPAM", null), holding("SPAM2", null)]));
    expect(a.hasValue).toBe(false);
    expect(a.unpriced).toBe(2);
    expect(a.summary).toMatch(/spam/);
  });

  it("gives an all-dollar wallet a perfect score", () => {
    const a = analyze(report([stable(1000)]));
    expect(a.score).toBe(100);
    expect(a.status).toBe("healthy");
    expect(a.cashOutUsd).toBe(1000);
    expect(a.biggest).toBeNull();
  });

  it("counts SOL and staked SOL at full value and as one exposure", () => {
    const a = analyze(report([sol(600), jitoSol(300), stable(100)]));
    expect(a.cashOutUsd).toBe(1000);
    expect(a.biggest?.key).toBe("SOL");
    expect(a.biggest?.pct).toBeCloseTo(90, 10);
    expect(a.rows.find((r) => r.h.symbol === "JitoSOL")?.exit.note).toMatch(/swaps back to SOL/);
  });

  it("estimates the cash-out of a thin coin with the pool formula", () => {
    // 1000 of MEME with 3000 waiting to buy: proceeds = 3000*1000/4000 = 750 (25% slide)
    const a = analyze(report([token("MEME", 1000, 3000), stable(1000)]));
    const meme = a.rows.find((r) => r.h.symbol === "MEME")!;
    expect(meme.exit.proceedsUsd).toBeCloseTo(750, 10);
    expect(meme.exit.slidePct).toBeCloseTo(25, 10);
    expect(meme.sell).toBe("hard");
    expect(a.cashOutUsd).toBeCloseTo(1750, 10);
    expect(a.haircutPct).toBeCloseTo(12.5, 10);
  });

  it("grades sellability by slide", () => {
    const a = analyze(report([token("EASY", 100, 100_000), token("SOME", 100, 2_000), token("HARD", 100, 500)]));
    const by = Object.fromEntries(a.rows.map((r) => [r.h.symbol, r.sell]));
    expect(by).toEqual({ EASY: "easy", SOME: "some", HARD: "hard" });
  });

  it("says 'no buyers' only when pools were read and none qualified", () => {
    const none = token("DEAD", 500, 0, { exit: { pools: [], poolsSeen: 2, skippedPools: 2, unreadPools: 0, oldestPoolAt: null, src: ["p"] } });
    const unread = token("FOGGY", 500, 0, { exit: { pools: [], poolsSeen: 2, skippedPools: 0, unreadPools: 2, oldestPoolAt: null, src: ["p"] } });
    const a = analyze(report([none, unread]));
    const dead = a.rows.find((r) => r.h.symbol === "DEAD")!;
    const foggy = a.rows.find((r) => r.h.symbol === "FOGGY")!;
    expect(dead.exit.basis).toBe("none");
    expect(dead.exit.proceedsUsd).toBe(0);
    expect(dead.flags.map((f) => f.id)).toContain("no-buyers");
    expect(foggy.exit.basis).toBe("unknown");
    expect(foggy.flags.map((f) => f.id)).not.toContain("no-buyers");
    // Unknown exits are counted at screen value, not zero.
    expect(a.cashOutUsd).toBe(500);
  });

  it("treats freeze power as a red flag on small coins and a note on established ones", () => {
    const small = token("SMOL", 100, 1e6, { safety: safety({ freezeAuthority: "yes" }) });
    const big = token("BIG", 100, 1e6, { safety: safety({ freezeAuthority: "yes" }), market: { rank: 80, volume24hUsd: 1e8, src: "m" } });
    const a = analyze(report([small, big]));
    expect(a.rows.find((r) => r.h.symbol === "SMOL")!.flags.find((f) => f.id === "freeze")?.level).toBe("bad");
    expect(a.rows.find((r) => r.h.symbol === "BIG")!.flags.find((f) => f.id === "freeze")?.level).toBe("note");
    expect(a.riskyUsd).toBe(100);
  });

  it("flags copycats, young coins and heavy selling", () => {
    const fake = token("USDC", 200, 1e6, { coingeckoId: null });
    const young = token("NEWB", 200, 1e6, {
      exit: { pools: [{ ...token("X", 1, 1).exit!.pools[0], buyerUsd: 1e6, buys24h: 20, sells24h: 90 }], poolsSeen: 1, skippedPools: 0, unreadPools: 0, oldestPoolAt: "2026-12-01T00:00:00Z", src: ["p"] },
    });
    const a = analyze(report([fake, young]));
    expect(a.rows.find((r) => r.h.symbol === "USDC")!.flags[0].id).toBe("copycat");
    const ids = a.rows.find((r) => r.h.symbol === "NEWB")!.flags.map((f) => f.id);
    expect(ids).toEqual(expect.arrayContaining(["young", "selling"]));
  });

  it("builds a score from five parts that add up", () => {
    const a = analyze(report([token("MEME", 9000, 3000), sol(1000), holding("DUST", 0.2)]));
    expect(a.parts).toHaveLength(5);
    expect(a.score).toBe(Math.round(a.parts.reduce((s, p) => s + p.points, 0)));
    expect(a.parts.reduce((s, p) => s + p.max, 0)).toBe(100);
    expect(a.status).toBe("risk");
    expect(a.tiny.count).toBe(1);
  });

  it("applies a uniform drop to everything except dollar coins", () => {
    const a = analyze(report([sol(800), stable(200)]));
    expect(afterDrop(a, 50)).toBe(600);
  });
});

describe("bad-day replay", () => {
  it("finds the worst day for today's mix", () => {
    // SOL: +0%, -10%, +5% ; MEME: -50% on day 2 (index 1->2), flat otherwise.
    const solHist = history([100, 100, 90, 94.5]);
    const memeHist = history([10, 10, 10, 5]);
    const r = report([sol(500), token("MEME", 500, 1e9, { history: memeHist })], { solHistory: solHist });
    const a = analyze(r);
    const d = a.badDay!;
    // Day 3 (3 Oct): SOL +5% (x0.5 weight) + MEME -50% (x0.5) = -22.5%
    expect(d.date).toBe("2026-10-03");
    expect(d.lossPct).toBeCloseTo(22.5, 10);
    expect(d.lossUsd).toBeCloseTo(225, 10);
    expect(d.movers[0].symbol).toBe("MEME");
    expect(d.coveragePct).toBeCloseTo(100, 10);
  });

  it("returns nothing for a dollar-only wallet", () => {
    const a = analyze(report([stable(100)]));
    expect(a.badDay).toBeNull();
    expect(replayWorstDay([], 0, report([]))).toBeNull();
  });
});

describe("health score on a small meme-coin wallet", () => {
  // City's live case (14 Dec): five small meme coins plus a little SOL scored 85, "Healthy".
  const memes = ["PUNCH", "CATE", "ACT", "TRIPLET", "NEET"].map((s, i) =>
    token(s, 4, 1_000_000, i === 2 ? { safety: safety({ top10Pct: 82 }) } : {}));
  const a = analyze(report([...memes, sol(2.51)]));
  const part = (id: string) => a.parts.find((p) => p.id === id)!;

  it("counts small coins as one group for 'Not all in one coin'", () => {
    expect(part("spread").points).toBeLessThan(1);
    expect(part("spread").why).toMatch(/small coins/);
  });
  it("takes points off when a few wallets own most of a coin", () => {
    expect(part("safety").points).toBeLessThan(30);
    expect(part("safety").why).toMatch(/warnings \(ACT\)/);
  });
  it("is no longer called healthy", () => {
    expect(a.status).not.toBe("healthy");
  });
  it("still treats one established coin as one coin", () => {
    const b = analyze(report([token("JUP", 50, 10_000_000, { market: { rank: 60, volume24hUsd: 1e8, src: "markets-1" } }), stable(50)]));
    expect(b.parts.find((p) => p.id === "spread")!.why).toMatch(/^JUP is 50%/);
  });
});
