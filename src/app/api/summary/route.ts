import { NextRequest, NextResponse } from "next/server";
import { SOLANA_ADDRESS } from "@/lib/input";
import { cachedCoin, cachedWallet, CheckError, checkCoin, checkWallet } from "@/lib/server/checks";
import { hasApiKey } from "@/lib/server/coingecko";
import { clientIp, createLimiter, extensionOrigin, isCrossSite } from "@/lib/server/guard";
import { coinSummary, walletSummary } from "@/lib/summary";
import type { ReportError } from "@/lib/types";

// The quick verdict the browser extension shows in its popup. Same checks (and the same shared
// 2-minute memory and global limits) as the website and the Telegram bot; only the answer is shorter.
export const maxDuration = 30;

const perVisitor = createLimiter({ limit: 8, windowMs: 60_000, maxKeys: 5_000 });

const MESSAGES: Record<string, [string, number]> = {
  notfound: ["CoinGecko has nothing at that address.", 404],
  busy: ["Live checks are very busy right now. Please try again later.", 503],
  "cg-busy": ["CoinGecko is busy right now. Please try again in a minute.", 503],
  unavailable: ["Live checks are unavailable right now.", 503],
  nokey: ["Live checks are switched off on this server.", 503],
  unreachable: ["Could not reach CoinGecko. Please try again in a moment.", 502],
};

export async function GET(request: NextRequest) {
  const now = Date.now();
  const ext = extensionOrigin(request.headers);
  // Answers to an extension carry its origin so its popup may read them; websites get nothing.
  const headers: Record<string, string> = { "Cache-Control": "no-store", Vary: "Origin" };
  if (ext) headers["Access-Control-Allow-Origin"] = ext;
  const fail = (error: string, status: number) =>
    NextResponse.json<ReportError>({ ok: false, error }, { status, headers: status === 429 || status === 503 ? { ...headers, "Retry-After": "60" } : headers });

  if (!ext && isCrossSite(request.headers)) return fail("Other websites can't use this service.", 403);

  const kind = request.nextUrl.searchParams.get("kind");
  if (kind !== "coin" && kind !== "wallet") return fail("Say whether it's a coin or a wallet.", 400);
  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!SOLANA_ADDRESS.test(address)) return fail("That isn't a Solana address. It should be 32 to 44 letters and numbers.", 400);

  const coin = kind === "coin" ? cachedCoin(address, now) : null;
  const wallet = kind === "wallet" ? cachedWallet(address, now) : null;
  if (!coin && !wallet) {
    if (!hasApiKey()) return fail(MESSAGES.nokey[0], 503);
    if (!perVisitor.take(clientIp(request.headers), now)) return fail("Too many checks in a short time. Please wait a minute.", 429);
  }

  try {
    const body = kind === "coin"
      ? coinSummary(coin ?? (await checkCoin(address, now)))
      : walletSummary(wallet ?? (await checkWallet(address, now)));
    return NextResponse.json(body, { headers });
  } catch (e) {
    const reason = e instanceof CheckError ? e.reason : "unreachable";
    const [msg, status] = MESSAGES[reason] ?? MESSAGES.unreachable;
    return fail(kind === "wallet" && reason === "notfound" ? "CoinGecko couldn't read that wallet." : msg, status);
  }
}
