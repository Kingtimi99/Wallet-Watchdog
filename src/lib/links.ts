import { SOLANA_ADDRESS } from "./input";

// Links to other sites (and CoinGecko request paths) are built only from values that pass a
// strict format check, so text in an API response can never turn into a different link or path.

const COINGECKO_ID = /^[a-z0-9][a-z0-9._-]{0,99}$/;

export const isCoinGeckoId = (id: unknown): id is string => typeof id === "string" && COINGECKO_ID.test(id);

export const solscanAccount = (address: string): string | null =>
  SOLANA_ADDRESS.test(address) ? `https://solscan.io/account/${address}` : null;

export const solscanToken = (mint: string): string | null =>
  SOLANA_ADDRESS.test(mint) ? `https://solscan.io/token/${mint}` : null;

export const geckoTerminalPool = (pool: string): string | null =>
  SOLANA_ADDRESS.test(pool) ? `https://www.geckoterminal.com/solana/pools/${pool}` : null;

export const coingeckoCoin = (id: string | null | undefined): string | null =>
  isCoinGeckoId(id) ? `https://www.coingecko.com/en/coins/${encodeURIComponent(id)}` : null;
