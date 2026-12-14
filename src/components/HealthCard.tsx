"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronRight, CircleCheck, OctagonAlert, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { afterDrop, type Analysis, type Row, type Status } from "@/lib/analyze";
import { dayLabel, pct, usd, utcStamp } from "@/lib/format";
import { roundedPoints } from "@/lib/present";
import { shortAddress } from "@/lib/tokens";
import Avatar from "./Avatar";
import { ValueChart } from "./charts";
import Src from "./Src";

export const STATUS: Record<Status, { label: string; color: string; Icon: LucideIcon; tone: Tone }> = {
  healthy: { label: "Healthy", color: "var(--ok)", Icon: ShieldCheck, tone: "ok" },
  attention: { label: "Needs attention", color: "var(--warn)", Icon: TriangleAlert, tone: "warn" },
  risk: { label: "At risk", color: "var(--bad)", Icon: OctagonAlert, tone: "bad" },
};

export type Tone = "ok" | "warn" | "bad" | "none";

/** A small status label with a dot, e.g. "At risk". */
export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`wc-chip is-${tone}`}>{children}</span>;
}

/** Eases a number towards its target (skipped when the reader prefers less motion). */
export function useCountUp(target: number, ms = 900): number {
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

// ---------- the gauge ----------

const R = 80;
const at = (v: number, r = R) => {
  const a = Math.PI * (1 - v / 100);
  return [100 + r * Math.cos(a), 100 - r * Math.sin(a)];
};
const arc = (v0: number, v1: number) => {
  const [x0, y0] = at(v0);
  const [x1, y1] = at(v1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

/** A half-dial from 0 to 100 with the three zones the score uses, and a needle that swings to the score. */
export function Gauge({ score, status }: { score: number; status: Status }) {
  const shown = useCountUp(score);
  const st = STATUS[status];
  return (
    <div className="wc-gauge" role="img" aria-label={`Health score ${score} out of 100: ${st.label}`}>
      <svg viewBox="0 0 200 112" aria-hidden="true">
        <path d={arc(0.6, 49.4)} className="wc-gz is-bad" />
        <path d={arc(50.6, 74.4)} className="wc-gz is-warn" />
        <path d={arc(75.6, 99.4)} className="wc-gz is-ok" />
        {[0, 25, 50, 75, 100].map((v) => {
          const [x0, y0] = at(v, R - 13);
          const [x1, y1] = at(v, R - 18);
          return <line key={v} x1={x0} y1={y0} x2={x1} y2={y1} className="wc-gtick" />;
        })}
        <g style={{ transform: `rotate(${(shown * 1.8 - 90).toFixed(2)}deg)`, transformOrigin: "100px 100px" }}>
          <path d="M100 30 L104 100 L96 100 Z" className="wc-gneedle" />
        </g>
        <circle cx="100" cy="100" r="7" className="wc-ghub" />
      </svg>
      <div className="wc-gauge-n" aria-hidden="true">
        <b>{Math.round(shown)}</b>
        <span style={{ color: st.color }}>{st.label}</span>
      </div>
      <div className="wc-gauge-l" aria-hidden="true"><span>0 · At risk</span><span>Healthy · 100</span></div>
    </div>
  );
}

// ---------- the watch list ----------

type Tab = "flags" | "hard" | "top";

function WatchRow({ r, side, sub, extra }: { r: Row; side: ReactNode; sub: ReactNode; extra?: string }) {
  return (
    <li>
      <Avatar symbol={r.h.symbol} size={28} />
      <span className="wc-ov-name">
        <b>{r.h.symbol}{extra && <span className="wc-ov-addr">{extra}</span>}</b>
        <small>{sub}</small>
      </span>
      <span className="wc-ov-num">{side}</span>
    </li>
  );
}

function WatchList({ a }: { a: Analysis }) {
  const flagged = a.rows
    .map((r) => ({ r, bad: r.flags.filter((f) => f.level === "bad") }))
    .filter((x) => x.bad.length > 0);
  const hard = a.rows
    .filter((r) => (r.exit.basis === "pools" || r.exit.basis === "none") && r.value > 0)
    .map((r) => ({ r, lost: r.value - (r.exit.proceedsUsd ?? 0) }))
    .filter((x) => x.lost >= Math.max(1, a.screenUsd * 0.002))
    .sort((x, y) => y.lost - x.lost);
  const first: Tab = flagged.length ? "flags" : hard.length ? "hard" : "top";
  const [tab, setTab] = useState<Tab>(first);
  // Short lists are topped up with the biggest holdings, so the card is never half empty.
  const shownRows = tab === "flags" ? Math.min(5, flagged.length) + (a.bait.length ? 1 : 0) : tab === "hard" ? Math.min(5, hard.length) : 6;
  const listed = new Set((tab === "flags" ? flagged.slice(0, 5).map((x) => x.r) : tab === "hard" ? hard.slice(0, 5).map((x) => x.r) : []).map((r) => r.h.address));
  const filler = tab === "top" ? [] : a.rows.filter((r) => !listed.has(r.h.address)).slice(0, Math.max(0, 4 - shownRows));
  const biggest = (r: Row) => (
    <WatchRow key={r.h.address} r={r} sub={r.h.name}
      side={<>{usd(r.value)}<small className="wc-faint">{pct(r.pct, r.pct < 10 ? 1 : 0)} of wallet</small></>} />
  );
  const twice = (sym: string) => flagged.filter((x) => x.r.h.symbol === sym).length > 1;
  const tabs: { id: Tab; label: string; n?: number }[] = [
    { id: "flags", label: "Red flags", n: flagged.length + a.bait.length },
    { id: "hard", label: "Hard to sell", n: hard.length },
    { id: "top", label: "Biggest" },
  ];

  return (
    <section className="wc-card wc-ov-list" aria-label="Watch list">
      <div className="wc-ov-h">
        <h2>Watch list</h2>
        <a href="#hold-h" className="wc-more-link">All coins <ChevronRight size={14} aria-hidden="true" /></a>
      </div>
      <div className="wc-tabs" role="tablist" aria-label="Watch list">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}{t.n !== undefined && <span className={`wc-tab-n ${t.n > 0 && t.id !== "top" ? "is-on" : ""}`}>{t.n}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === "flags" && (
          <>
            {a.bait.length > 0 && (
              <p className="wc-ov-bait"><b>{plural(a.bait.length, "scam-bait token")}.</b> Never visit the sites in their names.</p>
            )}
            {flagged.length === 0 ? (
              <p className="wc-ov-empty"><CircleCheck size={16} color="var(--ok)" aria-hidden="true" /> No red flags in the coins we checked.</p>
            ) : (
              <ul className="wc-ov-rows">
                {flagged.slice(0, 5).map(({ r, bad }) => (
                  <WatchRow key={r.h.address} r={r} extra={twice(r.h.symbol) ? shortAddress(r.h.address) : undefined}
                    sub={<>{bad[0].title}{bad.length > 1 ? ` +${bad.length - 1}` : ""}</>} side={usd(r.value)} />
                ))}
              </ul>
            )}
          </>
        )}
        {tab === "hard" && (hard.length === 0 ? (
          <p className="wc-ov-empty"><CircleCheck size={16} color="var(--ok)" aria-hidden="true" /> Everything sells at close to full value.</p>
        ) : (
          <ul className="wc-ov-rows">
            {hard.slice(0, 5).map(({ r }) => (
              <WatchRow key={r.h.address} r={r} sub={<>{usd(r.value)} on screen</>}
                side={<>{r.exit.proceedsUsd === null ? "No buyers" : usd(r.exit.proceedsUsd)}
                  {r.exit.slidePct !== null && r.exit.slidePct > 0.05 && <span className="wc-loss">{pct(r.exit.slidePct, 0)} lost if sold at once</span>}</>} />
            ))}
          </ul>
        ))}
        {tab === "top" && <ul className="wc-ov-rows">{a.rows.slice(0, 6).map(biggest)}</ul>}
        {filler.length > 0 && (
          <>
            <p className="wc-ov-sub">Your biggest coins</p>
            <ul className="wc-ov-rows">{filler.map(biggest)}</ul>
          </>
        )}
      </div>
    </section>
  );
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

// ---------- the overview ----------

/** The top of a wallet check: value over 90 days, the health dial, and a watch list. */
export default function WalletOverview({ a, fetchedAt }: { a: Analysis; fetchedAt: string }) {
  const [drop, setDrop] = useState(30);
  const sliderId = useId();
  const cashShare = a.screenUsd > 0 ? Math.min(100, (a.cashOutUsd / a.screenUsd) * 100) : 0;
  const exitSrc = [...new Set(a.rows.flatMap((r) => r.exit.src))];
  const left = afterDrop(a, drop);
  const vh = a.valueHistory;
  const points = roundedPoints(a.parts, a.score);
  const money = (n: number) => usd(n, { compact: n >= 100_000 });

  return (
    <>
      <section className="wc-card wc-ov-value" aria-label="Wallet value">
        <dl className="wc-ov-stats wc-ov-top">
          <div>
            <dt>Value on screen <Src ids={[a.balancesSrc]} /></dt>
            <dd>{usd(a.screenUsd)}</dd>
          </div>
          <div>
            <dt>If you sold it all today <Src ids={exitSrc} /></dt>
            <dd>
              {usd(a.cashOutUsd)}
              {a.screenUsd > 0 && cashShare < 99.5 && <span className="wc-dn">{pct(100 - cashShare, 1)}</span>}
              {a.screenUsd > 0 && cashShare >= 99.5 && <span className="wc-full">about full price</span>}
            </dd>
          </div>
        </dl>

        {vh ? (
          <>
            <div className="wc-ov-ch">
              <span>Your coins today, priced over the last {vh.points.length} days <Src ids={vh.src} /></span>
              {vh.coveragePct < 99.5 && <span className="wc-faint">{pct(100 - vh.coveragePct, 0)} held flat (no history)</span>}
            </div>
            <ValueChart
              points={vh.points} format={money} label={`Value of today's coins over the last ${vh.points.length} days`}
              mark={a.badDay ? { day: a.badDay.date, text: `Worst day: -${pct(a.badDay.lossPct, 1)}` } : null}
            />
          </>
        ) : (
          <p className="wc-ov-empty">Not enough price history to chart this wallet.</p>
        )}

        <div className="wc-stress">
          <label htmlFor={sliderId}>If prices fell <b>{drop}%</b></label>
          <input
            id={sliderId} type="range" min={0} max={90} step={5} value={drop}
            onChange={(e) => setDrop(Number(e.target.value))}
            aria-valuetext={`Prices down ${drop}%: about ${usd(left)} left`}
          />
          <span className="wc-stress-v">{usd(left)} {drop > 0 && <span className="wc-dn">{usd(a.screenUsd - left)}</span>}</span>
        </div>
        <p className="wc-ov-when">
          {a.badDay && <>Worst day: <b>{dayLabel(a.badDay.date)}</b>, <span className="wc-dn">{pct(a.badDay.lossPct, 1)}</span> ({usd(a.badDay.lossUsd)}) <Src ids={a.badDay.src} /> · </>}
          {a.stableUsd >= 1 && <>Dollar coins hold steady · </>}Checked {utcStamp(fetchedAt)}
        </p>
      </section>

      <section className="wc-card wc-ov-health" aria-label="Wallet health">
        <div className="wc-ov-h">
          <h2>Health score</h2>
          <a href="#score-h" className="wc-more-link">Why <ChevronRight size={14} aria-hidden="true" /></a>
        </div>
        <Gauge score={a.score} status={a.status} />
        <p className="wc-ov-say"><b>{a.headline}.</b> {a.summary}</p>
        <ul className="wc-parts">
          {a.parts.map((p, i) => {
            const f = p.max > 0 ? p.points / p.max : 0;
            return (
              <li key={p.id}>
                <span>{p.label}</span>
                <span className="wc-parts-bar" aria-hidden="true"><span style={{ width: `${f * 100}%`, background: f >= 0.75 ? "var(--ok)" : f >= 0.4 ? "var(--warn)" : "var(--bad)" }} /></span>
                <b>{points[i]}<small>/{p.max}</small></b>
              </li>
            );
          })}
        </ul>
      </section>

      <WatchList a={a} />
    </>
  );
}
