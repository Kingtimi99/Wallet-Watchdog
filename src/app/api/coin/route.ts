import { NextRequest, NextResponse } from "next/server";
import { SOLANA_ADDRESS } from "@/lib/input";
import { buildCoinReport } from "@/lib/server/buildReport";
import { CoinGeckoError, hasApiKey } from "@/lib/server/coingecko";
import { clientIp, createLimiter, isCrossSite } from "@/lib/server/guard";
import type { CoinReport, ReportError } from "@/lib/types";

// A coin check makes about 6 CoinGecko calls (fewer when the coin is already cached).
export const maxDuration = 30;

// Same protections as /api/wallet, all in this server's memory:
// - a finished check is reused for 2 minutes, and people checking the same coin share one check
// - each visitor gets 12 fresh checks a minute
// - all visitors together get 30 fresh checks a minute and 2,000 a day on this server
const REPORT_TTL_MS = 2 * 60_000;
const MAX_REPORTS = 300;
const perVisitor = createLimiter({ limit: 12, windowMs: 60_000, maxKeys: 5_000 });
const everyonePerMinute = createLimiter({ limit: 30, windowMs: 60_000 });
const everyonePerDay = createLimiter({ limit: 2_000, windowMs: 24 * 60 * 60_000 });
const reports = new Map<string, { at: number; report: CoinReport }>();
const running = new Map<string, Promise<CoinReport>>();

const NO_STORE = { "Cache-Control": "no-store" };
const ok = (report: CoinReport) => NextResponse.json(report, { headers: NO_STORE });
const fail = (error: string, status: number, retryAfterSeconds?: number) =>
  NextResponse.json<ReportError>(
    { ok: false, error },
    { status, headers: retryAfterSeconds ? { ...NO_STORE, "Retry-After": String(retryAfterSeconds) } : NO_STORE }
  );

function remembered(address: string, now: number): CoinReport | null {
  const hit = reports.get(address);
  if (!hit) return null;
  if (now - hit.at < REPORT_TTL_MS) return hit.report;
  reports.delete(address);
  return null;
}

function keep(address: string, report: CoinReport) {
  reports.delete(address);
  if (reports.size >= MAX_REPORTS) {
    const oldest = reports.keys().next();
    if (!oldest.done) reports.delete(oldest.value);
  }
  reports.set(address, { at: Date.now(), report });
}

export async function GET(request: NextRequest) {
  const now = Date.now();

  if (isCrossSite(request.headers)) return fail("Other websites can't use this service.", 403);

  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!SOLANA_ADDRESS.test(address)) {
    return fail("That doesn't look like a Solana token address. It should be 32 to 44 letters and numbers.", 400);
  }

  const cached = remembered(address, now);
  if (cached) return ok(cached);

  if (!hasApiKey()) return fail("Live checks are switched off on this server. Try one of the example coins.", 503);

  if (!perVisitor.take(clientIp(request.headers), now)) {
    return fail("Too many checks in a short time. Please wait a minute and try again.", 429, 60);
  }

  try {
    let job = running.get(address);
    if (!job) {
      if (!everyonePerMinute.take("all", now) || !everyonePerDay.take("all", now)) {
        return fail("Live checks are very busy right now. Please try again later, or look at the example coins.", 503, 60);
      }
      job = buildCoinReport(address).finally(() => running.delete(address));
      running.set(address, job);
    }
    const report = await job;
    keep(address, report);
    return ok(report);
  } catch (e) {
    if (e instanceof CoinGeckoError) {
      if (e.status === 400 || e.status === 404) {
        return fail("CoinGecko has no coin at that address. If it's a wallet address, switch to “My wallet” and check it there.", 404);
      }
      if (e.status === 429) return fail("CoinGecko is busy right now. Please try again in a minute.", 503, 60);
      if (e.status === 401 || e.status === 403) return fail("Live checks are unavailable right now. Try one of the example coins.", 503);
    }
    return fail("Could not reach CoinGecko. Please try again in a moment.", 502);
  }
}
