"use client";

import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, Check, Copy, ExternalLink, History, Link2, Minus, RefreshCw, Zap } from "lucide-react";
import type { Analysis } from "@/lib/analyze";
import { signedPct, usd, utcStamp } from "@/lib/format";
import type { Snapshot } from "@/lib/history";
import { solscanAccount } from "@/lib/links";
import { shortAddress } from "@/lib/tokens";
import type { WalletReport } from "@/lib/types";
import ExampleNote from "./ExampleNote";

function Delta({ from, to, money }: { from: number; to: number; money?: boolean }) {
  const diff = to - from;
  const flat = money ? Math.abs(diff) < Math.max(1, Math.abs(from) * 0.001) : diff === 0;
  const Icon = flat ? Minus : diff > 0 ? ArrowUpRight : ArrowDownRight;
  const color = flat ? "var(--faint)" : diff > 0 ? "var(--ok)" : "var(--bad)";
  const change = money ? (from !== 0 ? signedPct((diff / Math.abs(from)) * 100) : "") : `${diff > 0 ? "+" : ""}${diff}`;
  return (
    <span className="wc-delta">
      {money ? usd(from) : from} → <b>{money ? usd(to) : to}</b>
      <Icon size={14} color={color} aria-hidden="true" />
      {!flat && <span className="wc-faint">{change}</span>}
    </span>
  );
}

export default function ResultHeader({
  report, a, prev, live, onRecheck, onGoLive, canGoLive,
}: {
  report: WalletReport;
  a: Analysis;
  prev: Snapshot | null;
  live: boolean;
  onRecheck: () => void;
  onGoLive: () => void;
  canGoLive: boolean;
}) {
  const [copied, setCopied] = useState<"link" | "address" | null>(null);
  const solscan = solscanAccount(report.address);
  const copy = async (what: "link" | "address") => {
    try {
      await navigator.clipboard.writeText(what === "link" ? window.location.href : report.address);
      setCopied(what);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      // clipboard blocked: nothing to do
    }
  };

  return (
    <section className="wc-head" aria-label="About this check">
      {report.sample && <ExampleNote what="wallet" fetchedAt={report.fetchedAt} />}
      <div className="wc-head-top">
        <div className="wc-head-who">
          {report.sample ? (
            <span className="wc-tag"><Zap size={13} aria-hidden="true" /> Example: {report.sample.label}</span>
          ) : (
            <span className="wc-tag"><Check size={13} aria-hidden="true" /> Live check</span>
          )}
          <code className="wc-addr" title={report.address}>{shortAddress(report.address)}</code>
          <button type="button" className="wc-icon-btn wc-no-print" onClick={() => copy("address")} aria-label="Copy wallet address">
            {copied === "address" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          </button>
          {solscan && (
            <a className="wc-icon-btn wc-no-print" href={solscan} target="_blank" rel="noopener noreferrer" aria-label="Open this wallet on Solscan">
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          )}
        </div>
        <div className="wc-actions wc-no-print">
          {live ? (
            <button type="button" className="wc-btn" onClick={onRecheck}><RefreshCw size={14} aria-hidden="true" /> Check again</button>
          ) : (
            canGoLive && <button type="button" className="wc-btn" onClick={onGoLive}><RefreshCw size={14} aria-hidden="true" /> Check it live now</button>
          )}
          <button type="button" className="wc-btn" onClick={() => copy("link")}>
            {copied === "link" ? <Check size={14} aria-hidden="true" /> : <Link2 size={14} aria-hidden="true" />}
            {copied === "link" ? "Link copied" : "Copy link to this result"}
          </button>
        </div>
      </div>

      <p className="wc-head-when">
        {report.sample
          ? <>{report.sample.blurb}</>
          : <>Fetched from the CoinGecko API at <b>{utcStamp(report.fetchedAt)}</b>.</>}
      </p>

      {prev && (
        <div className="wc-since">
          <span className="wc-since-l"><History size={14} aria-hidden="true" /> Since your check on {utcStamp(prev.at)}:</span>
          <span>Score <Delta from={prev.score} to={a.score} /></span>
          <span>On screen <Delta from={prev.screenUsd} to={a.screenUsd} money /></span>
          <span>If sold today <Delta from={prev.cashOutUsd} to={a.cashOutUsd} money /></span>
        </div>
      )}

      {report.notes.length > 0 && (
        <ul className="wc-notes">
          {report.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
    </section>
  );
}
