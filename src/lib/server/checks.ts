import "server-only";
import { buildCoinReport, buildReport } from "./buildReport";
import { CoinGeckoError, hasApiKey } from "./coingecko";
import { createLimiter, type Limiter } from "./guard";
import type { CoinReport, WalletReport } from "../types";

// One place that runs live checks for the website and the Telegram bot, so both share:
// - a 2-minute memory of finished checks (the same coin or wallet is never fetched twice in a row)
// - one running check per address (people asking at the same moment wait for the same answer)
// - the global limits that protect the CoinGecko quota on this server
// Per-visitor and per-chat limits stay with the caller (the API routes and the bot).

export type CheckFailure =
  | "nokey" // no CoinGecko key on this server
  | "busy" // our own global limit was reached
  | "notfound" // CoinGecko has nothing at that address (for a coin: it's not a token)
  | "cg-busy" // CoinGecko asked us to slow down
  | "unavailable" // CoinGecko refused the key
  | "unreachable"; // anything else

export class CheckError extends Error {
  constructor(public reason: CheckFailure) {
    super(reason);
    this.name = "CheckError";
  }
}

const REPORT_TTL_MS = 2 * 60_000;
const MAX_REPORTS = 300;

function makeChecker<T>(build: (address: string) => Promise<T>, perMinute: Limiter, perDay: Limiter) {
  const done = new Map<string, { at: number; report: T }>();
  const running = new Map<string, Promise<T>>();

  const cached = (address: string, now: number): T | null => {
    const hit = done.get(address);
    if (!hit) return null;
    if (now - hit.at < REPORT_TTL_MS) return hit.report;
    done.delete(address);
    return null;
  };
  const keep = (address: string, report: T) => {
    done.delete(address);
    if (done.size >= MAX_REPORTS) {
      const oldest = done.keys().next();
      if (!oldest.done) done.delete(oldest.value);
    }
    done.set(address, { at: Date.now(), report });
  };

  const run = async (address: string, now: number): Promise<T> => {
    const hit = cached(address, now);
    if (hit) return hit;
    if (!hasApiKey()) throw new CheckError("nokey");
    let job = running.get(address);
    if (!job) {
      if (!perMinute.take("all", now) || !perDay.take("all", now)) throw new CheckError("busy");
      job = build(address).finally(() => running.delete(address));
      running.set(address, job);
    }
    try {
      const report = await job;
      keep(address, report);
      return report;
    } catch (e) {
      if (e instanceof CheckError) throw e;
      if (e instanceof CoinGeckoError) {
        if (e.status === 400 || e.status === 404) throw new CheckError("notfound");
        if (e.status === 429) throw new CheckError("cg-busy");
        if (e.status === 401 || e.status === 403) throw new CheckError("unavailable");
      }
      throw new CheckError("unreachable");
    }
  };
  return { cached, run };
}

// A coin check makes about 6 CoinGecko calls; a wallet check about 20-40.
const coins = makeChecker<CoinReport>(
  buildCoinReport,
  createLimiter({ limit: 30, windowMs: 60_000 }),
  createLimiter({ limit: 2_000, windowMs: 24 * 60 * 60_000 }),
);
const wallets = makeChecker<WalletReport>(
  buildReport,
  createLimiter({ limit: 15, windowMs: 60_000 }),
  createLimiter({ limit: 1_000, windowMs: 24 * 60 * 60_000 }),
);

export const cachedCoin = coins.cached;
export const checkCoin = coins.run;
export const cachedWallet = wallets.cached;
export const checkWallet = wallets.run;
