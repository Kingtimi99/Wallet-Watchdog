"use client";

import { useMemo, useState } from "react";
import { Check, Eye, Lock, Search, TrendingDown, TriangleAlert } from "lucide-react";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";
import HealthCard from "@/components/HealthCard";
import Details from "@/components/Details";
import { analyze } from "@/lib/analyze";
import { SAMPLES } from "@/lib/samples";
import { getComfort, type ComfortId, type Holding } from "@/lib/types";

type Loaded = {
  holdings: Holding[];
  totalHoldings: number;
  fetchedAt: string;
  source: string;
  sample: boolean;
  label: string;
};

function sampleLoaded(id: string): Loaded {
  const s = SAMPLES.find((x) => x.id === id) ?? SAMPLES[1];
  return {
    holdings: s.holdings,
    totalHoldings: s.holdings.length,
        fetchedAt: "",
    source: "Sample data",
    sample: true,
    label: s.label,
  };
}

export default function Home() {
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [comfort, setComfort] = useState<ComfortId>("balanced");
  const [loaded, setLoaded] = useState<Loaded>(() => sampleLoaded("meme"));

  const analysis = useMemo(
    () => analyze(loaded.holdings, getComfort(comfort)),
    [loaded, comfort]
  );

  async function check() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/wallet?address=${encodeURIComponent(address.trim())}`);
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Something went wrong. Please try again.");
        return;
      }
      setLoaded({
        holdings: json.holdings,
        totalHoldings: json.totalHoldings,
        fetchedAt: json.fetchedAt,
        source: json.source,
        sample: false,
        label: "Your wallet",
      });
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="wc-wrap">
      <div className="wc-bar">
        <div className="wc-brand">
          <Logo />
          Wallet Checkup
        </div>
        <div className="wc-right">
          <span className="wc-pill"><Lock size={14} />Read-only. Never touches your funds</span>
          <ThemeToggle />
        </div>
      </div>

      <div className="wc-hero">
        <div>
          <h1 className="wc-title">Is your crypto wallet safe? Find out in 10 seconds.</h1>
          <p className="wc-sub">
            Paste a wallet address. We will show what you really hold, what could hurt you, and what to ignore, in plain English.
          </p>

          <div className="wc-field">
            <Search size={16} style={{ alignSelf: "center", marginLeft: 8, color: "var(--faint)" }} />
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !loading && address.trim() && check()}
              placeholder="Paste a Solana wallet address"
              aria-label="Solana wallet address"
            />
            <button className="wc-cta" onClick={check} disabled={loading || !address.trim()}>
              {loading ? "Checking..." : "Check wallet"}
            </button>
          </div>
          {error && <div className="wc-err">{error}</div>}

          <div className="wc-chips">
            Or try an example:
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                className={`wc-ch ${loaded.sample && loaded.label === s.label ? "on" : ""}`}
                onClick={() => { setError(null); setLoaded(sampleLoaded(s.id)); }}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="wc-trust">
            <span className="wc-pill"><Check size={14} />No sign-up</span>
            <span className="wc-pill"><Check size={14} />No jargon</span>
            <span className="wc-pill"><Check size={14} />Works on any public wallet</span>
          </div>
        </div>

        {analysis.hasValue ? (
          <HealthCard analysis={analysis} />
        ) : (
          <div className="wc-box">
            <b>{analysis.headline}</b>
            <p className="wc-muted">{analysis.summary}</p>
          </div>
        )}
      </div>

      {analysis.hasValue && (
        <Details
          analysis={analysis}
          comfort={comfort}
          onComfort={setComfort}
          meta={{
            source: loaded.source,
            fetchedAt: loaded.fetchedAt,
            sample: loaded.sample,
            analysed: loaded.holdings.length,
            total: loaded.totalHoldings,
          }}
        />
      )}

      <div className="wc-tiles">
        <div className="wc-tile">
          <div className="wc-ib"><Eye size={18} /></div>
          <b>See the real picture</b>
          <p>What you hold, explained simply, not a wall of numbers.</p>
        </div>
        <div className="wc-tile">
          <div className="wc-ib"><TriangleAlert size={18} /></div>
          <b>Spot junk and scams</b>
          <p>Unknown freebies get flagged so you know what to ignore.</p>
        </div>
        <div className="wc-tile">
          <div className="wc-ib"><TrendingDown size={18} /></div>
          <b>Test a bad day</b>
          <p>Drag a slider and see what a price drop would do to you.</p>
        </div>
      </div>

      <div className="wc-foot">
        <span>
          {loaded.sample ? "Showing sample data." : "Showing live data."} Prices and trading data by{" "}
          <a href="https://www.coingecko.com" style={{ textDecoration: "underline" }}>CoinGecko</a>.
        </span>
        <span>Not financial advice.</span>
      </div>
    </div>
  );
}