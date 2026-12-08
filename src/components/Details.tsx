"use client";

import { useState } from "react";
import { COMFORTS, type ComfortId, type Sellability } from "@/lib/types";
import type { Analysis } from "@/lib/analyze";

const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n < 100 ? 2 : 0 });

const SELL: Record<Sellability, string> = {
  easy: "Easy to sell",
  moderate: "Somewhat hard to sell",
  hard: "Hard to sell",
  unknown: "Not enough data",
};

type Props = {
  analysis: Analysis;
  comfort: ComfortId;
  onComfort: (id: ComfortId) => void;
  meta: { source: string; fetchedAt: string; sample: boolean; analysed: number; total: number };
};

export default function Details({ analysis: a, comfort, onComfort, meta }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const [full, setFull] = useState(false);

  const dot = a.status === "healthy" ? "var(--ok)" : a.status === "attention" ? "var(--warn)" : "var(--bad)";
  const bigPct = a.biggest && !a.biggest.steady ? a.biggest.pct : 0;

  return (
    <section className="wc-section" id="details">
      <h2 className="wc-h2">Your checkup</h2>

      <div className="wc-verdict">
        <div className="h"><span className="wc-dot" style={{ background: dot }} />{a.headline}</div>
        <div className="s">{a.summary} About {usd(a.totalUsd)} counted in total.</div>
      </div>

      <div className="wc-muted" style={{ marginBottom: 6 }}>How comfortable are you with risk?</div>
      <div className="wc-chips">
        {COMFORTS.map((c) => (
          <button key={c.id} className={`wc-ch ${comfort === c.id ? "on" : ""}`} onClick={() => { onComfort(c.id); setOpen(null); }}>
            {c.label}
          </button>
        ))}
      </div>

      <h3 className="wc-h2" style={{ fontSize: 16 }}>Where your money is</h3>
      <div className="wc-stack">
        <div style={{ width: `${bigPct}%`, background: "#4F8EE0" }} />
        <div style={{ width: `${a.steadyPct}%`, background: "var(--ok)" }} />
        <div style={{ flex: 1, background: "var(--warn)" }} />
      </div>
      <div className="wc-legend">
        <span><span className="wc-dot" style={{ background: "#4F8EE0" }} />{a.biggest && !a.biggest.steady ? a.biggest.symbol : "Biggest coin"}</span>
        <span><span className="wc-dot" style={{ background: "var(--ok)" }} />Steady money (stablecoins)</span>
        <span><span className="wc-dot" style={{ background: "var(--warn)" }} />Everything else</span>
      </div>

      <h3 className="wc-h2" style={{ fontSize: 16 }}>Things to know</h3>
      {a.concerns.length === 0 && (
        <div className="wc-concern"><p className="wc-muted">Nothing to flag at this comfort level. Try &quot;Play it safe&quot; for a stricter check.</p></div>
      )}
      {a.concerns.map((c) => (
        <div className="wc-concern" key={c.id}>
          <div className="t">
            <span className="wc-dot" style={{ background: c.level === "bad" ? "var(--bad)" : "var(--warn)" }} />
            {c.title}
          </div>
          <p className="wc-muted">{c.text}</p>
          {open === c.id ? (
            <p className="wc-muted" style={{ color: "var(--tx)" }}>{c.tip}</p>
          ) : (
            <button className="wc-link" style={{ marginTop: 6 }} onClick={() => setOpen(c.id)}>
              What do people do about this?
            </button>
          )}
        </div>
      ))}

      <button className="wc-link" onClick={() => setFull(!full)}>{full ? "Hide details" : "See full details"}</button>
      {full && (
        <>
          <div className="wc-rows">
            {a.main.map((r, i) => (
              <div className="wc-row" key={i}>
                <span style={{ flex: 1 }}>{r.symbol}</span>
                <span>{usd(r.valueUsd)}</span>
                <span style={{ width: 130, textAlign: "right" }}>{SELL[r.sellability]}</span>
              </div>
            ))}
            {a.tinyCount > 0 && (
              <div className="wc-row">
                <span style={{ flex: 1 }}>{a.tinyCount} tiny tokens</span>
                <span>{usd(a.tinyUsd)} total</span>
                <span style={{ width: 130, textAlign: "right" }}>Mostly hard to sell</span>
              </div>
            )}
            {a.unknownCount > 0 && (
              <div className="wc-row">
                <span style={{ flex: 1 }}>{a.unknownCount} unidentified</span>
                <span>no price found</span>
                <span style={{ width: 130, textAlign: "right" }}>Unknown</span>
              </div>
            )}
          </div>
          <p className="wc-muted" style={{ marginTop: 8 }}>
            {meta.sample
              ? "This is sample data to show how the checkup works."
              : `Source: ${meta.source}. Fetched ${new Date(meta.fetchedAt).toUTCString()}.`}{" "}
            {meta.total > meta.analysed ? `This wallet has ${meta.total} holdings; we analysed the ${meta.analysed} largest. ` : ""}
            Hard to sell is an estimate based on how much each coin trades, not a guaranteed price.
          </p>
        </>
      )}
    </section>
  );
}