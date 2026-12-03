import { NextResponse } from "next/server";

const BASE = "https://pro-api.coingecko.com/api/v3";
const WRAPPED_SOL = "So11111111111111111111111111111111111111112";

export async function GET() {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    return NextResponse.json(
      { ok: false, error: "COINGECKO_API_KEY is missing from .env.local" },
      { status: 500 }
    );
  }

  const res = await fetch(
    `${BASE}/onchain/simple/networks/solana/token_price/${WRAPPED_SOL}`,
    { headers: { "x-cg-pro-api-key": key }, cache: "no-store" }
  );

  const body = await res.json().catch(() => null);
  return NextResponse.json({ ok: res.ok, status: res.status, body });
}