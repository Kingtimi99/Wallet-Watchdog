import { nameList, type Analysis, type Row } from "./analyze";
import { amount, dayLabel, pct, price, usd, utcStamp } from "./format";
import { RULES, encodePolicy, runway, type Policy, type RuleResult } from "./policy";
import { alsoOnExchanges } from "./present";
import type { SourceId, WalletReport } from "./types";

// The dated audit report: an evidence file (JSON, with the raw CoinGecko data inside) and a
// readable Markdown report that quotes the evidence file's SHA-256 fingerprint. Anyone can
// hash the JSON file to check it hasn't been edited since it was exported.

export const DISCLAIMER = "Not financial advice. This is a read-only check: no wallet was connected and nothing was signed or moved.";
export const ATTRIBUTION = "Data from the CoinGecko API, including on-chain data from GeckoTerminal.";

/** How the numbers are worked out, in plain English. Shown on screen and in the report. */
export const METHOD: { title: string; text: string }[] = [
  {
    title: "What the wallet holds",
    text: "Balances and prices come from CoinGecko's on-chain wallet balances for Solana, which list the 100 most valuable token accounts.",
  },
  {
    title: "How easy each coin is to sell",
    text: "For the 12 largest coins we read their biggest trading pools and count only the SOL, staked SOL and dollar coins waiting on the other side. We ignore the rest of each pool, because pool totals can be padded with worthless tokens. Selling an amount V into B dollars of waiting buyers brings back about B×V÷(B+V): the more you sell at once, the further the price slides.",
  },
  {
    title: "Dollar coins, SOL and staked SOL",
    text: "Dollar coins count as cash. SOL and staked SOL count at full value: SOL trades heavily every day, and staked SOL can be swapped back to SOL through its staking pool.",
  },
  {
    title: "Safety checks",
    text: "From GeckoTerminal's token info: its trust score, whether someone can still freeze the coin or create more of it, honeypot warnings, how much the biggest wallets and the creator hold, and launchpad status. A copycat is a coin that uses a famous ticker but isn't the real coin.",
  },
  {
    title: "Worst day replay",
    text: "We take daily prices for the last 90 days for SOL and the 6 largest coins, replay each day on the coins held today, and report the worst one. Days where less than 60% of the value has price history are skipped.",
  },
  {
    title: "The score",
    text: "Five parts add up to 100: easy to cash out (30), not all in one coin (20), a steady cushion of dollar coins (15), no red-flag coins (30) and no junk tokens (5). Small coins outside CoinGecko's top 500 count as one group, because they tend to fall together. Coins with warnings (a few big holders, a big creator stake, a low trust score) cost half as much as red flags.",
  },
  {
    title: "Limits",
    text: "Solana only. Coins beyond the 12 largest are not checked in detail and count at their screen value. Selling on big exchanges is not included in the selling estimate, so it can be cautious for large, well-known coins.",
  },
];

const r2 = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? null : Math.round(n * 100) / 100);

export type AuditInput = {
  mode: "personal" | "treasury";
  report: WalletReport;
  analysis: Analysis;
  policy: Policy;
  policyName: string;
  results: RuleResult[];
  fixes: string[];
  generatedAt: string; // ISO time the report was made
};

const sellLabel: Record<Row["sell"], string> = {
  easy: "Easy", some: "Some slide", hard: "Hard", none: "No buyers found", unknown: "Not checked",
};

export function buildEvidence(i: AuditInput) {
  const { report, analysis: a, policy, results } = i;
  const count = (s: RuleResult["status"]) => results.filter((r) => r.status === s).length;
  const rw = runway(a, policy.monthlySpend);
  return {
    kind: "wallet-watchdog-audit",
    formatVersion: 1,
    checkType: i.mode,
    generatedAt: i.generatedAt,
    wallet: { address: report.address, network: "solana" },
    dataFetchedAt: report.fetchedAt,
    exampleSnapshot: report.sample?.label ?? null,
    policy: {
      name: i.policyName,
      code: encodePolicy(policy),
      monthlySpendUsd: policy.monthlySpend > 0 ? policy.monthlySpend : null,
      rules: policy.rules.filter((r) => r.on).map((r) => ({ id: r.id, value: r.value, rule: RULES[r.id].title(r.value) })),
    },
    outcome: { passed: count("pass"), failed: count("fail"), cannotTell: count("unknown"), total: results.length },
    checks: results.map((r) => ({
      id: r.id, rule: r.title, result: r.status, actual: r.actual, finding: r.detail, fix: r.fix,
      evidence: r.evidence.map((e) => ({ label: e.label, value: e.value, sources: e.src ?? [] })),
    })),
    health: {
      score: a.score, status: a.status, headline: a.headline, summary: a.summary,
      parts: a.parts.map((p) => ({ part: p.label, points: r2(p.points), max: p.max, why: p.why, sources: p.src })),
    },
    money: {
      screenUsd: r2(a.screenUsd), likelyCashOutUsd: r2(a.cashOutUsd), lostToSlideUsd: r2(a.haircutUsd),
      lostToSlidePct: r2(a.haircutPct), notEstimatedUsd: r2(a.unknownExitUsd),
      dollarCoinsUsd: r2(a.stableUsd), dollarCoinsPct: r2(a.stablePct),
      runwayMonths: rw ? { dollarCoins: r2(rw.stableMonths), everythingAtCashOut: r2(rw.allMonths) } : null,
      // Rated slow or hard to sell here, but also traded on big exchanges that the estimate leaves out.
      alsoOnBigExchanges: alsoOnExchanges(a).rows.map((r) => ({ symbol: r.h.symbol, volume24hUsd: r2(r.h.market?.volume24hUsd) })),
    },
    worstDay: a.badDay
      ? { ...a.badDay, lossPct: r2(a.badDay.lossPct), lossUsd: r2(a.badDay.lossUsd), coveragePct: r2(a.badDay.coveragePct), typicalPct: r2(a.badDay.typicalPct), movers: a.badDay.movers.map((m) => ({ symbol: m.symbol, pct: r2(m.pct) })) }
      : null,
    holdings: a.rows.map((r) => ({
      symbol: r.h.symbol, name: r.h.name, tokenAddress: r.h.address, kind: r.h.kind,
      balance: r.h.balance, priceUsd: r.h.priceUsd, valueUsd: r2(r.value), shareOfWalletPct: r2(r.pct),
      easyToSell: sellLabel[r.sell], likelyCashOutUsd: r2(r.exit.proceedsUsd), slidePct: r2(r.exit.slidePct),
      buyersWaitingUsd: r2(r.exit.buyerUsd), safeChunkUsd: r2(r.exit.safeChunkUsd),
      flags: r.flags.map((f) => ({ id: f.id, level: f.level, title: f.title })),
      sources: [...new Set([r.h.src, ...r.exit.src])],
    })),
    scamBait: a.bait.map((b) => ({ symbol: b.symbol, name: b.name, tokenAddress: b.address, foundInName: b.match, valueUsd: r2(b.valueUsd), source: b.src })),
    dust: { count: a.tiny.count, usd: r2(a.tiny.usd) },
    unpricedTokens: a.unpriced,
    fixes: i.fixes,
    notes: report.notes,
    method: METHOD,
    sources: report.sources,
    rawCoinGeckoData: report,
    disclaimer: DISCLAIMER,
    attribution: ATTRIBUTION,
  };
}

export type AuditEvidence = ReturnType<typeof buildEvidence>;

/** The exact text of the evidence file. The fingerprint is the SHA-256 of these bytes. */
export function evidenceText(ev: AuditEvidence): string {
  return `${JSON.stringify(ev, null, 2)}\n`;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- Markdown ----------

/** Escapes text that came from token metadata, so it can't add links or formatting. */
export function md(s: string): string {
  return s
    .replace(/[\r\n]+/g, " ")
    .replace(/([\\`*_[\]<>|#~])/g, "\\$1")
    .replace(/:\/\//g, "\\://")
    .replace(/www\./gi, (m) => `${m.slice(0, 3)}\\.`);
}

/** Inline code (addresses, endpoints): backticks can't end the code span early. */
const code = (s: string) => `\`${s.replace(/`/g, "'").replace(/[\r\n|]+/g, " ")}\``;

const RESULT_WORD: Record<RuleResult["status"], string> = { pass: "✓ Pass", fail: "✗ Fail", unknown: "? Can't tell" };

export function toMarkdown(ev: AuditEvidence, fingerprint: string, fileName: string): string {
  const refOf = new Map<SourceId, string>(ev.sources.map((s, n) => [s.id, `S${n + 1}`]));
  const refs = (ids: SourceId[] | undefined) => {
    const list = [...new Set((ids ?? []).map((id) => refOf.get(id)).filter(Boolean))];
    return list.length ? ` (${list.join(", ")})` : "";
  };
  const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
  const out: string[] = [];
  const title = ev.checkType === "treasury" ? "Treasury audit report" : "Wallet audit report";

  out.push(`# ${title}`, "");
  out.push(row(["", ""]), row(["---", "---"]));
  out.push(row(["Wallet", `${code(ev.wallet.address)} (Solana)`]));
  out.push(row(["Report made", utcStamp(ev.generatedAt)]));
  out.push(row(["Data fetched from CoinGecko", utcStamp(ev.dataFetchedAt)]));
  if (ev.exampleSnapshot) out.push(row(["Example wallet", md(ev.exampleSnapshot)]));
  out.push(row(["Policy", `${md(ev.policy.name)} (${code(ev.policy.code || "no rules")})`]));
  out.push(row(["Evidence file", `${md(fileName)}, SHA-256 ${code(fingerprint)}`]));
  out.push("", `> ${DISCLAIMER} ${ATTRIBUTION}`, "");

  const o = ev.outcome;
  const m = ev.money;
  out.push("## Summary", "");
  out.push(`- Policy: **${o.passed} of ${o.total} rules pass**, ${o.failed} fail${o.cannotTell ? `, ${o.cannotTell} can't be checked` : ""}.`);
  out.push(`- Health score: **${ev.health.score}/100**. ${md(ev.health.headline)}. ${md(ev.health.summary)}`);
  out.push(`- Value on screen: ${usd(m.screenUsd)}. Likely cash if everything were sold at once: ${usd(m.likelyCashOutUsd)} (${pct(m.lostToSlidePct, 1)} lower).`);
  if (m.alsoOnBigExchanges.length) {
    const vol = m.alsoOnBigExchanges.reduce((s, x) => s + (x.volume24hUsd ?? 0), 0);
    out.push(`- ${md(nameList(m.alsoOnBigExchanges.map((x) => x.symbol), 5))} also trade on big exchanges (about ${usd(vol, { compact: true })} a day in total, according to CoinGecko). The cash-out estimate only counts Solana trading pools, so it may be cautious for these coins.`);
  }
  out.push(`- Dollar coins: ${usd(m.dollarCoinsUsd)} (${pct(m.dollarCoinsPct, 1)} of the wallet).`);
  if (m.runwayMonths && ev.policy.monthlySpendUsd) {
    out.push(`- Runway at ${usd(ev.policy.monthlySpendUsd)} a month: ${m.runwayMonths.dollarCoins?.toFixed(1)} months from dollar coins, ${m.runwayMonths.everythingAtCashOut?.toFixed(1)} months if everything were sold.`);
  }
  if (ev.worstDay) {
    out.push(`- Worst day of the last 90, replayed on today's coins: ${dayLabel(ev.worstDay.date)} ${ev.worstDay.date.slice(0, 4)}, -${pct(ev.worstDay.lossPct, 1)} (${usd(ev.worstDay.lossUsd)}).`);
  }
  out.push("");

  out.push("## Policy checks", "");
  if (ev.checks.length === 0) out.push("No rules were switched on.", "");
  else {
    out.push(row(["Result", "Rule", "Actual", "Finding"]), row(["---", "---", "---", "---"]));
    for (const c of ev.checks) out.push(row([RESULT_WORD[c.result], md(c.rule), md(c.actual), md(c.finding)]));
    out.push("");
  }

  const open = ev.checks.filter((c) => c.result !== "pass");
  if (open.length) {
    out.push("## Findings and fixes", "");
    open.forEach((c, n) => {
      out.push(`### ${n + 1}. ${RESULT_WORD[c.result]}: ${md(c.rule)}`, "");
      out.push(`**Finding:** ${md(c.finding)}`, "");
      if (c.evidence.length) {
        out.push("**Evidence:**", "");
        for (const e of c.evidence) out.push(`- ${md(e.label)}: ${md(e.value)}${refs(e.sources)}`);
        out.push("");
      }
      if (c.fix) out.push(`**Fix:** ${md(c.fix)}`, "");
    });
  }

  out.push(`## Health score: ${ev.health.score}/100`, "");
  out.push(row(["Part", "Points", "Why"]), row(["---", "---:", "---"]));
  for (const p of ev.health.parts) out.push(row([md(p.part), `${Math.round(p.points ?? 0)} / ${p.max}`, `${md(p.why)}${refs(p.sources)}`]));
  out.push("");

  if (ev.worstDay) {
    const d = ev.worstDay;
    out.push("## Worst day of the last 90", "");
    out.push(`On ${dayLabel(d.date)} ${d.date.slice(0, 4)}, the coins held today would have lost ${pct(d.lossPct, 1)} (${usd(d.lossUsd)}). A typical day moved about ${pct(d.typicalPct, 1)}. ${pct(d.coveragePct)} of the value had price history that day${refs(d.src)}.`, "");
    if (d.movers.length) {
      out.push(`Biggest movers that day: ${d.movers.map((x) => `${md(x.symbol)} ${x.pct?.toFixed(1)}%`).join(", ")}.`, "");
    }
  }

  out.push("## Holdings", "");
  out.push(row(["Coin", "Token address", "Amount", "Price", "Value", "Share", "If sold at once", "Slide", "Easy to sell?", "Flags"]));
  out.push(row(["---", "---", "---:", "---:", "---:", "---:", "---:", "---:", "---", "---"]));
  for (const h of ev.holdings) {
    out.push(row([
      `${md(h.symbol)}${refs(h.sources)}`, code(h.tokenAddress), amount(h.balance), price(h.priceUsd), usd(h.valueUsd),
      pct(h.shareOfWalletPct, 1), usd(h.likelyCashOutUsd), h.slidePct === null ? "—" : pct(h.slidePct, 1), h.easyToSell,
      h.flags.length ? md(h.flags.map((f) => f.title).join("; ")) : "",
    ]));
  }
  if (ev.scamBait.length) {
    out.push("", "**Scam bait.** These tokens carry a website or a prize message in their name. Never visit those sites or connect a wallet to them.", "");
    out.push(row(["Coin", "Token address", "Found in its name", "Value"]), row(["---", "---", "---", "---:"]));
    for (const b of ev.scamBait) out.push(row([`${md(b.symbol)}${refs([b.source])}`, code(b.tokenAddress), code(b.foundInName), usd(b.valueUsd)]));
  }
  if (ev.dust.count || ev.unpricedTokens) {
    out.push("", `Not listed: ${ev.dust.count} tiny holdings worth ${usd(ev.dust.usd)} in total, and ${ev.unpricedTokens} tokens with no market price.`);
  }
  out.push("");

  if (ev.notes.length) {
    out.push("## Notes", "");
    for (const n of ev.notes) out.push(`- ${md(n)}`);
    out.push("");
  }

  out.push("## Sources", "");
  out.push(row(["Ref", "Data", "Endpoint (CoinGecko API)", "Fetched"]), row(["---", "---", "---", "---"]));
  ev.sources.forEach((s, n) => out.push(row([`S${n + 1}`, md(s.label), code(s.endpoint), utcStamp(s.fetchedAt)])));
  out.push("");

  out.push("## Method and limits", "");
  for (const x of ev.method) out.push(`- **${x.title}.** ${x.text}`);
  out.push("");
  out.push("## Checking this report", "");
  out.push(`The evidence file (${md(fileName)}) holds every finding above plus the raw CoinGecko data it was worked out from. Its SHA-256 fingerprint is \`${fingerprint}\`. To check it hasn't been changed, hash the file: \`certutil -hashfile ${fileName} SHA256\` on Windows, or \`shasum -a 256 ${fileName}\` on Mac and Linux.`, "");
  out.push("---", "", `Made with Wallet Watchdog. ${ATTRIBUTION} ${DISCLAIMER}`, "");
  return out.join("\n");
}
