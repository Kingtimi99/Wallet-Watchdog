import { nameList, type Analysis, type Evidence, type Row } from "./analyze";
import { safeChunk, slideCost } from "./exit";
import { dayLabel, pct, plural, roughUsd, usd } from "./format";

// "Your rules": simple checks a person or a treasury team sets for themselves.
// Each rule passes, fails, or is "unknown" when we don't have enough data to say.

export type RuleId =
  | "max-single" | "min-stable" | "max-hard" | "max-haircut" | "no-freeze"
  | "no-mint" | "no-red-flags" | "max-young" | "max-bad-day" | "min-runway";

export type RuleSetting = { id: RuleId; on: boolean; value: number };
export type Policy = { rules: RuleSetting[]; monthlySpend: number };
export type RuleStatus = "pass" | "fail" | "unknown";

export type RuleResult = {
  id: RuleId;
  title: string;
  status: RuleStatus;
  actual: string;
  detail: string;
  evidence: Evidence[];
  fix: string | null;
};

type RuleSpec = {
  code: string; // short code used in shareable links
  unit: "%" | "months" | "toggle";
  min: number;
  max: number;
  step: number;
  fallback: number;
  title: (v: number) => string;
  help: string;
};

export const RULES: Record<RuleId, RuleSpec> = {
  "max-single": {
    code: "ms", unit: "%", min: 5, max: 100, step: 5, fallback: 40,
    title: (v) => `No single coin is more than ${v}% of the wallet`,
    help: "SOL and staked SOL count as one coin, because they rise and fall together. Dollar coins don't count.",
  },
  "min-stable": {
    code: "st", unit: "%", min: 0, max: 100, step: 5, fallback: 10,
    title: (v) => `At least ${v}% is in dollar coins`,
    help: "Dollar coins (like USDC) are built to stay near $1. They're a cushion when prices swing.",
  },
  "max-hard": {
    code: "hd", unit: "%", min: 0, max: 100, step: 5, fallback: 15,
    title: (v) => `No more than ${v}% is in hard-to-sell coins`,
    help: "Hard to sell means selling the whole amount at once would cost 10% or more in price slide, or nobody is buying.",
  },
  "max-haircut": {
    code: "hc", unit: "%", min: 0, max: 50, step: 1, fallback: 5,
    title: (v) => `Selling everything at once loses less than ${v}%`,
    help: "Compares the screen value with what selling it all right now would likely bring.",
  },
  "no-freeze": {
    code: "fz", unit: "toggle", min: 0, max: 1, step: 1, fallback: 1,
    title: () => "No coins that someone else can freeze",
    help: "On Solana a coin's creator can keep a 'freeze' power over everyone's coins. Dollar coins are left out, because their issuers keep it for legal reasons.",
  },
  "no-mint": {
    code: "mt", unit: "toggle", min: 0, max: 1, step: 1, fallback: 1,
    title: () => "No coins that someone can still create more of",
    help: "If a creator can still mint new coins, they can flood the market. Dollar coins are left out.",
  },
  "no-red-flags": {
    code: "rf", unit: "toggle", min: 0, max: 1, step: 1, fallback: 1,
    title: () => "No copycats, honeypots, scam bait, or coins nobody is buying",
    help: "Copycats borrow a famous coin's ticker. Honeypots can be bought but not sold. Scam bait carries a website in its name.",
  },
  "max-young": {
    code: "yg", unit: "%", min: 0, max: 100, step: 5, fallback: 10,
    title: (v) => `No more than ${v}% is in coins under 30 days old`,
    help: "Age is measured from the coin's oldest trading pool.",
  },
  "max-bad-day": {
    code: "bd", unit: "%", min: 1, max: 80, step: 1, fallback: 15,
    title: (v) => `The worst day of the last 90 costs less than ${v}%`,
    help: "We replay every day of the last 90 on the coins held today and take the worst one.",
  },
  "min-runway": {
    code: "rw", unit: "months", min: 1, max: 60, step: 1, fallback: 12,
    title: (v) => `Dollar coins cover at least ${v} months of spending`,
    help: "Set your monthly spending to check this. Only dollar coins count, because they hold their value.",
  },
};

export const RULE_ORDER: RuleId[] = [
  "no-red-flags", "no-freeze", "max-haircut", "max-hard", "max-single",
  "min-stable", "min-runway", "max-bad-day", "no-mint", "max-young",
];

function makePolicy(on: Partial<Record<RuleId, number>>, monthlySpend = 0): Policy {
  return {
    monthlySpend,
    rules: RULE_ORDER.map((id) => ({ id, on: id in on, value: on[id] ?? RULES[id].fallback })),
  };
}

export type Preset = { id: string; label: string; blurb: string; policy: Policy };

export const PERSONAL_PRESETS: Preset[] = [
  { id: "careful", label: "Play it safe", blurb: "Strict limits for money you can't afford to lose.",
    policy: makePolicy({ "max-single": 30, "min-stable": 20, "max-hard": 5, "no-freeze": 1, "no-red-flags": 1 }) },
  { id: "balanced", label: "Balanced", blurb: "Room for some risk, with a cushion.",
    policy: makePolicy({ "max-single": 40, "min-stable": 10, "max-hard": 15, "no-freeze": 1, "no-red-flags": 1 }) },
  { id: "bold", label: "I take risks", blurb: "Only catches the dangerous stuff.",
    policy: makePolicy({ "max-single": 60, "max-hard": 30, "no-red-flags": 1 }) },
];

export const TREASURY_PRESETS: Preset[] = [
  { id: "conservative", label: "Conservative treasury", blurb: "Runway first: mostly dollar coins, easy to sell.",
    policy: makePolicy({ "max-single": 25, "min-stable": 50, "max-haircut": 2, "max-hard": 5, "no-freeze": 1, "no-mint": 1, "no-red-flags": 1, "max-young": 0, "max-bad-day": 10, "min-runway": 18 }) },
  { id: "growth", label: "Growth treasury", blurb: "More upside allowed, with guard rails.",
    policy: makePolicy({ "max-single": 50, "min-stable": 25, "max-haircut": 10, "max-hard": 20, "no-freeze": 1, "no-red-flags": 1, "max-young": 10, "max-bad-day": 20, "min-runway": 12 }) },
];

// ---------- evaluation ----------

const holdingsSrc = (rows: Row[]) => [...new Set(rows.map((r) => r.h.src))];

function hardestCoins(a: Analysis): Row[] {
  return a.rows.filter((r) => r.sell === "hard" || r.sell === "none").sort((x, y) => (y.value - (y.exit.proceedsUsd ?? 0)) - (x.value - (x.exit.proceedsUsd ?? 0)));
}

function chunkAdvice(r: Row): string {
  if (r.exit.basis === "none") return `${r.h.symbol}: we found nobody buying it with SOL or dollar coins, so it may not be sellable at all.`;
  const buyer = r.exit.buyerUsd ?? 0;
  const lost = r.value - (r.exit.proceedsUsd ?? 0);
  return `${r.h.symbol}: about ${roughUsd(buyer)} is waiting to buy it, so selling all ${usd(r.value)} at once would lose about ${roughUsd(lost)} (${pct(r.exit.slidePct)}). Selling in pieces of ${roughUsd(safeChunk(buyer))} or less keeps each sale's slide under 1%.`;
}

// Any coin carrying one of these flags. (Freeze/mint count even on big coins, where the
// flag is only a "note", because the rule asks for none at all.)
function flaggedRows(a: Analysis, ids: string[]): Row[] {
  return a.rows.filter((r) => r.flags.some((f) => ids.includes(f.id)));
}

/** True when a meaningful share of the value couldn't be safety-checked. */
const safetyGap = (a: Analysis) => a.uncheckedSafetyPct > 5;

export function evaluate(a: Analysis, policy: Policy): RuleResult[] {
  const results: RuleResult[] = [];
  const total = a.screenUsd;
  for (const setting of policy.rules) {
    if (!setting.on) continue;
    const spec = RULES[setting.id];
    const v = setting.value;
    const title = spec.title(v);
    const r = (status: RuleResult["status"], actual: string, detail: string, evidence: Evidence[], fix: string | null = null) =>
      results.push({ id: setting.id, title, status, actual, detail, evidence, fix });

    switch (setting.id) {
      case "max-single": {
        const b = a.biggest;
        const actual = b?.pct ?? 0;
        const evidence: Evidence[] = b
          ? [{ label: `${b.label} (${b.symbols.join(", ")})`, value: `${usd(b.value)} of ${usd(total)} = ${pct(b.pct, 1)}`, src: [a.balancesSrc] }]
          : [{ label: "Largest coin", value: "none besides dollar coins", src: [a.balancesSrc] }];
        if (!b || actual <= v) {
          r("pass", pct(actual), b ? `${b.label} is the biggest at ${pct(actual)}.` : "Only dollar coins here.", evidence);
          break;
        }
        const move = b.value - (v / 100) * total;
        const row = b.key === "SOL" || b.key === "USD" ? null : a.rows.find((x) => x.h.address === b.key);
        let cost = "";
        if (row && row.exit.basis === "pools" && row.exit.buyerUsd) {
          cost = ` Selling that much at once would lose about ${roughUsd(slideCost(move, row.exit.buyerUsd))} to the price slide; in pieces of ${roughUsd(safeChunk(row.exit.buyerUsd))} or less, under 1% each.`;
        }
        r("fail", pct(actual), `${b.label} is ${pct(actual)} of the wallet.`, evidence,
          `To pass "${title}": move about ${roughUsd(move)} out of ${b.label}.${cost}`);
        break;
      }
      case "min-stable": {
        const evidence: Evidence[] = [{ label: "Dollar coins", value: `${usd(a.stableUsd)} of ${usd(total)} = ${pct(a.stablePct, 1)}`, src: [a.balancesSrc] }];
        if (a.stablePct >= v) r("pass", pct(a.stablePct), `${pct(a.stablePct)} is in dollar coins.`, evidence);
        else r("fail", pct(a.stablePct), `Only ${pct(a.stablePct)} is in dollar coins.`, evidence,
          `To pass "${title}": hold about ${roughUsd((v / 100) * total - a.stableUsd)} more in dollar coins like USDC.`);
        break;
      }
      case "max-hard": {
        const hard = hardestCoins(a);
        const evidence: Evidence[] = hard.slice(0, 5).map((x) => ({
          label: x.h.symbol,
          value: x.exit.basis === "none" ? `${usd(x.value)}, no buyers found` : `${usd(x.value)}, ${pct(x.exit.slidePct)} slide if sold at once`,
          src: x.exit.src,
        }));
        if (a.hardPct > v) {
          r("fail", pct(a.hardPct), `${pct(a.hardPct)} is in coins that are hard to sell.`, evidence, `To pass "${title}": ${chunkAdvice(hard[0])}`);
        } else if ((a.unknownExitUsd / total) * 100 > 10) {
          r("unknown", pct(a.hardPct), `${pct((a.unknownExitUsd / total) * 100)} of the value couldn't be checked, so we can't confirm this.`, evidence);
        } else {
          r("pass", pct(a.hardPct), hard.length ? `${pct(a.hardPct)} is hard to sell.` : "Everything checked is easy to sell.", evidence);
        }
        break;
      }
      case "max-haircut": {
        const evidence: Evidence[] = [
          { label: "Value on screen", value: usd(total), src: [a.balancesSrc] },
          { label: "Likely cash if sold at once", value: usd(a.cashOutUsd), src: [...new Set(a.rows.flatMap((x) => x.exit.src))] },
        ];
        const hard = hardestCoins(a);
        if (a.haircutPct >= v) {
          r("fail", pct(a.haircutPct, 1), `Selling everything at once would lose about ${usd(a.haircutUsd)}.`, evidence,
            hard[0] ? `To pass "${title}": ${chunkAdvice(hard[0])}` : null);
        } else if ((a.unknownExitUsd / total) * 100 > 10) {
          r("unknown", pct(a.haircutPct, 1), "Too much of the value couldn't be checked to confirm this.", evidence);
        } else {
          r("pass", pct(a.haircutPct, 1), `Selling everything at once would lose about ${usd(a.haircutUsd)}.`, evidence);
        }
        break;
      }
      case "no-freeze":
      case "no-mint":
      case "no-red-flags": {
        const ids = setting.id === "no-freeze" ? ["freeze"] : setting.id === "no-mint" ? ["mint"] : ["copycat", "honeypot", "bait", "no-buyers", "launchpad"];
        const hits = flaggedRows(a, ids);
        const evidence: Evidence[] = hits.slice(0, 6).flatMap((x) =>
          x.flags.filter((f) => ids.includes(f.id)).map((f) => ({ label: `${x.h.symbol}: ${f.title}`, value: usd(x.value), src: f.evidence.flatMap((e) => e.src ?? []) })));
        if (hits.length) {
          const names = nameList(hits.map((x) => x.h.symbol));
          // Red flags name the actual problem per coin ("WIF ×2: not the real dogwifhat").
          const byTitle = new Map<string, { symbols: string[]; fix?: string }>();
          for (const x of hits) {
            for (const f of x.flags) {
              if (!ids.includes(f.id)) continue;
              const g = byTitle.get(f.title) ?? { symbols: [], fix: f.fix };
              g.symbols.push(x.h.symbol);
              byTitle.set(f.title, g);
            }
          }
          const groups = [...byTitle.entries()];
          const detail =
            setting.id === "no-freeze" ? `${names} can be frozen by someone else.`
            : setting.id === "no-mint" ? `${names} can still have more created.`
            : `${groups.map(([t, g]) => `${nameList(g.symbols)}: ${t.charAt(0).toLowerCase()}${t.slice(1)}`).join("; ")}.`;
          // The fix for the most valuable flagged coin's problem (hits are sorted by value).
          const [, first] = groups[0];
          r("fail", plural(hits.length, "coin"), detail, evidence,
            setting.id === "no-red-flags"
              ? `To pass "${title}": ${nameList(first.symbols)}: ${first.fix ?? "Treat this coin with care."}`
              : `To pass "${title}": ${names} would need to go. People who avoid this risk keep such coins small or don't hold them.`);
        } else if (safetyGap(a) && setting.id !== "no-red-flags") {
          r("unknown", "—", `${pct(a.uncheckedSafetyPct)} of the value is in coins we couldn't safety-check.`, holdingsSrc(a.rows).map((s) => ({ label: "Holdings", value: "partly checked", src: [s] })));
        } else {
          r("pass", "none", "None of the coins we checked.", [{ label: "Coins checked", value: String(a.rows.filter((x) => x.h.safety).length), src: [...new Set(a.rows.flatMap((x) => (x.h.safety ? [x.h.safety.src] : [])))] }]);
        }
        break;
      }
      case "max-young": {
        const young = a.rows.filter((x) => x.ageDays !== null && x.ageDays < 30);
        const evidence: Evidence[] = young.map((x) => ({ label: x.h.symbol, value: `${x.ageDays} days old, ${usd(x.value)}`, src: x.h.exit?.src }));
        if (a.youngPct > v) r("fail", pct(a.youngPct), `${pct(a.youngPct)} is in coins under 30 days old.`, evidence,
          `To pass "${title}": about ${roughUsd(a.youngUsd - (v / 100) * total)} would need to move out of ${nameList(young.map((x) => x.h.symbol))}.`);
        else r("pass", pct(a.youngPct), young.length ? `${pct(a.youngPct)} is in young coins.` : "No coins under 30 days old.", evidence);
        break;
      }
      case "max-bad-day": {
        const d = a.badDay;
        if (!d) {
          if (a.screenUsd - a.stableUsd < 1) r("pass", "0%", "Only dollar coins: price swings don't apply.", []);
          else r("unknown", "—", "Not enough price history to replay past days.", []);
          break;
        }
        const evidence: Evidence[] = [
          { label: `Worst day: ${dayLabel(d.date)}`, value: `-${pct(d.lossPct, 1)} (${usd(d.lossUsd)})`, src: d.src },
          ...d.movers.map((m) => ({ label: m.symbol, value: `${m.pct.toFixed(1)}% that day`, src: d.src })),
          { label: "Value with price history", value: pct(d.coveragePct), src: d.src },
        ];
        if (d.lossPct < v) r("pass", `-${pct(d.lossPct, 1)}`, `The worst day (${dayLabel(d.date)}) would cost ${usd(d.lossUsd)}.`, evidence);
        else r("fail", `-${pct(d.lossPct, 1)}`, `On ${dayLabel(d.date)} this mix would have lost ${usd(d.lossUsd)}.`, evidence,
          `To pass "${title}": more in dollar coins would soften days like ${dayLabel(d.date)}. Each 10% moved into dollar coins cuts that day's loss by about a tenth.`);
        break;
      }
      case "min-runway": {
        const spend = policy.monthlySpend;
        if (!(spend > 0)) {
          r("unknown", "—", "Add your monthly spending to check runway.", []);
          break;
        }
        const months = a.stableUsd / spend;
        const evidence: Evidence[] = [
          { label: "Dollar coins", value: usd(a.stableUsd), src: [a.balancesSrc] },
          { label: "Monthly spending (you entered)", value: usd(spend) },
        ];
        if (months >= v) r("pass", `${months.toFixed(1)} months`, `Dollar coins cover ${months.toFixed(1)} months.`, evidence);
        else r("fail", `${months.toFixed(1)} months`, `Dollar coins cover only ${months.toFixed(1)} months.`, evidence,
          `To pass "${title}": hold about ${roughUsd(v * spend - a.stableUsd)} more in dollar coins.`);
        break;
      }
    }
  }
  return results;
}

export type Runway = { stableMonths: number; allMonths: number } | null;
export function runway(a: Analysis, monthlySpend: number): Runway {
  if (!(monthlySpend > 0)) return null;
  return { stableMonths: a.stableUsd / monthlySpend, allMonths: a.cashOutUsd / monthlySpend };
}

/** The most useful things to do, most urgent first. */
export function topFixes(a: Analysis, results: RuleResult[], max = 4): string[] {
  const fixes = RULE_ORDER.flatMap((id) => results.filter((x) => x.id === id && x.status === "fail" && x.fix).map((x) => x.fix as string));
  // Scam bait goes first: it's the one thing here that can cost everything in one click.
  if (a.bait.length > 0) {
    const where = a.bait[0].kind === "link" ? ` like ${a.bait[0].match}` : "";
    fixes.unshift(`${plural(a.bait.length, "token")} in this wallet ${a.bait.length === 1 ? "is" : "are"} scam bait. Never visit the websites in their names${where}, and never connect your wallet or sign anything there: those sites are built to empty wallets.`);
  }
  const junk = a.tiny.count + a.unpriced;
  if (junk > 0) {
    fixes.push(`Ignore the ${plural(junk, "tiny or unknown token")}. They usually arrive uninvited; never open links or websites that come with them.`);
  }
  return fixes.slice(0, max);
}

// ---------- shareable links ----------

// A Map, not a plain object: share links are untrusted, and a code like "constructor" or
// "__proto__" must not find JavaScript's built-in object keys.
const BY_CODE = new Map(Object.entries(RULES).map(([id, s]) => [s.code, id as RuleId]));

/** "ms-30.st-20.fz-1.sp-15000": short enough to share, readable enough to trust. */
export function encodePolicy(p: Policy): string {
  const parts = p.rules.filter((r) => r.on).map((r) => `${RULES[r.id].code}-${r.value}`);
  if (p.monthlySpend > 0) parts.push(`sp-${Math.round(p.monthlySpend)}`);
  return parts.join(".");
}

export function decodePolicy(s: string | null | undefined): Policy | null {
  if (!s || s.length > 300) return null;
  const on: Partial<Record<RuleId, number>> = {};
  let spend = 0;
  for (const part of s.split(".")) {
    const [code, raw] = part.split("-");
    const n = Number(raw);
    if (!Number.isFinite(n)) continue;
    if (code === "sp") spend = Math.max(0, Math.min(1e12, n));
    const id = BY_CODE.get(code);
    if (id) on[id] = Math.min(RULES[id].max, Math.max(RULES[id].min, n));
  }
  if (Object.keys(on).length === 0 && spend === 0) return null;
  return makePolicy(on, spend);
}

export function samePolicy(a: Policy, b: Policy): boolean {
  return encodePolicy(a) === encodePolicy(b);
}
