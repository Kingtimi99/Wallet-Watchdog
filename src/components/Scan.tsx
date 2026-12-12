"use client";

import { shortAddress } from "@/lib/tokens";
import { LoadingSteps } from "./Sections";

/** The overview cards while a check runs: placeholders that shimmer, plus the steps. */
export default function ScanCards({ what, address, steps }: { what: string; address: string | null; steps: string[] | null }) {
  return (
    <>
      <section className="wc-card wc-ov-value wc-skel" aria-label={`Checking the ${what}`} aria-busy="true">
        <div className="wc-ov-h">
          <span>Checking {what}</span>
          {address && <code className="wc-mono-i">{shortAddress(address)}</code>}
        </div>
        <i className="is-big" aria-hidden="true" />
        <i style={{ width: "100%" }} aria-hidden="true" />
        {steps ? <LoadingSteps steps={steps} /> : <p className="wc-card-s">Loading the example…</p>}
      </section>
      {[0, 1].map((k) => (
        <section key={k} className="wc-card wc-ov-list wc-skel" aria-hidden="true">
          <i style={{ width: "40%" }} />
          {[0, 1, 2, 3].map((j) => <i key={j} className="is-row" />)}
        </section>
      ))}
    </>
  );
}

/** On a phone the result sits below the form: bring it into view when a check starts. */
export function showResult() {
  if (!window.matchMedia("(max-width: 900px)").matches) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  requestAnimationFrame(() => document.querySelector(".wc-overview")?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" }));
}
