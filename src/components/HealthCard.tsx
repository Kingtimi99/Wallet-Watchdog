"use client";

import { useEffect, useRef, useState } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { badDay, type Analysis } from "@/lib/analyze";

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const COLOR = { healthy: "var(--ok)", attention: "var(--warn)", risk: "var(--bad)" } as const;
const LABEL = { healthy: "Healthy", attention: "Needs attention", risk: "At risk" } as const;

export default function HealthCard({ analysis }: { analysis: Analysis }) {
  const [drop, setDrop] = useState(30);
  const [shown, setShown] = useState(0);
  const shownRef = useRef(0);
  const cardRef = useRef<HTMLDivElement>(null);

  const color = COLOR[analysis.status];
  const target = badDay(analysis, drop).left;

  useEffect(() => {
    const from = shownRef.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 450);
      const v = from + (target - from) * (1 - Math.pow(1 - p, 3));
      shownRef.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  function onMove(e: React.MouseEvent<HTMLDivElement>) {
    const el = cardRef.current;
    if (!el) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `rotateX(${(-y * 16).toFixed(1)}deg) rotateY(${(x * 18).toFixed(1)}deg)`;
  }
  function onLeave() {
    if (cardRef.current) cardRef.current.style.transform = "";
  }

  const flags: { ok: boolean; text: string }[] = analysis.concerns
    .filter((c) => c.level === "bad")
    .slice(0, 2)
    .map((c) => ({ ok: false, text: c.title }));
  if (flags.length === 0) flags.push({ ok: true, text: "Nothing goes against your comfort level" });
  const junk = analysis.concerns.find((c) => c.id === "junk");
  if (junk) flags.push({ ok: false, text: junk.title });

  return (
    <div className="wc-stage" onMouseMove={onMove} onMouseLeave={onLeave}>
      <div className="wc-float">
        <div className="wc-card3d" ref={cardRef}>
          <div className="wc-cw" style={{ top: -14, right: 22 }}>
            <div className="wc-coin" style={{ background: "linear-gradient(145deg,#8CF5C6,#2BBF83)" }}>SOL</div>
          </div>
          <div className="wc-cw" style={{ bottom: 42, left: -16 }}>
            <div className="wc-coin" style={{ background: "linear-gradient(145deg,#9FD0FF,#4F8EE0)", animationDelay: "-1.5s" }}>USD</div>
          </div>
          <div className="wc-cw" style={{ bottom: -12, right: 40 }}>
            <div className="wc-coin" style={{ background: "linear-gradient(145deg,#FFD98A,#E0A52E)", animationDelay: "-3s", width: 30, height: 30 }}>?</div>
          </div>

          <div className="wc-ringw">
            <svg width="96" height="96" viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="48" fill="none" stroke="var(--track)" strokeWidth="10" />
              <circle
                cx="60" cy="60" r="48" fill="none" strokeWidth="10" strokeLinecap="round"
                strokeDasharray="301.6"
                style={{ stroke: color, strokeDashoffset: 301.6 * (1 - analysis.health), transition: "stroke-dashoffset .9s cubic-bezier(.2,.8,.2,1), stroke .4s" }}
                transform="rotate(-90 60 60)"
              />
            </svg>
            <div>
              <div className="wc-vl" style={{ color }}>{LABEL[analysis.status]}</div>
              <div className="wc-vs">{analysis.summary}</div>
            </div>
          </div>

          <div className="wc-fl">
            {flags.map((f, i) => (
              <div key={i}>
                {f.ok ? <Check size={15} color="var(--ok)" /> : <TriangleAlert size={15} color={color} />}
                {f.text}
              </div>
            ))}
          </div>

          <div className="wc-bd">
            <div className="l"><span>Try a bad day</span><span>-{drop}%</span></div>
            <div className="v">{usd(shown)}</div>
            <input
              type="range" min={0} max={80} step={5} value={drop}
              onChange={(e) => setDrop(Number(e.target.value))}
              aria-label="Bad day: how far prices fall"
            />
          </div>
        </div>
      </div>
    </div>
  );
}