"use client";

import { Fragment, useState, type CSSProperties } from "react";
import {
  ChevronDown, CircleAlert, CircleCheck, CircleHelp, ExternalLink, Info, OctagonX, TriangleAlert, type LucideIcon,
} from "lucide-react";
import type { Analysis, Flag, Row, Sellability } from "@/lib/analyze";
import { amount, dayLabel, pct, plural, price, signedPct, usd } from "@/lib/format";
import { coingeckoCoin, geckoTerminalPool, solscanToken } from "@/lib/links";
import { WSOL, shortAddress } from "@/lib/tokens";
import type { WalletReport } from "@/lib/types";
import { PriceChart, Sparkline } from "./charts";
import Src from "./Src";

// Categorical slots for the biggest four positions; everything else folds into "Other".
// (Validated with the dataviz palette checker against this app's light and dark surfaces.)
const SLOTS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];
const OTHER = "var(--s0)";

export const SELL: Record<Sellability, { label: string; color: string; Icon: LucideIcon }> = {
  easy: { label: "Easy", color: "var(--ok)", Icon: CircleCheck },
  some: { label: "Some slide", color: "var(--warn)", Icon: CircleAlert },
  hard: { label: "Hard", color: "var(--bad)", Icon: TriangleAlert },
  none: { label: "No buyers", color: "var(--bad)", Icon: OctagonX },
  unknown: { label: "Not checked", color: "var(--faint)", Icon: CircleHelp },
};

const keyOf = (r: Row) => (r.group === "token" ? r.h.address : r.group);

export function FlagIcon({ f, size = 13 }: { f: Flag; size?: number }) {
  return f.level === "bad"
    ? <TriangleAlert size={size} color="var(--bad)" aria-label="Red flag" />
    : <Info size={size} color="var(--warn)" aria-label="Note" />;
}

function SellBadge({ s }: { s: Sellability }) {
  const m = SELL[s];
  return <span className="wc-badge"><m.Icon size={14} color={m.color} aria-hidden="true" />{m.label}</span>;
}

const dexName = (id: string) => (id ? id.replace(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase()) : "—");
const yesNo = (v: "yes" | "no" | null) => (v === "yes" ? "Yes" : v === "no" ? "No" : "Not known");

/** Everything we know about one coin. Shared by the wallet list and the coin check. */
export function TokenDetail({ r, report }: { r: Row; report: Pick<WalletReport, "solHistory"> }) {
  const h = r.h;
  const s = h.safety;
  const closes = h.history?.closes ?? (r.group === "SOL" ? report.solHistory?.closes : undefined);
  const chartSrc = h.history?.src ?? (r.group === "SOL" ? report.solHistory?.src : undefined);
  const pools = h.exit?.pools ?? [];
  const mint = h.kind === "sol" ? WSOL : h.address;
  // Each link exists only if its address or id passes a strict format check.
  const links = {
    solscan: solscanToken(mint),
    pool: pools[0] ? geckoTerminalPool(pools[0].address) : null,
    coingecko: coingeckoCoin(h.coingeckoId),
  };

  return (
    <div className="wc-detail">
      <div className="wc-detail-col">
        {r.flags.length > 0 && (
          <div>
            <h4>Red flags and notes</h4>
            <ul className="wc-flaglist">
              {r.flags.map((f) => (
                <li key={f.id} className={`is-${f.level}`}>
                  <div className="wc-flag-t"><FlagIcon f={f} size={15} /> <b>{f.title}</b></div>
                  <p>{f.text}</p>
                  {f.evidence.length > 0 && (
                    <ul className="wc-evidence">
                      {f.evidence.map((e) => (
                        <li key={e.label}><span>{e.label}</span><b>{e.value}</b><Src ids={e.src} /></li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <h4>How easy is it to sell?</h4>
          <p className="wc-detail-p">{r.exit.note} <Src ids={r.exit.src} /></p>
          {r.exit.basis === "pools" && r.exit.safeChunkUsd !== null && (
            <p className="wc-detail-p">
              Selling all {usd(r.value)} at once would bring about <b>{usd(r.exit.proceedsUsd)}</b> ({pct(r.exit.slidePct, 1)} less).
              To keep each sale&apos;s slide under 1%, sell <b>{usd(r.exit.safeChunkUsd)}</b> or less at a time.
            </p>
          )}
          {pools.length > 0 && (
            <div className="wc-table-w">
              <table className="wc-table wc-table-sm">
                <thead>
                  <tr>
                    <th scope="col">Pool</th>
                    <th scope="col">Exchange</th>
                    <th scope="col" className="num">Waiting to buy</th>
                    <th scope="col" className="num">24h buys / sells</th>
                  </tr>
                </thead>
                <tbody>
                  {pools.map((p) => {
                    const href = geckoTerminalPool(p.address);
                    return (
                      <tr key={p.address}>
                        <td>
                          {href ? <a href={href} target="_blank" rel="noopener noreferrer">{p.name}</a> : p.name}
                        </td>
                        <td>{dexName(p.dex)}</td>
                        <td className="num">{usd(p.buyerUsd)} <span className="wc-faint">{p.exitAsset}</span></td>
                        <td className="num">{p.buys24h ?? "—"} / {p.sells24h ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {h.kind === "token" && h.market?.volume24hUsd ? (
            <p className="wc-note">
              Across every exchange CoinGecko tracks, {h.symbol} traded {usd(h.market.volume24hUsd, { compact: true })} in the last
              24 hours. Big exchanges aren&apos;t part of the estimate above. <Src ids={h.market.src} />
            </p>
          ) : null}
        </div>
      </div>

      <div className="wc-detail-col">
        {closes && closes.length > 1 && (
          <div>
            <h4>{r.group === "SOL" && !h.history ? "SOL price" : "Price"}, last {closes.length} days <Src ids={chartSrc} /></h4>
            <PriceChart closes={closes} symbol={r.group === "SOL" && !h.history ? "SOL" : h.symbol} />
            {r.trend && (
              <p className="wc-detail-p">
                30 days: <b>{signedPct(r.trend.change30dPct)}</b>
                {r.trend.change90dPct !== null && <> · 90 days: <b>{signedPct(r.trend.change90dPct)}</b></>}
                {r.trend.worstDay && <> · worst day: <b>{dayLabel(r.trend.worstDay.date)}</b> ({signedPct(r.trend.worstDay.pct)})</>}
              </p>
            )}
          </div>
        )}

        <div>
          <h4>Facts <Src ids={[h.src, s?.src, h.market?.src]} /></h4>
          <dl className="wc-kv">
            {h.balance !== null && <><dt>Amount held</dt><dd>{amount(h.balance)} {h.symbol}</dd></>}
            <dt>Price</dt><dd>{price(h.priceUsd)}{h.change24hPct !== null && <span className="wc-faint"> ({signedPct(h.change24hPct)} in 24h)</span>}</dd>
            <dt>Listed on CoinGecko</dt>
            <dd>{h.coingeckoId ? (h.market?.rank ? `Yes, rank #${h.market.rank}` : "Yes") : "No"}</dd>
            {s && (
              <>
                <dt>Trust score (GeckoTerminal)</dt><dd>{s.gtScore !== null ? `${Math.round(s.gtScore)} / 100` : "—"}</dd>
                <dt>Someone can freeze it</dt><dd>{yesNo(s.freezeAuthority)}</dd>
                <dt>More can be created</dt><dd>{yesNo(s.mintAuthority)}</dd>
                <dt>Honeypot warning</dt><dd>{s.honeypot === true ? "Yes" : s.honeypot === false ? "No" : "Not known"}</dd>
                {s.holders !== null && <><dt>Holders</dt><dd>{s.holders.toLocaleString("en-US")}</dd></>}
                {s.top10Pct !== null && <><dt>Top 10 wallets hold</dt><dd>{pct(s.top10Pct, 1)}</dd></>}
                {s.devPct !== null && <><dt>Creator holds</dt><dd>{pct(s.devPct, 1)}</dd></>}
                {s.launchpadDone !== null && <><dt>Launchpad</dt><dd>{s.launchpadDone ? "Graduated" : "Still on it"}</dd></>}
              </>
            )}
            {r.ageDays !== null && <><dt>Age (oldest pool)</dt><dd>{plural(r.ageDays, "day")}</dd></>}
          </dl>
          <div className="wc-links">
            {links.solscan && (
              <a className="wc-btn" href={links.solscan} target="_blank" rel="noopener noreferrer">
                Solscan <ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
            {links.pool && (
              <a className="wc-btn" href={links.pool} target="_blank" rel="noopener noreferrer">
                GeckoTerminal <ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
            {links.coingecko && (
              <a className="wc-btn" href={links.coingecko} target="_blank" rel="noopener noreferrer">
                CoinGecko <ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
          </div>
          <p className="wc-faint wc-mono">{shortAddress(h.address)}</p>
        </div>
      </div>
    </div>
  );
}

const FIRST_ROWS = 15;

export default function HoldingsSection({ a, report }: { a: Analysis; report: WalletReport }) {
  const [open, setOpen] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? a.rows : a.rows.slice(0, FIRST_ROWS);
  const hidden = a.rows.length - rows.length;
  const hiddenUsd = a.rows.slice(rows.length).reduce((s, r) => s + r.value, 0);

  const colorOf = new Map<string, string>();
  a.exposures.forEach((e, i) => colorOf.set(e.key, SLOTS[i] ?? OTHER));
  const top = a.exposures.slice(0, SLOTS.length);
  const rest = a.exposures.slice(SLOTS.length);
  const segments = [
    ...top.map((e) => ({ key: e.key, label: e.label, value: e.value, pct: e.pct, color: colorOf.get(e.key) ?? OTHER })),
    ...(rest.length
      ? [{ key: "other", label: `Other (${rest.length})`, value: rest.reduce((s, e) => s + e.value, 0), pct: rest.reduce((s, e) => s + e.pct, 0), color: OTHER }]
      : []),
  ];
  const junk = a.tiny.count + a.unpriced;

  return (
    <section className="wc-section" aria-labelledby="hold-h">
      <h2 id="hold-h" className="wc-h2">What&apos;s in the wallet</h2>
      <p className="wc-lead">
        {plural(a.rows.length, "holding")} worth $1 or more. Tap a coin to see who&apos;s buying it, its safety checks and its price history.
      </p>

      <div
        className={`wc-segbar ${hover ? "is-hover" : ""}`}
        role="img"
        aria-label={`Where the money is: ${segments.map((s) => `${s.label} ${pct(s.pct)}`).join(", ")}`}
        onPointerLeave={() => setHover(null)}
      >
        {segments.map((s) => (
          <span
            key={s.key}
            className={hover === s.key ? "is-on" : ""}
            style={{ flexGrow: s.value, "--c": s.color } as CSSProperties}
            onPointerEnter={() => setHover(s.key)}
          />
        ))}
      </div>
      <ul className="wc-legend" aria-label="Legend">
        {segments.map((s) => (
          <li key={s.key} className={hover && hover !== s.key ? "is-dim" : ""} onPointerEnter={() => setHover(s.key)} onPointerLeave={() => setHover(null)}>
            <span className="wc-sw" style={{ background: s.color }} aria-hidden="true" />
            {s.label} <b>{pct(s.pct)}</b> <span className="wc-faint">{usd(s.value, { compact: s.value >= 1e6 })}</span>
          </li>
        ))}
      </ul>

      <div className="wc-table-w">
        <table className="wc-table">
          <thead>
            <tr>
              <th scope="col">Coin</th>
              <th scope="col" className="num">Value</th>
              <th scope="col" className="num">If sold at once</th>
              <th scope="col">Easy to sell?</th>
              <th scope="col" className="wc-col-trend">Price trend</th>
              <th scope="col"><span className="wc-sr">Details</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const key = r.h.address;
              const isOpen = open === key;
              const closes = r.h.history?.closes ?? (r.group === "SOL" ? report.solHistory?.closes : undefined);
              const change = r.trend?.change90dPct ?? r.trend?.change30dPct ?? null;
              const span = r.trend?.change90dPct != null ? "90 days" : "30 days";
              const flags = [...r.flags].sort((x, y) => (x.level === y.level ? 0 : x.level === "bad" ? -1 : 1));
              return (
                <Fragment key={key}>
                  <tr className={`wc-row-main ${isOpen ? "is-open" : ""}`} onClick={() => setOpen(isOpen ? null : key)}>
                    <td>
                      <div className="wc-coin">
                        <span className="wc-sw" style={{ background: colorOf.get(keyOf(r)) ?? OTHER }} aria-hidden="true" />
                        <div className="wc-coin-name">
                          <b>{r.h.symbol}</b>
                          <span>{r.h.name}</span>
                          {flags.length > 0 && (
                            <span className="wc-flagchips">
                              {flags.slice(0, 2).map((f) => (
                                <span key={f.id} className={`wc-flagchip is-${f.level}`}><FlagIcon f={f} size={11} />{f.title}</span>
                              ))}
                              {flags.length > 2 && <span className="wc-flagchip">+{flags.length - 2}</span>}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="num">{usd(r.value)}<small>{pct(r.pct, r.pct < 10 ? 1 : 0)} of wallet</small></td>
                    <td className="num">
                      {r.exit.proceedsUsd === null ? <span className="wc-faint">—</span> : usd(r.exit.proceedsUsd)}
                      <small>
                        {r.exit.basis === "cash" ? "already cash" : r.exit.basis === "deep" ? "full value" : r.exit.slidePct !== null ? `${pct(r.exit.slidePct, 1)} slide` : "not checked"}
                      </small>
                    </td>
                    <td><SellBadge s={r.sell} /></td>
                    <td className="wc-col-trend">
                      <div className="wc-trend">
                        <Sparkline closes={closes} label={change === null ? `${r.h.symbol}: no price history` : `${r.h.symbol}: ${signedPct(change)} over ${span}`} />
                        {change !== null && <small>{signedPct(change, 0)}<br /><span className="wc-faint">{span}</span></small>}
                      </div>
                    </td>
                    <td>
                      <button type="button" className="wc-expand" aria-expanded={isOpen} aria-label={`${isOpen ? "Hide" : "Show"} details for ${r.h.symbol}`}>
                        <ChevronDown size={16} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="wc-detail-row">
                      <td colSpan={6}><TokenDetail r={r} report={report} /></td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {(hidden > 0 || showAll) && a.rows.length > FIRST_ROWS && (
        <button type="button" className="wc-btn wc-more wc-no-print" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
          <ChevronDown size={14} aria-hidden="true" style={{ transform: showAll ? "rotate(180deg)" : undefined }} />
          {showAll ? `Show the top ${FIRST_ROWS} only` : `Show ${plural(hidden, "more holding")} (${usd(hiddenUsd)} in total)`}
        </button>
      )}
      {a.bait.length > 0 && (
        <div className="wc-bait" role="note" aria-labelledby="bait-h">
          <p id="bait-h" className="wc-bait-h"><TriangleAlert size={15} color="var(--bad)" aria-hidden="true" />{plural(a.bait.length, "scam-bait token")} in this wallet</p>
          <p>
            Someone sent {a.bait.length === 1 ? "this token" : "these tokens"} to lure you to a website. Those sites ask you to connect your
            wallet and sign, and that signature can empty it. Never visit them; you can simply ignore the tokens.
          </p>
          <ul>
            {a.bait.slice(0, 8).map((b) => (
              <li key={b.address}>
                <b>{b.symbol}</b> <span className="wc-faint">{shortAddress(b.address)}</span>
                <span>{b.kind === "link" ? "Website in its name:" : "Its name:"} <code className="wc-mono">{b.kind === "link" ? b.match : b.name}</code></span>
                <Src ids={[b.src]} />
              </li>
            ))}
          </ul>
          {a.bait.length > 8 && <p className="wc-faint">and {a.bait.length - 8} more.</p>}
        </div>
      )}
      {junk > 0 && (
        <p className="wc-note">
          Not shown: {a.tiny.count > 0 && <>{plural(a.tiny.count, "tiny holding")} worth {usd(a.tiny.usd)} in total</>}
          {a.tiny.count > 0 && a.unpriced > 0 && " and "}
          {a.unpriced > 0 && plural(a.unpriced, "token") + " with no market price"}. These usually arrive uninvited; never open links that come with them.
        </p>
      )}
    </section>
  );
}
