import list from "@/data/coin-samples.json";
import type { SampleInfo } from "./samples";

// Example coins, so anyone can try the coin check without finding an address. They are real
// Solana coins; scripts/snapshot.mjs saves each from the live API into public/samples/<id>.json.

export const COIN_SAMPLES: SampleInfo[] = list;
export const DEFAULT_COIN_SAMPLE_ID = "coin-copycat";

export function coinSampleById(id: string | null | undefined): SampleInfo | null {
  return COIN_SAMPLES.find((s) => s.id === id) ?? null;
}
