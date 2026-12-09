import { NextRequest, NextResponse } from "next/server";
import { buildReport } from "@/lib/server/buildReport";
import { CoinGeckoError, hasApiKey } from "@/lib/server/coingecko";
import type { ReportError, WalletReport } from "@/lib/types";

// A full check makes about 20-40 CoinGecko calls (fewer when coins are already cached).
export const maxDuration = 30;

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// Protects the API quota: a per-visitor limit plus a short memory of finished reports.
const WINDOW_MS = 60_000;
const MAX_FRESH_CHECKS = 8;
const REPORT_TTL_MS = 2 * 60_000;
const hits = new Map<string, { count: number; reset: number }>();
const reports = new Map<string, { at: number; report: WalletReport }>();
const running = new Map<string, Promise<WalletReport>>();

function isLimited(ip: string, now: number): boolean {
  if (hits.size > 5000) hits.clear();
  const h = hits.get(ip);
  if (!h || now > h.reset) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  h.count += 1;
  return h.count > MAX_FRESH_CHECKS;
}

const fail = (error: string, status: number) => NextResponse.json<ReportError>({ ok: false, error }, { status });

export async function GET(request: NextRequest) {
  const now = Date.now();
  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";

  if (!SOLANA_ADDRESS.test(address)) {
    return fail("That doesn't look like a Solana wallet address. It should be 32 to 44 letters and numbers.", 400);
  }

  const cached = reports.get(address);
  if (cached && now - cached.at < REPORT_TTL_MS) return NextResponse.json(cached.report);

  if (!hasApiKey()) return fail("Live checks are switched off on this server. Try one of the example wallets.", 503);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  if (isLimited(ip, now)) return fail("Too many checks in a short time. Please wait a minute and try again.", 429);

  try {
    // If the same wallet is already being checked, wait for that answer instead of asking twice.
    let job = running.get(address);
    if (!job) {
      job = buildReport(address);
      running.set(address, job);
    }
    const report = await job.finally(() => running.delete(address));
    if (reports.size > 300) reports.clear();
    reports.set(address, { at: Date.now(), report });
    return NextResponse.json(report);
  } catch (e) {
    if (e instanceof CoinGeckoError) {
      if (e.status === 400 || e.status === 404) return fail("CoinGecko couldn't read that address. Check it's a Solana wallet address.", 400);
      if (e.status === 429) return fail("CoinGecko is busy right now. Please try again in a minute.", 503);
      if (e.status === 401 || e.status === 403) return fail("Live checks are unavailable right now. Try one of the example wallets.", 503);
    }
    return fail("Could not reach CoinGecko. Please try again in a moment.", 502);
  }
}
