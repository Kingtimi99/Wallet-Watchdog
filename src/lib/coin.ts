import { ageInDays, estimateExit, flagsFor, isEstablished, sellabilityOf, trendOf, type Flag, type Row } from "./analyze";
import { baitIn } from "./bait";
import { pct, plural, usd } from "./format";
import { copycatOf } from "./tokens";
import type { CoinReport, SourceId } from "./types";

// Judges one coin before someone buys it. It reuses the wallet check's rules (flagsFor,
// estimateExit), so a coin gets the same verdict whether it's checked here or found in a wallet.
// Pure functions only, like analyze.ts.

export const BUY_AMOUNTS = [100, 1_000, 10_000];

/** How a coin check is worked out, in plain English. Shown under the result. */
export const COIN_METHOD: { title: string; text: string }[] = [
  {
    title: "The coin itself",
    text: "Its name, ticker and price come from CoinGecko's on-chain token data, looked up by the coin's address. Names are never trusted: copycats reuse famous ones, so famous coins are matched by their one real address.",
  },
  {
    title: "Could you sell it again?",
    text: "We read its biggest trading pools and count only the SOL, staked SOL and dollar coins waiting to buy it. Selling an amount V into B dollars of waiting buyers brings back about B×V÷(B+V), so we show what the amount you pick would bring back at today's prices.",
  },
  {
    title: "Safety checks",
    text: "From GeckoTerminal's token info: its trust score, whether someone can still freeze the coin or create more of it, honeypot warnings, how much the biggest wallets and the creator hold, and launchpad status. We also check its name for websites and prize messages, a common scam lure.",
  },
  {
    title: "The verdict",
    text: "Copycats, honeypots and scam bait are called likely scams. Any other red flag, or a failed check, is high risk; so is a coin under 2 days old that hasn't been checked for a honeypot. Smaller warnings are things to watch. Passing every check means fewer warning signs, not a good investment.",
  },
];

export type CoinVerdict = "scam" | "risky" | "caution" | "clear";
export type CheckStatus = "pass" | "fail" | "warn" | "unknown";
export type CoinCheck = { id: string; label: string; status: CheckStatus; value: string; src: (SourceId | undefined)[] };

export type CoinAnalysis = {
  row: Row; // the coin as if you held `buyUsd` of it, so the shared coin panel can show it
  buyUsd: number;
  verdict: CoinVerdict;
  headline: string;
  summary: string;
  checks: CoinCheck[];
  bad: Flag[];
  notes: Flag[];
};

// Flags that mean "probably a scam", not just "risky".
const SCAM_FLAGS = new Set(["copycat", "honeypot", "bait"]);

export function analyzeCoin(r: CoinReport, buyUsd: number, nowMs: number = Date.parse(r.fetchedAt) || Date.now()): CoinAnalysis {
  const h = r.coin;
  const exit = estimateExit(h, buyUsd, r);
  const ageDays = ageInDays(h.exit?.oldestPoolAt, nowMs);
  const established = isEstablished(h);
  const flags = flagsFor(h, exit, ageDays, established);
  const group: Row["group"] = h.kind === "stable" ? "USD" : h.kind === "token" ? "token" : "SOL";
  const row: Row = {
    h, value: buyUsd, pct: 100, group, exit, sell: sellabilityOf(exit), flags, ageDays,
    trend: group === "SOL" && !h.history ? trendOf(r.solHistory) : trendOf(h.history), established,
  };

  const bad = flags.filter((f) => f.level === "bad");
  const notes = flags.filter((f) => f.level === "note");
  const checks = checksFor(r, row, buyUsd);
  const failing = checks.filter((c) => c.status === "fail");
  const warning = checks.filter((c) => c.status === "warn");
  // The checklist counts too: a $1,000 buy that would slide 3% on the way out is worth knowing.
  const verdict: CoinVerdict = bad.some((f) => SCAM_FLAGS.has(f.id)) ? "scam"
    : bad.length || failing.length ? "risky"
    : notes.length || warning.length ? "caution"
    : "clear";
  const toWatch = [...notes.map((f) => f.title), ...warning.filter((c) => !notes.some((f) => f.id === c.id)).map((c) => c.value)];

  const headline = {
    scam: "This looks like a scam coin",
    risky: "High risk: think twice",
    caution: "No red flags, but watch out",
    clear: "No red flags found",
  }[verdict];
  const summary =
    h.kind === "stable" ? `The real ${h.symbol}, a dollar coin.`
      : h.kind !== "token" ? `The real ${h.symbol}.`
      : verdict === "scam" || (verdict === "risky" && bad.length) ? bad[0].text
      : verdict === "risky" ? `It fails a check: ${failing.map((c) => c.value.toLowerCase()).join("; ")}.`
      : verdict === "caution" ? `Watch: ${toWatch.map((t) => t.charAt(0).toLowerCase() + t.slice(1)).join("; ")}.`
      : "It passed every check. Less likely a scam, but prices can still fall.";

  return { row, buyUsd, verdict, headline, summary, checks, bad, notes };
}

/** The checklist, one line per question a careful buyer would ask. Unknown is said plainly, never guessed. */
function checksFor(r: CoinReport, row: Row, buyUsd: number): CoinCheck[] {
  const h = r.coin;
  const s = h.safety;
  const e = row.exit;
  const out: CoinCheck[] = [];
  const add = (id: string, label: string, status: CheckStatus, value: string, src: (SourceId | undefined)[]) =>
    out.push({ id, label, status, value, src });

  const famous = copycatOf(h.address, h.symbol, h.coingeckoId);
  add("real", "The real coin, not a copycat", famous ? "fail" : "pass",
    famous ? `Uses the ${h.symbol} ticker but isn't ${famous}` : h.coingeckoId ? "Listed on CoinGecko" : "Doesn't copy a famous ticker", [h.src]);

  const bait = baitIn(h.name, h.symbol);
  add("bait", "No website or prize message in its name", bait ? "fail" : "pass", bait ? bait.match : "None found", [h.src]);

  if (h.kind !== "token") {
    add("known", "A well-known coin", "pass", h.kind === "stable" ? "Dollar coin" : "SOL family", [h.src]);
    return out;
  }

  add("honeypot", "You can sell it again (not a honeypot)",
    s?.honeypot === true ? "fail" : s?.honeypot === false ? "pass" : "unknown",
    s?.honeypot === true ? "Flagged as a honeypot" : s?.honeypot === false ? "Not flagged" : "Not known", [s?.src]);

  if (e.basis === "none") add("buyers", "Buyers waiting in SOL or dollar coins", "fail", "None found", e.src);
  else if (e.basis === "pools" && e.buyerUsd !== null && e.slidePct !== null) {
    add("buyers", "Buyers waiting in SOL or dollar coins", e.slidePct >= 10 ? "fail" : e.slidePct >= 2 ? "warn" : "pass",
      `${usd(e.buyerUsd)} waiting; selling ${usd(buyUsd)} slides ${pct(e.slidePct, 1)}`, e.src);
  } else add("buyers", "Buyers waiting in SOL or dollar coins", "unknown", "Couldn't be checked", e.src);

  const authority = (v: "yes" | "no" | null | undefined) => (v === "yes" ? (row.established ? "warn" : "fail") : v === "no" ? "pass" : "unknown");
  add("freeze", "Nobody can freeze your coins", authority(s?.freezeAuthority),
    s?.freezeAuthority === "yes" ? "Someone still can" : s?.freezeAuthority === "no" ? "Nobody can" : "Not known", [s?.src]);
  add("mint", "Nobody can create more of it", authority(s?.mintAuthority),
    s?.mintAuthority === "yes" ? "Someone still can" : s?.mintAuthority === "no" ? "Nobody can" : "Not known", [s?.src]);

  if (s?.launchpadDone !== null && s?.launchpadDone !== undefined) {
    add("launchpad", "Moved off its launchpad (like pump.fun) to open trading", s.launchpadDone || row.established ? "pass" : "fail", s.launchpadDone ? "Yes" : "Not yet", [s.src]);
  }

  // Brand new with no honeypot answer is the riskiest kind of coin: nobody yet knows if it can be sold.
  const newUnchecked = row.ageDays !== null && row.ageDays < 2 && s?.honeypot !== false;
  const ageText = row.ageDays === null ? "Not known" : row.ageDays < 1 ? "First pool opened less than a day ago" : `First pool ${plural(row.ageDays, "day")} ago`;
  add("young", "Trading for more than 30 days", row.ageDays === null ? "unknown" : row.ageDays >= 30 ? "pass" : newUnchecked ? "fail" : "warn",
    newUnchecked ? `${ageText}, and not yet checked for a honeypot` : ageText, [...(h.exit?.src ?? []), s?.src]);

  if (s?.top10Pct != null) {
    const many = s.top10Pct >= 50;
    add("whales", "Not owned by a few wallets", many && !row.established ? "warn" : "pass",
      many && row.established ? `Top 10 hold ${pct(s.top10Pct, 1)}, normal for a big coin (exchanges, treasury)` : `Top 10 hold ${pct(s.top10Pct, 1)}`, [s.src]);
  }
  if (s?.devPct != null) add("dev", "Creator doesn't hold a big slice", s.devPct >= 5 ? "warn" : "pass", `Creator holds ${pct(s.devPct, 1)}`, [s.src]);
  if (s?.gtScore != null) {
    add("low-trust", "Decent trust score (GeckoTerminal)", s.gtScore < 50 ? "warn" : "pass", `${Math.round(s.gtScore)} / 100`, [s.src]);
  }
  // Trading many times its whole value in one day points to hype, bots or quick flipping.
  const size = r.marketCapUsd ?? r.fdvUsd;
  if (r.volume24hUsd !== null && size !== null && size > 0 && !row.established) {
    const turns = r.volume24hUsd / size;
    add("churn", "Normal trading for its size", turns >= 3 ? "warn" : "pass",
      turns >= 3 ? `${usd(r.volume24hUsd, { compact: true })} traded in 24h, ${Math.round(turns)}× its total value` : `${usd(r.volume24hUsd, { compact: true })} traded in 24h`, [h.src]);
  }
  return out;
}
