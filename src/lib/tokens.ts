import { tickerSkeleton } from "./text";

// Known Solana tokens, matched by their official address (mint), never by name or symbol,
// because copycat tokens love to reuse famous names like "USDC".
// Every address here was checked against CoinGecko's onchain token data on 9 Dec 2026.
// Lookups use Object.hasOwn, so an address like "constructor" can't match built-in object keys.

export const NATIVE_SOL = "11111111111111111111111111111111";
export const WSOL = "So11111111111111111111111111111111111111112";

type Known = { symbol: string; name: string };

// Dollar coins ("stablecoins"): built to stay near $1.
export const STABLES: Record<string, Known> = {
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { symbol: "USDC", name: "USD Coin" },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: { symbol: "USDT", name: "Tether USD" },
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo": { symbol: "PYUSD", name: "PayPal USD" },
  USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA: { symbol: "USDS", name: "USDS" },
  "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH": { symbol: "USDG", name: "Global Dollar" },
};

// Staked SOL ("liquid staking tokens"). They track SOL's price and can be swapped back to SOL
// through their staking pools, so we treat them as SOL.
export const STAKED_SOL: Record<string, Known> = {
  J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn: { symbol: "JitoSOL", name: "Jito Staked SOL" },
  jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v: { symbol: "JupSOL", name: "Jupiter Staked SOL" },
  mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: { symbol: "mSOL", name: "Marinade Staked SOL" },
  bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1: { symbol: "bSOL", name: "BlazeStake Staked SOL" },
  "5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm": { symbol: "INF", name: "Sanctum Infinity" },
  he1iusmfkpAdwvxLNGV8Y1iSbj4rUy6yMhEA3fotn9A: { symbol: "hSOL", name: "Helius Staked SOL" },
  Dso1bDeDjCQxTrWHqUUi63oBvV7Mdm6WaobLbQ7gnPQ: { symbol: "dSOL", name: "Drift Staked SOL" },
  vSoLxydx6akxyMD9XEcPvGYNGq6Nn66oqVb3UkGkei7: { symbol: "vSOL", name: "The Vault Staked SOL" },
  BonK1YhkXEGLZzwtcvRTip3gAL9nCeQD7ppZBLXhtTs: { symbol: "bonkSOL", name: "bonkSOL" },
};

export function isStable(mint: string): boolean {
  return Object.hasOwn(STABLES, mint);
}
export function isSol(mint: string): boolean {
  return mint === NATIVE_SOL || mint === WSOL;
}
export function isStakedSol(mint: string): boolean {
  return Object.hasOwn(STAKED_SOL, mint);
}
export function isSolFamily(mint: string): boolean {
  return isSol(mint) || isStakedSol(mint);
}

// A pool only counts as a way out if the other side is money you'd actually want:
// SOL, staked SOL or a dollar coin. Pools against random coins are ignored, which also
// defeats fake pools where a junk coin's price is pumped to make the pool look huge.
export function exitAsset(mint: string): string | null {
  if (mint === WSOL) return "SOL";
  if (isStable(mint)) return STABLES[mint].symbol;
  if (isStakedSol(mint)) return STAKED_SOL[mint].symbol;
  return null;
}

// Famous tickers that copycat tokens like to borrow.
// For Solana-native coins we know the one real address, so any other address is a copy.
const NATIVE_FAMOUS: Record<string, string[]> = {
  SOL: [NATIVE_SOL, WSOL],
  USDC: ["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"],
  USDT: ["Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"],
  PYUSD: ["2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo"],
  BONK: ["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"],
  JUP: ["JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"],
  WIF: ["EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"],
  PYTH: ["HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3"],
  JTO: ["jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL"],
  RAY: ["4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R"],
  TRUMP: ["6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN"],
};
// Famous coins from other chains. Real bridged versions are listed on CoinGecko,
// so a token using one of these tickers with no CoinGecko listing is a copy.
const FOREIGN_FAMOUS = new Set([
  "BTC", "ETH", "XRP", "BNB", "DOGE", "ADA", "TRX", "TON", "AVAX", "LINK",
  "SUI", "SHIB", "PEPE", "LTC", "DOT", "HYPE", "XLM", "BCH",
]);
const FAMOUS_NAMES: Record<string, string> = {
  SOL: "Solana", USDC: "USD Coin", USDT: "Tether", PYUSD: "PayPal USD", BONK: "Bonk",
  JUP: "Jupiter", WIF: "dogwifhat", PYTH: "Pyth", JTO: "Jito", RAY: "Raydium", TRUMP: "Official Trump",
  BTC: "Bitcoin", ETH: "Ethereum", XRP: "XRP", BNB: "BNB", DOGE: "Dogecoin", ADA: "Cardano",
  TRX: "TRON", TON: "Toncoin", AVAX: "Avalanche", LINK: "Chainlink", SUI: "Sui", SHIB: "Shiba Inu",
  PEPE: "Pepe", LTC: "Litecoin", DOT: "Polkadot", HYPE: "Hyperliquid", XLM: "Stellar", BCH: "Bitcoin Cash",
};

/**
 * What a ticker reads as, for comparing with famous ones. "$WIF", "WIF" with a zero-width
 * space hidden inside, "ＷＩＦ" (full-width) and "WІF" (Cyrillic І) all read as "WIF".
 */
export function normalizeSymbol(symbol: string): string {
  return tickerSkeleton(symbol);
}

/** Returns the famous coin's name if this token borrows its ticker without being it. */
export function copycatOf(mint: string, symbol: string, coingeckoId: string | null): string | null {
  const s = normalizeSymbol(symbol);
  if (Object.hasOwn(NATIVE_FAMOUS, s)) return NATIVE_FAMOUS[s].includes(mint) ? null : FAMOUS_NAMES[s];
  if (FOREIGN_FAMOUS.has(s) && !coingeckoId) return FAMOUS_NAMES[s];
  return null;
}

export function shortAddress(a: string): string {
  return a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a;
}
