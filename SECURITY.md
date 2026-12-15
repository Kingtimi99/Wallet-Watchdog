# Security

Wallet Watchdog is a read-only health check. It never connects to a wallet, never signs anything and can't move funds. A public wallet address is all it needs. This page explains what the app protects and how, how to report a problem, and how to deploy it safely.

## Reporting a problem

Please report security problems privately, not in a public issue:

- Use **[Report a vulnerability](https://github.com/Kingtimi99/Wallet-Watchdog/security/advisories/new)** on GitHub (the **Security** tab, then **Advisories**, then **Report a vulnerability**).
- Say what you found, how to reproduce it, and what someone could do with it.

We'll reply as soon as we can, fix confirmed problems first, and credit you unless you'd rather stay anonymous. The live site also publishes this contact at `/.well-known/security.txt`.

**In scope:** the code in this repository and the live demo. **Out of scope:** CoinGecko's own API, attacks that only flood the site with traffic, and attacks that need someone's device to be compromised already.

## What is protected, and how

### Your money and your secrets

- **Read-only by design.** No wallet connection, no signing and no transactions.
- **Pasted secrets go nowhere.** If someone pastes a recovery phrase (12 or more words) or a private key into the address box, the browser clears it at once and explains why it must never be shared. It isn't stored and isn't sent anywhere. See [`src/lib/input.ts`](src/lib/input.ts).

### The CoinGecko API key

- **Server only.** The key lives in the `COINGECKO_API_KEY` environment variable and is read by one file, [`src/lib/server/coingecko.ts`](src/lib/server/coingecko.ts). That file imports `server-only`, so the build fails if browser code ever imports it.
- **Never exposed.** The key is sent only to CoinGecko, as the `x-cg-pro-api-key` header. It is never logged, never put in a URL and never returned to the browser. Error messages are plain sentences with no internal details.
- **Never committed.** Git ignores every `.env*` file except `.env.example`, which holds a placeholder. On 11 Dec 2026 the files a browser can download, every file in the repository and the whole git history were searched for the real key. It wasn't found anywhere.

### The page in your browser

Every response carries these headers, set in [`next.config.ts`](next.config.ts):

| Header | What it stops |
|---|---|
| `Content-Security-Policy` | Scripts, styles, images, fonts and data connections are allowed only from this site. Plugins, `<base>` tag tricks, frames, `eval` and being shown inside another site's frame are all blocked. Even if a bug let someone slip HTML into the page, the browser wouldn't load their script or send data to their server. |
| `Strict-Transport-Security` | Browsers must use HTTPS for two years. |
| `X-Frame-Options: DENY` | Other sites can't hide the app in an invisible frame to trick clicks (for older browsers). |
| `X-Content-Type-Options: nosniff` | Browsers can't treat a data file as a script. |
| `Referrer-Policy: no-referrer` | When you click through to Solscan, GeckoTerminal or CoinGecko, they don't learn which wallet you were looking at. |
| `Permissions-Policy` | Camera, microphone, location, payments, USB and similar features are switched off, and so is the browser's ad-topics tracking. |
| `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy` | Pages on other sites can't reach into this window or load its files. The link-preview image is the one exception, so chat apps can show it. |

Also:

- The `X-Powered-By` header is removed, so the server doesn't announce its software.
- The development server relaxes a few of these rules so hot reloading works. Production uses the full set.
- The policy allows inline scripts (`'unsafe-inline'`). Next.js puts small inline scripts into prerendered pages, and those can't carry the per-visit codes (nonces) that would let the policy name each script, because a prerendered page is the same for everyone. The Next.js docs describe this trade-off. The app never inserts data as HTML: React escapes every value, and the only hand-written inline script is a fixed one-line theme loader.
- Links to other sites are built only from checked addresses and ids. They point only at Solscan, GeckoTerminal and CoinGecko, and open with `noopener noreferrer`. See [`src/lib/links.ts`](src/lib/links.ts).

### Text written by token creators

Anyone can create a Solana token and give it any name, including names built to deceive. Every token name and symbol is treated as untrusted. See [`src/lib/text.ts`](src/lib/text.ts).

- **Hidden characters are removed** before anything is shown: zero-width characters, right-to-left overrides, invisible tag characters and byte-order marks. Line breaks become spaces, and look-alike forms such as full-width letters are turned into normal ones.
- **Disguised copycats are still caught.** The copycat check reads tickers the way people see them, so look-alike Cyrillic or Greek letters, 0 for O, 1 for I, emoji and `$` signs don't help a fake. A token called "UЅDC" (its S is the Cyrillic letter Ѕ) at the wrong address is flagged "Not the real USD Coin".
- **The audit report can't be forged from inside.** Token names are escaped in the Markdown report, so they can't add links, formatting or fake table rows. The evidence file's SHA-256 fingerprint shows whether it was edited afterwards.
- **Names can't confuse lookups.** The lists of known coins use lookups that ignore JavaScript's built-in names, so a token called `__proto__` or `constructor` is just a name. Share links that contain such names are ignored.
- **Addresses from the API are checked** against the Solana address format before they're used in API calls or links.

### The API routes

There are two server routes for the website: `/api/wallet` checks a wallet and `/api/coin` checks one coin (the Telegram bot's route is [below](#the-telegram-bot)). See [`src/app/api/wallet/route.ts`](src/app/api/wallet/route.ts) and [`src/app/api/coin/route.ts`](src/app/api/coin/route.ts), with helpers in [`src/lib/server/guard.ts`](src/lib/server/guard.ts). A third, `/api/summary` ([route](src/app/api/summary/route.ts)), gives the browser extension a short verdict built from the same checks. All three work the same way:

- **It only reads.** It accepts `GET` and nothing else, and the address must match the Solana address format before anything happens.
- **Other websites can't use it** through their visitors' browsers. Requests that the browser marks as coming from another site get `403`. The one exception is `/api/summary` called from a browser extension page (`chrome-extension://` or `moz-extension://`): an extension is something the person installed, and only that route answers it, with the same limits (8 fresh checks a minute per visitor, plus the shared totals). The header can be faked outside a browser, which is why the limits still apply. The extension's price alerts use the same route, one watched item at a time, every 30 minutes, at most 5 items.
- **The API quota is protected.** Wallet checks: each visitor gets 8 fresh checks a minute, and all visitors together get 15 a minute and 1,000 a day on each server. Coin checks use about 6 CoinGecko calls instead of 20 to 40, so they allow 12 a minute per visitor, 30 a minute and 2,000 a day in total. Two people checking the same wallet or coin share one check, and a finished result is reused for 2 minutes. Flooding the limiter with fake visitors can't reset it: when its list is full, new visitors wait.
- **Visitors can't fake their IP address on Vercel.** Vercel overwrites the `X-Forwarded-For` header to prevent spoofing ([Vercel docs](https://vercel.com/docs/headers/request-headers#x-forwarded-for)). On other hosts, the shared per-minute and per-day limits still apply.
- **Answers are never cached** (`Cache-Control: no-store`), and "busy" answers say when to try again (`Retry-After`).
- **Calls to CoinGecko are bounded**: a 9-second timeout, at most 8 at once, one retry, and a fixed number of coins examined per wallet.

### The Telegram bot

The bot is optional: with no `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` set, `/api/telegram` answers `404` and does nothing. See [`src/app/api/telegram/route.ts`](src/app/api/telegram/route.ts) and [`src/lib/server/telegram.ts`](src/lib/server/telegram.ts).

- **Only Telegram gets in.** Telegram sends the webhook secret with every message ([Bot API, setWebhook](https://core.telegram.org/bots/api#setwebhook)). Anything without the right secret gets `401`; the comparison takes the same time whether the guess is close or not. Bodies over 64 KB are refused, and a message Telegram resends is handled once.
- **The token never leaves the server.** It's part of every Telegram request address, so those addresses and raw network errors are never logged or shown. The setup script doesn't print it either.
- **Same checks, same limits.** The bot uses the website's checks ([`src/lib/server/checks.ts`](src/lib/server/checks.ts)), so it shares the 2-minute memory and the per-server limits on CoinGecko calls. Each chat also gets its own limit (6 checks a minute in a private chat, 10 in a group), and in a group each coin is checked at most once every 10 minutes.
- **No wallet on show uninvited.** In groups the bot checks coin addresses automatically, but a wallet only when someone types `/check`. It ignores channels, other bots, and commands meant for other bots.
- **Pasted secrets get a warning.** A message that looks like a recovery phrase or private key gets a reply telling the sender to delete it. Groups use a stricter test (exactly 12 to 24 short lowercase words, like a real phrase) so ordinary sentences don't trigger it.
- **Replies are safe to display.** Coin names and symbols come from token creators, so they're escaped before going into a reply, and link previews are off.

### Your browser's storage

- Recent checks are kept in your browser's local storage. Only well-formed entries are read back, so a tampered entry is ignored. **Forget** clears them.
- The theme setting accepts only "light" or "dark".

### The code and its dependencies

- **No install scripts.** [`.npmrc`](.npmrc) stops packages from running their own scripts while they install. None of this project's packages need to, and install scripts are how most npm supply-chain attacks spread.
- **Automatic checks on every push** ([`.github/workflows/checks.yml`](.github/workflows/checks.yml)): an exact install from the lockfile, a check that every package is signed by the npm registry, a vulnerability audit, lint, the unit tests, a production build and a type check. The workflow can only read the repository, and each action it uses is pinned to an exact commit.
- **Dependabot** ([`.github/dependabot.yml`](.github/dependabot.yml)) suggests updates once a week, and only for releases that have been public for 7 days. Security fixes don't wait.
- **No hidden characters in the code.** A test fails if any source file contains invisible or direction-changing characters, which can make code read differently from how it runs (known as "Trojan Source").

## How it was checked

- **Unit tests.** [`src/lib/__tests__/security.test.ts`](src/lib/__tests__/security.test.ts) covers disguised names, copycats, lookups, links, the request guards and the rate limiter. [`src/lib/__tests__/source.test.ts`](src/lib/__tests__/source.test.ts) is the hidden-character check. Run them with `npm test`.
- **Headers and API refusals.** `npm run check:security -- <address of a running copy>` checks them. See the checklist below.
- **In a real browser**, on a production build, on 11 Dec 2026. The example wallets, coin details and charts, the theme switch, copy link, treasury mode and both downloads all worked under these rules with no console errors. Each protection was then tested by trying the attack it stops: loading a script from another site, sending data to another site, `eval`, a plugin, a `<base>` tag, and showing the page inside another site's frame. All were blocked.
- **Dependencies.** `npm audit` found 0 known vulnerabilities on 11 Dec 2026.

## Deploying safely: checklist

1. **Add the key as a Secret.** On Vercel, open the project's **Environment Variables**, add `COINGECKO_API_KEY` and choose the type **Secret**, so its value can't be read back after saving. Add it to **Production** only, so preview deployments show just the example wallets and can't spend the quota.
2. **Add one firewall rule.** It's free on every Vercel plan. The app's own limits live in each server's memory, and Vercel can run several servers at once, so add one shared limit in front of them. Open **Firewall**, then **Configure** and **New Rule**. Set: if **Request Path** starts with `/api/`, then **Rate Limit**, fixed window of **60 seconds**, **10 requests**, counted by **IP**, action **Too Many Requests (429)**. If you run the Telegram bot, add a second condition so the rule skips it: **Request Path** does not equal `/api/telegram` (all of a busy group's messages come from Telegram's own servers, and the bot has its own per-chat limits and secret check). Save, then **Review Changes** and **Publish**.
3. **Check the live site** after each deploy: `npm run check:security -- https://your-app.vercel.app`. Every line should say PASS.
4. **Turn on GitHub's security features.** In the repository's **Settings**, open **Advanced Security** and enable **Private vulnerability reporting**, **Dependabot alerts**, **Dependabot security updates**, and **Secret scanning** with **Push protection** (it blocks pushes that contain a key). Code scanning with CodeQL's default setup is a good extra.
5. **Look at your CoinGecko usage** in the CoinGecko developer dashboard now and then.
6. **Renew `security.txt` before 1 Dec 2027**, when it expires: change the `Expires` line in [`public/.well-known/security.txt`](public/.well-known/security.txt).

### If the key ever leaks

1. Create a new key in the CoinGecko developer dashboard.
2. Replace `COINGECKO_API_KEY` on Vercel and in your `.env.local`, then redeploy.
3. Delete the old key in the CoinGecko dashboard.

If the key was ever committed, deleting the commit isn't enough, because copies may already exist. Replacing the key (steps 1 to 3) is what makes it safe.

## Known limits

- **The limits are per server.** Without the firewall rule, someone could spread requests across several Vercel servers. CoinGecko's own plan limits are the final backstop.
- **Live checks can be used up.** Someone determined could spend the shared daily allowance of live checks. The example wallets keep working, and the allowance resets after a day.
- **The bot reads what it's sent.** Messages sent to the bot (and, in groups where it's an admin or privacy mode is off, every message) pass through the server to find addresses. Nothing is stored or logged; only addresses are looked up.
- **Wallet addresses go to CoinGecko.** Looking up a wallet means sending its public address to CoinGecko.
- **The app relies on CoinGecko's numbers.** It shows where every number came from and when, so you can check it.
- **Inline scripts are allowed**, for the reason given above.

No website can promise to be perfectly secure. These are the standard protections for an app like this, and each one was tested.
