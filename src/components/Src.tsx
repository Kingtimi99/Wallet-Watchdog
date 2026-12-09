"use client";

import { createContext, useContext, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Info } from "lucide-react";
import { utcStamp } from "@/lib/format";
import type { Source, SourceId } from "@/lib/types";

// Every number on screen can show where it came from: the CoinGecko endpoint and when it was
// fetched. The full list is also in the "Sources" section, so this tip never hides anything.

const SourcesContext = createContext<Map<SourceId, Source>>(new Map());

export function SourcesProvider({ sources, children }: { sources: Source[]; children: ReactNode }) {
  const map = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);
  return <SourcesContext.Provider value={map}>{children}</SourcesContext.Provider>;
}

type Pos = { x: number; y: number; above: boolean };

export default function Src({ ids }: { ids: (SourceId | null | undefined)[] | SourceId | null | undefined }) {
  const map = useContext(SourcesContext);
  const [pos, setPos] = useState<Pos | null>(null);
  const tipId = useId();

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    window.addEventListener("scroll", close, { passive: true, capture: true });
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("resize", close);
    };
  }, [pos]);

  const list = [...new Set(Array.isArray(ids) ? ids : [ids])]
    .map((id) => (id ? map.get(id) : undefined))
    .filter((s): s is Source => !!s);
  if (list.length === 0) return null;

  const labels = [...new Set(list.map((s) => s.label))];
  const name = labels.length <= 2
    ? `Source: ${labels.join(" and ")}`
    : `Sources: ${labels.slice(0, 2).join(", ")} and ${labels.length - 2} more`;

  const open = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const half = Math.min(170, window.innerWidth / 2 - 8);
    const above = r.top > 230;
    setPos({
      x: Math.min(Math.max(r.left + r.width / 2, half + 8), window.innerWidth - half - 8),
      y: above ? r.top - 6 : r.bottom + 6,
      above,
    });
  };

  return (
    <span className="wc-src-w">
      <button
        type="button"
        className="wc-src"
        aria-label={name}
        aria-describedby={pos ? tipId : undefined}
        onPointerEnter={(e) => open(e.currentTarget)}
        onPointerLeave={() => setPos(null)}
        onFocus={(e) => open(e.currentTarget)}
        onBlur={() => setPos(null)}
        onClick={(e) => open(e.currentTarget)}
      >
        <Info size={12} aria-hidden="true" />
      </button>
      {pos && (
        <span
          role="tooltip"
          id={tipId}
          className="wc-tip"
          style={{ left: pos.x, top: pos.y, transform: `translate(-50%, ${pos.above ? "-100%" : "0"})` }}
        >
          <span className="wc-tip-h">Where this comes from</span>
          {list.slice(0, 4).map((s) => (
            <span key={s.id} className="wc-tip-row">
              <b>{s.label}</b>
              <code>{s.endpoint}</code>
              <span>CoinGecko API, fetched {utcStamp(s.fetchedAt)}</span>
            </span>
          ))}
          {list.length > 4 && <span className="wc-tip-more">and {list.length - 4} more, listed under Sources</span>}
        </span>
      )}
    </span>
  );
}
