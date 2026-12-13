import type { ReactNode } from "react";

// The deep-green brand band at the top of every screen: what to check, the headline, and the
// watchdog keeping watch on the right. No hooks, so the instant placeholder can use it too.
export default function Hero({ modeSwitch, children }: { modeSwitch: ReactNode; children: ReactNode }) {
  return (
    <div className="wc-hero wc-no-print">
      <div className="wc-hero-in">
        <div className="wc-hero-text">
          {modeSwitch}
          {children}
        </div>
        <svg className="wc-hero-art" viewBox="0 0 240 200" aria-hidden="true" focusable="false">
          <g fill="none" stroke="currentColor" strokeLinecap="round">
            <path className="wc-hero-ring r1" d="M150 30 A58 58 0 0 1 206 86" strokeWidth="5" />
            <path className="wc-hero-ring r2" d="M150 6 A82 82 0 0 1 230 86" strokeWidth="4" />
            <path className="wc-hero-ring r3" d="M152 54 A34 34 0 0 1 182 86" strokeWidth="5.5" />
          </g>
          <g transform="translate(20 6) scale(2.9)">
            <path d="M13 72 C13.5 51 15 42 17.5 34 C18.5 30 19 27 19.5 24 L16 6.5 L24.5 17.5 L27.5 5.5 L32 19.5 C35 20.3 37.5 21.8 40 24.4 C44.5 26.2 50 28 54.8 29.8 C58.4 31 59 36.4 56 38 C52.6 39.6 48.2 40.2 44.8 41.2 C41.8 42.2 39.6 44 37.6 47 C36.6 51 36.8 60 37.6 72 Z" fill="currentColor" className="wc-hero-dog" />
            <path d="M33.4 26.6 Q36.3 24.2 39.4 26 Q36.6 28.5 33.4 26.6Z" className="wc-hero-eye" />
            <ellipse cx="56.4" cy="32.6" rx="2.6" ry="2.2" className="wc-hero-eye" />
            <path d="M14 49.5 C21 51.6 29.2 51.4 37.2 48.6 L37 53.6 C29.2 56.2 21 56.4 13.7 54.4 Z" className="wc-hero-eye" />
            <path d="M25.6 54.4 C27.4 55.4 29.2 55.6 31 55.4 V58.4 C31 60.4 29.6 61.6 28.3 62.2 C27 61.6 25.6 60.4 25.6 58.4 Z" fill="#f2c14b" />
          </g>
        </svg>
      </div>
    </div>
  );
}
