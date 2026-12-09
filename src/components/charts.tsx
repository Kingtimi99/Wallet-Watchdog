"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { dayLabel, price } from "@/lib/format";

type Closes = [number, number][]; // [unix seconds, USD], oldest first

const isoDay = (unix: number) => new Date(unix * 1000).toISOString().slice(0, 10);

function scales(closes: Closes, w: number, h: number, pad: { l: number; r: number; t: number; b: number }) {
  const x0 = closes[0][0];
  const x1 = closes[closes.length - 1][0];
  const ys = closes.map((c) => c[1]);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const sx = (x: number) => pad.l + ((x - x0) / (x1 - x0 || 1)) * (w - pad.l - pad.r);
  const sy = (y: number) => h - pad.b - ((y - lo) / (hi - lo || 1)) * (h - pad.t - pad.b);
  return { sx, sy, lo, hi };
}

/** A tiny trend line for table rows: de-emphasised line, accent dot for today. */
export function Sparkline({ closes, label }: { closes: Closes | null | undefined; label: string }) {
  if (!closes || closes.length < 2) return <span className="wc-faint">—</span>;
  const W = 72;
  const H = 22;
  const { sx, sy } = scales(closes, W, H, { l: 3, r: 4, t: 3, b: 3 });
  const d = closes.map((c, i) => `${i ? "L" : "M"}${sx(c[0]).toFixed(1)},${sy(c[1]).toFixed(1)}`).join("");
  const last = closes[closes.length - 1];
  return (
    <svg className="wc-spark" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <path d={d} fill="none" stroke="var(--faint)" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={sx(last[0])} cy={sy(last[1])} r="2.5" fill="var(--acc)" />
    </svg>
  );
}

/** 90 days of daily prices with a crosshair that snaps to the nearest day (mouse, touch or arrow keys). */
export function PriceChart({ closes, symbol }: { closes: Closes; symbol: string }) {
  const [at, setAt] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  if (closes.length < 2) return null;

  const W = 560;
  const H = 150;
  const pad = { l: 6, r: 6, t: 12, b: 10 };
  const { sx, sy, lo, hi } = scales(closes, W, H, pad);
  const line = closes.map((c, i) => `${i ? "L" : "M"}${sx(c[0]).toFixed(1)},${sy(c[1]).toFixed(1)}`).join("");
  const area = `${line}L${sx(closes[closes.length - 1][0]).toFixed(1)},${H - pad.b}L${sx(closes[0][0]).toFixed(1)},${H - pad.b}Z`;
  const last = closes.length - 1;
  const shown = at ?? last;
  const point = closes[shown];

  const nearest = (clientX: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const x = ((clientX - rect.left) / rect.width) * W;
    let best = 0;
    for (let i = 1; i < closes.length; i++) if (Math.abs(sx(closes[i][0]) - x) < Math.abs(sx(closes[best][0]) - x)) best = i;
    setAt(best);
  };
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, Home: -closes.length, End: closes.length } as Record<string, number>;
    if (!(e.key in step)) return;
    e.preventDefault();
    setAt(Math.min(last, Math.max(0, (at ?? last) + step[e.key])));
  };

  return (
    <figure className="wc-chart">
      <figcaption className="wc-chart-read" aria-live="polite">
        <b>{price(point[1])}</b>
        <span>{at === null ? `today (${dayLabel(isoDay(point[0]))})` : dayLabel(isoDay(point[0]))}</span>
      </figcaption>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        tabIndex={0}
        aria-label={`${symbol} price, last ${closes.length} days. Use the arrow keys to read each day.`}
        onPointerMove={(e: PointerEvent) => nearest(e.clientX)}
        onPointerDown={(e: PointerEvent) => nearest(e.clientX)}
        onPointerLeave={() => setAt(null)}
        onKeyDown={onKey}
        onBlur={() => setAt(null)}
      >
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d={area} fill="var(--s1)" opacity="0.1" />
        <path d={line} fill="none" stroke="var(--s1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {at !== null && (
          <line x1={sx(point[0])} x2={sx(point[0])} y1={pad.t - 6} y2={H - pad.b} stroke="var(--mute)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        )}
        <circle cx={sx(point[0])} cy={sy(point[1])} r="4.5" fill="var(--s1)" stroke="var(--card1)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="wc-chart-axis">
        <span>{dayLabel(isoDay(closes[0][0]))}</span>
        <span>High {price(hi)} · Low {price(lo)}</span>
        <span>{dayLabel(isoDay(closes[last][0]))}</span>
      </div>
      <details className="wc-tableview">
        <summary>Show prices as a table</summary>
        <div className="wc-tableview-scroll">
          <table>
            <thead>
              <tr><th scope="col">Day (00:00 UTC)</th><th scope="col">Price</th></tr>
            </thead>
            <tbody>
              {[...closes].reverse().map(([t, p]) => (
                <tr key={t}><td>{dayLabel(isoDay(t))} {isoDay(t).slice(0, 4)}</td><td>{price(p)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
