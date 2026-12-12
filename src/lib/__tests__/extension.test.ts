import { describe, expect, it } from "vitest";
import { cleanSite, detect, firstAddress, looksSecret, reportUrl } from "../../../extension/detect.js";

const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const POOL = "EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx";
const WALLET = "9K2hYKANAxrFUWcGvqjd1vwdreVAJC7rCB2whzBsmKoX";
const WSOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

describe("extension: finding the coin or wallet in a page address", () => {
  it.each([
    [`https://pump.fun/coin/${WIF}`, "coin", WIF],
    [`https://pump.fun/${WIF}`, "coin", WIF],
    [`https://pump.fun/profile/${WALLET}`, "wallet", WALLET],
    [`https://solscan.io/token/${WIF}`, "coin", WIF],
    [`https://solscan.io/account/${WALLET}#portfolio`, "wallet", WALLET],
    [`https://birdeye.so/token/${WIF}?chain=solana`, "coin", WIF],
    [`https://birdeye.so/solana/token/${WIF}`, "coin", WIF],
    [`https://birdeye.so/profile/${WALLET}?chain=solana`, "wallet", WALLET],
    [`https://jup.ag/tokens/${WIF}`, "coin", WIF],
    [`https://jup.ag/swap/SOL-${WIF}`, "coin", WIF],
    [`https://jup.ag/swap?sell=${WSOL}&buy=${WIF}`, "coin", WIF],
    [`https://jup.ag/swap?sell=${WIF}&buy=${USDC}`, "coin", WIF],
    [`https://dexscreener.com/solana/${POOL}`, "coin", POOL],
    [`https://www.geckoterminal.com/solana/pools/${POOL}`, "coin", POOL],
    [`https://www.geckoterminal.com/solana/tokens/${WIF}`, "coin", WIF],
  ])("%s", (url, kind, address) => {
    expect(detect(url)).toMatchObject({ kind, address });
  });

  it("ignores other chains, other sites, non-https and pages without an address", () => {
    for (const url of [
      `https://dexscreener.com/ethereum/0x${"a".repeat(40)}`,
      `https://birdeye.so/token/${WIF}?chain=base`,
      `https://solscan.io/token/${WIF}?cluster=devnet`,
      `https://www.geckoterminal.com/eth/pools/${POOL}`,
      `https://example.com/coin/${WIF}`,
      `http://pump.fun/coin/${WIF}`,
      "https://pump.fun/board",
      `https://jup.ag/swap/SOL-USDC`,
      "not a url",
    ]) {
      expect(detect(url), url).toBeNull();
    }
  });

  it("finds an address in highlighted text, but not inside a longer string", () => {
    expect(firstAddress(`CA: ${WIF} 🚀`)).toBe(WIF);
    expect(firstAddress(`x${WIF}`)).toBeNull();
    expect(firstAddress(undefined)).toBeNull();
  });

  it("builds report links and only accepts safe site addresses", () => {
    expect(reportUrl("https://w.example/", { address: WIF, kind: "coin" })).toBe(`https://w.example/?mode=coin&address=${WIF}`);
    expect(reportUrl("https://w.example", { address: WALLET, kind: "wallet" })).toBe(`https://w.example/?address=${WALLET}`);
    expect(cleanSite("https://w.example/path?q=1")).toBe("https://w.example");
    expect(cleanSite("http://localhost:3000")).toBe("http://localhost:3000");
    expect(cleanSite("http://evil.example")).toBeNull();
    expect(cleanSite("javascript:alert(1)")).toBeNull();
  });

  it("spots a pasted recovery phrase", () => {
    expect(looksSecret("abandon ability able about above absent absorb abstract absurd abuse access accident")).toBe(true);
    expect(looksSecret(WIF)).toBe(false);
  });
});
