import "server-only";
import { CoinGeckoError, cg, cgOptional, type Fetched } from "./coingecko";
import { SOLANA_ADDRESS } from "@/lib/input";
import { isCoinGeckoId } from "@/lib/links";
import { cleanText } from "@/lib/text";
import { exitAsset, isSol, isStable, isStakedSol, NATIVE_SOL, WSOL } from "@/lib/tokens";
import type {
  AssetKind, CoinReport, ExitData, ExitPool, Holding, MarketData, PriceHistory, SafetyData, Source, WalletReport,
} from "@/lib/types";

// Builds a WalletReport from CoinGecko's onchain API. This file only gathers and tidies data;
// every judgement (scores, rules, fixes) happens in src/lib/analyze.ts so it can be re-run
// instantly in the browser when someone changes their rules.

const DETAILED = 12; // coins we look at closely (pools, safety, market data)
const WITH_HISTORY = 6; // coins whose 90-day price history we fetch
const POOLS_PER_COIN = 6; // biggest usable pools we keep per coin
const MULTI_POOL_BATCH = 50; // documented maximum for /pools/multi
const MIN_DETAIL_USD = 1;
const HOLDER_DATA_MAX_AGE_DAYS = 30;

const TTL = {
  balances: 2 * 60_000,
  token: 2 * 60_000,
  pools: 10 * 60_000,
  composition: 10 * 60_000,
  info: 30 * 60_000,
  history: 60 * 60_000,
  markets: 5 * 60_000,
};

// ---- Raw CoinGecko shapes (only the fields we read; all verified against live responses) ----

type RawBalance = {
  address?: string; token_type?: string; name?: string; symbol?: string; decimals?: number;
  coingecko_coin_id?: string | null; balance_raw?: string; balance?: string | null;
  price_usd?: string | null; value_usd?: string | null; h24_price_change_percentage?: string | null;
};
type RawBalances = {
  data?: { attributes?: { total_value_usd?: string; total_holdings?: number; balances?: RawBalance[] } };
};
type Rel = { data?: { id?: string } };
type RawPool = {
  id?: string;
  attributes?: {
    address?: string; name?: string; pool_created_at?: string | null; reserve_in_usd?: string | null;
    base_token_liquidity_usd?: string | null; quote_token_liquidity_usd?: string | null;
    volume_usd?: { h24?: string | null };
    transactions?: { h24?: { buys?: number; sells?: number } };
  };
  relationships?: { base_token?: Rel; quote_token?: Rel; dex?: Rel };
};
type RawPoolList = { data?: RawPool[] };
type RawInfo = {
  data?: {
    attributes?: {
      image_url?: string | null; gt_score?: number | null; gt_verified?: boolean;
      mint_authority?: string | null; freeze_authority?: string | null; is_honeypot?: boolean | string | null;
      holders?: { count?: number | null; distribution_percentage?: { top_10?: string | null }; last_updated?: string | null };
      developer_holding_percentage?: string | null;
      launchpad_details?: { completed?: boolean } | null;
    };
  };
};
type RawToken = {
  data?: {
    attributes?: {
      address?: string; name?: string; symbol?: string; coingecko_coin_id?: string | null;
      price_usd?: string | null; fdv_usd?: string | null; market_cap_usd?: string | null;
      total_reserve_in_usd?: string | null; volume_usd?: { h24?: string | null };
    };
  };
};
type RawOhlcv = { data?: { attributes?: { ohlcv_list?: number[][] } } };
type RawMarketChart = { prices?: number[][] };
type RawMarket = { id?: string; market_cap_rank?: number | null; total_volume?: number | null };

// ---- small helpers ----

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
const mintOf = (rel?: Rel): string | null => {
  const id = rel?.data?.id;
  if (!id) return null;
  const i = id.indexOf("_");
  return i >= 0 ? id.slice(i + 1) : id;
};
// Names and symbols are written by token creators: remove hidden characters, then shorten.
const clip = (s: unknown, n: number, fallback: string) => {
  const t = typeof s === "string" ? cleanText(s) : "";
  return t ? (t.length > n ? `${t.slice(0, n - 1)}…` : t) : fallback;
};
// Addresses from API answers go into request paths and links only if they're well-formed.
const isAddress = (a: unknown): a is string => typeof a === "string" && SOLANA_ADDRESS.test(a);
const safeImage = (u?: string | null) => (u && /^https:\/\//.test(u) ? u : null);

function kindOf(mint: string): AssetKind {
  if (isStable(mint)) return "stable";
  if (isSol(mint)) return "sol";
  if (isStakedSol(mint)) return "staked-sol";
  return "token";
}

function toHolding(b: RawBalance, src: string): Holding {
  const mint = String(b.address ?? "");
  const decimals = typeof b.decimals === "number" ? b.decimals : null;
  const raw = num(b.balance_raw);
  return {
    address: mint,
    symbol: clip(b.symbol, 20, "?"),
    name: clip(b.name, 60, "Unknown token"),
    kind: kindOf(mint),
    balance: num(b.balance) ?? (raw !== null && decimals !== null ? raw / 10 ** decimals : null),
    priceUsd: num(b.price_usd),
    valueUsd: num(b.value_usd),
    change24hPct: num(b.h24_price_change_percentage),
    coingeckoId: isCoinGeckoId(b.coingecko_coin_id) ? b.coingecko_coin_id : null,
    src,
  };
}

// Native SOL and wrapped SOL are the same money, so show them as one line.
function mergeSol(list: Holding[]): Holding[] {
  const sol = list.filter((h) => h.address === NATIVE_SOL || h.address === WSOL);
  if (sol.length < 2) return list;
  const sum = (pick: (h: Holding) => number | null) =>
    sol.some((h) => pick(h) !== null) ? sol.reduce((s, h) => s + (pick(h) ?? 0), 0) : null;
  const merged: Holding = {
    ...sol[0],
    address: NATIVE_SOL,
    symbol: "SOL",
    name: "Solana",
    balance: sum((h) => h.balance),
    valueUsd: sum((h) => h.valueUsd),
    priceUsd: sol.find((h) => h.priceUsd !== null)?.priceUsd ?? null,
  };
  return [merged, ...list.filter((h) => h.address !== NATIVE_SOL && h.address !== WSOL)];
}

// Price history, as "price at each midnight UTC" so different coins line up day by day.
// Listed coins use CoinGecko's price across all exchanges. A token's onchain chart follows its
// "most liquid" pool, which scammers can fake (SOL's top pool was a 2-day-old fake when we
// checked), so onchain charts are only used for coins CoinGecko doesn't list.
const DAY = 86_400;
type HistoryRaw = { kind: "market"; f: Fetched<RawMarketChart> } | { kind: "pool"; f: Fetched<RawOhlcv> };

function fetchHistory(h: { address: string; coingeckoId: string | null }, name: string): Promise<HistoryRaw | null> {
  if (h.coingeckoId) {
    return cgOptional<RawMarketChart>(
      `/coins/${encodeURIComponent(h.coingeckoId)}/market_chart?vs_currency=usd&days=90&interval=daily`,
      `90-day prices for ${name}`, TTL.history
    ).then((f) => (f ? { kind: "market", f } : null));
  }
  return cgOptional<RawOhlcv>(
    `/onchain/networks/solana/tokens/${h.address}/ohlcv/day?limit=91&include_empty_intervals=true`,
    `90-day prices for ${name} (main pool)`, TTL.history
  ).then((f) => (f ? { kind: "pool", f } : null));
}

function toHistory(raw: HistoryRaw | null): PriceHistory | null {
  if (!raw) return null;
  const now = Date.now() / 1000;
  let points: [number, number][] = [];
  if (raw.kind === "market") {
    // [ms, price]: keep the midnight points; the last point is "right now" and is skipped.
    points = (raw.f.data.prices ?? [])
      .filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[1] > 0)
      .map((p) => [Math.round(p[0] / 1000), p[1]] as [number, number])
      .filter(([t]) => t % DAY === 0);
  } else {
    // Daily candles [open time, o, h, l, close, volume]: the close is the price at the next midnight.
    points = (raw.f.data.data?.attributes?.ohlcv_list ?? [])
      .filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[4]) && c[4] > 0)
      .map((c) => [c[0] + DAY, c[4]] as [number, number])
      .filter(([t]) => t <= now && t % DAY === 0);
  }
  const closes = [...new Map(points).entries()].sort((a, b) => a[0] - b[0]);
  return closes.length >= 2 ? { closes, src: raw.f.source.id } : null;
}

function toSafety(f: Fetched<RawInfo> | null): SafetyData | null {
  const a = f?.data.data?.attributes;
  if (!f || !a) return null;
  const yesNo = (v?: string | null) => (v === "yes" || v === "no" ? v : null);
  // Holder numbers are in beta at CoinGecko; ignore them when they're stale.
  const holdersAt = a.holders?.last_updated ? Date.parse(a.holders.last_updated) : NaN;
  const holdersFresh =
    Number.isFinite(holdersAt) && Date.now() - holdersAt < HOLDER_DATA_MAX_AGE_DAYS * 86_400_000;
  return {
    gtScore: num(a.gt_score),
    gtVerified: typeof a.gt_verified === "boolean" ? a.gt_verified : null,
    mintAuthority: yesNo(a.mint_authority),
    freezeAuthority: yesNo(a.freeze_authority),
    honeypot: a.is_honeypot === true || a.is_honeypot === false ? a.is_honeypot : a.is_honeypot === "unknown" ? "unknown" : null,
    holders: holdersFresh ? num(a.holders?.count) : null,
    top10Pct: holdersFresh ? num(a.holders?.distribution_percentage?.top_10) : null,
    devPct: num(a.developer_holding_percentage),
    launchpadDone: a.launchpad_details ? Boolean(a.launchpad_details.completed) : null,
    imageUrl: safeImage(a.image_url),
    src: f.source.id,
  };
}

type Candidate = { pool: RawPool; address: string; exitAsset: string; exitSide: "base" | "quote" };

/** From a coin's pool list, keep pools where the other side is SOL, staked SOL or a dollar coin. */
function usablePools(mint: string, list: RawPool[]) {
  const usable: Candidate[] = [];
  let skipped = 0;
  let oldest: string | null = null;
  for (const pool of list) {
    const created = pool.attributes?.pool_created_at ?? null;
    if (created && (!oldest || Date.parse(created) < Date.parse(oldest))) oldest = created;
    const base = mintOf(pool.relationships?.base_token);
    const quote = mintOf(pool.relationships?.quote_token);
    const exitSide = base === mint ? "quote" : quote === mint ? "base" : null;
    const other = exitSide === "quote" ? quote : exitSide === "base" ? base : null;
    const asset = other ? exitAsset(other) : null;
    const address = pool.attributes?.address;
    if (!asset || !exitSide || !isAddress(address)) {
      skipped += 1;
      continue;
    }
    usable.push({ pool, address, exitAsset: asset, exitSide });
  }
  usable.sort((a, b) => (num(b.pool.attributes?.reserve_in_usd) ?? 0) - (num(a.pool.attributes?.reserve_in_usd) ?? 0));
  return { usable: usable.slice(0, POOLS_PER_COIN), skipped, oldest, seen: list.length };
}

type Track = <T>(f: Fetched<T> | null) => Fetched<T> | null;

/** Remembers where each piece of data came from, so the report can list its sources. */
function sourceTracker() {
  const sources = new Map<string, Source>();
  const track: Track = (f) => {
    if (f) sources.set(f.source.id, f.source);
    return f;
  };
  return { track, list: () => [...sources.values()] };
}

/**
 * Looks closely at some coins: who is waiting to buy them (pools), safety info, price history
 * and market data. Fills in exit, safety, history and market on each holding. Used by both the
 * wallet check and the coin check, so both judge a coin from exactly the same data.
 */
async function lookCloser(detailed: Holding[], withHistory: Holding[], opts: { solToo: boolean }, track: Track) {
  const coinIds = [...new Set([...detailed.map((h) => h.coingeckoId), opts.solToo ? "solana" : null].filter(Boolean))] as string[];
  const label = (h: Holding) => h.symbol.slice(0, 16);

  // Everything at once: pools, safety info, price history and market data.
  const [poolLists, infos, histories, solHist, markets] = await Promise.all([
    Promise.all(detailed.map((h) =>
      cgOptional<RawPoolList>(`/onchain/networks/solana/tokens/${h.address}/pools`, `Trading pools for ${label(h)}`, TTL.pools))),
    Promise.all(detailed.map((h) =>
      cgOptional<RawInfo>(`/onchain/networks/solana/tokens/${h.address}/info`, `Safety info for ${label(h)}`, TTL.info))),
    Promise.all(withHistory.map((h) => fetchHistory(h, label(h)))),
    opts.solToo ? fetchHistory({ address: WSOL, coingeckoId: "solana" }, "SOL") : Promise.resolve(null),
    coinIds.length
      ? cgOptional<RawMarket[]>(
          `/coins/markets?vs_currency=usd&ids=${coinIds.map(encodeURIComponent).join(",")}&per_page=250`,
          "Market data (all exchanges)", TTL.markets)
      : Promise.resolve(null),
  ]);

  // For the pools we'll use, fetch how much SOL / dollar coins actually sit in each one.
  const picks = detailed.map((h, i) => {
    const list = track(poolLists[i])?.data.data;
    return Array.isArray(list) ? usablePools(h.address, list) : null;
  });
  const wanted = [...new Set(picks.flatMap((p) => p?.usable.map((c) => c.address) ?? []))];
  const composition = new Map<string, { pool: RawPool; src: string }>();
  for (let i = 0; i < wanted.length; i += MULTI_POOL_BATCH) {
    const chunk = wanted.slice(i, i + MULTI_POOL_BATCH);
    const f = track(
      await cgOptional<{ data?: RawPool[] }>(
        `/onchain/networks/solana/pools/multi/${chunk.join(",")}?include_composition=true`,
        "Pool contents", TTL.composition)
    );
    for (const pool of f?.data.data ?? []) {
      const a = pool.attributes?.address;
      if (a && f) composition.set(a, { pool, src: f.source.id });
    }
  }

  const failed = { pools: [] as string[], info: [] as string[] };
  detailed.forEach((h, i) => {
    const pick = picks[i];
    const listSrc = poolLists[i]?.source.id;
    if (!pick || !listSrc) {
      h.exit = null;
      failed.pools.push(h.symbol);
    } else {
      const pools: ExitPool[] = [];
      const srcs = new Set<string>([listSrc]);
      let unread = 0;
      for (const c of pick.usable) {
        const comp = composition.get(c.address);
        if (!comp) {
          unread += 1;
          continue;
        }
        const a = comp.pool.attributes ?? {};
        const buyer = num(c.exitSide === "quote" ? a.quote_token_liquidity_usd : a.base_token_liquidity_usd);
        if (buyer === null || buyer <= 0) continue;
        srcs.add(comp.src);
        pools.push({
          address: c.address,
          name: clip(a.name ?? c.pool.attributes?.name, 40, "Pool"),
          dex: mintOf(comp.pool.relationships?.dex) ?? mintOf(c.pool.relationships?.dex) ?? "unknown",
          exitAsset: c.exitAsset,
          buyerUsd: buyer,
          createdAt: a.pool_created_at ?? null,
          volume24hUsd: num(a.volume_usd?.h24),
          buys24h: num(a.transactions?.h24?.buys),
          sells24h: num(a.transactions?.h24?.sells),
          src: comp.src,
        });
      }
      pools.sort((a, b) => b.buyerUsd - a.buyerUsd);
      const exit: ExitData = {
        pools,
        poolsSeen: pick.seen,
        skippedPools: pick.skipped,
        unreadPools: unread,
        oldestPoolAt: pick.oldest,
        src: [...srcs],
      };
      h.exit = exit;
    }

    const safety = toSafety(track(infos[i]));
    h.safety = safety;
    if (!safety) failed.info.push(h.symbol);
  });

  const historyFrom = (raw: HistoryRaw | null) => {
    if (raw) track(raw.f as Fetched<unknown>);
    return toHistory(raw);
  };
  withHistory.forEach((h, i) => {
    h.history = historyFrom(histories[i]);
  });
  const solHistory = historyFrom(solHist);

  const marketData = track(markets);
  const byId = new Map<string, MarketData>();
  if (marketData && Array.isArray(marketData.data)) {
    for (const m of marketData.data) {
      if (m?.id) byId.set(m.id, { rank: num(m.market_cap_rank), volume24hUsd: num(m.total_volume), src: marketData.source.id });
    }
  }
  for (const h of detailed) h.market = h.coingeckoId ? byId.get(h.coingeckoId) ?? null : null;
  return { failed, solHistory, byId };
}

export async function buildReport(address: string): Promise<WalletReport> {
  const { track, list: sources } = sourceTracker();
  const notes: string[] = [];

  // 1) What's in the wallet. Required: if this fails, the whole check fails.
  const bal = track(
    await cg<RawBalances>(`/onchain/wallets/${address}/balances?networks=solana&per_page=100`, "Wallet balances", TTL.balances)
  )!;
  const attrs = bal.data.data?.attributes;
  const rawList = Array.isArray(attrs?.balances) ? attrs.balances : [];
  const holdings = mergeSol(rawList.map((b) => toHolding(b, bal.source.id)));

  // 2) Pick the coins worth a closer look: the biggest ones that aren't SOL or dollar coins.
  const tokens = holdings
    .filter((h) => h.kind === "token" && (h.valueUsd ?? 0) >= MIN_DETAIL_USD && isAddress(h.address))
    .sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0));
  const detailed = tokens.slice(0, DETAILED);
  const withHistory = detailed.slice(0, WITH_HISTORY);
  const holdsSol = holdings.some((h) => (h.kind === "sol" || h.kind === "staked-sol") && (h.valueUsd ?? 0) >= MIN_DETAIL_USD);

  // 3) Pools, safety, history and market data for those coins.
  const { failed, solHistory, byId } = await lookCloser(detailed, withHistory, { solToo: holdsSol }, track);

  // 4) Say plainly what we couldn't do.
  const total = Number(attrs?.total_holdings ?? holdings.length);
  if (total > rawList.length) {
    notes.push(`Counted the ${rawList.length} most valuable of ${total} token accounts.`);
  }
  if (tokens.length > detailed.length) {
    notes.push(`The ${detailed.length} largest coins were checked in detail; ${tokens.length - detailed.length} smaller ones count at screen value.`);
  }
  if (failed.pools.length) notes.push(`Trading pools couldn't be loaded for: ${failed.pools.join(", ")}.`);
  if (failed.info.length) notes.push(`Safety info couldn't be loaded for: ${failed.info.join(", ")}.`);
  if (holdsSol && !solHistory) notes.push("SOL's price history couldn't be loaded, so the bad-day replay is incomplete.");

  return {
    ok: true,
    version: 2,
    address,
    fetchedAt: bal.source.fetchedAt,
    totalHoldings: total,
    listedHoldings: rawList.length,
    apiTotalUsd: num(attrs?.total_value_usd),
    holdings,
    solHistory,
    solMarket: byId.get("solana") ?? null,
    sources: sources(),
    notes,
  };
}

/** If the address is a Solana trading pool, the coin traded in it (not the SOL or dollar side). */
async function coinOfPool(address: string, track: Track): Promise<{ mint: string; name: string } | null> {
  const f = track(await cgOptional<{ data?: RawPool[] }>(`/onchain/networks/solana/pools/multi/${address}`, "Pool lookup", TTL.pools));
  const pool = f?.data.data?.find((p) => p.attributes?.address === address);
  if (!pool) return null;
  const base = mintOf(pool.relationships?.base_token);
  const quote = mintOf(pool.relationships?.quote_token);
  const coin = base && exitAsset(base) && quote && !exitAsset(quote) ? quote : base;
  return isAddress(coin) && coin !== address ? { mint: coin, name: clip(pool.attributes?.name, 40, "a pool") } : null;
}

/**
 * Checks one coin before someone buys it: its own details (name, price, market size), then the
 * same pool, safety, history and market lookups a wallet check makes for each coin it holds.
 */
export async function buildCoinReport(address: string): Promise<CoinReport> {
  const { track, list: sources } = sourceTracker();
  const notes: string[] = [];

  // 1) The coin itself. Required: CoinGecko answers 404 for addresses that aren't coins it knows.
  // Links from DexScreener and GeckoTerminal hold a trading pool's address instead of the coin's,
  // so a 404 gets one more try: if the address is a pool, its coin is checked.
  let mint = address;
  let tok: Fetched<RawToken>;
  try {
    tok = track(await cg<RawToken>(`/onchain/networks/solana/tokens/${mint}`, "Coin details", TTL.token))!;
  } catch (e) {
    if (!(e instanceof CoinGeckoError && e.status === 404)) throw e;
    const pool = await coinOfPool(address, track);
    if (!pool) throw e;
    mint = pool.mint;
    notes.push(`That address is a trading pool (${pool.name}), so this checks the coin traded in it.`);
    tok = track(await cg<RawToken>(`/onchain/networks/solana/tokens/${mint}`, "Coin details", TTL.token))!;
  }
  const a = tok.data.data?.attributes;
  if (!a) throw new CoinGeckoError("No coin data", 404);
  const kind = kindOf(mint);
  const coin: Holding = {
    address: mint,
    symbol: clip(a.symbol, 20, "?"),
    name: clip(a.name, 60, "Unknown token"),
    kind,
    balance: null,
    priceUsd: num(a.price_usd),
    valueUsd: null,
    change24hPct: null,
    coingeckoId: isCoinGeckoId(a.coingecko_coin_id) ? a.coingecko_coin_id : null,
    src: tok.source.id,
  };

  // 2) Pools, safety, history and market data: exactly what a wallet check uses.
  const { failed, solHistory, byId } = await lookCloser([coin], [coin], { solToo: kind !== "token" && kind !== "stable" }, track);
  if (failed.pools.length) notes.push("Its trading pools couldn't be loaded, so we can't say how easy it is to sell.");
  if (failed.info.length) notes.push("Its safety info couldn't be loaded, so some checks are missing.");

  return {
    ok: true,
    version: 1,
    kind: "coin",
    address: mint,
    fetchedAt: tok.source.fetchedAt,
    coin,
    priceUsd: coin.priceUsd,
    marketCapUsd: num(a.market_cap_usd),
    fdvUsd: num(a.fdv_usd),
    volume24hUsd: num(a.volume_usd?.h24),
    solHistory,
    solMarket: byId.get("solana") ?? null,
    sources: sources(),
    notes,
  };
}
