export type Holding = {
  address: string;
  symbol: string;
  name: string;
  tokenType: string;
  valueUsd: number | null;
  priceUsd: number | null;
  reserveUsd: number | null;
  change24h: number | null;
};

export type Sellability = "easy" | "moderate" | "hard" | "unknown";

export type ComfortId = "safe" | "balanced" | "bold";

export type Comfort = {
  id: ComfortId;
  label: string;
  maxSinglePct: number;
  minSteadyPct: number;
  maxHardPct: number;
};

export const COMFORTS: Comfort[] = [
  { id: "safe", label: "Play it safe", maxSinglePct: 30, minSteadyPct: 20, maxHardPct: 5 },
  { id: "balanced", label: "Balanced", maxSinglePct: 40, minSteadyPct: 10, maxHardPct: 15 },
  { id: "bold", label: "I take risks", maxSinglePct: 60, minSteadyPct: 0, maxHardPct: 30 },
];

export function getComfort(id: ComfortId): Comfort {
  return COMFORTS.find((c) => c.id === id) ?? COMFORTS[1];
}