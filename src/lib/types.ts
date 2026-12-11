// Shapes shared by the server (which fetches) and the browser (which analyses).
// Every figure carries a source id that points to an entry in `sources`, so the UI and the
// audit report can always say which CoinGecko endpoint it came from and when.

export type SourceId = string;

export type Source = {
  id: SourceId;
  label: string; // plain-English name, e.g. "Wallet balances"
  endpoint: string; // e.g. "GET /onchain/wallets/{address}/balances?networks=solana"
  fetchedAt: string; // ISO time the data was fetched from CoinGecko
};

export type AssetKind = "stable" | "sol" | "staked-sol" | "token";

/** One trading pool we can sell into, where the other side is SOL, staked SOL or a dollar coin. */
export type ExitPool = {
  address: string;
  name: string; // "WEN / SOL"
  dex: string; // "meteora"
  exitAsset: string; // what you'd receive: "SOL", "USDC", ...
  buyerUsd: number; // value of the exit asset sitting in the pool, ready to buy this coin
  createdAt: string | null;
  volume24hUsd: number | null;
  buys24h: number | null;
  sells24h: number | null;
  src: SourceId;
};

export type ExitData = {
  pools: ExitPool[]; // usable pools (largest first, capped)
  poolsSeen: number; // all pools CoinGecko listed for this coin on the first page
  skippedPools: number; // pools paired with coins we don't treat as money
  unreadPools: number; // usable pools whose contents couldn't be loaded (so "no buyers" isn't claimed)
  oldestPoolAt: string | null; // first pool creation time we saw (a stand-in for the coin's age)
  src: SourceId[];
};

export type SafetyData = {
  gtScore: number | null; // GeckoTerminal trust score, 0-100
  gtVerified: boolean | null;
  mintAuthority: "yes" | "no" | null; // can someone still create more of this coin?
  freezeAuthority: "yes" | "no" | null; // can someone freeze holders' coins?
  honeypot: boolean | "unknown" | null;
  holders: number | null;
  top10Pct: number | null; // share of supply held by the 10 biggest wallets
  devPct: number | null; // share of supply held by the creator's wallet
  launchpadDone: boolean | null; // false = still on its launchpad (bonding curve)
  imageUrl: string | null;
  src: SourceId;
};

export type MarketData = {
  rank: number | null; // CoinGecko market-cap rank
  volume24hUsd: number | null; // traded in 24h across all exchanges CoinGecko tracks
  src: SourceId;
};

export type PriceHistory = {
  closes: [number, number][]; // [unix seconds, USD close], oldest first, one per day
  src: SourceId;
};

export type Holding = {
  address: string; // token mint (native SOL uses 1111…1111)
  symbol: string;
  name: string;
  kind: AssetKind;
  balance: number | null;
  priceUsd: number | null;
  valueUsd: number | null;
  change24hPct: number | null;
  coingeckoId: string | null;
  exit?: ExitData | null; // undefined = not looked up, null = lookup failed
  safety?: SafetyData | null;
  market?: MarketData | null;
  history?: PriceHistory | null;
  src: SourceId;
};

export type WalletReport = {
  ok: true;
  version: 2;
  address: string;
  fetchedAt: string;
  totalHoldings: number; // every token account CoinGecko counted, including ones beyond the first page
  listedHoldings: number; // how many came back on the first (most valuable) page
  apiTotalUsd: number | null; // CoinGecko's own total, kept for cross-checking ours
  holdings: Holding[];
  solHistory: PriceHistory | null; // used for SOL and staked SOL
  solMarket: MarketData | null;
  sources: Source[];
  notes: string[]; // anything we couldn't look up, said plainly
  sample?: { id: string; label: string; blurb: string };
};

export type ReportError = { ok: false; error: string };

/** A check of one coin before buying it. The coin is a Holding with no balance, so the same safety and selling logic applies. */
export type CoinReport = {
  ok: true;
  version: 1;
  kind: "coin";
  address: string; // the coin's token address (mint)
  fetchedAt: string;
  coin: Holding;
  priceUsd: number | null;
  marketCapUsd: number | null; // null when CoinGecko hasn't verified the supply
  fdvUsd: number | null; // price × every coin that exists
  volume24hUsd: number | null; // traded in its Solana pools in 24h
  solHistory: PriceHistory | null;
  solMarket: MarketData | null;
  sources: Source[];
  notes: string[];
  sample?: { id: string; label: string; blurb: string };
};
