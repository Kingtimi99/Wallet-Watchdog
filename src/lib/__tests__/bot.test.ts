import { describe, expect, it } from "vitest";
import { coinReply, esc, failReply, findAddresses, helpReply, looksSecretInGroup, parseCommand, walletReply } from "@/lib/bot";
import type { CoinReport, Holding } from "@/lib/types";
import { report, stable, token, USDC } from "./fixtures";

const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const FAKE_WIF = "8fSUpBWPzpjGG1kuJFxayj7SEx6JHgznLPiMqPxkpump";
const SITE = "https://watchdog.example";

function coinReport(coin: Holding): CoinReport {
  return {
    ok: true, version: 1, kind: "coin", address: coin.address, fetchedAt: "2026-12-09T12:00:00.000Z", coin,
    priceUsd: 2.5, marketCapUsd: null, fdvUsd: null, volume24hUsd: 1_200_000, solHistory: null,
    solMarket: { rank: 7, volume24hUsd: 3_000_000_000, src: "markets-1" }, sources: [], notes: [],
  };
}
const coin = (symbol: string, buyerUsd: number, extra: Partial<Holding> = {}): Holding =>
  ({ ...token(symbol, 0, buyerUsd, extra), balance: null, valueUsd: null });

// Every tag the bot may send. Telegram rejects the whole message on any other.
const ALLOWED_TAGS = /<\/?(b|i|code|a)(\s[^>]*)?>/g;
const strayTags = (html: string) => html.replace(ALLOWED_TAGS, "").match(/<|>/g);

describe("finding addresses in a message", () => {
  it("finds plain addresses and ones inside links, in order, once each", () => {
    const text = `ape this ${FAKE_WIF} or https://pump.fun/coin/${WIF} and again ${FAKE_WIF}`;
    expect(findAddresses(text)).toEqual([FAKE_WIF, WIF]);
  });

  it("stops at three", () => {
    const four = [WIF, FAKE_WIF, USDC, "So11111111111111111111111111111111111111112"].join(" ");
    expect(findAddresses(four)).toHaveLength(3);
  });

  it("ignores long hashes, words and 0x addresses", () => {
    expect(findAddresses("tx " + "5".repeat(30) + WIF + "abc")).toEqual([]); // part of a longer run
    expect(findAddresses("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([]); // no digits
    expect(findAddresses("0x" + "a1".repeat(20))).toEqual([]);
    expect(findAddresses("gm everyone")).toEqual([]);
  });
});

describe("recovery phrases in groups", () => {
  it("spots a phrase or key but not an ordinary long sentence", () => {
    const phrase = "abandon ability able about above absent absorb abstract absurd abuse access accident";
    expect(looksSecretInGroup(phrase)).toBe(true);
    expect(looksSecretInGroup("1. " + phrase.split(" ").join(" 2. "))).toBe(true);
    expect(looksSecretInGroup("ok guys this coin is going to the moon soon i think we should all buy")).toBe(false);
    expect(looksSecretInGroup("5".repeat(87))).toBe(true);
  });
});

describe("commands", () => {
  it("reads a command, with or without the bot's name", () => {
    expect(parseCommand(`/check ${WIF}`, "WatchdogBot")).toEqual({ name: "check", rest: WIF });
    expect(parseCommand(`/check@watchdogbot ${WIF}`, "WatchdogBot")).toEqual({ name: "check", rest: WIF });
    expect(parseCommand("/start", null)).toEqual({ name: "start", rest: "" });
  });
  it("leaves another bot's commands and plain text alone", () => {
    expect(parseCommand("/check@OtherBot x", "WatchdogBot")).toBeNull();
    expect(parseCommand("hello /check", "WatchdogBot")).toBeNull();
  });
});

describe("replies", () => {
  it("escapes text from coin data so it can't break the message", () => {
    expect(esc(`<b>&"`)).toBe("&lt;b&gt;&amp;&quot;");
    const evil = coin("X<i>", 999_000, { address: WIF, name: `<a href="https://evil">claim</a>` });
    const r = coinReply(coinReport(evil), SITE);
    expect(r.text).not.toContain("evil\">");
    expect(strayTags(r.text)).toBeNull();
  });

  it("gives a clean coin a green verdict, the sale estimate, sources and the disclaimer", () => {
    const r = coinReply(coinReport(coin("GOOD", 999_000, { address: WIF })), SITE);
    expect(r.text).toMatch(/^🟢 <b>No red flags<\/b>/);
    expect(r.text).toContain("about <b>$999");
    expect(r.text).toContain("CoinGecko API");
    expect(r.text).toContain("Not financial advice");
    expect(r.button?.url).toBe(`${SITE}/?mode=coin&address=${WIF}`);
    expect(r.text.length).toBeLessThan(4096);
  });

  it("calls a copycat a likely scam", () => {
    const fake = coin("WIF", 1_000, { address: FAKE_WIF, name: "dogwifhat" });
    const r = coinReply(coinReport(fake), SITE);
    expect(r.text).toMatch(/^🚨 <b>Likely a scam<\/b>/);
    expect(r.text).toContain("❌");
    expect(strayTags(r.text)).toBeNull();
  });

  it("sums up a wallet with its score and what it would sell for", () => {
    const w = report([stable(500), token("BIG", 500, 999_500)]);
    const r = walletReply(w, SITE);
    expect(r.text).toMatch(/health score <b>\d+\/100<\/b>/);
    expect(r.text).toContain("On screen <b>$1,000");
    expect(r.text).toContain("Not financial advice");
    expect(r.button?.url).toBe(`${SITE}/?address=${w.address}`);
    expect(strayTags(r.text)).toBeNull();
  });

  it("handles an empty wallet and no site link", () => {
    const r = walletReply(report([]), null);
    expect(r.text).toMatch(/^⚪️/);
    expect(r.button).toBeNull();
  });

  it("help and failure messages are valid and never echo a full address as a link", () => {
    for (const r of [helpReply(true, SITE), helpReply(false, null), failReply("notfound", WIF), failReply("busy", WIF), failReply("x", WIF)]) {
      expect(strayTags(r.text)).toBeNull();
    }
    expect(failReply("notfound", WIF).text).not.toContain(WIF);
  });
});

describe("clearer replies", () => {
  it("splits a coin reply into short sections with one tip", () => {
    const r = coinReply(coinReport(coin("GOOD", 999_000, { address: WIF })), SITE);
    for (const part of ["<b>What we found</b>", "<b>If you buy $1,000</b>", "<b>The coin</b>", "👉 <b>What to do:</b>"]) expect(r.text).toContain(part);
    expect(r.text).toMatch(/\d+ years? old/);
    expect(strayTags(r.text)).toBeNull();
  });
  it("explains a wallet's score part by part and gives a first fix", () => {
    const r = walletReply(report([token("MEME", 1_000, 2_000)]), SITE);
    expect(r.text).toContain("<b>Why this score</b>");
    expect(r.text).toContain("No dollar coins to fall back on");
    expect(r.text).toContain("👉 <b>First fix:</b>");
    expect(strayTags(r.text)).toBeNull();
  });
});
