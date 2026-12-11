"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check, LoaderCircle, PartyPopper } from "lucide-react";
import { nameList, type Analysis } from "@/lib/analyze";
import { METHOD } from "@/lib/audit";
import { pct, plural, usd, utcStamp } from "@/lib/format";
import { alsoOnExchanges, roundedPoints, splitFix } from "@/lib/present";
import type { Source, SourceId } from "@/lib/types";
import Src from "./Src";

/** What a live check is doing, step by step (timed: the server answers all at once). */
export function LoadingSteps({ steps }: { steps: string[] }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, steps.length - 1)), 1700);
    return () => clearInterval(t);
  }, [steps.length]);
  return (
    <ol className="wc-steps" aria-live="polite">
      {steps.map((s, i) => (
        <li key={s} className={i < step ? "is-done" : i === step ? "is-now" : ""}>
          {i < step ? <Check size={14} aria-hidden="true" /> : i === step ? <LoaderCircle size={14} className="wc-spin" aria-hidden="true" /> : <span className="wc-dot" aria-hidden="true" />}
          {s}
        </li>
      ))}
    </ol>
  );
}

export function Stat({ label, value, sub, src }: { label: string; value: string; sub?: ReactNode; src?: SourceId[] }) {
  return (
    <div className="wc-stat">
      <div className="wc-stat-l">{label} {src && <Src ids={src} />}</div>
      <div className="wc-stat-v">{value}</div>
      {sub && <div className="wc-stat-d">{sub}</div>}
    </div>
  );
}

// ---------- What it's really worth ----------

export function MoneySection({ a }: { a: Analysis }) {
  const exitSrc = [...new Set(a.rows.flatMap((r) => r.exit.src))];
  const drags = a.rows
    .filter((r) => r.exit.basis === "pools" || r.exit.basis === "none")
    .map((r) => ({ r, lost: r.value - (r.exit.proceedsUsd ?? 0) }))
    .filter((x) => x.lost >= Math.max(1, a.screenUsd * 0.002))
    .sort((x, y) => y.lost - x.lost)
    .slice(0, 4);
  const exchanges = alsoOnExchanges(a);
  const unknownPct = (a.unknownExitUsd / a.screenUsd) * 100;

  return (
    <section className="wc-section" aria-labelledby="money-h">
      <h2 id="money-h" className="wc-h2">What it&apos;s really worth</h2>
      <p className="wc-lead">
        The value on screen assumes you could sell everything at today&apos;s price. Selling a lot at once pushes the
        price down, so we measured how much SOL and dollar coins are actually waiting to buy each coin.
      </p>
      <div className="wc-stats">
        <Stat label="Value on screen" value={usd(a.screenUsd)} src={[a.balancesSrc]} />
        <Stat label="Likely cash if you sold everything today" value={usd(a.cashOutUsd)} sub={`${pct(100 - a.haircutPct)} of the screen value`} src={exitSrc} />
        <Stat label="Lost to the price slide" value={usd(a.haircutUsd)} sub={`${pct(a.haircutPct, 1)} of the screen value`} src={exitSrc} />
      </div>

      {drags.length > 0 ? (
        <div className="wc-box">
          <h3 className="wc-h3">Where the money gets lost</h3>
          <ul className="wc-drags">
            {drags.map(({ r, lost }) => {
              const kept = r.value > 0 ? Math.max(0, Math.min(100, ((r.exit.proceedsUsd ?? 0) / r.value) * 100)) : 0;
              return (
                <li key={r.h.address}>
                  <div className="wc-drag-top">
                    <b>{r.h.symbol}</b>
                    <span>{usd(r.value)} on screen → about <b>{usd(r.exit.proceedsUsd)}</b> if sold at once</span>
                  </div>
                  <span className="wc-meter" role="img" aria-label={`Keeps about ${pct(kept)} of its value if sold at once`}>
                    <span style={{ width: `${kept}%` }} />
                  </span>
                  <p>
                    {r.exit.basis === "none"
                      ? "We found nobody buying it with SOL or dollar coins, so it may not be sellable at all."
                      : <>About {usd(r.exit.buyerUsd)} is waiting to buy it, so selling it all at once would lose about {usd(lost)} ({pct(r.exit.slidePct)}). Selling in pieces of {usd(r.exit.safeChunkUsd)} or less keeps each sale&apos;s slide under 1%.</>}
                    {" "}<Src ids={r.exit.src} />
                  </p>
                </li>
              );
            })}
          </ul>
          {exchanges.rows.length > 0 && (
            <p className="wc-note">
              {nameList(exchanges.rows.map((r) => r.h.symbol), 5)} also {exchanges.rows.length === 1 ? "trades" : "trade"} on big
              exchanges (about {usd(exchanges.volumeUsd, { compact: true })} a day in total, according to CoinGecko). Those markets
              aren&apos;t part of this estimate, which only counts Solana trading pools, so selling there could lose less.{" "}
              <Src ids={exchanges.rows.map((r) => r.h.market?.src)} />
            </p>
          )}
        </div>
      ) : (
        <p className="wc-note">Every coin we checked could be sold at about its screen price.</p>
      )}
      {unknownPct >= 1 && (
        <p className="wc-note">
          {usd(a.unknownExitUsd)} ({pct(unknownPct)}) is in coins we didn&apos;t check in detail, so it&apos;s counted at its screen value.
        </p>
      )}
    </section>
  );
}

// ---------- Why it scored N ----------

export function ScoreSection({ a }: { a: Analysis }) {
  const shown = roundedPoints(a.parts, a.score);
  return (
    <section className="wc-section" aria-labelledby="score-h">
      <h2 id="score-h" className="wc-h2">Why it scored {a.score} out of 100</h2>
      <p className="wc-lead">Five plain checks add up to the score. The longer the bar, the better.</p>
      <ul className="wc-meters">
        {a.parts.map((p, i) => (
          <li key={p.id} className="wc-meter-row">
            <span className="wc-meter-name">{p.label}</span>
            <span className="wc-meter" role="img" aria-label={`${shown[i]} of ${p.max} points`}>
              <span style={{ width: `${(p.points / p.max) * 100}%` }} />
            </span>
            <span className="wc-meter-fig">{shown[i]}<small> / {p.max}</small></span>
            <p className="wc-meter-why">{p.why} <Src ids={p.src} /></p>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- What to do next ----------

export function FixesSection({ fixes, rulesOn }: { fixes: string[]; rulesOn: number }) {
  return (
    <section className="wc-section" aria-labelledby="fix-h">
      <h2 id="fix-h" className="wc-h2">What to do next</h2>
      {fixes.length === 0 ? (
        <p className="wc-box wc-good">
          <PartyPopper size={16} color="var(--ok)" aria-hidden="true" />
          {rulesOn > 0 ? "Nothing to fix: this wallet passes all your rules." : "Switch on some rules below to get advice."}
        </p>
      ) : (
        <ol className="wc-fixes">
          {fixes.map((f, i) => {
            const { rule, text } = splitFix(f);
            return (
              <li key={f}>
                <span className="wc-fix-n" aria-hidden="true">{i + 1}</span>
                <div>
                  {rule && <b>To pass &ldquo;{rule}&rdquo;</b>}
                  <p>{text}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

// ---------- How we worked this out ----------

export function MethodSection({ report, steps = METHOD, what = "wallet" }: { report: { sources: Source[] }; steps?: { title: string; text: string }[]; what?: string }) {
  return (
    <section className="wc-section" aria-labelledby="method-h">
      <h2 id="method-h" className="wc-h2">How we worked this out</h2>
      <p className="wc-lead">
        Every number above is calculated from CoinGecko API data in this order. No AI writes the explanations: they come
        from fixed rules, so the same {what} always gets the same answer.
      </p>
      <div className="wc-method">
        {steps.map((m) => (
          <div key={m.title}>
            <h3>{m.title}</h3>
            <p>{m.text}</p>
          </div>
        ))}
      </div>
      <details className="wc-sources" id="sources">
        <summary>Sources: {plural(report.sources.length, "CoinGecko API call")} behind this check</summary>
        <div className="wc-table-w">
          <table className="wc-table wc-table-sm">
            <thead>
              <tr><th scope="col">Data</th><th scope="col">Endpoint</th><th scope="col">Fetched</th></tr>
            </thead>
            <tbody>
              {report.sources.map((s) => (
                <tr key={s.id}>
                  <td>{s.label}</td>
                  <td><code>{s.endpoint}</code></td>
                  <td className="wc-nowrap">{utcStamp(s.fetchedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
