import type { Holding } from "./types";

const WSOL = "So11111111111111111111111111111111111111112";
const NATIVE_SOL = "11111111111111111111111111111111";

// Matched by official token address, because scam tokens often copy the name "USDC".
export const STABLE_ADDRESSES = new Set([
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

type RawBalance = {
  address?: string;
  symbol?: string;
  name?: string;
  token_type?: string;
  value_usd?: string | null;
  price_usd?: string | null;
  total_reserve_in_usd?: string | null;
  h24_price_change_percentage?: string | null;
};

type RawBody = {
  data?: { attributes?: { total_holdings?: number; balances?: RawBalance[] } };
};

function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// Native SOL and wrapped SOL are the same asset, so show them as one holding.
export function mergeSol(list: Holding[]): Holding[] {
  const sol = list.filter((h) => h.address === WSOL || h.address === NATIVE_SOL);
  if (sol.length < 2) return list;
  const merged: Holding = {
    ...sol[0],
    address: NATIVE_SOL,
    name: "Solana",
    tokenType: "native",
    valueUsd: sol.reduce((s, h) => s + (h.valueUsd ?? 0), 0),
  };
  return [merged, ...list.filter((h) => h.address !== WSOL && h.address !== NATIVE_SOL)];
}

export function normalizeBalances(body: RawBody | null): {
  holdings: Holding[];
  totalHoldings: number;
} {
  const attrs = body?.data?.attributes;
  const list = Array.isArray(attrs?.balances) ? attrs.balances : [];
  const holdings: Holding[] = list.map((b) => ({
    address: String(b.address ?? ""),
    symbol: String(b.symbol ?? "?"),
    name: String(b.name ?? "Unknown token"),
    tokenType: String(b.token_type ?? ""),
    valueUsd: num(b.value_usd),
    priceUsd: num(b.price_usd),
    reserveUsd: num(b.total_reserve_in_usd),
    change24h: num(b.h24_price_change_percentage),
  }));
  return {
    holdings: mergeSol(holdings),
    totalHoldings: Number(attrs?.total_holdings ?? holdings.length),
  };
}