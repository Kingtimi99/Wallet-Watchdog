import { describe, expect, it } from "vitest";
import { analyzeCoin } from "@/lib/coin";
import { cleanCoinReport } from "@/lib/text";
import type { CoinReport, Holding } from "@/lib/types";
import { holding, pool, safety, token } from "./fixtures";

const WIF_REAL = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";

function coinReport(coin: Holding, extra: Partial<CoinReport> = {}): CoinReport {
  return {
    ok: true, version: 1, kind: "coin", address: coin.address, fetchedAt: "2026-12-09T12:00:00.000Z", coin,
    priceUsd: coin.priceUsd, marketCapUsd: null, fdvUsd: null, volume24hUsd: null, solHistory: null,
    solMarket: { rank: 7, volume24hUsd: 3_000_000_000, src: "markets-1" }, sources: [], notes: [], ...extra,
  };
}
// A coin to buy: no balance, no value, just its price and the usual lookups.
const coin = (symbol: string, buyerUsd: number, extra: Partial<Holding> = {}): Holding =>
  ({ ...token(symbol, 0, buyerUsd, extra), balance: null, valueUsd: null });
const status = (r: ReturnType<typeof analyzeCoin>, id: string) => r.checks.find((c) => c.id === id)?.status;

describe("coin check", () => {
  it("passes a deep, clean coin and works out what a sale would bring back", () => {
    const r = analyzeCoin(coinReport(coin("GOOD", 999_000)), 1_000);
    expect(r.verdict).toBe("clear");
    expect(r.row.exit.proceedsUsd).toBeCloseTo((999_000 * 1_000) / 1_000_000, 6); // B×V÷(B+V) = $999
    expect(status(r, "buyers")).toBe("pass");
    expect(r.checks.every((c) => c.status === "pass" || c.status === "unknown")).toBe(true);
  });

  it("calls a copycat a likely scam, by address, whatever its name says", () => {
    const fake = coin("WIF", 1_000, { address: "8fSUpBWPzpjGG1kuJFxayj7SEx6JHgznLPiMqPxkpump", name: "dogwifhat" });
    const r = analyzeCoin(coinReport(fake), 1_000);
    expect(r.verdict).toBe("scam");
    expect(r.headline).toMatch(/scam/);
    expect(status(r, "real")).toBe("fail");
    // ...and the real one, at its real address, is not.
    const real = analyzeCoin(coinReport(coin("$WIF", 5_000_000, { address: WIF_REAL, name: "dogwifhat" })), 1_000);
    expect(status(real, "real")).toBe("pass");
  });

  it("calls scam bait and honeypots likely scams", () => {
    expect(analyzeCoin(coinReport(coin("DROP", 1e6, { name: "claim at jupdrop.xyz" })), 100).verdict).toBe("scam");
    expect(analyzeCoin(coinReport(coin("HP", 1e6, { safety: safety({ honeypot: true }) })), 100).verdict).toBe("scam");
  });

  it("calls a coin nobody is buying high risk", () => {
    const r = analyzeCoin(coinReport(coin("NOBUY", 0, { exit: { pools: [], poolsSeen: 2, skippedPools: 2, unreadPools: 0, oldestPoolAt: "2024-01-01T00:00:00Z", src: ["pools-1"] } })), 1_000);
    expect(r.verdict).toBe("risky");
    expect(status(r, "buyers")).toBe("fail");
  });

  it("the amount matters: a thin coin is fine for $100 but worth watching for $10,000", () => {
    const report = coinReport(coin("THIN", 100_000));
    expect(analyzeCoin(report, 100).verdict).toBe("clear"); // 0.1% slide
    const big = analyzeCoin(report, 10_000); // 9.1% slide
    expect(big.verdict).toBe("caution");
    expect(status(big, "buyers")).toBe("warn");
    expect(big.summary).toMatch(/slides 9\.1%/);
  });

  it("says 'not known' instead of guessing when safety info is missing", () => {
    const r = analyzeCoin(coinReport(coin("NOINFO", 1e6, { safety: null })), 1_000);
    expect(status(r, "honeypot")).toBe("unknown");
    expect(status(r, "freeze")).toBe("unknown");
    expect(r.checks.some((c) => c.id === "whales")).toBe(false);
  });

  it("treats SOL and dollar coins at their real addresses as well known", () => {
    const usdc = holding("USDC", null, { address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", kind: "stable", balance: null, priceUsd: 1 });
    const r = analyzeCoin(coinReport(usdc), 1_000);
    expect(r.verdict).toBe("clear");
    expect(r.summary).toMatch(/real USDC/);
  });

  it("cleans hidden characters out of the coin's name", () => {
    const zwsp = String.fromCodePoint(0x200b);
    const r = cleanCoinReport(coinReport(coin(`W${zwsp}IF`, 1e6, { name: `dog${zwsp}wifhat`, exit: { pools: [pool(1e6, { name: `X${zwsp} / SOL` })], poolsSeen: 1, skippedPools: 0, unreadPools: 0, oldestPoolAt: null, src: [] } })));
    expect(r.coin.symbol).toBe("WIF");
    expect(r.coin.name).toBe("dogwifhat");
    expect(r.coin.exit?.pools[0].name).toBe("X / SOL");
  });
});

describe("coin verdict on brand-new coins", () => {
  const fresh = (extra: Partial<Holding> = {}) => coin("NEW", 25_000, {
    exit: { pools: [pool(25_000)], poolsSeen: 1, skippedPools: 0, unreadPools: 0, oldestPoolAt: "2026-12-09T06:00:00Z", src: ["pools-1"] },
    ...extra,
  });
  it("calls a coin under 2 days old with no honeypot answer high risk", () => {
    const r = analyzeCoin(coinReport(fresh()), 100);
    expect(status(r, "young")).toBe("fail");
    expect(r.verdict).toBe("risky");
  });
  it("keeps it at 'watch' once the honeypot check says no", () => {
    const r = analyzeCoin(coinReport(fresh({ safety: safety({ honeypot: false }) })), 100);
    expect(status(r, "young")).toBe("warn");
  });
  it("doesn't pass a trust score under 50", () => {
    expect(status(analyzeCoin(coinReport(fresh({ safety: safety({ gtScore: 35 }) })), 100), "low-trust")).toBe("warn");
  });
  it("flags trading many times its whole value in a day", () => {
    const r = analyzeCoin(coinReport(fresh(), { fdvUsd: 577_730, volume24hUsd: 2_920_000 }), 100);
    expect(r.checks.find((c) => c.id === "churn")).toMatchObject({ status: "warn", value: "$2.92M traded in 24h, 5× its total value" });
    expect(status(analyzeCoin(coinReport(fresh(), { fdvUsd: 577_730, volume24hUsd: 300_000 }), 100), "churn")).toBe("pass");
  });
});
