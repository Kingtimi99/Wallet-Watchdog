import type { Holding } from "./types";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

function mk(symbol: string, valueUsd: number | null, reserveUsd: number | null, address?: string): Holding {
  return {
    address: address ?? `sample-${symbol}`,
    symbol,
    name: symbol,
    tokenType: "spl",
    valueUsd,
    priceUsd: null,
    reserveUsd,
    change24h: null,
  };
}

export type Sample = { id: string; label: string; holdings: Holding[] };

export const SAMPLES: Sample[] = [
  {
    id: "saver",
    label: "Cautious saver",
    holdings: [mk("SOL", 6000, 5e8), mk("USDC", 3000, 1e9, USDC), mk("JUP", 1000, 8e7)],
  },
  {
    id: "meme",
    label: "Hype-coin fan",
    holdings: [
      mk("SOL", 1500, 5e8),
      mk("USDC", 200, 1e9, USDC),
      mk("MEMEX", 7000, 60000),
      mk("TINYCOIN", 1300, 8000),
      ...Array.from({ length: 9 }, (_, i) => mk(`JUNK${i + 1}`, 0.2, 1200)),
      ...Array.from({ length: 4 }, (_, i) => mk("?", null, null, `sample-unknown-${i}`)),
    ],
  },
  {
    id: "team",
    label: "Team treasury",
    holdings: [
      mk("SOL", 50000, 5e8),
      mk("USDC", 40000, 1e9, USDC),
      mk("BONK", 8000, 2e7),
      mk("TOKX", 2000, 150000),
      mk("DUST", 0.4, 900),
    ],
  },
];