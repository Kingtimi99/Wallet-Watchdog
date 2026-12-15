# Wallet Watchdog

**A plain-English health check for any Solana wallet.** Paste a public wallet address and see what it holds, what you could really sell it for, which red flags it has, and what to fix first. It's read-only, needs no sign-up, and every number shows where it came from.

Built for the **Long Tail hackathon** (CoinGecko API × Superteam), **Consumer Apps** track.

**Live demo:** https://wallet-watchdog.vercel.app · **Telegram bot:** [@Wallet_watchdogbot](https://t.me/Wallet_watchdogbot) · **Browser extension:** [install steps](#browser-extension)

**Demo video (1:30):** [docs/demo.mp4](docs/demo.mp4)

![A wallet check: the meme-coin example scores 28 out of 100, "At risk". Selling everything today would likely bring about $19,208, not the $33,970 on screen.](docs/screenshots/1-health-check.png)

## Why

A wallet app shows one big number: everything you hold, priced at today's price. That number assumes you could sell it all without moving the price. For small coins you can't. In the meme-coin example above (saved from the live CoinGecko API on 11 Dec 2026), the screen says **$33,970**, but selling everything at once would likely bring about **$19,208**. Only about $33,000 is waiting to buy its main coin.

Beginners also can't easily tell a copycat "USDC" from the real one, or know that someone can still freeze a coin they hold. Wallet Watchdog turns all of this into a score, a few plain sentences and a short list of fixes. Nobody has to connect a wallet.

## Try it in 10 seconds

1. Open the live demo, paste any Solana wallet address and press **Check wallet**. A live check takes a few seconds.
2. No wallet handy? Click **No wallet handy? See an example** for a real meme-coin wallet, clearly labelled as an example.
3. Under the result, open **Your rules** to test the wallet against your own limits, or **Audit report** to download a dated report.
4. Switch to **COIN CHECK** and click **No coin in mind? See an example** to see a fake WIF caught by its address.

The site opens clean, so a visitor never mistakes someone else's wallet for their own. The examples are real, saved from the live API, and each one shows when it was fetched. They load instantly and work without an API key. More examples open from a link: [Staked-SOL saver](https://wallet-watchdog.vercel.app/?sample=staked), [Big mixed wallet](https://wallet-watchdog.vercel.app/?sample=whale), [a well-known coin](https://wallet-watchdog.vercel.app/?mode=coin&sample=coin-known) and [a small meme coin](https://wallet-watchdog.vercel.app/?mode=coin&sample=coin-thin).

## What you get

### MY WALLET: the personal check

- **A health score out of 100**: Healthy (75 and up), Needs attention (50 to 74) or At risk (under 50). It's made of five parts, and you can see each one.
- **"If you sold everything today"**: the cash you'd likely get, next to the value on screen, and which coins lose the difference.
- **Red flags in plain words**: copycats of famous coins, honeypots, coins nobody is buying, coins someone can freeze or create more of, and coins still on their launchpad.
- **Scam-bait warnings**: free tokens named like "Claim at jup-drop.xyz" lure people to sites that empty wallets. Every token is checked, including tiny ones the list hides, and the app says plainly never to visit those sites. Hidden characters and disguised dots ("claim[.]site") don't get past it.
- **A bad-day slider** ("if prices fell 30%…") and the **worst real day of the last 90**, replayed on what the wallet holds today.
- **Top fixes**, each one tied to the rule it fixes.
- **Your own rules**: pick Play it safe, Balanced or I take risks, or set your own limits. Each rule passes or fails and shows its evidence.
- **Since your last check**: check a wallet again and it shows what changed. This history stays in your browser.
- **Help for first-timers**: "Where do I find my wallet address?" explains where to copy it. If someone pastes a secret recovery phrase or private key by mistake, the box clears it at once and explains why it must never be shared. An Ethereum address or a `.sol` name gets a clear hint instead of a generic error.

![What it's really worth: a big mixed wallet shows $17,415,461 on screen, but selling everything today would likely bring $15,198,206. Bars show where the money gets lost, coin by coin, with a safe sale size for each.](docs/screenshots/2-really-worth.png)

### Check a coin before you buy it

Paste a coin's address and get a verdict: **Likely a scam**, **High risk**, **Things to watch** or **No red flags**. It uses the same rules as the wallet check, so a coin gets the same answer either way.

- **The checklist**: is it the real coin or a copycat (matched by address, never by name)? Scam bait in its name? A honeypot? Are buyers waiting? Can someone freeze it or create more? How old is it, and who holds it? Each answer shows its source, and missing data says "Not known".
- **"If you bought $1,000 and sold it all at once"**: what you'd get back at today's price, for $100, $1,000 or $10,000, worked out from the buyers waiting in its pools.
- **Real examples**: a copycat using the WIF ticker, found in a real wallet (behind **See an example**), plus a well-known coin (JUP) and a small meme coin with few buyers (WEN), each a link away.
- **How the verdict is decided**: a copycat, a honeypot or scam bait means **Likely a scam**. Any other red flag or failed check means **High risk**, and so does a coin under 2 days old that hasn't been checked for a honeypot yet. Smaller warnings mean **Things to watch**: a trust score under 50, a few wallets or the creator holding a lot, or trading 3 times or more its whole value in a day (hype, bots or quick flipping).

![COIN CHECK in the dark theme: a coin using the WIF ticker is marked "Likely a scam" because its address isn't dogwifhat's. 2 checks fail, 1 is a watch, 7 pass and 1 is not known. Putting in $1,000 and selling at once would bring back about $501.](docs/screenshots/3-coin-check.png)

### Your rules and a dated report

Both sit in the wallet's detail tabs, under the result (**Your rules** and **Audit report**).

- **Pass, Fail or Can't tell** for each of your rules, with the evidence behind it and a fix. When data is missing the rule says "Can't tell" instead of guessing.
- **A dated audit report**: download a Markdown report plus a JSON evidence file. The evidence file holds every finding and the CoinGecko data behind it. Its SHA-256 fingerprint appears on screen and in the report, so anyone can check that the file wasn't edited. You can also print the report or save it as a PDF.
- **A share link** that reopens the same wallet and rules.

### Every number shows its source

Each figure has a small ⓘ next to it that names the CoinGecko endpoint it came from and when it was fetched. Every result ends with a full list of its sources. No AI writes anything: rules build every sentence from the numbers, so nothing is made up and no AI key is needed.

**Tap any coin** to see who is buying it: each trading pool, with how much SOL or dollar coins it holds. You also get the biggest sale that keeps the price slide under 1%, a 90-day price chart and the coin's safety facts.

![One coin up close: about $82,230 is waiting to buy ZBCN across 6 pools, so selling all $1,085,769 at once would bring about $76,441. Selling $831 or less at a time keeps each sale's slide under 1%. A 90-day price chart and safety facts sit alongside.](docs/screenshots/4-coin-detail.png)

It also works on phones, has a dark mode and works with a keyboard. Every chart can also be read as a table.

## How CoinGecko API is used

All data comes from the CoinGecko API, called only from server code. A full check makes about 20 to 40 calls, and fewer when the coins are already cached.

| What we need | Endpoint | Kept for |
|---|---|---|
| What the wallet holds, with prices and values | `GET /onchain/wallets/{address}/balances?networks=solana&per_page=100` | 2 min |
| A coin's name, price and market value (coin check) | `GET /onchain/networks/solana/tokens/{mint}` | 2 min |
| Each coin's trading pools | `GET /onchain/networks/solana/tokens/{mint}/pools` | 10 min |
| How much SOL or dollar coins each pool holds | `GET /onchain/networks/solana/pools/multi/{pools}?include_composition=true` (up to 50 pools a call) | 10 min |
| Which coin a pool trades, when a DexScreener or GeckoTerminal link gives a pool address instead of a coin | `GET /onchain/networks/solana/pools/multi/{pool}` | 10 min |
| Safety facts: freeze and mint powers, honeypot check, holders, launchpad status, trust score | `GET /onchain/networks/solana/tokens/{mint}/info` | 30 min |
| Market cap rank and 24-hour trading across all exchanges | `GET /coins/markets?vs_currency=usd&ids=…` | 5 min |
| 90-day prices for coins CoinGecko lists | `GET /coins/{id}/market_chart?vs_currency=usd&days=90&interval=daily` | 60 min |
| 90-day prices for coins it doesn't list | `GET /onchain/networks/solana/tokens/{mint}/ohlcv/day?limit=91&include_empty_intervals=true` | 60 min |

How it's wired:

- **One file talks to CoinGecko**: [`src/lib/server/coingecko.ts`](src/lib/server/coingecko.ts). It calls `https://pro-api.coingecko.com/api/v3` with the `x-cg-pro-api-key` header. The key comes from `COINGECKO_API_KEY` on the server and is never logged, returned or sent to the browser.
- **Every answer is tagged** with its endpoint and the time it was fetched. Cached answers keep their original time, so a source tag never makes data look fresher than it is.
- **Gentle on the API**: at most 8 calls at once, one retry after a rate limit or server error, a 9-second timeout, finished reports kept for 2 minutes, and one shared set of calls when two people check the same wallet. Each visitor gets 8 fresh checks a minute, and all visitors together get 15 a minute and 1,000 a day on each server.
- **Prices arrive with the balances**, so there's no separate price call. Price history for listed coins comes from CoinGecko's prices across all exchanges. On-chain charts follow a coin's busiest pool, and that can be faked, so they're only used for coins CoinGecko doesn't list.
- **Plan**: the wallet balances endpoint needs the Analyst plan or higher. Without a key, the example wallets still work and live checks explain that they're switched off.

## How Solana is used

- **Reads a Solana wallet's holdings**: native SOL and every SPL token account, through CoinGecko's on-chain wallet endpoint, with Solana asked for in its own call. Native SOL and wrapped SOL show as one line, because they're the same money.
- **Knows coins by their address (mint), never by name**: 5 dollar coins (USDC, USDT, PYUSD, USDS, USDG) and 9 staked-SOL tokens (JitoSOL, JupSOL, mSOL, bSOL, INF, hSOL, dSOL, vSOL, bonkSOL), each checked against CoinGecko's on-chain data. Staked SOL counts as SOL, because it can be swapped back through its staking pool.
- **Measures who is buying in Solana trading pools** (Orca, Raydium, Meteora and others). A pool only counts as a way out when its other side is SOL, staked SOL or a dollar coin. This also rules out fake pools where a junk coin's price is pumped up to make the pool look huge.
- **Checks Solana token powers**: whether a coin's freeze authority or mint authority is still active, meaning someone can freeze your coins or create more of them.
- **Spots launchpad coins** that haven't graduated to a real pool yet, and **copycats**: tokens that use a famous ticker like USDC, WIF or JUP from any address other than the real one.
- **Dates each coin** by its oldest Solana pool, and links every wallet and coin to Solscan.
- **Stays read-only**: no wallet connection, no signing and no transactions. A public address is all it needs.

## How the numbers are worked out

### What you could really sell it for

For each coin we add up the SOL and dollar coins waiting to buy it in its biggest Solana pools (up to 6). Then we treat that money as one simple pool:

```
cash from selling it all = B × V / (B + V)
price slide              = V / (B + V)
safe sale size           = B / 99      (the biggest sale with a slide of 1% or less)
```

Here **V** is the dollar value you're selling and **B** is the money waiting to buy it. This is the standard x × y = k pool formula, written in dollars. Small sales barely move the price. Selling as much as the pool holds loses half.

**Worked example**, using WEN in the meme-coin example wallet. The wallet holds **$30,596** of WEN, and about **$33,103** is waiting to buy it across 6 pools. Selling it all at once brings 33,103 × 30,596 / (33,103 + 30,596) ≈ **$15,900**, a **48.0%** slide. Selling **$334** or less at a time keeps each sale's slide at 1% or less.

Dollar coins count as cash, and SOL and staked SOL count at full value. A coin is **Easy** to sell when selling all of it at once slides less than 2%. It gets **Some slide** under 10%. It's **Hard** to sell at 10% or more, and shows **No buyers** when nobody is buying.

### The health score

| Part | Points | Full points when… | Zero points when… |
|---|---|---|---|
| Easy to cash out | 30 | selling everything at once loses nothing | it would lose 25% or more |
| Not all in one coin | 20 | the biggest coin is 30% of the wallet or less | it's 90% or more |
| Steady money cushion | 15 | 25% or more is in dollar coins | nothing is |
| No red-flag coins | 30 | no coin has a red flag | 40% or more of the value has one |
| No junk tokens | 5 | there are no spam or dust tokens | there are 40 or more |

Points scale evenly between the two ends. SOL and staked SOL count as one coin, because they rise and fall together. Dollar coins never count as the "biggest coin". **Small coins** (outside CoinGecko's top 500) also count as one group for "Not all in one coin", because they tend to fall together: five meme coins aren't really spread out. For "No red-flag coins", coins with a warning (a few wallets or the creator owning a lot, or a low trust score) count half as much as coins with a red flag.

**Red flags**, which cost points: a copycat, scam bait (a website or prize message in its name), a honeypot warning, no buyers, still on its launchpad, and a freeze or mint power that's still active. For established coins (top 500 by market cap on CoinGecko), freeze and mint powers are only notes. **Notes**, which are shown but cost nothing: a coin under 30 days old, a small coin whose 10 biggest wallets hold half or more of it, a creator holding 5% or more, a GeckoTerminal trust score under 25, and far more sellers than buyers in the last 24 hours.

### The worst real day

We take each day's price change over the last 90 days for SOL and the 6 largest other coins. We weight those changes by what the wallet holds today, with dollar coins staying flat, and report the worst day. Days when less than 60% of the wallet has price data are skipped.

### Limits, stated plainly

- **Only Solana pools are counted.** Many established coins also trade on big exchanges. The app says when that matters (for example "ZBCN, RENDER, TRUMP, JUP, PUMP and 6 more also trade on big exchanges"), but it doesn't count that trading, so those estimates lean cautious.
- **The pool math is a cautious estimate.** Pools that concentrate money near the current price can do better for small sales, and trading fees aren't included.
- **The 12 largest coins get the close look** (pools, safety facts, market data), and the 6 largest also get price history. Smaller coins count at their screen value, and the result says so.
- **Up to 100 token accounts** are read, most valuable first.
- **Holder numbers are in beta at CoinGecko**, so they're ignored when they're more than 30 days old.
- **It's a snapshot in time.** Prices and pools keep moving. This is not financial advice.

## Run it yourself

You need Node.js 20.9 or newer.

```bash
git clone https://github.com/Kingtimi99/Wallet-Watchdog.git
cd Wallet-Watchdog
npm install
cp .env.example .env.local    # on Windows: copy .env.example .env.local
# put your CoinGecko API key in .env.local
npm run dev
```

Then open http://localhost:3000. The example wallets work without a key. Live checks need `COINGECKO_API_KEY` from a plan that includes the wallet balances endpoint (Analyst or higher).

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app locally |
| `npm test` | Runs the unit tests: sell-price math, score, rules, audit report, history, address checks and the security tests |
| `npm run lint` | Checks the code style |
| `npm run build` | Makes the production build |
| `npm run snapshot` | Re-saves the example wallets and coins from the live API (needs the app running with a key; pass another address, like `npm run snapshot -- http://localhost:3001`, if it isn't on port 3000) |
| `npm run bot:secret` / `npm run bot:setup` | Sets up the optional Telegram bot (see [Telegram bot](#telegram-bot)) |
| `npm run check:security` | Checks a running copy's security headers and API refusals without using any API quota (pass the live address, like `npm run check:security -- https://your-app.vercel.app`) |

**Deploy**: import the repo on Vercel, add `COINGECKO_API_KEY` as an environment variable of type **Secret**, and deploy. Then follow the short [deployment checklist](SECURITY.md#deploying-safely-checklist): one free firewall rule, and one command to confirm the protections are live.

## Telegram bot

Most trading calls on Solana are shared in Telegram groups, so the same checks run there too.

- **In a private chat**, send any coin or wallet address (or a pump.fun, DexScreener or Solscan link) and the bot replies with a verdict: red flags, what you'd really get back if you sold, and a button to the full report.
- **In a group**, every coin address posted gets a verdict automatically: copycats, honeypots, who controls the coin. Wallets are only checked when someone types `/check <address>`, so nobody's wallet is put on show uninvited. The same coin is checked at most once every 10 minutes per group.
- **Replies are short and in sections**, so beginners get the answer at a glance and experts get the numbers:
  - **A coin:** the verdict, *What we found* (each failed or watched check), *If you buy $1,000* (what selling it all would really bring back), *The coin* (price, 24h trading, age, holders) and one *What to do* tip.
  - **A wallet:** the health score, *The money* (value on screen, what selling would bring, dollar coins, biggest coins, the worst real day), *Why this score* (only the parts that lost points, each with its reason), any warnings and a *First fix*.
- Every reply names CoinGecko as the source, gives the time the data was fetched, and says it's not financial advice.

**Set it up** (after deploying the site):

1. In Telegram, message [@BotFather](https://t.me/BotFather), send `/newbot`, and copy the token it gives you into `.env.local` as `TELEGRAM_BOT_TOKEN`.
2. Run `npm run bot:secret` to add a random `TELEGRAM_WEBHOOK_SECRET` to `.env.local`.
3. On Vercel, add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` (both as **Secret**) and `PUBLIC_SITE_URL` (your site's address), then redeploy.
4. Run `npm run bot:setup -- https://your-app.vercel.app`. It connects the bot to the site and sets its commands, without printing the token.
5. For groups: add the bot, then make it an admin (or send `/setprivacy` to @BotFather and choose **Disable**). Otherwise Telegram only shows it messages that start with `/`, so it can answer `/check` but can't spot coins on its own.

To switch it off: `npm run bot:setup -- --delete`.

## Browser extension

For Chrome, Brave and Edge. It checks a coin or wallet from wherever you're looking at it.

- **Toolbar button:** on a coin or wallet page on pump.fun, DexScreener, Birdeye, Jupiter, Solscan or GeckoTerminal, click the Wallet Watchdog button. The popup checks it straight away and shows the verdict: scam warnings, what you'd get back if you sold, the price, and the CoinGecko sources with their times. **Open the full check** takes you to the site for every detail. You can also paste an address or link.
- **Right-click:** highlight a contract address anywhere (a post on X, a Telegram Web chat), right-click and choose **Check with Wallet Watchdog**. The verdict opens in the same popup (a bare address is tried as a coin first, then as a wallet). It also works on links and on the page itself.
- **Price alerts:** after a check, choose **Alert me if it drops 10%, 20% or 30%** and click **Watch** (up to 5 coins or wallets). Every 30 minutes, while your browser is open, it re-checks them and shows a notification if the price (or the wallet's value) fell past your limit, or if a coin got a red flag. Click the notification to open the full check. It only warns you: it never sells or moves anything.
- **Few permissions:** `activeTab`, `contextMenus`, `storage`, plus `alarms` and `notifications` for the alerts. It reads nothing until you click it, and then only the address of the tab you're on, never the page. It can't see other tabs or your browsing. A pasted recovery phrase is cleared at once.
- DexScreener and GeckoTerminal links point to a trading pool rather than the coin. The site looks up the pool's coin through CoinGecko and says so in the report.

**Install it** (until it's in the Chrome Web Store):

1. Download or clone this repository.
2. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.
4. Optional: to use your own copy of the site, set its address in the extension's options. The default (the live demo) is in [`extension/config.js`](extension/config.js).

## Project structure

```
src/
  app/page.tsx               page shell: header, footer, CoinGecko attribution
  app/api/wallet/route.ts    wallet check route: checks the address, limits visitors, builds the report
  app/api/coin/route.ts      coin check route, with the same protections
  app/api/summary/route.ts   the short verdict the browser extension shows in its popup
  app/api/telegram/route.ts  the Telegram bot: takes messages from Telegram, checks addresses, replies
  lib/server/checks.ts       runs live checks for the site and the bot: shared memory and limits
  lib/server/telegram.ts     the only code that talks to Telegram (the bot token stays here)
  lib/bot.ts                 what the bot says: finds addresses in messages, writes the replies
  lib/server/coingecko.ts    the only code that talks to CoinGecko: key, cache, retries, source tags
  lib/server/buildReport.ts  gathers balances, pools, safety facts and prices (for a wallet or one coin)
  lib/server/guard.ts        request guards: visitor limits and the other-website check
  lib/analyze.ts             score, red flags, sell estimates, worst day (runs in the browser)
  lib/coin.ts                the coin check's verdict and checklist
  lib/bait.ts                spots scam-bait token names (websites, prize messages)
  lib/exit.ts                the sell-price math
  lib/policy.ts              rules, presets and share codes
  lib/audit.ts               the audit report (Markdown) and evidence file (JSON)
  lib/tokens.ts              known Solana addresses: dollar coins, staked SOL, famous tickers
  lib/text.ts                cleans token names and sees through disguised tickers
  lib/links.ts               links to Solscan, GeckoTerminal and CoinGecko, built only from checked values
  lib/history.ts             "since your last check", stored in your browser
  lib/input.ts               address box checks, including the pasted-secret guard
  lib/__tests__/             unit tests, including the security tests
  components/                the screens
public/samples/              the example wallets and coins, saved from the live API
public/.well-known/          security.txt: where to report a security problem
scripts/snapshot.mjs         re-saves those examples
scripts/check-security.mjs   checks a running copy's security headers
scripts/telegram-setup.mjs   connects the Telegram bot to the site
extension/                   the Chrome, Brave and Edge extension (load it unpacked)
.github/                     automatic checks on every push, and weekly dependency updates
next.config.ts               the security headers
SECURITY.md                  how the app is protected, how to report a problem, deployment checklist
```

## Privacy and security

- **Read-only.** It never connects to a wallet, never asks for a seed phrase and can't move funds.
- **Pasted secrets go nowhere.** Text that looks like a recovery phrase or private key is cleared in the browser as soon as it's pasted, before anything could be sent.
- **The API key stays on the server.** The browser only talks to this app (its `/api/wallet`, `/api/coin` and `/api/summary` routes and the saved examples), never to CoinGecko directly.
- **Fake coins can't fool the screen.** Hidden characters are stripped from token names, and copycat checks see through look-alike letters, so a "USDC" spelled with a Cyrillic letter is still flagged as a fake.
- **Locked-down pages.** Strict security headers block scripts from other sites, stop other sites from showing the page in a frame, and stop the page from sending data anywhere but this app. Other websites can't use its API either.
- **No accounts and no tracking.** Your recent checks are kept in your browser's local storage, and **Forget** clears them. The server has no database. It only holds recent reports (reused for 2 minutes) and visitor counts (for the rate limit) in memory, and a server restart wipes them.
- The wallet address you check is sent to CoinGecko to look it up.
- **The Telegram bot only accepts messages from Telegram** (they carry a secret only Telegram knows), keeps its token on the server, and stores nothing.

How each protection works, how it was tested, and how to report a problem: [SECURITY.md](SECURITY.md).

## What's next

- **Price alerts in Telegram.** The browser extension already has them. Next, the bot: `/watch <address> 20%` and it messages you when the coin or wallet falls that far, even with your computer off. It stays read-only: it warns you, you decide whether to sell.

## Credits

Data powered by [CoinGecko API](https://www.coingecko.com/en/api), including on-chain data from [GeckoTerminal](https://www.geckoterminal.com). Wallet Watchdog is not financial advice.

Built from scratch for the Long Tail hackathon (CoinGecko API × Superteam). First commit: 3 Dec 2026.
