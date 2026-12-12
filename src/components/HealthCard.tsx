"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronRight, CircleCheck, OctagonAlert, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { afterDrop, type Analysis, type Status } from "@/lib/analyze";
import { dayLabel, pct, usd, utcStamp } from "@/lib/format";
import { shortAddress } from "@/lib/tokens";
import Avatar from "./Avatar";
import Src from "./Src";

export const STATUS: Record<Status, { label: string; color: string; Icon: LucideIcon; tone: Tone }> = {
  healthy: { label: "Healthy", color: "var(--ok)", Icon: ShieldCheck, tone: "ok" },
  attention: { label: "Needs attention", color: "var(--warn)", Icon: TriangleAlert, tone: "warn" },
  risk: { label: "At risk", color: "var(--bad)", Icon: OctagonAlert, tone: "bad" },
};

export type Tone = "ok" | "warn" | "bad" | "none";

/** A small status label with a dot, e.g. "At risk". */
export function Chip({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`wc-chip is-${tone}`}>{children}</span>;
}

/** Eases a number towards its target (skipped when the reader prefers less motion). */
function useCountUp(target: number, ms = 700): number {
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

/** The three cards at the top of a wallet check: health, red flags, hardest to sell. */
export default function WalletOverview({ a, fetchedAt }: { a: Analysis; fetchedAt: string }) {
  const [drop, setDrop] = useState(30);
  const sliderId = useId();
  const shown = useCountUp(a.score);
  const st = STATUS[a.status];
  const cashShare = a.screenUsd > 0 ? Math.min(100, (a.cashOutUsd / a.screenUsd) * 100) : 0;
  const exitSrc = [...new Set(a.rows.flatMap((r) => r.exit.src))];
  const left = afterDrop(a, drop);

  const flagged = a.rows
    .map((r) => ({ r, bad: r.flags.filter((f) => f.level === "bad") }))
    .filter((x) => x.bad.length > 0)
    .slice(0, 5);
  const twice = (sym: string) => flagged.filter((x) => x.r.h.symbol === sym).length > 1;
  const hard = a.rows
    .filter((r) => (r.exit.basis === "pools" || r.exit.basis === "none") && r.value > 0)
    .map((r) => ({ r, lost: r.value - (r.exit.proceedsUsd ?? 0) }))
    .filter((x) => x.lost >= Math.max(1, a.screenUsd * 0.002))
    .sort((x, y) => y.lost - x.lost)
    .slice(0, 5);

  return (
    <>
      <section className="wc-card wc-ov-main" aria-label="Wallet health summary">
        <div className="wc-ov-h">
          <span>Wallet health</span>
          <Chip tone={st.tone}>{st.label}</Chip>
        </div>
        <div className="wc-ov-score" role="img" aria-label={`Health score ${a.score} out of 100`}>
          <b aria-hidden="true">{Math.round(shown)}</b><span aria-hidden="true">/100</span>
        </div>
        <div className="wc-bar5" aria-hidden="true"><span style={{ width: `${Math.min(100, Math.max(0, shown))}%`, background: st.color }} /></div>
        <p className="wc-ov-say"><b>{a.headline}.</b> {a.summary}</p>

        <dl className="wc-ov-stats">
          <div>
            <dt>If sold today <Src ids={exitSrc} /></dt>
            <dd>
              {usd(a.cashOutUsd)}
              {a.screenUsd > 0 && cashShare < 99.5 && <span className="wc-dn">{pct(100 - cashShare, 1)}</span>}
            </dd>
          </div>
          <div>
            <dt>On screen <Src ids={[a.balancesSrc]} /></dt>
            <dd>{usd(a.screenUsd)}</dd>
          </div>
        </dl>

        <div className="wc-bd">
          <label className="l" htmlFor={sliderId}>
            <span>If prices fell {drop}%</span>
            <span>dollar coins hold steady</span>
          </label>
          <div className="v">
            {usd(left)} {drop > 0 && <span className="wc-dn">{usd(a.screenUsd - left)}</span>}
          </div>
          <input
            id={sliderId} type="range" min={0} max={90} step={5} value={drop}
            onChange={(e) => setDrop(Number(e.target.value))}
            aria-valuetext={`Prices down ${drop}%: about ${usd(left)} left`}
          />
          {a.badDay && (
            <p className="wc-bd-real">
              Worst day of the last 90: <b>{dayLabel(a.badDay.date)}</b>, <span className="wc-dn">{pct(a.badDay.lossPct, 1)}</span> ({usd(a.badDay.lossUsd)}). <Src ids={a.badDay.src} />
            </p>
          )}
        </div>
        <p className="wc-ov-when">Checked {utcStamp(fetchedAt)}</p>
      </section>

      <section className="wc-card wc-ov-list" aria-labelledby="ov-flags">
        <div className="wc-ov-h">
          <h2 id="ov-flags"><TriangleAlert size={16} aria-hidden="true" color="var(--bad)" /> Red flags</h2>
          <a href="#hold-h" className="wc-more-link">All coins <ChevronRight size={14} aria-hidden="true" /></a>
        </div>
        {a.bait.length > 0 && (
          <p className="wc-ov-bait">
            <b>{a.bait.length} scam-bait {a.bait.length === 1 ? "token" : "tokens"}.</b> Never visit the sites in their names.
          </p>
        )}
        {flagged.length === 0 ? (
          <p className="wc-ov-empty"><CircleCheck size={16} color="var(--ok)" aria-hidden="true" /> No red flags in the coins we checked.</p>
        ) : (
          <ul className="wc-ov-rows">
            {flagged.map(({ r, bad }) => (
              <li key={r.h.address}>
                <Avatar symbol={r.h.symbol} />
                <span className="wc-ov-name"><b>{r.h.symbol}{twice(r.h.symbol) && <span className="wc-ov-addr">{shortAddress(r.h.address)}</span>}</b><small>{bad[0].title}{bad.length > 1 ? ` +${bad.length - 1}` : ""}</small></span>
                <span className="wc-ov-num">{usd(r.value)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="wc-card wc-ov-list" aria-labelledby="ov-hard">
        <div className="wc-ov-h">
          <h2 id="ov-hard"><OctagonAlert size={16} aria-hidden="true" color="var(--warn)" /> Hardest to sell</h2>
          <a href="#money-h" className="wc-more-link">Details <ChevronRight size={14} aria-hidden="true" /></a>
        </div>
        {hard.length === 0 ? (
          <p className="wc-ov-empty"><CircleCheck size={16} color="var(--ok)" aria-hidden="true" /> Everything sells at close to full value.</p>
        ) : (
          <ul className="wc-ov-rows">
            {hard.map(({ r }) => (
              <li key={r.h.address}>
                <Avatar symbol={r.h.symbol} />
                <span className="wc-ov-name"><b>{r.h.symbol}</b><small>{usd(r.value)} on screen</small></span>
                <span className="wc-ov-num">
                  {r.exit.proceedsUsd === null ? "No buyers" : usd(r.exit.proceedsUsd)}
                  {r.exit.slidePct !== null && r.exit.slidePct > 0.05 && <span className="wc-dn">{pct(r.exit.slidePct, 1)}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
