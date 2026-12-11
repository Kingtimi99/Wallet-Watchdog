import { describe, expect, it } from "vitest";
import { coingeckoCoin, geckoTerminalPool, isCoinGeckoId, solscanAccount, solscanToken } from "@/lib/links";
import { decodePolicy } from "@/lib/policy";
import { clientIp, createLimiter, isCrossSite } from "@/lib/server/guard";
import { cleanReport, cleanText, tickerSkeleton } from "@/lib/text";
import { copycatOf, exitAsset, isStable, isStakedSol } from "@/lib/tokens";
import { report, token } from "./fixtures";

// Hidden characters are built from their code points, so this file contains none of them itself.
const ZWSP = String.fromCodePoint(0x200b); // zero-width space
const RLO = String.fromCodePoint(0x202e); // right-to-left override
const BOM = String.fromCodePoint(0xfeff); // byte-order mark
const TAGS = String.fromCodePoint(0xe0041, 0xe0042); // invisible "tag" letters

const REAL_USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const FAKE_MINT = "FakeMint1111111111111111111111111111111111";
const WALLET = "9K2hYKANAxrFUWcGvqjd1vwdreVAJC7rCB2whzBsmKoX";

describe("disguised token names", () => {
  it("removes hidden characters and folds look-alike forms", () => {
    expect(cleanText(`U${ZWSP}SDC`)).toBe("USDC");
    expect(cleanText(`${RLO}USDC`)).toBe("USDC");
    expect(cleanText(`USDC${TAGS}`)).toBe("USDC");
    expect(cleanText(`US${BOM}DC`)).toBe("USDC");
    expect(cleanText("ＵＳＤＣ")).toBe("USDC"); // full-width letters
    expect(cleanText("  Bonk\n\tInu  ")).toBe("Bonk Inu"); // line breaks become spaces
  });

  it("reads look-alike tickers the way people see them", () => {
    expect(tickerSkeleton("UЅDC")).toBe("USDC"); // Cyrillic Ѕ
    expect(tickerSkeleton("ВΟΝΚ")).toBe("BONK"); // Cyrillic В, Greek Ο Ν Κ
    expect(tickerSkeleton("$W I F")).toBe("WIF");
    expect(tickerSkeleton("S0L")).toBe("SOL"); // zero for O
  });

  it("flags disguised copycats of famous coins, but never the real one", () => {
    for (const symbol of [`U${ZWSP}SDC`, "ＵＳＤＣ", "UЅDC", "USDC🚀", "$usdc"]) {
      expect(copycatOf(FAKE_MINT, symbol, null)).toBe("USD Coin");
    }
    expect(copycatOf(REAL_USDC, "USDC", "usd-coin")).toBeNull();
    expect(copycatOf(FAKE_MINT, "USDC.e", null)).toBeNull(); // a different ticker
  });

  it("cleans every creator-written field of a report, including saved examples", () => {
    const r = report([token(`W${ZWSP}IF`, 100, 1000)]);
    r.holdings[0].name = `${RLO}dogwifhat`;
    const clean = cleanReport(r).holdings[0];
    expect(clean.symbol).toBe("WIF");
    expect(clean.name).toBe("dogwifhat");
    expect(clean.exit?.pools[0].name).toBe(r.holdings[0].exit?.pools[0].name);
  });
});

describe("lookups can't hit built-in object keys", () => {
  it("doesn't treat 'constructor' or '__proto__' as known coins", () => {
    for (const key of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
      expect(isStable(key)).toBe(false);
      expect(isStakedSol(key)).toBe(false);
      expect(exitAsset(key)).toBeNull();
      expect(copycatOf(FAKE_MINT, key, null)).toBeNull();
    }
  });

  it("ignores hostile share links instead of crashing", () => {
    for (const code of ["constructor-5", "__proto__-5", "toString-1", "hasOwnProperty-2.valueOf-3"]) {
      expect(() => decodePolicy(code)).not.toThrow();
      expect(decodePolicy(code)).toBeNull();
    }
    expect(decodePolicy("ms-50.constructor-5")?.rules.find((r) => r.id === "max-single")).toMatchObject({ on: true, value: 50 });
  });
});

describe("links to other sites", () => {
  it("are built only from well-formed addresses and ids", () => {
    expect(solscanAccount(WALLET)).toBe(`https://solscan.io/account/${WALLET}`);
    expect(solscanToken(REAL_USDC)).toBe(`https://solscan.io/token/${REAL_USDC}`);
    for (const bad of ["javascript:alert(1)", "../../evil", `${WALLET}/../x`, "x?y=1", ""]) {
      expect(solscanAccount(bad)).toBeNull();
      expect(solscanToken(bad)).toBeNull();
      expect(geckoTerminalPool(bad)).toBeNull();
    }
    expect(coingeckoCoin("usd-coin")).toBe("https://www.coingecko.com/en/coins/usd-coin");
    expect(coingeckoCoin("../api/keys")).toBeNull();
    expect(isCoinGeckoId("Bitcoin Cash")).toBe(false);
  });
});

describe("API request guards", () => {
  const h = (entries: Record<string, string>) => new Headers(entries);

  it("identifies the visitor and rejects junk", () => {
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(h({ "x-real-ip": "2001:db8::1" }))).toBe("2001:db8::1");
    expect(clientIp(h({ "x-forwarded-for": "<script>" }))).toBe("unknown");
    expect(clientIp(h({}))).toBe("unknown");
  });

  it("refuses requests that browsers say came from another website", () => {
    expect(isCrossSite(h({ "sec-fetch-site": "cross-site" }))).toBe(true);
    expect(isCrossSite(h({ "sec-fetch-site": "same-site" }))).toBe(true);
    expect(isCrossSite(h({ "sec-fetch-site": "same-origin" }))).toBe(false);
    expect(isCrossSite(h({ "sec-fetch-site": "none" }))).toBe(false); // typed into the address bar
    expect(isCrossSite(h({}))).toBe(false); // tools like curl: still rate-limited
  });

  it("limits each key per window, then resets", () => {
    const limit = createLimiter({ limit: 2, windowMs: 1000 });
    expect([limit.take("a", 0), limit.take("a", 10), limit.take("a", 20)]).toEqual([true, true, false]);
    expect(limit.take("b", 20)).toBe(true); // other visitors unaffected
    expect(limit.take("a", 1000)).toBe(true); // next window
  });

  it("can't be reset by flooding it with fake visitors", () => {
    const limit = createLimiter({ limit: 1, windowMs: 1000, maxKeys: 3 });
    expect(limit.take("victim", 0)).toBe(true);
    expect(limit.take("victim", 1)).toBe(false);
    for (const k of ["f1", "f2", "f3", "f4"]) limit.take(k, 2);
    expect(limit.take("victim", 3)).toBe(false); // still limited: nothing was forgotten
    expect(limit.take("new-visitor", 3)).toBe(false); // full, so new keys wait (fails closed)
    expect(limit.take("new-visitor", 1002)).toBe(true); // expired windows are dropped later
  });
});
