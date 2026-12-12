"use client";

import { shortAddress } from "@/lib/tokens";
import { LoadingSteps } from "./Sections";

/** The slip while a check runs: a blank report with a scan line passing over it, and the steps. */
export default function ScanCard({ what, address, steps }: { what: string; address: string | null; steps: string[] | null }) {
  return (
    <section className="wc-card wc-slip wc-scan" aria-label={`Checking the ${what}`} aria-busy="true">
      <div className="wc-slip-top">
        <span>Checking {what}</span>
        {address && <span className="wc-mono-i">{shortAddress(address)}</span>}
      </div>
      <div className="wc-scan-doc" aria-hidden="true">
        <i className="is-big" />
        <i style={{ width: "78%" }} />
        <i style={{ width: "64%" }} />
        <i style={{ width: "86%" }} />
        <i style={{ width: "42%" }} />
      </div>
      {steps ? <LoadingSteps steps={steps} /> : <p className="wc-card-s">Loading the example…</p>}
    </section>
  );
}

/** On a phone the result sits below the form: bring it into view when a check starts. */
export function showResult() {
  if (!window.matchMedia("(max-width: 900px)").matches) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  requestAnimationFrame(() => document.querySelector(".wc-hero-r")?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" }));
}
