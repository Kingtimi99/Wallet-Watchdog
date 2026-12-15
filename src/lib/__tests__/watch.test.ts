import { describe, expect, it } from "vitest";
import { addEntry, changeText, judge, MAX_WATCH, newEntry } from "../../../extension/watch.js";

const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const coin = (priceUsd: number | null, tone = "ok", title = "No red flags") =>
  ({ ok: true, kind: "coin", address: WIF, symbol: "$WIF", priceUsd, tone, title });
const wallet = (screenUsd: number) => ({ ok: true, kind: "wallet", address: WIF, screenUsd, tone: "warn", title: "Needs attention" });

describe("extension: price alerts", () => {
  it("starts watching from today's price", () => {
    const e = newEntry(coin(2), 20)!;
    expect(e).toMatchObject({ address: WIF, kind: "coin", label: "$WIF", dropPct: 20, base: 2, tone: "ok" });
    expect(newEntry({ ok: false }, 20)).toBeNull();
    expect(newEntry(coin(2), 99)!.dropPct).toBe(20); // only the offered limits
  });

  it("stays quiet until the drop reaches your limit", () => {
    const e = newEntry(coin(2), 20)!;
    expect(judge(e, coin(1.7)).alert).toBeNull(); // -15%
    const r = judge(e, coin(1.5)); // -25%
    expect(r.alert?.title).toBe("$WIF is down 25%");
    expect(r.alert?.message).toContain("since you started watching");
    expect(r.entry.base).toBe(1.5); // the next alert counts from here
    expect(judge(r.entry, coin(1.4)).alert).toBeNull();
    expect(judge(r.entry, coin(1.1)).alert?.message).toContain("since the last alert");
  });

  it("warns at once when a coin gets a red flag, whatever the price", () => {
    const e = newEntry(coin(2), 30)!;
    const r = judge(e, coin(2.1, "bad", "Likely a scam"));
    expect(r.alert?.title).toBe("$WIF: Likely a scam");
    expect(judge(r.entry, coin(2.1, "bad", "Likely a scam")).alert).toBeNull(); // only once
  });

  it("follows a wallet's value and ignores failed checks", () => {
    const e = newEntry(wallet(1000), 10)!;
    expect(judge(e, wallet(880)).alert?.message).toMatch(/^Wallet value: \$1,000 → \$880/);
    expect(judge(e, null).entry).toBe(e);
  });

  it("keeps at most five, newest first, without repeats", () => {
    let list: ReturnType<typeof newEntry>[] = [];
    for (let i = 0; i < 7; i++) list = addEntry(list, { ...newEntry(coin(1), 10)!, address: `A${i}` });
    list = addEntry(list, { ...newEntry(coin(1), 10)!, address: "A6" });
    expect(list).toHaveLength(MAX_WATCH);
    expect(list.map((e) => e!.address)).toEqual(["A6", "A5", "A4", "A3", "A2"]);
  });

  it("describes the change since watching", () => {
    const e = newEntry(coin(2), 20)!;
    expect(changeText({ ...e, last: 1.8 })).toBe("−10% since watching");
    expect(changeText({ ...e, last: 2 })).toBe("no change yet");
  });
});
