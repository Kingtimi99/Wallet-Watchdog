import { NextRequest, NextResponse } from "next/server";
import { SOLANA_ADDRESS } from "@/lib/input";
import { buildReport } from "@/lib/server/buildReport";
import { CoinGeckoError, hasApiKey } from "@/lib/server/coingecko";
import { clientIp, createLimiter, isCrossSite } from "@/lib/server/guard";
import type { ReportError, WalletReport } from "@/lib/types";

// A full check makes about 20-40 CoinGecko calls (fewer when coins are already cached).
export const maxDuration = 30;

// Protecting the API quota, all in this server's memory:
// - a finished report is reused for 2 minutes, and people checking the same wallet share one check
// - each visitor gets 8 fresh checks a minute
// - all visitors together get 15 fresh checks a minute and 1,000 a day on this server
const REPORT_TTL_MS = 2 * 60_000;
const MAX_REPORTS = 300;
const perVisitor = createLimiter({ limit: 8, windowMs: 60_000, maxKeys: 5_000 });
const everyonePerMinute = createLimiter({ limit: 15, windowMs: 60_000 });
const everyonePerDay = createLimiter({ limit: 1_000, windowMs: 24 * 60 * 60_000 });
const reports = new Map<string, { at: number; report: WalletReport }>();
const running = new Map<string, Promise<WalletReport>>();

// Answers are never kept by browsers or shared caches.
const NO_STORE = { "Cache-Control": "no-store" };
const ok = (report: WalletReport) => NextResponse.json(report, { headers: NO_STORE });
const fail = (error: string, status: number, retryAfterSeconds?: number) =>
  NextResponse.json<ReportError>(
    { ok: false, error },
    { status, headers: retryAfterSeconds ? { ...NO_STORE, "Retry-After": String(retryAfterSeconds) } : NO_STORE }
  );

function remembered(address: string, now: number): WalletReport | null {
  const hit = reports.get(address);
  if (!hit) return null;
  if (now - hit.at < REPORT_TTL_MS) return hit.report;
  reports.delete(address);
  return null;
}

function keep(address: string, report: WalletReport) {
  reports.delete(address);
  if (reports.size >= MAX_REPORTS) {
    const oldest = reports.keys().next();
    if (!oldest.done) reports.delete(oldest.value);
  }
  reports.set(address, { at: Date.now(), report });
}

export async function GET(request: NextRequest) {
  const now = Date.now();

  // Other websites can't use this route through their visitors' browsers.
  if (isCrossSite(request.headers)) return fail("Other websites can't use this service.", 403);

  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!SOLANA_ADDRESS.test(address)) {
    return fail("That doesn't look like a Solana wallet address. It should be 32 to 44 letters and numbers.", 400);
  }

  const cached = remembered(address, now);
  if (cached) return ok(cached);

  if (!hasApiKey()) return fail("Live checks are switched off on this server. Try one of the example wallets.", 503);

  if (!perVisitor.take(clientIp(request.headers), now)) {
    return fail("Too many checks in a short time. Please wait a minute and try again.", 429, 60);
  }

  try {
    // If the same wallet is already being checked, wait for that answer instead of asking twice.
    let job = running.get(address);
    if (!job) {
      if (!everyonePerMinute.take("all", now) || !everyonePerDay.take("all", now)) {
        return fail("Live checks are very busy right now. Please try again later, or look at the example wallets.", 503, 60);
      }
      job = buildReport(address).finally(() => running.delete(address));
      running.set(address, job);
    }
    const report = await job;
    keep(address, report);
    return ok(report);
  } catch (e) {
    if (e instanceof CoinGeckoError) {
      if (e.status === 400 || e.status === 404) return fail("CoinGecko couldn't read that address. Check it's a Solana wallet address.", 400);
      if (e.status === 429) return fail("CoinGecko is busy right now. Please try again in a minute.", 503, 60);
      if (e.status === 401 || e.status === 403) return fail("Live checks are unavailable right now. Try one of the example wallets.", 503);
    }
    return fail("Could not reach CoinGecko. Please try again in a moment.", 502);
  }
}
