"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Check, CircleCheck, CircleHelp, CircleX, Database, ExternalLink, Link2, LoaderCircle, Lock, OctagonAlert, RefreshCw,
  Search, ShieldCheck, TriangleAlert, Zap, type LucideIcon,
} from "lucide-react";
import { analyzeCoin, BUY_AMOUNTS, COIN_METHOD, type CheckStatus, type CoinVerdict } from "@/lib/coin";
import { COIN_SAMPLES, DEFAULT_COIN_SAMPLE_ID, coinSampleById } from "@/lib/coinSamples";
import { pct, price, usd, utcStamp } from "@/lib/format";
import { checkAddressInput, looksSecret, SECRET_WARNING } from "@/lib/input";
import { solscanToken } from "@/lib/links";
import { cleanCoinReport } from "@/lib/text";
import { shortAddress } from "@/lib/tokens";
import type { CoinReport, ReportError } from "@/lib/types";
import { TokenDetail } from "./Holdings";
import { LoadingSteps, MethodSection } from "./Sections";
import Src, { SourcesProvider } from "./Src";

// "Check a coin before you buy it": paste a coin's address and get a plain verdict, a checklist,
// and what the amount you're thinking of buying would bring back if you sold it again.

export type CoinReq = { kind: "sample"; id: string } | { kind: "live"; address: string };

const STEPS = ["Looking up the coin", "Finding who is buying it", "Running safety checks", "Reading its price history"];

export const VERDICT: Record<CoinVerdict, { label: string; color: string; Icon: LucideIcon }> = {
  scam: { label: "Likely a scam", color: "var(--bad)", Icon: OctagonAlert },
  risky: { label: "High risk", color: "var(--bad)", Icon: TriangleAlert },
  caution: { label: "Things to watch", color: "var(--warn)", Icon: TriangleAlert },
  clear: { label: "No red flags", color: "var(--ok)", Icon: ShieldCheck },
};

const CHECK: Record<CheckStatus, { label: string; color: string; Icon: LucideIcon }> = {
  pass: { label: "Pass", color: "var(--ok)", Icon: CircleCheck },
  warn: { label: "Watch", color: "var(--warn)", Icon: TriangleAlert },
  fail: { label: "Fail", color: "var(--bad)", Icon: CircleX },
  unknown: { label: "Not known", color: "var(--faint)", Icon: CircleHelp },
};

export function readCoinReq(q: URLSearchParams): { req: CoinReq; address: string } {
  const address = q.get("address")?.trim() ?? "";
  if (address && !checkAddressInput(address)) return { req: { kind: "live", address }, address };
  return { req: { kind: "sample", id: coinSampleById(q.get("sample"))?.id ?? DEFAULT_COIN_SAMPLE_ID }, address: "" };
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

export default function CoinCheck({ initial, modeSwitch }: { initial: { req: CoinReq; address: string }; modeSwitch: ReactNode }) {
  const [req, setReq] = useState<CoinReq>(initial.req);
  const [input, setInput] = useState(initial.address);
  const [inputError, setInputError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ req: CoinReq; report: CoinReport } | null>(null);
  const [failed, setFailed] = useState<{ req: CoinReq; message: string } | null>(null);
  const [buyUsd, setBuyUsd] = useState(1_000);
  const [copied, setCopied] = useState(false);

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
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", next);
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

  return (
    <SourcesProvider sources={report?.sources ?? []}>
      <div className="wc-hero">
        <div className="wc-hero-l wc-no-print">
          {modeSwitch}
          <h1 className="wc-title">Thinking of buying a coin? Check it first.</h1>
          <p className="wc-sub">
            Paste the coin&apos;s address. See if it&apos;s a copycat, whether you could sell it again, and who still controls it,
            in plain English.
          </p>

          <form className="wc-field" onSubmit={(ev) => { ev.preventDefault(); submit(); }}>
            <Search size={16} className="wc-field-i" aria-hidden="true" />
            <input
              value={input} onChange={(ev) => onType(ev.target.value)} placeholder="Paste a Solana coin address"
              aria-label="Solana coin address" spellCheck={false} autoComplete="off" autoCapitalize="off"
            />
            <button className="wc-cta" type="submit" disabled={liveBusy}>{liveBusy ? "Checking…" : "Check coin"}</button>
          </form>
          {(inputError || error) && <div className="wc-err" role="alert">{inputError ?? error}</div>}
          {liveBusy && <LoadingSteps key={req.address} steps={STEPS} />}
          <details className="wc-help">
            <summary><CircleHelp size={14} aria-hidden="true" /> Where do I find a coin&apos;s address?</summary>
            <p>
              Every Solana coin has one address (also called its <b>mint</b>), 32 to 44 letters and numbers. Copy it from the
              coin&apos;s page on CoinGecko or Solscan, or from your swap app, which shows it under the coin&apos;s name.
            </p>
            <p>
              Don&apos;t go by the name or ticker: copycats use famous ones. The address is the only thing that identifies the
              real coin.
            </p>
          </details>

          <div className="wc-chips">
            <span>Try a real coin:</span>
            {COIN_SAMPLES.map((s) => (
              <button key={s.id} type="button" className="wc-ch" aria-pressed={req.kind === "sample" && req.id === s.id} title={s.blurb} onClick={() => pickSample(s.id)}>
                {s.label}
              </button>
            ))}
          </div>

          <div className="wc-trust">
            <span className="wc-pill"><Lock size={13} aria-hidden="true" />Read-only, no wallet connection</span>
            <span className="wc-pill"><Check size={13} aria-hidden="true" />No sign-up</span>
            <span className="wc-pill"><Database size={13} aria-hidden="true" />Every number sourced</span>
          </div>
        </div>

        <div className={`wc-hero-r ${busy && c ? "wc-busy" : ""}`} aria-busy={busy}>
          {c && h && v && e ? (
            <section className="wc-card" aria-label="Coin check summary">
              <div className="wc-card-top">
                <span className="wc-status" style={{ color: v.color }}>
                  <v.Icon size={15} aria-hidden="true" />
                  {v.label}
                </span>
                <span className="wc-faint">Coin check</span>
              </div>
              <div className="wc-coinid">
                <b>{h.symbol}</b> <span>{h.name}</span>
                <span className="wc-faint wc-mono">{shortAddress(h.address)}</span>
              </div>
              <h2 className="wc-card-h">{c.headline}</h2>
              <p className="wc-card-s">{c.summary}</p>

              <div className="wc-cash">
                <div className="wc-cash-l" id="buy-l">If you bought</div>
                <div className="wc-amounts" role="group" aria-labelledby="buy-l">
                  {BUY_AMOUNTS.map((n) => (
                    <button key={n} type="button" className="wc-ch" aria-pressed={buyUsd === n} onClick={() => setBuyUsd(n)}>{usd(n)}</button>
                  ))}
                </div>
                {e.proceedsUsd !== null ? (
                  <>
                    <div className="wc-cash-l">and sold it all at once at today&apos;s price, you&apos;d get back about <Src ids={e.src} /></div>
                    <div className="wc-cash-v">
                      <b>{usd(e.proceedsUsd)}</b>
                      <span>{e.slidePct !== null && e.slidePct > 0.05 ? `${pct(e.slidePct, 1)} lost to the price slide` : "the full amount"}</span>
                    </div>
                  </>
                ) : (
                  <p className="wc-card-s">{e.note} <Src ids={e.src} /></p>
                )}
              </div>

              <ul className="wc-flags">
                {c.bad.length === 0 ? (
                  <li><Check size={15} color="var(--ok)" aria-hidden="true" /> No red flags in the checks we could run</li>
                ) : (
                  c.bad.slice(0, 3).map((f) => (
                    <li key={f.id}><TriangleAlert size={15} color="var(--bad)" aria-hidden="true" /><span>{f.title}</span></li>
                  ))
                )}
              </ul>
            </section>
          ) : (
            <section className="wc-card wc-card-empty" aria-label="Loading">
              <LoaderCircle size={22} className="wc-spin" aria-hidden="true" />
              <p className="wc-card-s">{error ? "Pick an example coin or paste an address." : "Loading the check…"}</p>
            </section>
          )}
        </div>
      </div>

      {c && report && h && (
        <div className={busy ? "wc-busy" : ""}>
          <section className="wc-head" aria-label="About this check">
            <div className="wc-head-top">
              <div className="wc-head-who">
                {report.sample
                  ? <span className="wc-tag"><Zap size={13} aria-hidden="true" /> Example: {report.sample.label}</span>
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
                ? <>A real coin, saved from the live CoinGecko API on <b>{utcStamp(report.fetchedAt)}</b>. {report.sample.blurb}</>
                : <>Data fetched from the CoinGecko API at <b>{utcStamp(report.fetchedAt)}</b>.</>}
            </p>
            {report.notes.length > 0 && <ul className="wc-notes">{report.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          </section>

          <section className="wc-section" aria-labelledby="checks-h">
            <h2 id="checks-h" className="wc-h2">The checklist</h2>
            <p className="wc-lead">
              The questions a careful buyer asks, answered from CoinGecko data. &ldquo;Not known&rdquo; means the data wasn&apos;t
              there, never a guess.
            </p>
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

          <section className="wc-section" aria-labelledby="coin-h">
            <h2 id="coin-h" className="wc-h2">{h.symbol} in detail</h2>
            <p className="wc-lead">
              {report.priceUsd !== null && <>Price {price(report.priceUsd)}. </>}
              {report.marketCapUsd !== null
                ? <>Market value {usd(report.marketCapUsd, { compact: true })}. </>
                : report.fdvUsd !== null && <>Value of every coin that exists: {usd(report.fdvUsd, { compact: true })}. </>}
              {report.volume24hUsd !== null && <>Traded {usd(report.volume24hUsd, { compact: true })} in its Solana pools in the last 24 hours. </>}
              <Src ids={[h.src]} />
            </p>
            <TokenDetail r={c.row} report={report} />
          </section>

          <MethodSection report={report} steps={COIN_METHOD} what="coin" />
        </div>
      )}
    </SourcesProvider>
  );
}
