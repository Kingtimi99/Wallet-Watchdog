// Connects the Telegram bot to the live site. Run it once after deploying (and again if the
// site's address or the secret changes). The bot token and webhook secret are never printed.
//
//   npm run bot:secret                       adds a new TELEGRAM_WEBHOOK_SECRET to .env.local
//   npm run bot:setup -- https://your.site   points Telegram at https://your.site/api/telegram
//   npm run bot:setup -- --delete            disconnects the bot from the site
//
// Settings come from the environment, or else from .env.local:
//   TELEGRAM_BOT_TOKEN       from @BotFather
//   TELEGRAM_WEBHOOK_SECRET  any 32+ letters, digits, _ or - (bot:secret makes one)
//   PUBLIC_SITE_URL          used when no address is given on the command line

import { randomBytes } from "node:crypto";
import { appendFile, readFile } from "node:fs/promises";

const ENV_FILE = new URL("../.env.local", import.meta.url);

async function loadEnv() {
  const env = {};
  try {
    for (const line of (await readFile(ENV_FILE, "utf8")).split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  } catch {
    // no .env.local: the environment alone is used
  }
  const get = (k) => (process.env[k] ?? env[k] ?? "").trim();
  return { token: get("TELEGRAM_BOT_TOKEN"), secret: get("TELEGRAM_WEBHOOK_SECRET"), site: get("PUBLIC_SITE_URL"), hasSecret: Boolean(get("TELEGRAM_WEBHOOK_SECRET")) };
}

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const cfg = await loadEnv();

if (args.includes("--new-secret")) {
  if (cfg.hasSecret) fail("TELEGRAM_WEBHOOK_SECRET is already set. Remove it from .env.local first to make a new one.");
  await appendFile(ENV_FILE, `\nTELEGRAM_WEBHOOK_SECRET=${randomBytes(32).toString("base64url")}\n`);
  console.log("✓ Added a new TELEGRAM_WEBHOOK_SECRET to .env.local. Copy it to your host's settings too (as a secret).");
  process.exit(0);
}

if (!/^\d{5,16}:[A-Za-z0-9_-]{30,64}$/.test(cfg.token)) fail("TELEGRAM_BOT_TOKEN is missing or doesn't look like a token from @BotFather.");

const base = /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(process.env.TELEGRAM_API_BASE ?? "")
  ? process.env.TELEGRAM_API_BASE
  : "https://api.telegram.org";

async function call(method, params = {}) {
  let res;
  try {
    res = await fetch(`${base}/bot${cfg.token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    fail(`Couldn't reach Telegram (${method}). Check your internet connection.`); // the error would hold the URL, so it isn't shown
  }
  const body = await res.json().catch(() => null);
  if (!body?.ok) fail(`Telegram refused ${method}: ${body?.description ?? `HTTP ${res.status}`}`);
  return body.result;
}

const me = await call("getMe");
console.log(`✓ Bot: @${me.username}`);

if (args.includes("--delete")) {
  await call("deleteWebhook", { drop_pending_updates: true });
  console.log("✓ Disconnected. The bot no longer receives messages.");
  process.exit(0);
}

if (!/^[A-Za-z0-9_-]{32,256}$/.test(cfg.secret)) fail("TELEGRAM_WEBHOOK_SECRET is missing or too short. Run: npm run bot:secret");

const siteArg = args.find((a) => !a.startsWith("--")) ?? cfg.site;
let site;
try {
  site = new URL(siteArg);
} catch {
  fail("Give the site's address, e.g. npm run bot:setup -- https://your-site.vercel.app (or set PUBLIC_SITE_URL).");
}
if (site.protocol !== "https:") fail("Telegram only sends to https addresses.");
const hook = `${site.origin}/api/telegram`;

await call("setWebhook", {
  url: hook,
  secret_token: cfg.secret,
  allowed_updates: ["message"],
  drop_pending_updates: true,
  max_connections: 10,
});
console.log(`✓ Messages now go to ${hook}`);

await call("setMyCommands", {
  commands: [
    { command: "check", description: "Check a Solana coin or wallet address" },
    { command: "help", description: "What this bot does" },
  ],
});
console.log("✓ Commands set: /check, /help");

if (!me.can_read_all_group_messages) {
  console.log(
    "ℹ In groups the bot only sees /check and replies to it. To have it check every coin posted, " +
      "make it a group admin, or turn off privacy mode in @BotFather (/setprivacy → Disable).",
  );
}
console.log(`ℹ Make sure the site has TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and PUBLIC_SITE_URL=${site.origin} set.`);
