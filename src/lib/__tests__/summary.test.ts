import { describe, expect, it } from "vitest";
import { coinSummary, walletSummary } from "@/lib/summary";
import { extensionOrigin } from "@/lib/server/guard";
import type { CoinReport, Holding } from "@/lib/types";
import { summaryUrl, usd, utc, view } from "../../../extension/verdict.js";
import { report, stable, token } from "./fixtures";

const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const FAKE_WIF = "8fSUpBWPzpjGG1kuJFxayj7SEx6JHgznLPiMqPxkpump";
const SRC = { id: "price-1", label: "Coin price", endpoint: "GET /onchain/simple/networks/solana/token_price/{addresses}", fetchedAt: "2026-12-09T12:00:00.000Z" };

function coinReport(coin: Holding): CoinReport {
  return {
    ok: true, version: 1, kind: "coin", address: coin.address, fetchedAt: "2026-12-09T12:00:00.000Z", coin,
    priceUsd: 2.5, marketCapUsd: null, fdvUsd: null, volume24hUsd: 1_200_000, solHistory: null,
    solMarket: { rank: 7, volume24hUsd: 3_000_000_000, src: "markets-1" }, sources: [SRC], notes: [],
  };
}
const coin = (symbol: string, buyerUsd: number, extra: Partial<Holding> = {}): Holding =>
  ({ ...token(symbol, 0, buyerUsd, extra), balance: null, valueUsd: null });

describe("quick verdict for the extension", () => {
  it("flags a copycat coin as a likely scam, with its sources", () => {
    const s = coinSummary(coinReport(coin("WIF", 1_000, { address: FAKE_WIF, name: "dogwifhat" })));
    expect(s).toMatchObject({ ok: true, kind: "coin", tone: "bad", title: "Likely a scam", symbol: "WIF" });
    expect(s.lines.some((l) => l.tone === "bad")).toBe(true);
    expect(s.sources[0]).toEqual({ label: SRC.label, endpoint: SRC.endpoint, fetchedAt: SRC.fetchedAt });
  });

  it("sums up a wallet with its score and sale value", () => {
    const s = walletSummary(report([stable(500), token("BIG", 500, 999_500)]));
    expect(s.kind).toBe("wallet");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.screenUsd).toBeCloseTo(1_000);
    expect(["ok", "warn", "bad"]).toContain(s.tone);
  });

  it("an empty wallet has no score", () => {
    const s = walletSummary(report([]));
    expect(s.score).toBeNull();
    expect(s.tone).toBe("none");
  });

  it("the popup's view keeps every figure from the answer and adds none", () => {
    const v = view(coinSummary(coinReport(coin("GOOD", 5_000_000, { address: WIF }))));
    expect(v?.price).toBe("Price $2.50 · $1.2M traded in 24h");
    expect(v?.figure).toMatch(/^Buy \$1,000 and sell it all at once: about \$/);
    expect(v?.stamp).toBe("Data: CoinGecko API, 9 Dec 2026, 12:00 UTC");
    expect(v?.sources[0].endpoint).toBe(SRC.endpoint);
    const w = view(walletSummary(report([stable(500), token("BIG", 500, 999_500)])));
    expect(w?.sub).toMatch(/^Health score \d+\/100$/);
    expect(w?.figure).toMatch(/^On screen \$1,000 · if sold today \$/);
  });

  it("the popup refuses answers it doesn't understand and trims odd ones", () => {
    expect(view(null)).toBeNull();
    expect(view({ ok: false, error: "x" })).toBeNull();
    expect(view({ ok: true, kind: "other" })).toBeNull();
    const v = view({ ok: true, kind: "wallet", tone: "<script>", title: "x".repeat(500), lines: [{ tone: "evil", text: 5 }], score: null });
    expect(v?.tone).toBe("none");
    expect(v?.title.length).toBe(60);
    expect(v?.lines[0]).toEqual({ tone: "none", text: "" });
  });

  it("formats money and times plainly", () => {
    expect(usd(1234.4)).toBe("$1,234");
    expect(usd(0.000043219, { price: true })).toBe("$0.00004322");
    expect(usd(null)).toBe("unknown");
    expect(utc("bad")).toBe("");
    expect(summaryUrl("https://w.example", { kind: "wallet", address: WIF })).toBe(`https://w.example/api/summary?kind=wallet&address=${WIF}`);
  });

  it("only browser extension pages count as an extension", () => {
    const h = (origin?: string) => new Headers(origin ? { origin } : {});
    expect(extensionOrigin(h("chrome-extension://abcdefghijklmnopabcdefghijklmnop"))).toBe("chrome-extension://abcdefghijklmnopabcdefghijklmnop");
    expect(extensionOrigin(h("moz-extension://1b2c3d4e-0000-4000-8000-123456789abc"))).not.toBeNull();
    expect(extensionOrigin(h("https://evil.example"))).toBeNull();
    expect(extensionOrigin(h("chrome-extension://abc/../x"))).toBeNull();
    expect(extensionOrigin(h())).toBeNull();
  });
});
