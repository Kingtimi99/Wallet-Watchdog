// Turns the site's quick verdict (/api/summary) into the short text the popup shows.
// Pure functions (no chrome.*, no network), so they can be tested. Every number comes from the
// site's answer, which calculated it from CoinGecko data; nothing here invents a figure.

/** Where the popup asks for the quick verdict. */
export function summaryUrl(site, found) {
  const q = new URLSearchParams({ kind: found.kind === "wallet" ? "wallet" : "coin", address: found.address });
  return `${site}/api/summary?${q}`;
}

/** Dollars: $1,234 or $0.0004321 for tiny prices; $1.2M when compact. */
export function usd(n, { compact = false, price = false } = {}) {
  if (typeof n !== "number" || !Number.isFinite(n)) return "unknown";
  if (compact && Math.abs(n) >= 1000) {
    return "$" + new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
  }
  if (price && Math.abs(n) < 1) return "$" + n.toPrecision(4).replace(/0+$/, "").replace(/\.$/, "");
  const d = Math.abs(n) < 10 ? 2 : 0;
  return "$" + new Intl.NumberFormat("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
}

/** "13 Dec 2026, 05:12 UTC" */
export function utc(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (x) => String(x).padStart(2, "0");
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  return `${d.getUTCDate()} ${mon} ${d.getUTCFullYear()}, ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

const TONES = new Set(["bad", "warn", "ok", "none"]);
const str = (v, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
const tone = (t) => (TONES.has(t) ? t : "none");

/**
 * What the popup shows, as plain strings (the popup only ever sets textContent).
 * Returns null when the answer isn't a summary we understand.
 */
export function view(s) {
  if (!s || s.ok !== true || (s.kind !== "coin" && s.kind !== "wallet")) return null;
  const lines = (Array.isArray(s.lines) ? s.lines : []).slice(0, 5).map((l) => ({ tone: tone(l?.tone), text: str(l?.text, 160) }));
  let sub, figure;
  if (s.kind === "coin") {
    sub = [str(s.symbol, 20), str(s.name, 60)].filter(Boolean).join(" · ");
    const sell = s.sell ?? {};
    if (typeof sell.proceedsUsd === "number") {
      const slide = typeof sell.slidePct === "number" && sell.slidePct > 0.05 ? ` (−${sell.slidePct.toFixed(1)}%)` : "";
      figure = `Buy ${usd(sell.buyUsd)} and sell it all at once: about ${usd(sell.proceedsUsd)}${slide}`;
    } else {
      figure = str(sell.note, 160);
    }
    const passed = Number.isInteger(s.passed) ? s.passed : 0;
    const unknown = Number.isInteger(s.unknown) ? s.unknown : 0;
    lines.push({ tone: "ok", text: `${passed} checks passed${unknown ? `, ${unknown} not known` : ""}` });
  } else {
    sub = typeof s.score === "number" ? `Health score ${Math.round(s.score)}/100` : "";
    figure = typeof s.score === "number" ? `On screen ${usd(s.screenUsd)} · if sold today ${usd(s.cashOutUsd)}` : "";
  }
  const price = s.kind === "coin" && typeof s.priceUsd === "number"
    ? `Price ${usd(s.priceUsd, { price: true })}${typeof s.volume24hUsd === "number" ? ` · ${usd(s.volume24hUsd, { compact: true })} traded in 24h` : ""}`
    : "";
  const sources = (Array.isArray(s.sources) ? s.sources : []).slice(0, 12).map((x) => ({
    label: str(x?.label, 80), endpoint: str(x?.endpoint, 200), at: utc(x?.fetchedAt),
  }));
  return {
    kind: s.kind,
    tone: tone(s.tone),
    title: str(s.title, 60),
    sub,
    text: [str(s.headline), str(s.summary, 400)].filter(Boolean).map((t) => t.replace(/[.\s]+$/, "")).join(". ") + ".",
    lines,
    figure,
    price,
    stamp: `Data: CoinGecko API, ${utc(s.fetchedAt)}`,
    sources,
  };
}
