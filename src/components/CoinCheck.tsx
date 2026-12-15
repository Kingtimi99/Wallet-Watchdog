"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Check, ChevronRight, CircleCheck, CircleHelp, CircleX, ExternalLink, Link2, OctagonAlert, RefreshCw,
  Search, ShieldCheck, TriangleAlert, Zap, type LucideIcon,
} from "lucide-react";
import { analyzeCoin, BUY_AMOUNTS, COIN_METHOD, type CheckStatus, type CoinVerdict } from "@/lib/coin";
import { DEFAULT_COIN_SAMPLE_ID, coinSampleById } from "@/lib/coinSamples";
import { pct, price, usd, utcStamp } from "@/lib/format";
import { checkAddressInput, looksSecret, SECRET_WARNING } from "@/lib/input";
import { solscanToken } from "@/lib/links";
import { cleanCoinReport } from "@/lib/text";
import { shortAddress } from "@/lib/tokens";
import type { CoinReport, ReportError } from "@/lib/types";
import { ValueChart } from "./charts";
import { TokenDetail } from "./Holdings";
import DetailTabs from "./DetailTabs";
import FinePrint from "./Fine";
import Hero from "./Hero";
import Avatar from "./Avatar";
import { Chip, type Tone } from "./HealthCard";
import ScanCards, { showResult } from "./Scan";
import { MethodSection } from "./Sections";
import Src, { SourcesProvider } from "./Src";

// "Check a coin before you buy it": paste a coin's address and get a plain verdict, a checklist,
// and what the amount you're thinking of buying would bring back if you sold it again.

export type CoinReq = { kind: "sample"; id: string } | { kind: "live"; address: string };

const STEPS = ["Looking up the coin", "Finding who is buying it", "Running safety checks", "Reading its price history"];

export const VERDICT: Record<CoinVerdict, { label: string; color: string; Icon: LucideIcon; tone: Tone }> = {
  scam: { label: "Likely a scam", color: "var(--bad)", Icon: OctagonAlert, tone: "bad" },
  risky: { label: "High risk", color: "var(--bad)", Icon: TriangleAlert, tone: "bad" },
  caution: { label: "Things to watch", color: "var(--warn)", Icon: TriangleAlert, tone: "warn" },
  clear: { label: "No red flags", color: "var(--ok)", Icon: ShieldCheck, tone: "ok" },
};

const CHECK: Record<CheckStatus, { label: string; color: string; Icon: LucideIcon }> = {
  pass: { label: "Pass", color: "var(--ok)", Icon: CircleCheck },
  warn: { label: "Watch", color: "var(--warn)", Icon: TriangleAlert },
  fail: { label: "Fail", color: "var(--bad)", Icon: CircleX },
  unknown: { label: "Not known", color: "var(--faint)", Icon: CircleHelp },
};

export function readCoinReq(q: URLSearchParams): { req: CoinReq; address: string; started: boolean } {
  const address = q.get("address")?.trim() ?? "";
  if (address && !checkAddressInput(address)) return { req: { kind: "live", address }, address, started: true };
  return { req: { kind: "sample", id: coinSampleById(q.get("sample"))?.id ?? DEFAULT_COIN_SAMPLE_ID }, address: "", started: q.has("sample") };
}

async function fetchCoin(req: CoinReq): Promise<CoinReport> {
  const url = req.kind === "live" ? `/api/coin?address=${encodeURIComponent(req.address)}` : `/samples/${req.id}.json`;
  let res: Response;
  try {
    res = await fetch(url, { cache: req.kind === "live" ? "no-store" : "default" });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  let body: CoinReport | ReportError | null = null;
  try {
    body = await res.json();
  } catch {
    // handled below
  }
  if (!body) throw new Error(req.kind === "live" ? "The server sent an unexpected answer. Please try again." : "This example isn't available right now.");
  if (body.ok !== true) throw new Error(body.error || "Something went wrong. Please try again.");
  if (body.version !== 1 || body.kind !== "coin") throw new Error("This check was made by an older version of the app.");
  return cleanCoinReport(body);
}

export default function CoinCheck({ initial, modeSwitch }: { initial: { req: CoinReq; address: string; started: boolean }; modeSwitch: ReactNode }) {
  const [req, setReq] = useState<CoinReq>(initial.req);
  // The page opens clean: no result until the visitor checks a coin or asks for the example.
  const [started, setStarted] = useState<boolean>(initial.started);
  const [input, setInput] = useState(initial.address);
  const [inputError, setInputError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ req: CoinReq; report: CoinReport } | null>(null);
  const [failed, setFailed] = useState<{ req: CoinReq; message: string } | null>(null);
  const [buyUsd, setBuyUsd] = useState(1_000);
  const [copied, setCopied] = useState(false);
  const [checkTab, setCheckTab] = useState<"issues" | "passed">("issues");

  useEffect(() => {
    let cancelled = false;
    fetchCoin(req).then(
      (report) => !cancelled && setLoaded({ req, report }),
      (e: unknown) => !cancelled && setFailed({ req, message: e instanceof Error ? e.message : "Something went wrong." }),
    );
    return () => {
      cancelled = true;
    };
  }, [req]);

  // Keep the address bar shareable.
  useEffect(() => {
    const q = new URLSearchParams({ mode: "coin" });
    if (req.kind === "live") q.set("address", req.address);
    else if (req.id !== DEFAULT_COIN_SAMPLE_ID) q.set("sample", req.id);
    const next = `${window.location.pathname}?${q}`;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", next + window.location.hash);
  }, [req]);

  const busy = loaded?.req !== req && failed?.req !== req;
  const error = failed?.req === req ? failed.message : null;
  const report = loaded?.report ?? null;
  const c = useMemo(() => (report ? analyzeCoin(report, buyUsd) : null), [report, buyUsd]);
  const liveBusy = busy && req.kind === "live";

  const runLive = (address: string) => {
    setInputError(null);
    setInput(address);
    setReq({ kind: "live", address });
    setStarted(true);
    showResult();
  };
  const submit = () => {
    const problem = checkAddressInput(input);
    if (problem) {
      if (problem.secret) setInput("");
      setInputError(problem.message.replace("Solana wallet address", "Solana coin address").replace("real wallets", "real coins"));
      return;
    }
    runLive(input.trim());
  };
  const onType = (value: string) => {
    if (looksSecret(value)) {
      setInput("");
      setInputError(SECRET_WARNING);
      return;
    }
    setInput(value);
  };
  const pickSample = (id: string) => {
    setStarted(true);
    setInputError(null);
    if (req.kind === "sample" && req.id === id && !error) return;
    setReq({ kind: "sample", id });
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked: nothing to do
    }
  };

  const sampleAddress = report?.sample ? coinSampleById(report.sample.id)?.address ?? report.address : null;
  const h = report?.coin;
  const v = c ? VERDICT[c.verdict] : null;
  const e = c?.row.exit;
  const solscan = h ? solscanToken(h.address) : null;
  const issues = c ? c.checks.filter((k) => k.status !== "pass") : [];
  const tally = { fail: 0, warn: 0, pass: 0, unknown: 0 };
  for (const k of c?.checks ?? []) tally[k.status]++;

  return (
    <SourcesProvider sources={report?.sources ?? []}>
      <Hero modeSwitch={modeSwitch}>
        <h1 className="wc-title">Thinking of buying a coin? Check it first.</h1>
        <p className="wc-sub">Paste a coin&apos;s address. See if it&apos;s a fake, if you could sell it, and who controls it.</p>
      </Hero>

      <section className="wc-finder wc-no-print" aria-label="Check a coin">
        <form className="wc-field" onSubmit={(ev) => { ev.preventDefault(); submit(); }}>
          <Search size={16} className="wc-field-i" aria-hidden="true" />
          <input
            value={input} onChange={(ev) => onType(ev.target.value)} placeholder="Paste a Solana coin address"
            aria-label="Solana coin address" spellCheck={false} autoComplete="off" autoCapitalize="off"
          />
          <button className="wc-cta" type="submit" disabled={liveBusy}>{liveBusy ? "Checking…" : "Check coin"}</button>
        </form>
        {(inputError || error) && <div className="wc-err" role="alert">{inputError ?? error}</div>}
        <div className="wc-finder-row">
          <div className="wc-chips">
            <button type="button" className="wc-link wc-example-link" onClick={() => pickSample(DEFAULT_COIN_SAMPLE_ID)}>
              No coin in mind? See an example
            </button>
          </div>
          <details className="wc-help">
            <summary><CircleHelp size={14} aria-hidden="true" /> Where do I find a coin&apos;s address?</summary>
            <p>Copy it from the coin&apos;s page on CoinGecko or Solscan, or from your swap app.</p>
            <p>Don&apos;t go by the name: copycats use famous ones. Only the address identifies the real coin.</p>
          </details>
        </div>
        <FinePrint />
      </section>

      {started && c && report && h && (
        <div className={busy ? "wc-busy" : ""}>
          <section className="wc-head" aria-label="About this check">
            <div className="wc-head-top">
              <div className="wc-head-who">
                {report.sample
                  ? <span className="wc-tag"><Zap size={13} aria-hidden="true" /> Example coin: {report.sample.label}</span>
                  : <span className="wc-tag"><Check size={13} aria-hidden="true" /> Live check</span>}
                <code className="wc-addr" title={report.address}>{shortAddress(report.address)}</code>
                {solscan && (
                  <a className="wc-icon-btn wc-no-print" href={solscan} target="_blank" rel="noopener noreferrer" aria-label="Open this coin on Solscan">
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                )}
              </div>
              <div className="wc-actions wc-no-print">
                {req.kind === "live" ? (
                  <button type="button" className="wc-btn" onClick={() => runLive(report.address)}><RefreshCw size={14} aria-hidden="true" /> Check again</button>
                ) : (
                  sampleAddress && <button type="button" className="wc-btn" onClick={() => runLive(sampleAddress)}><RefreshCw size={14} aria-hidden="true" /> Check it live now</button>
                )}
                <button type="button" className="wc-btn" onClick={copyLink}>
                  {copied ? <Check size={14} aria-hidden="true" /> : <Link2 size={14} aria-hidden="true" />}
                  {copied ? "Link copied" : "Copy link to this result"}
                </button>
              </div>
            </div>
            <p className="wc-head-when">
              {report.sample
                ? <>Real coin, saved from the CoinGecko API on <b>{utcStamp(report.fetchedAt)}</b>. {report.sample.blurb}</>
                : <>Fetched from the CoinGecko API at <b>{utcStamp(report.fetchedAt)}</b>.</>}
            </p>
            {report.notes.length > 0 && <ul className="wc-notes">{report.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          </section>
        </div>
      )}

      <div className={`wc-overview ${busy && c && !liveBusy ? "wc-busy" : ""}`} aria-busy={busy}>
        {!started ? (
          <section className="wc-card wc-welcome">
            <h2 className="wc-card-h">Paste a coin&apos;s address above to see:</h2>
            <ul className="wc-welcome-list">
              <li><b>Is it the real coin or a copycat?</b><span>matched by address, never by name</span></li>
              <li><b>Could you sell it again?</b><span>buyers waiting, honeypot check, what $1,000 would get back</span></li>
              <li><b>Who controls it</b><span>freeze and mint powers, the biggest holders, how old it is</span></li>
            </ul>
            <p className="wc-card-s">Read-only. Every number shows where it came from.</p>
          </section>
        ) : liveBusy ? (
          <ScanCards key={req.address} what="coin" address={req.address} steps={STEPS} />
        ) : c && h && v && e && report ? (
          <>
            <section className="wc-card wc-ov-value" aria-label="Coin price">
              <div className="wc-ov-coin">
                <Avatar symbol={h.symbol} size={40} />
                <span className="wc-ov-name"><b>{h.symbol}</b><small>{h.name} · <span className="wc-mono-i">{shortAddress(h.address)}</span></small></span>
                <Chip tone={v.tone}>{v.label}</Chip>
              </div>
              <dl className="wc-ov-stats wc-ov-top">
                <div><dt>Price <Src ids={[h.src]} /></dt><dd>{price(report.priceUsd)}</dd></div>
                {report.marketCapUsd !== null
                  ? <div><dt>Market value</dt><dd>{usd(report.marketCapUsd, { compact: true })}</dd></div>
                  : report.fdvUsd !== null && <div><dt>Total value of all its coins</dt><dd>{usd(report.fdvUsd, { compact: true })}</dd></div>}
                <div><dt>Traded in 24h</dt><dd>{report.volume24hUsd !== null ? usd(report.volume24hUsd, { compact: true }) : "—"}</dd></div>
              </dl>
              {h.history && h.history.closes.length > 1 ? (
                <>
                  <div className="wc-ov-ch"><span>Price, last {h.history.closes.length} days <Src ids={[h.history.src]} /></span></div>
                  <ValueChart points={h.history.closes} format={price} label={`${h.symbol} price over the last ${h.history.closes.length} days`} />
                </>
              ) : (
                <>
                  <div className="wc-ov-ch"><span>Key facts <Src ids={[h.src, h.safety?.src, h.market?.src]} /></span><span className="wc-faint">{c.row.ageDays !== null && c.row.ageDays < 2 ? "Too new for a price chart" : "No price chart available"}</span></div>
                  <dl className="wc-kv wc-ov-kv wc-ov-facts">
                    {h.safety?.holders != null && <><dt>Holders</dt><dd>{h.safety.holders.toLocaleString("en-US")}</dd></>}
                    {h.safety?.top10Pct != null && <><dt>Top 10 wallets hold</dt><dd>{pct(h.safety.top10Pct, 1)}</dd></>}
                    {h.safety?.devPct != null && <><dt>Creator holds</dt><dd>{pct(h.safety.devPct, 1)}</dd></>}
                    {c.row.exit.basis === "pools" && h.exit && <><dt>Waiting to buy it</dt><dd>{usd(h.exit.pools.reduce((t, p) => t + p.buyerUsd, 0))}</dd></>}
                    {c.row.ageDays !== null && <><dt>Age</dt><dd>{c.row.ageDays < 1 ? "Less than a day old" : c.row.ageDays === 1 ? "1 day" : `${c.row.ageDays} days`}</dd></>}
                    <dt>Listed on CoinGecko</dt><dd>{h.coingeckoId ? "Yes" : "No"}</dd>
                  </dl>
                </>
              )}
              <div className="wc-stress wc-buy">
                <span id="buy-l">If you bought</span>
                <span className="wc-amounts" role="group" aria-labelledby="buy-l">
                  {BUY_AMOUNTS.map((n) => (
                    <button key={n} type="button" className="wc-ch" aria-pressed={buyUsd === n} onClick={() => setBuyUsd(n)}>{usd(n)}</button>
                  ))}
                </span>
                <span className="wc-stress-v">
                  {e.proceedsUsd !== null
                    ? <>sold at once: {usd(e.proceedsUsd)} {e.slidePct !== null && e.slidePct > 0.05 && <span className="wc-dn">{pct(e.slidePct, 1)}</span>} <Src ids={e.src} /></>
                    : <>{e.note} <Src ids={e.src} /></>}
                </span>
              </div>
              <p className="wc-ov-when">Checked {utcStamp(report.fetchedAt)}</p>
            </section>

            <section className="wc-card wc-ov-health" aria-label="Safety summary">
              <div className="wc-ov-h">
                <h2>Safety check</h2>
                <a href="#checks-h" className="wc-more-link">Details <ChevronRight size={14} aria-hidden="true" /></a>
              </div>
              <div className="wc-safe" role="img" aria-label={(["fail", "warn", "pass", "unknown"] as const).map((s) => `${tally[s]} ${CHECK[s].label.toLowerCase()}`).join(", ")}>
                <div className="wc-safe-bar" aria-hidden="true">
                  {(["fail", "warn", "pass", "unknown"] as const).map((s) => tally[s] > 0 && <span key={s} className={`is-${s}`} style={{ flexGrow: tally[s] }} />)}
                </div>
                <div className="wc-safe-n" aria-hidden="true">
                  {(["fail", "warn", "pass", "unknown"] as const).map((s) => (
                    <span key={s} className={`is-${s}`}><b>{tally[s]}</b>{CHECK[s].label}</span>
                  ))}
                </div>
              </div>
              <div className={`wc-verdict is-${v.tone}`}>
                <v.Icon size={20} color={v.color} aria-hidden="true" />
                <p className="wc-ov-say"><b>{c.headline}.</b> {c.summary}</p>
              </div>
              {c.bad.length + c.notes.length > 0 && (
                <ul className="wc-ov-rows wc-ov-flags">
                  {[...c.bad, ...c.notes].slice(0, 3).map((f) => (
                    <li key={f.id}>
                      <TriangleAlert size={16} color={f.level === "bad" ? "var(--bad)" : "var(--warn)"} aria-hidden="true" />
                      <span className="wc-ov-name"><b>{f.title}</b><small>{f.text}</small></span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="wc-card wc-ov-list" aria-label="Checks">
              <div className="wc-ov-h">
                <h2>Checks</h2>
                <a href="#checks-h" className="wc-more-link">All <ChevronRight size={14} aria-hidden="true" /></a>
              </div>
              <div className="wc-tabs" role="tablist" aria-label="Checks">
                <button type="button" role="tab" aria-selected={checkTab === "issues"} onClick={() => setCheckTab("issues")}>
                  To look at<span className={`wc-tab-n ${issues.length ? "is-on" : ""}`}>{issues.length}</span>
                </button>
                <button type="button" role="tab" aria-selected={checkTab === "passed"} onClick={() => setCheckTab("passed")}>
                  Passed<span className="wc-tab-n">{tally.pass}</span>
                </button>
              </div>
              <div role="tabpanel">
                {(checkTab === "issues" ? issues : c.checks.filter((k) => k.status === "pass")).length === 0 ? (
                  <p className="wc-ov-empty"><CircleCheck size={16} color="var(--ok)" aria-hidden="true" /> {checkTab === "issues" ? "Every check passed." : "No checks passed."}</p>
                ) : (
                  <ul className="wc-ov-rows">
                    {(checkTab === "issues" ? issues : c.checks.filter((k) => k.status === "pass")).slice(0, 6).map((k) => {
                      const m = CHECK[k.status];
                      return (
                        <li key={k.id}>
                          <m.Icon size={18} color={m.color} aria-hidden="true" />
                          <span className="wc-ov-name"><b>{k.label}</b><small>{m.label}{k.value && k.value !== m.label ? `: ${k.value}` : ""}</small></span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          </>
        ) : error ? (
          <section className="wc-card wc-card-empty">
            <p className="wc-card-s">Pick an example coin or paste an address.</p>
          </section>
        ) : (
          <ScanCards what="coin" address={null} steps={null} />
        )}
      </div>


      {started && c && report && h && (
        <div className={busy ? "wc-busy" : ""}>

          <DetailTabs
            key={report.address}
            label="Details"
            tabs={[
              {
                id: "checks", label: "Checklist", badge: issues.length || "all clear", tone: tally.fail ? "bad" : issues.length ? null : "ok",
                anchors: ["checks-h"],
                node: (
          <section className="wc-section" aria-labelledby="checks-h">
            <h2 id="checks-h" className="wc-h2">The checklist</h2>
            <p className="wc-lead">&ldquo;Not known&rdquo; means the data wasn&apos;t there. We never guess.</p>
            <ul className="wc-checks">
              {c.checks.map((k) => {
                const m = CHECK[k.status];
                return (
                  <li key={k.id} className={`is-${k.status}`}>
                    <span className="wc-check-s" style={{ color: m.color }}><m.Icon size={15} aria-hidden="true" />{m.label}</span>
                    <span className="wc-check-l">{k.label}</span>
                    <span className="wc-check-v">{k.value} <Src ids={k.src} /></span>
                  </li>
                );
              })}
            </ul>
          </section>
                ),
              },
              {
                id: "detail", label: `${h.symbol} in detail`, anchors: ["coin-h"],
                node: (
          <section className="wc-section" aria-labelledby="coin-h">
            <h2 id="coin-h" className="wc-h2">{h.symbol} in detail</h2>
            <p className="wc-lead">
              {report.priceUsd !== null && <>Price {price(report.priceUsd)}. </>}
              {report.marketCapUsd !== null
                ? <>Market value {usd(report.marketCapUsd, { compact: true })}. </>
                : report.fdvUsd !== null && <>Total value of all its coins: {usd(report.fdvUsd, { compact: true })}. </>}
              {report.volume24hUsd !== null && <>{usd(report.volume24hUsd, { compact: true })} traded in 24h. </>}
              <Src ids={[h.src]} />
            </p>
            <TokenDetail r={c.row} report={report} />
          </section>
                ),
              },
              { id: "method", label: "How it works", anchors: ["method-h", "sources"], node: <MethodSection report={report} steps={COIN_METHOD} what="coin" /> },
            ]}
          />
        </div>
      )}
    </SourcesProvider>
  );
}
