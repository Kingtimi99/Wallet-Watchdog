import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { baitIn } from "@/lib/bait";
import { topFixes } from "@/lib/policy";
import { holding, report, stable, token } from "./fixtures";

describe("scam-bait token names", () => {
  it("spots web addresses, however they're written", () => {
    expect(baitIn("Visit sol-rewards.app to claim", "SOLR")).toEqual({ kind: "link", match: "sol-rewards.app" });
    expect(baitIn("https://jup-drop.xyz", "JUP")?.kind).toBe("link");
    expect(baitIn("www.free-sol.io", "FREE")?.kind).toBe("link");
    expect(baitIn("Airdrop at claim [.] site", "DROP")).toEqual({ kind: "link", match: "claim[.]site" });
    expect(baitIn("solgift (.) com", "GIFT")?.match).toBe("solgift(.)com");
    expect(baitIn("USDC", "t.me/solclaim")?.kind).toBe("link");
  });

  it("sees through disguised dots and hidden characters", () => {
    const zwsp = String.fromCodePoint(0x200b);
    expect(baitIn(`jup${zwsp}drop.xyz`, "J")?.match).toBe("jupdrop.xyz");
    expect(baitIn(`jupdrop${String.fromCodePoint(0xff0e)}xyz`, "J")?.match).toBe("jupdrop.xyz"); // full-width dot
    expect(baitIn(`jupdrop${String.fromCodePoint(0x3002)}xyz`, "J")?.match).toBe("jupdrop.xyz"); // ideographic dot
  });

  it("spots prize and claim messages", () => {
    expect(baitIn("$5000 USDC Airdrop", "USDC")?.kind).toBe("lure");
    expect(baitIn("Claim your reward", "RWD")?.match).toBe("Claim");
    expect(baitIn("You have won 1000 SOL", "WIN")?.kind).toBe("lure");
    expect(baitIn("Free SOL", "FS")?.kind).toBe("lure");
  });

  it("leaves real coin names alone", () => {
    for (const [n, s] of [
      ["Bonk 2.0", "BONK2.0"], ["Reward Protocol", "REWD"], ["BartSimpsonGordonFreeman69Inu", "$OLANA"],
      ["dogwifhat", "$WIF"], ["Jupiter", "JUP"], ["Jito Staked SOL", "JitoSOL"], ["Wrapped SOL", "SOL"],
      ["Freedom", "FREE"], ["J. Money", "JM"], ["Mr. Cool", "COOL"], ["Pudgy Penguins", "PENGU"], ["Popcat (SOL)", "POPCAT"], ["Dr. Pepe", "DRP"],
    ]) {
      expect(baitIn(n, s), n).toBeNull();
    }
  });

  it("flags bait coins with a red flag that names what it found", () => {
    const a = analyze(report([stable(500), token("SOLR", 100, 1_000_000, { name: "sol-rewards.app" })]));
    const f = a.rows.find((r) => r.h.symbol === "SOLR")?.flags.find((x) => x.id === "bait");
    expect(f?.level).toBe("bad");
    expect(f?.evidence[0]).toMatchObject({ label: "Found in its name", value: "sol-rewards.app", src: ["wallet-balances-1"] });
  });

  it("lists bait among tiny and unpriced tokens too, and puts it first in the fixes", () => {
    const a = analyze(report([
      stable(500),
      holding("DROP", 0.01, { name: "Claim at jupdrop.xyz" }),
      holding("WIN", null, { name: "You won 5000 USDC" }),
      holding("JUNK", 0.02),
    ]));
    expect(a.rows.map((r) => r.h.symbol)).toEqual(["USDC"]); // tiny ones still hidden from the table
    expect(a.bait.map((b) => [b.symbol, b.kind])).toEqual([["DROP", "link"], ["WIN", "lure"]]);
    expect(topFixes(a, [])[0]).toMatch(/2 tokens/);
    expect(topFixes(a, [])[0]).toMatch(/never connect your wallet/i);
  });

  it("finds bait even in a wallet with nothing of value", () => {
    const a = analyze(report([holding("WIN", null, { name: "visit solclaim.fun" })]));
    expect(a.hasValue).toBe(false);
    expect(a.bait).toHaveLength(1);
  });
});
