# Project: Wallet Watchdog (Long Tail hackathon, CoinGecko API x Superteam)
Track: Consumer Apps. One project, one track.

## What it is
A read-only Solana wallet health check for non-technical people. The user pastes a public wallet address and gets a plain-English result: a health score, what they hold, what they could realistically sell it for (exit liquidity), which of their own rules pass or fail, and the top fixes. "Treasury mode" tests a wallet against a policy and exports a dated audit report with evidence for each finding.

## Rules (important)
- Never commit, print, or log API keys. COINGECKO_API_KEY lives only in .env.local and is used only in server code (API routes).
- Read-only: no wallet connections, no signing, no moving funds.
- Every number shown must be calculated by code from API data and carry a source tag (endpoint + timestamp). Never invent figures.
- Must work with no LLM key (rule-based explanations) and include sample wallets so a judge can try it instantly.
- Show CoinGecko attribution wherever its data appears. Add a "not financial advice" note.
- Plain English for beginners. Say "easy to sell", not "liquidity".
- Verify every endpoint against docs.coingecko.com before using it. Do not guess request or response formats.
- Explain what you changed after each step, in simple terms.
- Commit after each working step with a clear message.

## Data
- Wallet balances: GET /onchain/wallets/{address}/balances (Analyst plan and above; Solana must be queried in its own call).
- Prices: GET /onchain/simple/networks/solana/token_price/{addresses} (up to 100 per call).
- Liquidity and pools: onchain token and pool endpoints.
- Header: x-cg-pro-api-key. Base: https://pro-api.coingecko.com/api/v3

## Environment
Windows. Project at C:\Users\ADMIN\treasury-watchdog. Next.js (App Router, src dir), TypeScript, Tailwind.

## Hackathon requirements
Public GitHub repo, live demo, demo video up to 3 minutes, README with .env.example (no real keys), "How CoinGecko API is used", "How Solana is used", 2-4 screenshots. Deadline: 15 Dec 2026, 23:59 UTC.
Not allowed: leaked keys, fabricated results, a reskinned template or Builder Kit recipe, mock-ups without a working build.