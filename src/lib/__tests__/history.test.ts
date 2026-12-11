import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetChecks, recentChecks, remember, type Snapshot } from "@/lib/history";

class MemoryStorage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

const snap = (at: string, score: number): Snapshot => ({ at, score, status: "attention", screenUsd: 100, cashOutUsd: 90 });
// Two well-formed Solana addresses (the example wallets).
const A = "9K2hYKANAxrFUWcGvqjd1vwdreVAJC7rCB2whzBsmKoX";
const B = "GqKDpKqT14y7VJpzzBHdtZFxjJtpckvv89KbUbvG58x7";

beforeEach(() => {
  vi.stubGlobal("localStorage", new MemoryStorage());
});

describe("since your last check", () => {
  it("returns the previous check, and doesn't compare a check with itself", () => {
    expect(remember(A, snap("2026-12-01T00:00:00Z", 50))).toBeNull();
    expect(remember(A, snap("2026-12-05T00:00:00Z", 60))?.score).toBe(50);
    // The same report again (served from the short cache) still compares with the one before.
    expect(remember(A, snap("2026-12-05T00:00:00Z", 60))?.score).toBe(50);
  });

  it("lists recent wallets newest first, ignores junk, and forgets on request", () => {
    localStorage.setItem("wc-checks-v1", "{not json");
    expect(recentChecks()).toEqual([]);
    remember(A, snap("2026-12-01T00:00:00Z", 50));
    remember(B, snap("2026-12-03T00:00:00Z", 70));
    expect(recentChecks().map((r) => r.address)).toEqual([B, A]);
    forgetChecks();
    expect(recentChecks()).toEqual([]);
  });

  it("ignores tampered storage: keys that aren't addresses, and bad entries", () => {
    const good = snap("2026-12-01T00:00:00Z", 50);
    localStorage.setItem("wc-checks-v1", JSON.stringify({
      ["__proto__"]: [good],
      "<img src=x onerror=alert(1)>": [good],
      [A]: [good, { at: "2026-12-02T00:00:00Z", score: "lots", status: "healthy" }],
    }));
    expect(recentChecks()).toEqual([{ address: A, ...good }]);
    expect(remember("not-an-address", good)).toBeNull();
  });
});
