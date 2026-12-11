import { Suspense } from "react";
import { Check, Coins, Database, Landmark, Lock, Search, User } from "lucide-react";
import App from "@/components/App";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";

// The header, footer and this placeholder are plain HTML that loads instantly (and that search
// engines can read). The interactive checkup replaces the placeholder once the browser is ready.
function HeroPlaceholder() {
  return (
    <div className="wc-hero">
      <div className="wc-hero-l">
        <div className="wc-seg" aria-hidden="true">
          <button type="button" aria-pressed="true" disabled><User size={14} /> My wallet</button>
          <button type="button" aria-pressed="false" disabled><Landmark size={14} /> A treasury</button>
          <button type="button" aria-pressed="false" disabled><Coins size={14} /> <span>A coin<span className="wc-seg-more"> before buying</span></span></button>
        </div>
        <h1 className="wc-title">Is your Solana wallet healthy? Find out in seconds.</h1>
        <p className="wc-sub">
          Paste any public wallet address. See what you hold, what you could really sell it for, and what to fix, in plain English.
        </p>
        <div className="wc-field" aria-hidden="true">
          <Search size={16} className="wc-field-i" />
          <input disabled placeholder="Paste a Solana wallet address" />
          <button className="wc-cta" type="button" tabIndex={-1}>Check wallet</button>
        </div>
        <div className="wc-trust">
          <span className="wc-pill"><Lock size={13} aria-hidden="true" />Read-only, no wallet connection</span>
          <span className="wc-pill"><Check size={13} aria-hidden="true" />No sign-up</span>
          <span className="wc-pill"><Database size={13} aria-hidden="true" />Every number sourced</span>
        </div>
      </div>
      <div className="wc-hero-r">
        <section className="wc-card wc-card-empty" aria-label="Loading">
          <p className="wc-card-s">Loading the check…</p>
        </section>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className="wc-wrap">
      <header className="wc-bar">
        <div className="wc-brand">
          <Logo />
          Wallet Checkup
        </div>
        <ThemeToggle />
      </header>

      <main>
        <Suspense fallback={<HeroPlaceholder />}>
          <App />
        </Suspense>
      </main>

      <footer className="wc-foot">
        <span>
          Data powered by{" "}
          <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">CoinGecko API</a>
          , including on-chain data from{" "}
          <a href="https://www.geckoterminal.com" target="_blank" rel="noopener noreferrer">GeckoTerminal</a>.
        </span>
        <span>Read-only: never connects to or moves funds. Not financial advice.</span>
      </footer>
    </div>
  );
}
