import { Suspense } from "react";
import { Coins, Landmark, Search, User } from "lucide-react";
import App from "@/components/App";
import FinePrint from "@/components/Fine";
import Hero from "@/components/Hero";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";

// The header, footer and this placeholder are plain HTML that loads instantly (and that search
// engines can read). The interactive checkup replaces the placeholder once the browser is ready.
function HeroPlaceholder() {
  return (
    <>
    <Hero
      modeSwitch={
        <div className="wc-seg" aria-hidden="true">
          <button type="button" aria-pressed="true" disabled><User size={14} /> My wallet</button>
          <button type="button" aria-pressed="false" disabled><Landmark size={14} /> A treasury</button>
          <button type="button" aria-pressed="false" disabled><Coins size={14} /> <span>A coin<span className="wc-seg-more"> before buying</span></span></button>
        </div>
      }
    >
      <h1 className="wc-title">Is your wallet safe? Find out in seconds.</h1>
      <p className="wc-sub">Paste a wallet address. See what it&apos;s really worth and what to fix.</p>
    </Hero>
    <div className="wc-overview" aria-label="Loading">
      <section className="wc-card wc-ov-value wc-skel"><div className="wc-ov-h"><span>Wallet health</span></div><i className="is-big" /><i /><p className="wc-card-s">Loading the check…</p></section>
      <section className="wc-card wc-ov-list wc-skel" aria-hidden="true"><i style={{ width: "40%" }} /><i className="is-row" /><i className="is-row" /><i className="is-row" /></section>
      <section className="wc-card wc-ov-list wc-skel" aria-hidden="true"><i style={{ width: "40%" }} /><i className="is-row" /><i className="is-row" /><i className="is-row" /></section>
    </div>
    <div className="wc-finder" aria-hidden="true">
      <div className="wc-field">
        <Search size={18} className="wc-field-i" />
        <input disabled placeholder="Paste a Solana wallet address" />
        <button className="wc-cta" type="button" tabIndex={-1}>Check wallet</button>
      </div>
      <FinePrint />
    </div>
    </>
  );
}

export default function Home() {
  return (
    <div className="wc-wrap">
      <header className="wc-bar">
        <div className="wc-brand">
          <Logo />
          <span>Wallet <span className="wc-brand-2">Watchdog</span></span>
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
