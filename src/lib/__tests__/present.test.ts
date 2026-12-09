import { describe, expect, it } from "vitest";
import { analyze, type ScorePart } from "@/lib/analyze";
import { price } from "@/lib/format";
import { alsoOnExchanges, roundedPoints, splitFix } from "@/lib/present";
import { report, stable, token } from "./fixtures";

const part = (points: number, max: number): ScorePart => ({ id: "cashout", label: "x", points, max, why: "", src: [] });

describe("presentation helpers", () => {
  it("rounds score parts so they add up to the score shown", () => {
    // 14.0 + 7.5 + 3.3 + 29.1 + 5.0 = 58.9, shown as 59
    const shown = roundedPoints([part(14, 30), part(7.5, 20), part(3.3, 15), part(29.1, 30), part(5, 5)], 59);
    expect(shown).toEqual([14, 8, 3, 29, 5]);
    expect(shown.reduce((s, n) => s + n, 0)).toBe(59);
  });

  it("splits a fix into its rule and the advice", () => {
    expect(splitFix('To pass "At least 10% is in dollar coins": hold about $3,550 more.')).toEqual({
      rule: "At least 10% is in dollar coins",
      text: "hold about $3,550 more.",
    });
    expect(splitFix("Ignore the junk.")).toEqual({ rule: null, text: "Ignore the junk." });
  });

  it("notes big-exchange trading only for established coins we call hard to sell", () => {
    const big = { rank: 50, volume24hUsd: 2e8, src: "markets-1" };
    const a = analyze(report([
      token("BIG", 9000, 20_000, { market: big }), // hard to sell on Solana pools, but a top-500 coin
      token("SMALL", 9000, 20_000), // hard to sell and not established
      token("EASY", 100, 1e7, { market: big }), // easy anyway
      stable(1000),
    ]));
    const ex = alsoOnExchanges(a);
    expect(ex.rows.map((r) => r.h.symbol)).toEqual(["BIG"]);
    expect(ex.volumeUsd).toBe(2e8);
  });

  it("shows tiny prices without scientific notation", () => {
    expect(price(1234.5)).toBe("$1,235");
    expect(price(2.5)).toBe("$2.50");
    expect(price(0.5)).toBe("$0.50");
    expect(price(0.001333)).toBe("$0.001333");
    expect(price(0.0000001234)).toBe("$0.0000001234");
    expect(price(null)).toBe("—");
  });
});
