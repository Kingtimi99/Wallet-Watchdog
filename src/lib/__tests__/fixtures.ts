import type { ExitPool, Holding, PriceHistory, SafetyData, WalletReport } from "@/lib/types";

// Tiny hand-made wallets for tests. Numbers are chosen so answers can be checked by hand.

export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const NATIVE_SOL = "11111111111111111111111111111111";
export const JITOSOL = "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn";

export function pool(buyerUsd: number, extra: Partial<ExitPool> = {}): ExitPool {
  return {
    address: `pool-${buyerUsd}`, name: "X / SOL", dex: "test", exitAsset: "SOL", buyerUsd,
    createdAt: "2024-01-01T00:00:00Z", volume24hUsd: 1000, buys24h: 10, sells24h: 10, src: "pools-multi-1", ...extra,
  };
}

export function safety(extra: Partial<SafetyData> = {}): SafetyData {
  return {
    gtScore: 70, gtVerified: true, mintAuthority: "no", freezeAuthority: "no", honeypot: "unknown",
    holders: 5000, top10Pct: 30, devPct: null, launchpadDone: null, imageUrl: null, src: "info-1", ...extra,
  };
}

export function holding(symbol: string, valueUsd: number | null, extra: Partial<Holding> = {}): Holding {
  return {
    address: `mint-${symbol}`, symbol, name: symbol, kind: "token", balance: 1, priceUsd: valueUsd,
    valueUsd, change24hPct: null, coingeckoId: `cg-${symbol.toLowerCase()}`, src: "wallet-balances-1", ...extra,
  };
}

export const stable = (valueUsd: number): Holding =>
  holding("USDC", valueUsd, { address: USDC, kind: "stable", coingeckoId: "usd-coin" });
export const sol = (valueUsd: number): Holding =>
  holding("SOL", valueUsd, { address: NATIVE_SOL, kind: "sol", coingeckoId: "solana" });
export const jitoSol = (valueUsd: number): Holding =>
  holding("JitoSOL", valueUsd, { address: JITOSOL, kind: "staked-sol", coingeckoId: "jito-staked-sol" });

/** A coin with one exit pool holding `buyerUsd`, safety data, and an age of a year or more. */
export function token(symbol: string, valueUsd: number, buyerUsd: number, extra: Partial<Holding> = {}): Holding {
  return holding(symbol, valueUsd, {
    exit: { pools: [pool(buyerUsd)], poolsSeen: 3, skippedPools: 2, unreadPools: 0, oldestPoolAt: "2024-01-01T00:00:00Z", src: ["pools-1", "pools-multi-1"] },
    safety: safety(),
    market: { rank: 1000, volume24hUsd: 50_000, src: "markets-1" },
    ...extra,
  });
}

/** Daily closes starting 1 Oct 2026, one per midnight. */
export function history(prices: number[], src = "history-1"): PriceHistory {
  const start = Date.UTC(2026, 9, 1) / 1000;
  return { closes: prices.map((p, i) => [start + i * 86_400, p] as [number, number]), src };
}

export function report(holdings: Holding[], extra: Partial<WalletReport> = {}): WalletReport {
  return {
    ok: true, version: 2, address: "TestWallet1111111111111111111111111", fetchedAt: "2026-12-09T12:00:00.000Z",
    totalHoldings: holdings.length, listedHoldings: holdings.length, apiTotalUsd: null, holdings,
    solHistory: null, solMarket: { rank: 7, volume24hUsd: 3_000_000_000, src: "markets-1" },
    sources: [], notes: [], ...extra,
  };
}
