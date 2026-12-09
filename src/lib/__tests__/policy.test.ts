import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { decodePolicy, encodePolicy, evaluate, PERSONAL_PRESETS, runway, topFixes, TREASURY_PRESETS, type Policy } from "@/lib/policy";
import { report, safety, sol, stable, token } from "./fixtures";

const balanced = PERSONAL_PRESETS.find((p) => p.id === "balanced")!.policy;

describe("rules", () => {
  it("fails 'one coin' and explains how much to move, including the slide cost", () => {
    // MEME is 90% of $10,000; the balanced limit is 40% -> move $9,000 - $4,000 = $5,000.
    const a = analyze(report([token("MEME", 9000, 20_000), stable(1000)]));
    const res = evaluate(a, balanced);
    const single = res.find((r) => r.id === "max-single")!;
    expect(single.status).toBe("fail");
    expect(single.fix).toMatch(/move about \$5,000 out of MEME/);
    expect(single.fix).toMatch(/price slide/);
  });

  it("passes everything for a tidy wallet", () => {
    // (A made-up ticker: "JUP" at a fake address would rightly be flagged as a copycat.)
    const a = analyze(report([sol(300), stable(400), token("KMNO", 300, 5_000_000)]));
    const res = evaluate(a, balanced);
    expect(res.every((r) => r.status === "pass")).toBe(true);
    expect(topFixes(a, res)).toEqual([]);
  });

  it("fails 'no freeze' even on established coins", () => {
    const a = analyze(report([stable(500), token("BIG", 500, 1e7, { safety: safety({ freezeAuthority: "yes" }), market: { rank: 50, volume24hUsd: 1e9, src: "m" } })]));
    const res = evaluate(a, balanced);
    expect(res.find((r) => r.id === "no-freeze")!.status).toBe("fail");
  });

  it("names the actual red flag and gives that flag's own fix", () => {
    // "WIF" at an address that isn't dogwifhat's is a copycat.
    const a = analyze(report([stable(500), token("WIF", 500, 1e6)]));
    const res = evaluate(a, balanced).find((r) => r.id === "no-red-flags")!;
    expect(res.status).toBe("fail");
    expect(res.detail).toBe("WIF: not the real dogwifhat.");
    expect(res.fix).toMatch(/WIF: Copycats aren't worth what the real dogwifhat is/);
  });

  it("can't confirm safety rules when big coins weren't checked", () => {
    const a = analyze(report([token("MYSTERY", 900, 1e7, { safety: null }), stable(100)]));
    expect(evaluate(a, balanced).find((r) => r.id === "no-freeze")!.status).toBe("unknown");
  });

  it("needs monthly spending before it can judge runway", () => {
    const base = TREASURY_PRESETS[0].policy;
    const a = analyze(report([stable(120_000), sol(80_000)]));
    expect(evaluate(a, base).find((r) => r.id === "min-runway")!.status).toBe("unknown");
    const withSpend: Policy = { ...base, monthlySpend: 10_000 };
    const rw = evaluate(a, withSpend).find((r) => r.id === "min-runway")!;
    expect(rw.status).toBe("fail"); // 12 months < 18
    expect(rw.fix).toMatch(/\$60,000 more/);
    expect(runway(a, 10_000)).toEqual({ stableMonths: 12, allMonths: 20 });
  });

  it("orders fixes by urgency and mentions junk last", () => {
    const fake = token("USDC", 500, 1e6, { coingeckoId: null });
    const a = analyze(report([token("MEME", 9000, 2000), fake, stable(100), token("DUST", 0.3, 10)]));
    const fixes = topFixes(a, evaluate(a, balanced), 10);
    expect(fixes[0]).toMatch(/USDC: Copycats aren't worth what the real USD Coin is/);
    expect(fixes.at(-1)).toMatch(/Ignore the 1 tiny or unknown token/);
    expect(topFixes(a, evaluate(a, balanced))).toHaveLength(4);
  });
});

describe("shareable policy links", () => {
  it("round-trips a policy", () => {
    const p: Policy = { ...TREASURY_PRESETS[1].policy, monthlySpend: 25_000 };
    const back = decodePolicy(encodePolicy(p))!;
    expect(encodePolicy(back)).toBe(encodePolicy(p));
    expect(back.monthlySpend).toBe(25_000);
  });

  it("ignores junk and clamps values", () => {
    expect(decodePolicy("hello")).toBeNull();
    expect(decodePolicy("")).toBeNull();
    const p = decodePolicy("ms-500.zz-3.st-x")!;
    expect(p.rules.find((r) => r.id === "max-single")).toMatchObject({ on: true, value: 100 });
    expect(p.rules.find((r) => r.id === "min-stable")!.on).toBe(false);
  });
});
