"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, OctagonAlert, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { afterDrop, type Analysis, type Status } from "@/lib/analyze";
import { dayLabel, pct, stampDate, usd, utcStamp } from "@/lib/format";
import { topFlags } from "@/lib/present";
import Src from "./Src";
import Stamp, { type StampTone } from "./Stamp";

export const STATUS: Record<Status, { label: string; color: string; Icon: LucideIcon; stamp: string; tone: StampTone }> = {
  healthy: { label: "Healthy", color: "var(--ok)", Icon: ShieldCheck, stamp: "SAFE", tone: "ok" },
  attention: { label: "Needs attention", color: "var(--warn)", Icon: TriangleAlert, stamp: "WATCH", tone: "warn" },
  risk: { label: "At risk", color: "var(--bad)", Icon: OctagonAlert, stamp: "DANGER", tone: "bad" },
};

/** Eases a number towards its target (skipped when the reader prefers less motion). */
function useCountUp(target: number, ms = 800): number {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    const t0 = performance.now();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const step = (t: number) => {
      const p = still ? 1 : Math.min(1, (t - t0) / ms);
      const v = start + (target - start) * (1 - Math.pow(1 - p, 3));
      from.current = v;
      setValue(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

export default function HealthCard({ a, fetchedAt }: { a: Analysis; fetchedAt: string }) {
  const [drop, setDrop] = useState(30);
  const sliderId = useId();
  const shown = useCountUp(a.score);
  const st = STATUS[a.status];
  const cashShare = a.screenUsd > 0 ? Math.min(100, (a.cashOutUsd / a.screenUsd) * 100) : 0;
  const flags = topFlags(a);
  const exitSrc = [...new Set(a.rows.flatMap((r) => r.exit.src))];
  const left = afterDrop(a, drop);

  return (
    <section className="wc-card wc-slip" aria-label="Wallet health summary">
      <div className="wc-slip-top">
        <span>Wallet health</span>
        <span>{utcStamp(fetchedAt)}</span>
      </div>

      <div className="wc-slip-main">
        <div className="wc-scoreblock" role="img" aria-label={`Health score ${a.score} out of 100: ${st.label}`}>
          <div className="wc-score-row" aria-hidden="true">
            <span className="wc-score">{Math.round(shown)}</span>
            <span className="wc-score-of">/100</span>
          </div>
          <div className="wc-gauge" aria-hidden="true">
            <span className="wc-gauge-z is-bad" style={{ width: "50%" }} />
            <span className="wc-gauge-z is-warn" style={{ width: "25%" }} />
            <span className="wc-gauge-z is-ok" style={{ width: "25%" }} />
            <span className="wc-gauge-m" style={{ left: `${Math.min(100, Math.max(0, shown))}%` }} />
          </div>
          <div className="wc-gauge-l" aria-hidden="true">Health score</div>
        </div>
        <Stamp
          key={`${a.status}-${fetchedAt}`} word={st.stamp} tone={st.tone} top="Wallet Watchdog" bottom={stampDate(fetchedAt)}
          label={`Verdict: ${st.label}`}
        />
      </div>

      <h2 className="wc-card-h">{a.headline}</h2>
      <p className="wc-card-s">{a.summary}</p>

      <div className="wc-tear" aria-hidden="true" />

      <div className="wc-cash">
        <div className="wc-cash-l">
          If you sold everything today <Src ids={exitSrc} />
        </div>
        <div className="wc-cash-v">
          <b>{usd(a.cashOutUsd)}</b> <span>of {usd(a.screenUsd)} on screen</span>
        </div>
        <div className="wc-meter" role="img" aria-label={`You would get about ${pct(cashShare)} of the screen value`}>
          <span style={{ width: `${cashShare}%` }} />
        </div>
      </div>

      <ul className="wc-flags">
        {flags.length === 0 ? (
          <li><Check size={15} color="var(--ok)" aria-hidden="true" /> No red flags in the coins we checked</li>
        ) : (
          flags.slice(0, 2).map((f) => (
            <li key={f.title}>
              <TriangleAlert size={15} color="var(--bad)" aria-hidden="true" />
              <span><b>{f.names}</b>: {f.title}</span>
            </li>
          ))
        )}
        {flags.length > 2 && <li className="wc-faint">and {flags.length - 2} more below</li>}
      </ul>

      <div className="wc-bd">
        <label className="l" htmlFor={sliderId}>
          <span>If prices fell {drop}%</span>
          <span>dollar coins hold steady</span>
        </label>
        <div className="v">
          {usd(left)} <small>{drop > 0 ? `(${usd(left - a.screenUsd)})` : ""}</small>
        </div>
        <input
          id={sliderId} type="range" min={0} max={90} step={5} value={drop}
          onChange={(e) => setDrop(Number(e.target.value))}
          aria-valuetext={`Prices down ${drop}%: about ${usd(left)} left`}
        />
        {a.badDay && (
          <p className="wc-bd-real">
            Worst day of the last 90, <b>{dayLabel(a.badDay.date)}</b>: <b>-{pct(a.badDay.lossPct, 1)}</b> ({usd(a.badDay.lossUsd)}). <Src ids={a.badDay.src} />
          </p>
        )}
      </div>
    </section>
  );
}
