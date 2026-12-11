import type { Analysis, Status } from "./analyze";
import { SOLANA_ADDRESS } from "./input";
import type { WalletReport } from "./types";

// "Since your last check": a few numbers per wallet, kept only in this browser (localStorage).
// Nothing here is sent anywhere.

export type Snapshot = { at: string; score: number; status: Status; screenUsd: number; cashOutUsd: number };
export type RecentCheck = Snapshot & { address: string };

const KEY = "wc-checks-v1";
const MAX_WALLETS = 12;
const MAX_PER_WALLET = 10;
type Store = Record<string, Snapshot[]>;

const STATUSES: Status[] = ["healthy", "attention", "risk"];
function isSnapshot(x: unknown): x is Snapshot {
  const s = x as Snapshot;
  return !!s && typeof s.at === "string" && Number.isFinite(s.score) && STATUSES.includes(s.status)
    && Number.isFinite(s.screenUsd) && Number.isFinite(s.cashOutUsd);
}

function load(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    // Storage can be edited by anyone with access to the browser: keep only real addresses
    // (which also rules out keys like "__proto__") and well-formed entries.
    const store: Store = {};
    for (const [address, list] of Object.entries(raw)) {
      if (SOLANA_ADDRESS.test(address) && Array.isArray(list)) store[address] = list.filter(isSnapshot).slice(-MAX_PER_WALLET);
    }
    return store;
  } catch {
    return {};
  }
}

function save(store: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // storage full or blocked: the feature just stays off
  }
}

const latest = (list: Snapshot[] | undefined) => Date.parse(list?.[list.length - 1]?.at ?? "") || 0;

export function snapshotOf(a: Analysis, report: WalletReport): Snapshot {
  return { at: report.fetchedAt, score: a.score, status: a.status, screenUsd: a.screenUsd, cashOutUsd: a.cashOutUsd };
}

/** Saves this check and returns the one before it, if there was one. */
export function remember(address: string, snap: Snapshot): Snapshot | null {
  if (!SOLANA_ADDRESS.test(address)) return null;
  const store = load();
  const list = (store[address] ?? []).filter((s) => s.at !== snap.at);
  const before = list.filter((s) => s.at < snap.at);
  const prev = before[before.length - 1] ?? null;
  store[address] = [...list, snap].sort((x, y) => (x.at < y.at ? -1 : 1)).slice(-MAX_PER_WALLET);
  const keep = Object.keys(store).sort((x, y) => latest(store[y]) - latest(store[x])).slice(0, MAX_WALLETS);
  save(Object.fromEntries(keep.map((k) => [k, store[k]])));
  return prev;
}

export function recentChecks(max = 4): RecentCheck[] {
  const store = load();
  return Object.entries(store)
    .filter(([, list]) => list.length > 0)
    .map(([address, list]) => ({ address, ...list[list.length - 1] }))
    .sort((x, y) => (x.at < y.at ? 1 : -1))
    .slice(0, max);
}

export function forgetChecks() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing to do
  }
}
