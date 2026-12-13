"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

// The detail sections under the overview, one at a time behind a tab bar, so the page stays short.
// Every panel stays mounted (rule edits survive switching) and all of them print.
// Links to a heading inside a panel (like "#score-h" from the health card) open that tab first.

export type DetailTab = { id: string; label: string; badge?: string | number | null; tone?: "bad" | "ok" | null; anchors: readonly string[]; node: ReactNode };

export default function DetailTabs({ tabs, label }: { tabs: DetailTab[]; label: string }) {
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const list = useRef<HTMLDivElement>(null);
  const current = tabs.some((t) => t.id === active) ? active : tabs[0]?.id;

  // Opens the tab holding `anchor` and scrolls to it once it's visible.
  const reveal = useCallback(
    (anchor: string, smooth: boolean) => {
      const tab = tabs.find((t) => t.anchors.includes(anchor));
      if (!tab) return false;
      setActive(tab.id);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const el = document.getElementById(anchor);
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el?.scrollIntoView({ behavior: smooth && !still ? "smooth" : "auto", block: "start" });
      }));
      return true;
    },
    [tabs],
  );

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href^='#']");
      const id = a?.getAttribute("href")?.slice(1);
      if (id && reveal(id, true)) e.preventDefault();
    };
    // A link like /?sample=meme#score-h opens that tab once; the hash is then cleared so switching
    // between wallet, treasury and coin later doesn't jump back to it.
    const fromHash = () => {
      if (location.hash && reveal(decodeURIComponent(location.hash.slice(1)), false)) {
        history.replaceState(null, "", `${location.pathname}${location.search}`);
      }
    };
    document.addEventListener("click", onClick);
    window.addEventListener("hashchange", fromHash);
    fromHash();
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("hashchange", fromHash);
    };
  }, [reveal]);

  // Arrow keys move between tabs (the usual tablist keyboard pattern).
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.id === current);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const to = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : step ? (i + step + tabs.length) % tabs.length : -1;
    if (to < 0) return;
    e.preventDefault();
    setActive(tabs[to].id);
    list.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[to]?.focus();
  };

  return (
    <div className="wc-dtabs">
      <div className="wc-dtabs-bar wc-no-print" role="tablist" aria-label={label} ref={list} onKeyDown={onKey}>
        {tabs.map((t) => (
          <button
            key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-controls={`panel-${t.id}`}
            aria-selected={t.id === current} tabIndex={t.id === current ? 0 : -1} onClick={() => setActive(t.id)}
          >
            {t.label}
            {t.badge !== undefined && t.badge !== null && <span className={`wc-dtabs-n${t.tone ? ` is-${t.tone}` : ""}`}>{t.badge}</span>}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`}
          className={`wc-dtabs-panel${t.id === current ? "" : " is-off"}`}
        >
          {t.node}
        </div>
      ))}
    </div>
  );
}
