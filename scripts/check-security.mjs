// Checks that a running copy of Wallet Watchdog sends its security headers and refuses the
// requests it should. Nothing here makes the app call CoinGecko, so it uses no API quota.
//
//   npm run check:security                                  checks http://localhost:3000
//   npm run check:security -- https://your-app.vercel.app   checks the live site
//
// Check a production build (npm run build, then npm start) or the live site. The development
// server relaxes a few rules on purpose so that hot reloading works.

const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/+$/, "");
// One of the example wallets. Every request below that uses it is refused before any lookup.
const WALLET = "9K2hYKANAxrFUWcGvqjd1vwdreVAJC7rCB2whzBsmKoX";

const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: Boolean(ok), detail });

let page;
try {
  page = await fetch(`${BASE}/`);
} catch (e) {
  console.error(`Couldn't reach ${BASE} (${e.cause?.code ?? e.message}). Is the app running?`);
  process.exit(1);
}

const h = page.headers;
const csp = h.get("content-security-policy") ?? "";
const directive = (name) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? "missing";
if (csp.includes("'unsafe-eval'")) {
  console.log("Note: this looks like the development server, which relaxes some rules on purpose.");
  console.log("Check a production build (npm run build, then npm start) or the live site instead.\n");
}

// The page
check("The page loads", page.ok, String(page.status));
check("A Content Security Policy is set", directive("default-src") === "default-src 'self'", csp || "missing");
check("Scripts only come from this site, and eval is blocked", directive("script-src") === "script-src 'self' 'unsafe-inline'", directive("script-src"));
check("Data can only be sent to this site", directive("connect-src") === "connect-src 'self'", directive("connect-src"));
check("No plugins and no <base> tag tricks", directive("object-src") === "object-src 'none'" && directive("base-uri") === "base-uri 'none'");
check("Forms can only send to this site", directive("form-action") === "form-action 'self'", directive("form-action"));
check("Other sites can't show the page in a frame (CSP)", directive("frame-ancestors") === "frame-ancestors 'none'", directive("frame-ancestors"));
check("Other sites can't show the page in a frame (X-Frame-Options)", h.get("x-frame-options") === "DENY", h.get("x-frame-options") ?? "missing");
const hsts = h.get("strict-transport-security") ?? "";
check("Browsers must use HTTPS for at least a year (HSTS)", Number(hsts.match(/max-age=(\d+)/)?.[1] ?? 0) >= 31_536_000, hsts || "missing");
check("Files can't be read as a different type (nosniff)", h.get("x-content-type-options") === "nosniff", h.get("x-content-type-options") ?? "missing");
check("Sites you click through to don't learn which wallet you checked", h.get("referrer-policy") === "no-referrer", h.get("referrer-policy") ?? "missing");
const permissions = h.get("permissions-policy") ?? "";
check("Camera, microphone, location and payments are switched off", ["camera=()", "microphone=()", "geolocation=()", "payment=()"].every((p) => permissions.includes(p)), permissions || "missing");
check("Pages from other sites can't reach into this one (COOP)", h.get("cross-origin-opener-policy") === "same-origin", h.get("cross-origin-opener-policy") ?? "missing");
check("Other sites can't load this site's files (CORP)", h.get("cross-origin-resource-policy") === "same-origin", h.get("cross-origin-resource-policy") ?? "missing");
check("The server software isn't announced", !h.has("x-powered-by"), h.get("x-powered-by") ?? "");

// The link preview image is the one file other sites are allowed to load
const og = await fetch(`${BASE}/opengraph-image.png`);
check("Chat apps and social sites can show the link preview image", og.ok && og.headers.get("cross-origin-resource-policy") === "cross-origin", `${og.status} ${og.headers.get("cross-origin-resource-policy")}`);

// security.txt tells researchers where to report problems
const sec = await fetch(`${BASE}/.well-known/security.txt`);
const secText = sec.ok ? await sec.text() : "";
const expires = Date.parse(secText.match(/^Expires: (.+)$/m)?.[1] ?? "");
check("security.txt says how to report a problem, and hasn't expired", /^Contact: https:\/\//m.test(secText) && expires > Date.now(), sec.ok ? `expires ${new Date(expires).toISOString()}` : String(sec.status));

// The API routes: the wallet check and the coin check are protected the same way
for (const route of ["wallet", "coin"]) {
  const api = (query, init) => fetch(`${BASE}/api/${route}${query}`, init);
  const bad = await api("?address=hello");
  check(`/api/${route} refuses a malformed address (400)`, bad.status === 400, String(bad.status));
  check(`/api/${route} answers are never cached`, (bad.headers.get("cache-control") ?? "").includes("no-store"), bad.headers.get("cache-control") ?? "missing");
  const cross = await api(`?address=${WALLET}`, { headers: { "Sec-Fetch-Site": "cross-site" } });
  check(`/api/${route} refuses requests from other websites (403)`, cross.status === 403, String(cross.status));
  const post = await api(`?address=${WALLET}`, { method: "POST" });
  check(`/api/${route} only allows reading (POST is refused)`, post.status === 405, String(post.status));
}

// The Telegram webhook: only Telegram, which knows the secret, gets in (404 when the bot is off)
const fakeUpdate = JSON.stringify({ update_id: 1, message: { message_id: 1, chat: { id: 1, type: "private" }, text: "/help" } });
const hook = (headers) => fetch(`${BASE}/api/telegram`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: fakeUpdate });
const noSecret = await hook({});
check("/api/telegram refuses messages without the bot's secret", noSecret.status === 401 || noSecret.status === 404, String(noSecret.status));
const badSecret = await hook({ "X-Telegram-Bot-Api-Secret-Token": "not-the-secret-not-the-secret-not-the" });
check("/api/telegram refuses messages with a wrong secret", badSecret.status === 401 || badSecret.status === 404, String(badSecret.status));
const getHook = await fetch(`${BASE}/api/telegram`);
check("/api/telegram only accepts POST", getHook.status === 405 || getHook.status === 404, String(getHook.status));

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.ok || !r.detail ? "" : `  (got: ${r.detail})`}`);
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed} of ${results.length} checks passed for ${BASE}`);
if (passed < results.length) process.exitCode = 1;
