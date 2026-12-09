import { describe, expect, it } from "vitest";
import { proceeds, safeChunk, slideCost, slidePct } from "@/lib/exit";
import { copycatOf, exitAsset } from "@/lib/tokens";
import { USDC, NATIVE_SOL, JITOSOL } from "./fixtures";

describe("exit estimate (constant product)", () => {
  it("selling as much as the buyers hold loses half", () => {
    expect(proceeds(1000, 1000)).toBe(500);
    expect(slidePct(1000, 1000)).toBe(50);
  });

  it("a sale 1/99 of the buy side slides exactly 1%", () => {
    expect(proceeds(100, 9900)).toBeCloseTo(99, 10);
    expect(slidePct(100, 9900)).toBeCloseTo(1, 10);
    expect(safeChunk(9900, 1)).toBeCloseTo(100, 10);
  });

  it("no buyers means nothing back", () => {
    expect(proceeds(500, 0)).toBe(0);
    expect(slidePct(500, 0)).toBe(100);
    expect(safeChunk(0)).toBe(0);
  });

  it("slide cost is value minus proceeds", () => {
    expect(slideCost(1000, 3000)).toBeCloseTo(1000 - 750, 10);
    expect(slideCost(0, 3000)).toBe(0);
  });
});

describe("token registry", () => {
  it("treats SOL, staked SOL and dollar coins as ways out", () => {
    expect(exitAsset("So11111111111111111111111111111111111111112")).toBe("SOL");
    expect(exitAsset(USDC)).toBe("USDC");
    expect(exitAsset(JITOSOL)).toBe("JitoSOL");
    expect(exitAsset("RandomMint1111111111111111111111111")).toBeNull();
  });

  it("spots copycats of Solana coins by address", () => {
    expect(copycatOf("FakeUsdc111111111111111111111111111", "USDC", null)).toBe("USD Coin");
    expect(copycatOf(USDC, "USDC", "usd-coin")).toBeNull();
    expect(copycatOf(NATIVE_SOL, "SOL", "solana")).toBeNull();
    expect(copycatOf("EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", "$WIF", "dogwifcoin")).toBeNull();
    expect(copycatOf("NotWif11111111111111111111111111111", "$wif", null)).toBe("dogwifhat");
  });

  it("spots copycats of other chains' coins only when CoinGecko doesn't list them", () => {
    expect(copycatOf("C5xph2yL6gMdxmuLGxJBkGpmuDFfyi5fqkBNhvL6pump", "BTC", null)).toBe("Bitcoin");
    expect(copycatOf("3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh", "WBTC", "wrapped-btc-wormhole")).toBeNull();
    expect(copycatOf("SomeBridgedBtc1111111111111111111111", "BTC", "some-bridged-btc")).toBeNull();
    expect(copycatOf("Meme111111111111111111111111111111111", "WEN", null)).toBeNull();
  });
});
