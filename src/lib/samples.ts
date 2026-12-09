import list from "@/data/samples.json";

// Example wallets so anyone can try the app without pasting an address.
// They are real public Solana wallets. scripts/snapshot.mjs captures each one from the live
// CoinGecko API into public/samples/<id>.json, and the screen shows when that happened.
// They are named by what they hold, never by who might own them.

export type SampleInfo = { id: string; label: string; blurb: string; address: string };

export const SAMPLES: SampleInfo[] = list;
export const DEFAULT_SAMPLE_ID = "meme";

export function sampleById(id: string | null | undefined): SampleInfo | null {
  return SAMPLES.find((s) => s.id === id) ?? null;
}
