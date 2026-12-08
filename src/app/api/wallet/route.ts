import { NextRequest, NextResponse } from "next/server";
import { normalizeBalances } from "@/lib/normalize";

const BASE = "https://pro-api.coingecko.com/api/v3";
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// Protects the API quota: a per-visitor limit plus a short-lived memory of results.
const WINDOW_MS = 60_000;
const MAX_CHECKS = 12;
const CACHE_MS = 60_000;
const hits = new Map<string, { count: number; reset: number }>();
const cache = new Map<string, { at: number; payload: Record<string, unknown> }>();

function isLimited(ip: string, now: number): boolean {
  if (hits.size > 5000) hits.clear();
  const h = hits.get(ip);
  if (!h || now > h.reset) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  h.count += 1;
  return h.count > MAX_CHECKS;
}

export async function GET(request: NextRequest) {
  const now = Date.now();
  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";

  if (!SOLANA_ADDRESS.test(address)) {
    return NextResponse.json(
      { ok: false, error: "That doesn't look like a Solana wallet address." },
      { status: 400 }
    );
  }

  const cached = cache.get(address);
  if (cached && now - cached.at < CACHE_MS) {
    return NextResponse.json(cached.payload);
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if (isLimited(ip, now)) {
    return NextResponse.json(
      { ok: false, error: "Too many checks in a short time. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    return NextResponse.json(
      { ok: false, error: "Live checks are unavailable right now. Try an example wallet instead." },
      { status: 500 }
    );
  }

  try {
    const path = `/onchain/wallets/${address}/balances?networks=solana&per_page=100`;
    const res = await fetch(`${BASE}${path}`, {
      headers: { "x-cg-pro-api-key": key },
      cache: "no-store",
    });
    const body = await res.json().catch(() => null);

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "CoinGecko could not return data for this wallet right now." },
        { status: 502 }
      );
    }

    const { holdings, totalHoldings } = normalizeBalances(body);
    const payload = {
      ok: true,
      fetchedAt: new Date().toISOString(),
      source: "CoinGecko API: GET /onchain/wallets/{address}/balances (network: solana)",
      address,
      totalHoldings,
      holdings,
    };

    if (cache.size > 200) cache.clear();
    cache.set(address, { at: now, payload });
    return NextResponse.json(payload);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not reach CoinGecko. Try again in a moment." },
      { status: 502 }
    );
  }
}