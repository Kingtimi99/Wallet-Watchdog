import { NextRequest, NextResponse } from "next/server";
import { SOLANA_ADDRESS } from "@/lib/input";
import { cachedCoin, CheckError, checkCoin } from "@/lib/server/checks";
import { hasApiKey } from "@/lib/server/coingecko";
import { clientIp, createLimiter, isCrossSite } from "@/lib/server/guard";
import type { CoinReport, ReportError } from "@/lib/types";

// A coin check makes about 6 CoinGecko calls (fewer when the coin is already cached).
export const maxDuration = 30;

// Each visitor gets 12 fresh checks a minute. The 2-minute memory, shared checks and the global
// limits (30 a minute, 2,000 a day on this server) live in lib/server/checks.ts, shared with the bot.
const perVisitor = createLimiter({ limit: 12, windowMs: 60_000, maxKeys: 5_000 });

const NO_STORE = { "Cache-Control": "no-store" };
const ok = (report: CoinReport) => NextResponse.json(report, { headers: NO_STORE });
const fail = (error: string, status: number, retryAfterSeconds?: number) =>
  NextResponse.json<ReportError>(
    { ok: false, error },
    { status, headers: retryAfterSeconds ? { ...NO_STORE, "Retry-After": String(retryAfterSeconds) } : NO_STORE }
  );

export async function GET(request: NextRequest) {
  const now = Date.now();

  if (isCrossSite(request.headers)) return fail("Other websites can't use this service.", 403);

  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!SOLANA_ADDRESS.test(address)) {
    return fail("That doesn't look like a Solana token address. It should be 32 to 44 letters and numbers.", 400);
  }

  const cached = cachedCoin(address, now);
  if (cached) return ok(cached);

  if (!hasApiKey()) return fail("Live checks are switched off on this server. Try one of the example coins.", 503);

  if (!perVisitor.take(clientIp(request.headers), now)) {
    return fail("Too many checks in a short time. Please wait a minute and try again.", 429, 60);
  }

  try {
    return ok(await checkCoin(address, now));
  } catch (e) {
    const reason = e instanceof CheckError ? e.reason : "unreachable";
    if (reason === "notfound") {
      return fail("CoinGecko has no coin at that address. If it's a wallet address, switch to “MY WALLET” and check it there.", 404);
    }
    if (reason === "busy") return fail("Live checks are very busy right now. Please try again later, or look at the example coins.", 503, 60);
    if (reason === "cg-busy") return fail("CoinGecko is busy right now. Please try again in a minute.", 503, 60);
    if (reason === "unavailable") return fail("Live checks are unavailable right now. Try one of the example coins.", 503);
    if (reason === "nokey") return fail("Live checks are switched off on this server. Try one of the example coins.", 503);
    return fail("Could not reach CoinGecko. Please try again in a moment.", 502);
  }
}
