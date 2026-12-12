import { describe, expect, it } from "vitest";
import { replayValue } from "../analyze";
import type { Holding, WalletReport } from "../types";

const D = 86_400;
const h = (symbol: string, closes: [number, number][] | null): Holding =>
  ({ address: symbol, symbol, name: symbol, kind: "token", balance: 1, priceUsd: 1, valueUsd: 1, change24hPct: null, coingeckoId: null, src: "s",
    history: closes ? { closes, src: `h-${symbol}` } : null }) as unknown as Holding;
const report = { solHistory: null } as unknown as WalletReport;

describe("replayValue", () => {
  it("values today's coins at each day's close and ends on today's total", () => {
    // A doubled over 2 days; $100 of dollar coins stays flat.
    const v = replayValue(
      [
        { h: h("A", [[0, 1], [D, 1.5], [2 * D, 2]]), value: 200, group: "token" },
        { h: h("USDC", null), value: 100, group: "USD" },
      ],
      300,
      report,
    )!;
    expect(v.points.map((p) => p[1])).toEqual([200, 250, 300]);
    expect(v.changePct).toBeCloseTo(50);
    expect(v.coveragePct).toBe(100);
    expect(v.src).toEqual(["h-A"]);
  });

  it("holds coins without history flat and reports the coverage", () => {
    const v = replayValue(
      [
        { h: h("A", [[0, 2], [D, 1]]), value: 70, group: "token" },
        { h: h("B", null), value: 30, group: "token" },
      ],
      100,
      report,
    )!;
    expect(v.points.map((p) => p[1])).toEqual([170, 100]);
    expect(v.coveragePct).toBe(70);
  });

  it("gives up when under 60% of the value can be traced", () => {
    expect(replayValue([
      { h: h("A", [[0, 1], [D, 1]]), value: 50, group: "token" },
      { h: h("B", null), value: 50, group: "token" },
    ], 100, report)).toBeNull();
  });
});
