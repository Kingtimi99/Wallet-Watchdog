"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, OctagonAlert, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { afterDrop, type Analysis, type Status } from "@/lib/analyze";
import { dayLabel, pct, usd } from "@/lib/format";
import { topFlags } from "@/lib/present";
import Src from "./Src";

export const STATUS: Record<Status, { label: string; color: string; Icon: LucideIcon }> = {
  healthy: { label: "Healthy", color: "var(--ok)", Icon: ShieldCheck },
  attention: { label: "Needs attention", color: "var(--warn)", Icon: TriangleAlert },
  risk: { label: "At risk", color: "var(--bad)", Icon: OctagonAlert },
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

export default function HealthCard({ a }: { a: Analysis }) {
  const [drop, setDrop] = useState(30);
  const sliderId = useId();
  const shown = useCountUp(a.score);
  const st = STATUS[a.status];
  const R = 50;
  const C = 2 * Math.PI * R;
  const cashShare = a.screenUsd > 0 ? Math.min(100, (a.cashOutUsd / a.screenUsd) * 100) : 0;
  const flags = topFlags(a);
  const exitSrc = [...new Set(a.rows.flatMap((r) => r.exit.src))];
  const left = afterDrop(a, drop);

  return (
    <section className="wc-card" aria-label="Wallet health summary">
      <div className="wc-card-top">
        <span className="wc-status">
          <st.Icon size={15} color={st.color} aria-hidden="true" />
          {st.label}
        </span>
        <span className="wc-faint">Wallet health</span>
      </div>

      <div className="wc-card-main">
        <div className="wc-ring" role="img" aria-label={`Health score ${a.score} out of 100: ${st.label}`}>
          <svg viewBox="0 0 120 120" width="124" height="124" aria-hidden="true">
            <circle cx="60" cy="60" r={R} fill="none" strokeWidth="10" style={{ stroke: `color-mix(in srgb, ${st.color} 20%, transparent)` }} />
            <circle
              cx="60" cy="60" r={R} fill="none" strokeWidth="10" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0.005, shown / 100))}
              transform="rotate(-90 60 60)" style={{ stroke: st.color }}
            />
          </svg>
          <div className="wc-ring-n" aria-hidden="true">
            <span className="wc-score">{Math.round(shown)}</span>
            <span className="wc-score-of">out of 100</span>
          </div>
        </div>
        <div>
          <h2 className="wc-card-h">{a.headline}</h2>
          <p className="wc-card-s">{a.summary}</p>
        </div>
      </div>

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
        {flags.length > 2 && <li className="wc-faint">and {flags.length - 2} more red flags in the coin list below</li>}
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
            Worst real day in the last 90: on <b>{dayLabel(a.badDay.date)}</b> this mix would have lost{" "}
            <b>{pct(a.badDay.lossPct, 1)}</b> ({usd(a.badDay.lossUsd)}). <Src ids={a.badDay.src} />
          </p>
        )}
      </div>
    </section>
  );
}
