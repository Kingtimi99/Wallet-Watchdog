import "server-only";
import type { Source } from "@/lib/types";

// The only place that talks to CoinGecko. The API key is read here, sent as a header,
// and never logged, returned or exposed to the browser.

const BASE = "https://pro-api.coingecko.com/api/v3";
const MAX_IN_FLIGHT = 8; // keeps bursts polite; the Analyst plan allows 500 calls a minute
const TIMEOUT_MS = 9_000;

export class CoinGeckoError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
  }
}

export type Fetched<T> = { data: T; source: Source };

// Small concurrency gate so one big wallet can't fire 30 calls at once.
let inFlight = 0;
const waiting: (() => void)[] = [];
async function gate<T>(work: () => Promise<T>): Promise<T> {
  if (inFlight >= MAX_IN_FLIGHT) await new Promise<void>((resolve) => waiting.push(resolve));
  inFlight += 1;
  try {
    return await work();
  } finally {
    inFlight -= 1;
    waiting.shift()?.();
  }
}

let seq = 0;
function sourceId(label: string): string {
  seq = (seq + 1) % 1_000_000;
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  return `${slug}-${seq.toString(36)}`;
}

async function request<T>(path: string): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new CoinGeckoError("missing-key", 500);

  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${BASE}${path}`, {
      headers: { "x-cg-pro-api-key": key, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return (await res.json()) as T;
    // One polite retry for rate limits and temporary server trouble.
    if ((res.status === 429 || res.status >= 500) && attempt === 0) {
      await new Promise((r) => setTimeout(r, 900));
      continue;
    }
    throw new CoinGeckoError(`CoinGecko returned ${res.status}`, res.status);
  }
  throw new CoinGeckoError("CoinGecko did not answer", 502);
}

// Short-lived memory of answers. Cached answers keep their original fetch time,
// so the source tag always tells the truth about how fresh a number is.
type Entry = { at: number; value: Fetched<unknown> };
const memory = new Map<string, Entry>();
const MAX_ENTRIES = 2_000;

/**
 * GET a CoinGecko path (with query string), remembering the answer for `ttlMs`.
 * `label` is the plain-English name shown next to numbers that come from this call.
 */
export async function cg<T>(path: string, label: string, ttlMs: number): Promise<Fetched<T>> {
  const now = Date.now();
  const hit = memory.get(path);
  if (hit && now - hit.at < ttlMs) return hit.value as Fetched<T>;

  const data = await gate(() => request<T>(path));
  const value: Fetched<T> = {
    data,
    source: {
      id: sourceId(label),
      label,
      endpoint: `GET ${path}`,
      fetchedAt: new Date().toISOString(),
    },
  };
  if (memory.size >= MAX_ENTRIES) {
    // Drop the oldest quarter rather than everything, so popular coins stay warm.
    const oldest = [...memory.entries()].sort((a, b) => a[1].at - b[1].at).slice(0, MAX_ENTRIES / 4);
    for (const [k] of oldest) memory.delete(k);
  }
  memory.set(path, { at: now, value });
  return value;
}

/** Same as `cg`, but resolves to null instead of throwing, for optional extras. */
export async function cgOptional<T>(path: string, label: string, ttlMs: number): Promise<Fetched<T> | null> {
  try {
    return await cg<T>(path, label, ttlMs);
  } catch {
    return null;
  }
}

export function hasApiKey(): boolean {
  return Boolean(process.env.COINGECKO_API_KEY);
}
