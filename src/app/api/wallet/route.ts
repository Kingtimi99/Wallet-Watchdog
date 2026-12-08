import { NextRequest, NextResponse } from "next/server";
import { normalizeBalances } from "@/lib/normalize";

const BASE = "https://pro-api.coingecko.com/api/v3";
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(request: NextRequest) {
  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  const wantRaw = request.nextUrl.searchParams.get("raw") === "1";

  if (!SOLANA_ADDRESS.test(address)) {
    return NextResponse.json(
      { ok: false, error: "That doesn't look like a Solana wallet address." },
      { status: 400 }
    );
  }

  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    return NextResponse.json(
      { ok: false, error: "Server is missing its CoinGecko API key." },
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

    if (wantRaw) return NextResponse.json({ ok: true, body });

    const { holdings, totalHoldings } = normalizeBalances(body);
    return NextResponse.json({
      ok: true,
      fetchedAt: new Date().toISOString(),
      source: "CoinGecko API: GET /onchain/wallets/{address}/balances (network: solana)",
      address,
      totalHoldings,
      holdings,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not reach CoinGecko. Try again in a moment." },
      { status: 502 }
    );
  }
}