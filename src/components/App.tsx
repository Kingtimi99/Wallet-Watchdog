"use client";

import { use, useEffect, useMemo, useState } from "react";
import { browser } from "react-dom";
import { CircleHelp, Coins, History, Landmark, Search, User } from "lucide-react";
import { analyze } from "@/lib/analyze";
import { forgetChecks, recentChecks, remember, snapshotOf, type RecentCheck, type Snapshot } from "@/lib/history";
import { checkAddressInput, looksSecret, SECRET_WARNING, SOLANA_ADDRESS } from "@/lib/input";
import {
  PERSONAL_PRESETS, TREASURY_PRESETS, decodePolicy, encodePolicy, evaluate, topFixes, type Policy, type Preset,
} from "@/lib/policy";
import { DEFAULT_SAMPLE_ID, sampleById } from "@/lib/samples";
import { cleanReport } from "@/lib/text";
import { shortAddress } from "@/lib/tokens";
import type { ReportError, WalletReport } from "@/lib/types";
import AuditPanel from "./Audit";
import CoinCheck, { readCoinReq } from "./CoinCheck";
import DetailTabs, { type DetailTab } from "./DetailTabs";
import Hero from "./Hero";
import WalletOverview, { STATUS } from "./HealthCard";
import HoldingsSection from "./Holdings";
import ResultHeader from "./ResultHeader";
import RulesSection from "./Rules";
import FinePrint from "./Fine";
import ScanCards, { showResult } from "./Scan";
import { FixesSection, MethodSection, MoneySection, ScoreSection } from "./Sections";
import { SourcesProvider } from "./Src";

type Mode = "personal" | "treasury";
type Screen = Mode | "coin";
type Req = { kind: "sample"; id: string } | { kind: "live"; address: string };
type PolicyState = { presetId: string | null; policy: Policy };

const DEFAULT_PRESET: Record<Mode, string> = { personal: "balanced", treasury: "growth" };
const presetsFor = (mode: Mode): Preset[] => (mode === "treasury" ? TREASURY_PRESETS : PERSONAL_PRESETS);
const rulesKey = (p: Policy) => encodePolicy({ ...p, monthlySpend: 0 });
const matchPreset = (mode: Mode, p: Policy) => presetsFor(mode).find((x) => rulesKey(x.policy) === rulesKey(p))?.id ?? null;

const STEPS = [
  "Reading balances and prices",
  "Finding who is buying each coin",
  "Running safety checks",
  "Replaying the last 90 days",
];

function readUrl() {
  const q = new URLSearchParams(window.location.search);
  const screen: Screen = q.get("mode") === "treasury" ? "treasury" : q.get("mode") === "coin" ? "coin" : "personal";
  const mode: Mode = screen === "coin" ? "personal" : screen;
  const coin = readCoinReq(screen === "coin" ? q : new URLSearchParams());
  // In coin mode, the address and sample in the link belong to the coin check.
  if (screen === "coin") {
    q.delete("address");
    q.delete("sample");
  }
  const address = q.get("address")?.trim() ?? "";
  const live = SOLANA_ADDRESS.test(address);
  const req: Req = live ? { kind: "live", address } : { kind: "sample", id: sampleById(q.get("sample"))?.id ?? DEFAULT_SAMPLE_ID };
  const fromLink = decodePolicy(q.get("policy"));
  const start = (m: Mode): PolicyState => {
    const p = presetsFor(m).find((x) => x.id === DEFAULT_PRESET[m]) ?? presetsFor(m)[0];
    return { presetId: p.id, policy: p.policy };
  };
  const policies: Record<Mode, PolicyState> = { personal: start("personal"), treasury: start("treasury") };
  if (fromLink) policies[mode] = { presetId: matchPreset(mode, fromLink), policy: fromLink };
  const started = live || q.has("sample");
  return { screen, coin, mode, req, policies, address: live ? address : "", started };
}

async function fetchReport(req: Req): Promise<WalletReport> {
  const url = req.kind === "live" ? `/api/wallet?address=${encodeURIComponent(req.address)}` : `/samples/${req.id}.json`;
  let res: Response;
  try {
    res = await fetch(url, { cache: req.kind === "live" ? "no-store" : "default" });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  let body: WalletReport | ReportError | null = null;
  try {
    body = await res.json();
  } catch {
    // handled below
  }
  if (!body) throw new Error(req.kind === "live" ? "The server sent an unexpected answer. Please try again." : "This example isn't available right now.");
  if (body.ok !== true) throw new Error(body.error || "Something went wrong. Please try again.");
  if (body.version !== 2) throw new Error("This report was made by an older version of the app.");
  return cleanReport(body);
}

export default function App() {
  use(browser("Reads the wallet address from the link and your past checks from this browser."));

  const [init] = useState(readUrl);
  const [mode, setModeState] = useState<Mode>(init.mode);
  const [screen, setScreen] = useState<Screen>(init.screen);
  const setMode = (m: Screen) => {
    setScreen(m);
    if (m !== "coin") setModeState(m);
  };
  const [req, setReq] = useState<Req>(init.req);
  // The page opens clean: no result until the visitor checks a wallet or asks for the example.
  const [started, setStarted] = useState<boolean>(init.started);
  const [input, setInput] = useState(init.address);
  const [inputError, setInputError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ req: Req; report: WalletReport; prev: Snapshot | null } | null>(null);
  const [failed, setFailed] = useState<{ req: Req; message: string } | null>(null);
  const [policies, setPolicies] = useState(init.policies);
  const [recent, setRecent] = useState<RecentCheck[]>(() => recentChecks());

  // Load whatever was asked for. Live checks are remembered in this browser for "since your last check".
  useEffect(() => {
    let cancelled = false;
    fetchReport(req).then(
      (report) => {
        if (cancelled) return;
        let prev: Snapshot | null = null;
        if (req.kind === "live") {
          prev = remember(report.address, snapshotOf(analyze(report), report));
          setRecent(recentChecks());
        }
        setLoaded({ req, report, prev });
      },
      (e: unknown) => {
        if (!cancelled) setFailed({ req, message: e instanceof Error ? e.message : "Something went wrong." });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [req]);

  // Keep the address bar shareable: it always reproduces what's on screen.
  // (The coin check keeps its own part of the address bar.)
  useEffect(() => {
    if (screen === "coin") return;
    const q = new URLSearchParams();
    if (req.kind === "live") q.set("address", req.address);
    else if (req.id !== DEFAULT_SAMPLE_ID) q.set("sample", req.id);
    if (mode === "treasury") q.set("mode", "treasury");
    const ps = policies[mode];
    if (ps.presetId !== DEFAULT_PRESET[mode] || ps.policy.monthlySpend > 0) q.set("policy", encodePolicy(ps.policy) || "none");
    const next = q.toString() ? `${window.location.pathname}?${q}` : window.location.pathname;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", next + window.location.hash);
  }, [req, mode, policies, screen]);

  // Printing opens the collapsed evidence so the paper copy shows it.
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    const before = () => {
      opened = [...document.querySelectorAll<HTMLDetailsElement>("details:not([open])")].filter((d) => !d.closest(".wc-no-print"));
      opened.forEach((d) => (d.open = true));
    };
    const after = () => {
      opened.forEach((d) => (d.open = false));
      opened = [];
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  const busy = loaded?.req !== req && failed?.req !== req;
  const error = failed?.req === req ? failed.message : null;
  const report = loaded?.report ?? null;
  const a = useMemo(() => (report ? analyze(report) : null), [report]);
  const ps = policies[mode];
  const results = useMemo(() => (a && a.hasValue ? evaluate(a, ps.policy) : []), [a, ps.policy]);
  const fixes = useMemo(() => (a && a.hasValue ? topFixes(a, results) : []), [a, results]);
  const presets = presetsFor(mode);
  const policyName = presets.find((p) => p.id === ps.presetId)?.label ?? "Custom policy";
  const sampleAddress = report?.sample ? sampleById(report.sample.id)?.address ?? report.address : null;

  const runLive = (address: string) => {
    setInputError(null);
    setInput(address);
    setReq({ kind: "live", address });
    setStarted(true);
    showResult();
  };
  const submit = () => {
    const problem = checkAddressInput(input);
    if (problem) {
      if (problem.secret) setInput("");
      setInputError(problem.message);
      return;
    }
    runLive(input.trim());
  };
  // A pasted recovery phrase or private key is cleared at once, before it can be submitted.
  const onType = (value: string) => {
    if (looksSecret(value)) {
      setInput("");
      setInputError(SECRET_WARNING);
      return;
    }
    setInput(value);
  };
  const pickSample = (id: string) => {
    setInputError(null);
    setStarted(true);
    if (req.kind === "sample" && req.id === id && !error) return;
    setReq({ kind: "sample", id });
  };
  const updatePolicy = (patch: (p: PolicyState) => PolicyState) => setPolicies((all) => ({ ...all, [mode]: patch(all[mode]) }));

  const treasury = mode === "treasury";
  const liveBusy = busy && req.kind === "live";

  const sections = a && report && a.hasValue ? {
    money: <MoneySection key="money" a={a} />,
    score: <ScoreSection key="score" a={a} />,
    fixes: <FixesSection key="fixes" fixes={fixes} rulesOn={ps.policy.rules.filter((r) => r.on).length} />,
    rules: (
      <RulesSection
        key={`rules-${mode}`} mode={mode} a={a} presets={presets} presetId={ps.presetId} policy={ps.policy} results={results}
        onPreset={(id) => updatePolicy((cur) => {
          const p = presets.find((x) => x.id === id);
          return p ? { presetId: id, policy: { ...p.policy, monthlySpend: cur.policy.monthlySpend } } : cur;
        })}
        onRules={(policy) => updatePolicy(() => ({ presetId: matchPreset(mode, policy), policy }))}
        onSpend={(n) => updatePolicy((cur) => ({ ...cur, policy: { ...cur.policy, monthlySpend: n } }))}
      />
    ),
    audit: <AuditPanel key="audit" mode={mode} report={report} a={a} policy={ps.policy} policyName={policyName} results={results} fixes={fixes} />,
    holdings: <HoldingsSection key="holdings" a={a} report={report} />,
    method: <MethodSection key="method" report={report} />,
  } : null;
  const failCount = results.filter((r) => r.status === "fail").length;
  const tabFor = {
    fixes: { id: "fixes", label: "What to fix", badge: fixes.length || null, anchors: ["fix-h"] },
    rules: { id: "rules", label: treasury ? "Policy check" : "Your rules", badge: results.length ? (failCount ? `${failCount} fail` : "all pass") : null, tone: failCount ? "bad" : "ok", anchors: ["rules-h", "spend"] },
    audit: { id: "audit", label: "Audit report", anchors: ["audit-h"] },
    money: { id: "money", label: "Real value", anchors: ["money-h"] },
    holdings: { id: "holdings", label: "Coins", badge: a?.rows.length ?? null, anchors: ["hold-h", "bait-h"] },
    score: { id: "score", label: "Why this score", anchors: ["score-h"] },
    method: { id: "method", label: "How it works", anchors: ["method-h", "sources"] },
  } as const;
  const order: (keyof NonNullable<typeof sections>)[] = treasury
    ? ["rules", "audit", "fixes", "money", "holdings", "score", "method"]
    : ["fixes", "money", "holdings", "rules", "score", "audit", "method"];
  const tabs: DetailTab[] = sections ? order.map((k) => ({ ...tabFor[k], node: sections[k] })) : [];

  const modeSwitch = (
    <div className="wc-seg" role="group" aria-label="What do you want to check?">
      <button type="button" aria-pressed={screen === "personal"} onClick={() => setMode("personal")}><User size={14} aria-hidden="true" /> My wallet</button>
      {/* Treasury mode stays reachable by its old links, but isn't on the menu: rules and the audit report live in the wallet's tabs. */}
      {screen === "treasury" && <button type="button" aria-pressed="true" onClick={() => setMode("treasury")}><Landmark size={14} aria-hidden="true" /> Treasury</button>}
      <button type="button" aria-pressed={screen === "coin"} onClick={() => setMode("coin")}><Coins size={14} aria-hidden="true" /> Coin check</button>
    </div>
  );
  if (screen === "coin") return <CoinCheck initial={init.coin} modeSwitch={modeSwitch} />;

  return (
    <SourcesProvider sources={report?.sources ?? []}>
      <Hero modeSwitch={modeSwitch}>
        <h1 className="wc-title">
          {treasury ? "Check a treasury wallet against your policy." : "Is your wallet safe? Find out in seconds."}
        </h1>
        <p className="wc-sub">
          {treasury
            ? "Set your limits, test any wallet, and export a dated audit report."
            : "Paste a wallet address. See what it's really worth and what to fix."}
        </p>
      </Hero>

      <section className="wc-finder wc-no-print" aria-label="Check a wallet">
        <form className="wc-field" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <Search size={18} className="wc-field-i" aria-hidden="true" />
          <input
            value={input} onChange={(e) => onType(e.target.value)} placeholder="Paste a Solana wallet address"
            aria-label="Solana wallet address" spellCheck={false} autoComplete="off" autoCapitalize="off"
          />
          <button className="wc-cta" type="submit" disabled={liveBusy}>
            {liveBusy ? "Checking…" : "Check wallet"}
          </button>
        </form>
        {(inputError || error) && <div className="wc-err" role="alert">{inputError ?? error}</div>}
        <div className="wc-finder-row">
          <div className="wc-chips">
            <button type="button" className="wc-link wc-example-link" onClick={() => pickSample(DEFAULT_SAMPLE_ID)}>
              No wallet handy? See an example
            </button>
          </div>
          {!treasury && (
            <details className="wc-help">
              <summary><CircleHelp size={14} aria-hidden="true" /> Where do I find my wallet address?</summary>
              <p>
                In your wallet app (like Phantom), tap <b>Receive</b> and copy your Solana address. Coins on an exchange like
                Coinbase aren&apos;t in a wallet of your own.
              </p>
              <p>Sharing your address is safe. Never share your recovery phrase, here or anywhere.</p>
            </details>
          )}
        </div>
        {recent.length > 0 && (
          <div className="wc-chips wc-recent">
            <span><History size={13} aria-hidden="true" /> Your recent checks:</span>
            {recent.map((r) => {
              const st = STATUS[r.status];
              return (
                <button key={r.address} type="button" className="wc-ch" onClick={() => runLive(r.address)} aria-label={`Check ${r.address} again (last score ${r.score})`}>
                  <st.Icon size={13} color={st.color} aria-hidden="true" /> {shortAddress(r.address)} · {r.score}
                </button>
              );
            })}
            <button type="button" className="wc-link" onClick={() => { forgetChecks(); setRecent([]); }}>Forget</button>
          </div>
        )}
        <FinePrint />
      </section>

      {started && sections && report && a && (
        <div className={busy ? "wc-busy" : ""}>
          <ResultHeader
            report={report} a={a} prev={loaded?.prev ?? null} live={loaded?.req.kind === "live"}
            onRecheck={() => runLive(report.address)}
            onGoLive={() => sampleAddress && runLive(sampleAddress)}
            canGoLive={!!sampleAddress}
          />
        </div>
      )}

      <div className={`wc-overview ${busy && a && !liveBusy ? "wc-busy" : ""}`} aria-busy={busy}>
          {!started ? (
            <section className="wc-card wc-welcome">
              <h2 className="wc-card-h">Paste your wallet address above to see:</h2>
              <ul className="wc-welcome-list">
                <li><b>A health score out of 100</b><span>and the five things it&apos;s made of</span></li>
                <li><b>What you&apos;d really get if you sold everything</b><span>not just the number on screen</span></li>
                <li><b>Red flags and what to fix first</b><span>copycats, coins nobody is buying, coins someone can freeze</span></li>
              </ul>
              <p className="wc-card-s">Read-only. It never connects to your wallet, and every number shows where it came from.</p>
            </section>
          ) : liveBusy ? (
            <ScanCards key={req.address} what="wallet" address={req.address} steps={STEPS} />
          ) : a && report ? (
            a.hasValue ? <WalletOverview a={a} fetchedAt={report.fetchedAt} /> : (
              <section className="wc-card wc-card-empty">
                <h2 className="wc-card-h">{a.headline}</h2>
                <p className="wc-card-s">{a.summary}</p>
                {a.bait.length > 0 && (
                  <p className="wc-card-s wc-bait-inline">
                    {a.bait.length === 1 ? "One of them is" : `${a.bait.length} of them are`} scam bait, with a website or prize message in the name. Never visit those sites or connect your wallet to them.
                  </p>
                )}
              </section>
            )
          ) : error ? (
            <section className="wc-card wc-card-empty">
              <p className="wc-card-s">Pick an example wallet or paste an address.</p>
            </section>
          ) : (
            <ScanCards what="wallet" address={null} steps={null} />
          )}
      </div>


      {started && sections && report && a && (
        <div className={busy ? "wc-busy" : ""}>
          <DetailTabs key={mode} tabs={tabs} label="Details" />
        </div>
      )}
    </SourcesProvider>
  );
}
