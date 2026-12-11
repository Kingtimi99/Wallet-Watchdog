// Saves real, timestamped snapshots of the example wallets and coins used by the "Try a real
// wallet" and "Try a real coin" buttons. It asks your own running app for each one, so the files
// contain exactly what a live check returns (CoinGecko data plus its sources), and adds a label
// describing what it is.
//
// Usage: start the app with a COINGECKO_API_KEY in .env.local (npm run dev), then run
//   node scripts/snapshot.mjs              (uses http://localhost:3000)
//   node scripts/snapshot.mjs http://localhost:3001
//   node scripts/snapshot.mjs http://localhost:3000 coin    (only the coins; or "wallet")

import { mkdir, readFile, writeFile } from "node:fs/promises";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const only = process.argv[3] ?? null;
const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}`, import.meta.url), "utf8"));
const samples = [
  ...(await read("samples.json")).map((s) => ({ ...s, api: "wallet" })),
  ...(await read("coin-samples.json")).map((s) => ({ ...s, api: "coin" })),
].filter((s) => !only || s.api === only);
const outDir = new URL("../public/samples/", import.meta.url);
await mkdir(outDir, { recursive: true });

for (const s of samples) {
  const res = await fetch(`${base}/api/${s.api}?address=${encodeURIComponent(s.address)}`);
  const report = await res.json().catch(() => null);
  if (!report?.ok) {
    console.error(`${s.id}: failed (${res.status}) ${report?.error ?? ""}`);
    process.exitCode = 1;
    continue;
  }
  report.sample = { id: s.id, label: s.label, blurb: s.blurb };
  await writeFile(new URL(`${s.id}.json`, outDir), JSON.stringify(report));
  if (s.api === "coin") {
    console.log(`${s.id}: ${report.coin.symbol}, fetched ${report.fetchedAt}`);
    continue;
  }
  const total = report.holdings.reduce((sum, h) => sum + (h.valueUsd ?? 0), 0);
  console.log(`${s.id}: ${report.holdings.length} holdings, $${Math.round(total).toLocaleString("en-US")}, fetched ${report.fetchedAt}`);
}
