import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { buildEvidence, evidenceText, md, sha256Hex, toMarkdown } from "@/lib/audit";
import { evaluate, topFixes, TREASURY_PRESETS } from "@/lib/policy";
import { report, sol, stable, token } from "./fixtures";

const growth = TREASURY_PRESETS.find((p) => p.id === "growth")!;

function audit(symbol = "MEME") {
  const r = report([token(symbol, 9000, 20_000, { address: "MemeMint11111111111111111111111111" }), stable(1000), sol(500)], {
    sources: [
      { id: "wallet-balances-1", label: "Wallet balances", endpoint: "GET /onchain/wallets/X/balances?networks=solana", fetchedAt: "2026-12-09T12:00:00.000Z" },
      { id: "pools-multi-1", label: "Pool contents", endpoint: "GET /onchain/networks/solana/pools/multi/a?include_composition=true", fetchedAt: "2026-12-09T12:00:01.000Z" },
    ],
  });
  const a = analyze(r);
  const policy = { ...growth.policy, monthlySpend: 2000 };
  const results = evaluate(a, policy);
  return buildEvidence({
    mode: "treasury", report: r, analysis: a, policy, policyName: growth.label, results,
    fixes: topFixes(a, results), generatedAt: "2026-12-09T12:30:00.000Z",
  });
}

describe("audit report", () => {
  it("fingerprints with standard SHA-256", async () => {
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("makes the same evidence file, and fingerprint, for the same check", async () => {
    const one = evidenceText(audit());
    const two = evidenceText(audit());
    expect(one).toBe(two);
    expect(await sha256Hex(one)).toBe(await sha256Hex(two));
    const ev = JSON.parse(one);
    expect(ev.rawCoinGeckoData.address).toBe("TestWallet1111111111111111111111111");
    expect(ev.outcome.total).toBe(ev.checks.length);
    expect(ev.money.runwayMonths.dollarCoins).toBe(0.5); // $1,000 of dollar coins at $2,000 a month
  });

  it("writes a readable report that quotes the fingerprint and every source", () => {
    const text = toMarkdown(audit(), "f".repeat(64), "evidence.json");
    expect(text).toContain("# Treasury audit report");
    expect(text).toContain("f".repeat(64));
    expect(text).toContain("GET /onchain/wallets/X/balances?networks=solana");
    expect(text).toMatch(/\| ✗ Fail \| No single coin is more than 50% of the wallet \|/);
    expect(text).toContain("Runway at $2,000 a month");
  });

  it("escapes token names so they can't add links or formatting", () => {
    expect(md("[claim](https://evil.example) *now* | x")).toBe("\\[claim\\](https\\://evil.example) \\*now\\* \\| x");
    expect(md("visit www.evil.io")).toBe("visit www\\.evil.io");
    const text = toMarkdown(audit("[WIN](http://x.y)"), "0".repeat(64), "e.json");
    expect(text).not.toContain("[WIN](http://x.y)");
  });
});
