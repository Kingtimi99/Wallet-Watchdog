"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Check, CircleCheck, CircleHelp, CircleX, ExternalLink, Link2, OctagonAlert, RefreshCw,
  Search, ShieldCheck, TriangleAlert, Zap, type LucideIcon,
} from "lucide-react";
import { analyzeCoin, BUY_AMOUNTS, COIN_METHOD, type CheckStatus, type CoinVerdict } from "@/lib/coin";
import { COIN_SAMPLES, DEFAULT_COIN_SAMPLE_ID, coinSampleById } from "@/lib/coinSamples";
import { pct, price, stampDate, usd, utcStamp } from "@/lib/format";
import { checkAddressInput, looksSecret, SECRET_WARNING } from "@/lib/input";
import { solscanToken } from "@/lib/links";
import { cleanCoinReport } from "@/lib/text";
import { shortAddress } from "@/lib/tokens";
import type { CoinReport, ReportError } from "@/lib/types";
import { TokenDetail } from "./Holdings";
import FinePrint from "./Fine";
import ScanCard, { showResult } from "./Scan";
import { MethodSection } from "./Sections";
import Src, { SourcesProvider } from "./Src";
import Stamp, { type StampTone } from "./Stamp";

// "Check a coin before you buy it": paste a coin's address and get a plain verdict, a checklist,
// and what the amount you're thinking of buying would bring back if you sold it again.

export type CoinReq = { kind: "sample"; id: string } | { kind: "live"; address: string };

const STEPS = ["Looking up the coin", "Finding who is buying it", "Running safety checks", "Reading its price history"];

export const VERDICT: Record<CoinVerdict, { label: string; color: string; Icon: LucideIcon; stamp: string; tone: StampTone }> = {
  scam: { label: "Likely a scam", color: "var(--bad)", Icon: OctagonAlert, stamp: "SCAM", tone: "bad" },
  risky: { label: "High risk", color: "var(--bad)", Icon: TriangleAlert, stamp: "DANGER", tone: "bad" },
  caution: { label: "Things to watch", color: "var(--warn)", Icon: TriangleAlert, stamp: "WATCH", tone: "warn" },
  clear: { label: "No red flags", color: "var(--ok)", Icon: ShieldCheck, stamp: "CLEAR", tone: "ok" },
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
          <p className="wc-sub">Paste a coin&apos;s address. See if it&apos;s a fake, if you could sell it, and who controls it.</p>

          <form className="wc-field" onSubmit={(ev) => { ev.preventDefault(); submit(); }}>
            <Search size={16} className="wc-field-i" aria-hidden="true" />
            <input
              value={input} onChange={(ev) => onType(ev.target.value)} placeholder="Paste a Solana coin address"
              aria-label="Solana coin address" spellCheck={false} autoComplete="off" autoCapitalize="off"
            />
            <button className="wc-cta" type="submit" disabled={liveBusy}>{liveBusy ? "Checking…" : "Check coin"}</button>
          </form>
          {(inputError || error) && <div className="wc-err" role="alert">{inputError ?? error}</div>}
          <details className="wc-help">
            <summary><CircleHelp size={14} aria-hidden="true" /> Where do I find a coin&apos;s address?</summary>
            <p>Copy it from the coin&apos;s page on CoinGecko or Solscan, or from your swap app.</p>
            <p>Don&apos;t go by the name: copycats use famous ones. Only the address identifies the real coin.</p>
          </details>

          <div className="wc-chips">
            <span>Try a real coin:</span>
            {COIN_SAMPLES.map((s) => (
              <button key={s.id} type="button" className="wc-ch" aria-pressed={req.kind === "sample" && req.id === s.id} title={s.blurb} onClick={() => pickSample(s.id)}>
                {s.label}
              </button>
            ))}
          </div>

          <FinePrint />
        </div>

        <div className={`wc-hero-r ${busy && c && !liveBusy ? "wc-busy" : ""}`} aria-busy={busy}>
          {liveBusy ? (
            <ScanCard key={req.address} what="coin" address={req.address} steps={STEPS} />
          ) : c && h && v && e && report ? (
            <section className="wc-card wc-slip" aria-label="Coin check summary">
              <div className="wc-slip-top">
                <span>Coin check</span>
                <span>{utcStamp(report.fetchedAt)}</span>
              </div>
              <div className="wc-slip-main">
                <div className="wc-coinid">
                  <b className="wc-serif">{h.symbol}</b>
                  <span>{h.name}</span>
                  <span className="wc-mono-i wc-faint">{shortAddress(h.address)}</span>
                </div>
                <Stamp
                  key={`${c.verdict}-${report.fetchedAt}`} word={v.stamp} tone={v.tone} top="Wallet Watchdog" bottom={stampDate(report.fetchedAt)}
                  label={`Verdict: ${v.label}`}
                />
              </div>
              <h2 className="wc-card-h">{c.headline}</h2>
              <p className="wc-card-s">{c.summary}</p>

              <div className="wc-tear" aria-hidden="true" />

              <div className="wc-cash">
                <div className="wc-cash-l" id="buy-l">If you bought</div>
                <div className="wc-amounts" role="group" aria-labelledby="buy-l">
                  {BUY_AMOUNTS.map((n) => (
                    <button key={n} type="button" className="wc-ch" aria-pressed={buyUsd === n} onClick={() => setBuyUsd(n)}>{usd(n)}</button>
                  ))}
                </div>
                {e.proceedsUsd !== null ? (
                  <>
                    <div className="wc-cash-l">and sold it all at once, you&apos;d get back about <Src ids={e.src} /></div>
                    <div className="wc-cash-v">
                      <b>{usd(e.proceedsUsd)}</b>
                      <span>{e.slidePct !== null && e.slidePct > 0.05 ? `${pct(e.slidePct, 1)} lost to the slide` : "the full amount"}</span>
                    </div>
                  </>
                ) : (
                  <p className="wc-card-s">{e.note} <Src ids={e.src} /></p>
                )}
              </div>

              <ul className="wc-flags">
                {c.bad.length === 0 ? (
                  <li><Check size={15} color="var(--ok)" aria-hidden="true" /> No red flags</li>
                ) : (
                  c.bad.slice(0, 3).map((f) => (
                    <li key={f.id}><TriangleAlert size={15} color="var(--bad)" aria-hidden="true" /><span>{f.title}</span></li>
                  ))
                )}
              </ul>
            </section>
          ) : error ? (
            <section className="wc-card wc-card-empty">
              <p className="wc-card-s">Pick an example coin or paste an address.</p>
            </section>
          ) : (
            <ScanCard what="coin" address={null} steps={null} />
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
                ? <>Real coin, saved from the CoinGecko API on <b>{utcStamp(report.fetchedAt)}</b>. {report.sample.blurb}</>
                : <>Fetched from the CoinGecko API at <b>{utcStamp(report.fetchedAt)}</b>.</>}
            </p>
            {report.notes.length > 0 && <ul className="wc-notes">{report.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          </section>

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

          <section className="wc-section" aria-labelledby="coin-h">
            <h2 id="coin-h" className="wc-h2">{h.symbol} in detail</h2>
            <p className="wc-lead">
              {report.priceUsd !== null && <>Price {price(report.priceUsd)}. </>}
              {report.marketCapUsd !== null
                ? <>Market value {usd(report.marketCapUsd, { compact: true })}. </>
                : report.fdvUsd !== null && <>All coins together: {usd(report.fdvUsd, { compact: true })}. </>}
              {report.volume24hUsd !== null && <>{usd(report.volume24hUsd, { compact: true })} traded in 24h. </>}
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
