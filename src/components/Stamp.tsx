"use client";

import { useId } from "react";

// The verdict, stamped on the slip like a rubber stamp: a double frame, one word, slightly rotated,
// with worn ink (an SVG noise mask). It stamps in once; readers who prefer less motion see it still.

export type StampTone = "ok" | "warn" | "bad";

export default function Stamp({ word, tone, top, bottom, label }: {
  word: string;
  tone: StampTone;
  top: string;
  bottom: string;
  /** What a screen reader hears, e.g. "Verdict: at risk". */
  label: string;
}) {
  const id = `ink${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const size = word.length > 5 ? 34 : 38;
  return (
    <span className={`wc-stamp is-${tone}`} role="img" aria-label={label}>
      <svg viewBox="0 0 220 96" aria-hidden="true">
        <defs>
          <filter id={id} x="-5%" y="-5%" width="110%" height="110%">
            {/* rough edges */}
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="4" result="edge" />
            <feDisplacementMap in="SourceGraphic" in2="edge" scale="1.8" xChannelSelector="R" yChannelSelector="G" result="rough" />
            {/* uneven pressure: big soft patches where less ink landed */}
            <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="11" result="blot" />
            <feColorMatrix in="blot" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -1.4 0 0 0 1.6" result="press" />
            {/* fine specks where the paper shows through */}
            <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="1" seed="2" result="grain" />
            <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -6 0 0 0 4.5" result="specks" />
            <feComposite in="rough" in2="press" operator="in" result="pressed" />
            <feComposite in="pressed" in2="specks" operator="in" />
          </filter>
        </defs>
        <g filter={`url(#${id})`} fill="none" stroke="currentColor">
          <rect x="4" y="4" width="212" height="88" rx="10" strokeWidth="5" />
          <rect x="12.5" y="12.5" width="195" height="71" rx="5" strokeWidth="1.6" />
          <text x="110" y="28" textAnchor="middle" fill="currentColor" stroke="none" className="wc-stamp-small">{top}</text>
          <text x="110" y={size > 34 ? 63 : 62} textAnchor="middle" fill="currentColor" stroke="none" className="wc-stamp-word" style={{ fontSize: size }}>{word}</text>
          <text x="110" y="77" textAnchor="middle" fill="currentColor" stroke="none" className="wc-stamp-small">{bottom}</text>
        </g>
      </svg>
    </span>
  );
}
