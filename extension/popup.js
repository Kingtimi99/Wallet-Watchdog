import { getSite } from "./config.js";
import { detect, isAddress, looksSecret, reportUrl } from "./detect.js";
import { summaryUrl, view } from "./verdict.js";
import { addEntry, changeText, MAX_WATCH, newEntry } from "./watch.js";

const $ = (id) => document.getElementById(id);
const short = (a) => `${a.slice(0, 6)}…${a.slice(-6)}`;
const SECTIONS = ["found", "none", "busy", "result", "oops", "paste", "watching"];
let watchList = []; // what you asked to be alerted about (chrome.storage.local)
let pageFound = null; // the coin or wallet on the tab you are on, kept in view while it is checked
const show = (...ids) => {
  if (pageFound && current === pageFound && !ids.includes("paste")) ids.push("found");
  if (watchList.length && (ids.includes("none") || ids.includes("result") || (ids.includes("paste") && !ids.includes("oops")))) ids.push("watching");
  SECTIONS.forEach((id) => ($(id).hidden = !ids.includes(id)));
};

async function openSite(found) {
  const site = await getSite();
  await chrome.tabs.create({ url: found ? reportUrl(site, found) : `${site}/` });
  window.close();
}

// Only text is ever put on the page (textContent), never HTML from the answer.
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

let current = null; // the address being shown, for "Open the full report"
let lastSummary = null; // the answer behind the verdict on screen, for "Watch"
let run = 0; // so a slow earlier answer can't replace a newer one

async function check(found) {
  current = found;
  if (found === pageFound && !found.guess) $("found-kind").textContent = found.kind === "wallet" ? "Wallet" : "Coin";
  const mine = ++run;
  $("busy-text").textContent = `Checking ${found.kind === "wallet" ? "wallet" : "coin"} ${short(found.address)}…`;
  show("busy");
  let v = null;
  let error = "";
  try {
    const res = await fetch(summaryUrl(await getSite(), found), { credentials: "omit", signal: AbortSignal.timeout(35_000) });
    // A highlighted address could be a coin or a wallet: try it as a coin first, then as a wallet.
    if (res.status === 404 && found.guess && found.kind === "coin" && mine === run) {
      const next = { ...found, kind: "wallet", guess: false };
      if (pageFound === found) pageFound = next;
      return check(next);
    }
    const body = await res.json().catch(() => null);
    v = res.ok ? view(body) : null;
    if (v) lastSummary = body;
    if (!v) error = typeof body?.error === "string" ? body.error.slice(0, 200) : "The check didn't work this time.";
  } catch {
    error = "Couldn't reach Wallet Watchdog. Check your connection and try again.";
  }
  if (mine !== run) return;
  if (!v) {
    $("oops-text").textContent = error;
    show("oops", "paste");
    return;
  }
  $("r-pill").textContent = v.title;
  $("r-pill").className = `pill ${v.tone}`;
  $("result").className = `result ${v.tone}`;
  $("r-sub").textContent = v.sub;
  $("r-text").textContent = v.text;
  $("r-lines").replaceChildren(...v.lines.map((l) => el("li", l.tone, l.text)));
  $("r-figure").textContent = v.figure;
  $("r-price").textContent = v.price;
  $("r-stamp").textContent = `${v.stamp} · sources`;
  $("r-sources").replaceChildren(
    ...v.sources.map((s) => {
      const li = el("li", null, `${s.label}: `);
      li.append(el("code", null, s.endpoint), ` (${s.at})`);
      return li;
    })
  );
  $("r-open").textContent = found.kind === "wallet" ? "Open the full report" : "Open the full check";
  if (found === pageFound) $("found-kind").textContent = found.kind === "wallet" ? "Wallet" : "Coin";
  renderWatchBox();
  show("result");
  $("r-open").focus();
}

watchList = await loadWatch();
renderWatching();

// An address you right-clicked (handed over by background.js), used once and only if it's fresh.
const { pending } = await chrome.storage.session.get("pending").catch(() => ({}));
await chrome.storage.session.remove("pending").catch(() => {});
const picked = pending && Date.now() - pending.at < 30_000 && isAddress(pending.address) ? pending : null;
// Otherwise the address of the tab you're on. Chrome only shares it because you clicked the button (activeTab).
const [tab] = picked ? [] : await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
const found = picked
  ? { address: picked.address, kind: picked.kind === "wallet" ? "wallet" : "coin", guess: Boolean(picked.guess), site: picked.site || null }
  : tab?.url ? detect(tab.url) : null;
pageFound = found;

if (found) {
  $("found-where").textContent = picked ? "From your right-click" : `Found on ${found.site}`;
  $("found-kind").textContent = found.guess ? "Address" : found.kind === "wallet" ? "Wallet" : "Coin";
  $("found-addr").textContent = short(found.address);
  $("found-addr").title = found.address;
  // You clicked the button on a coin or wallet page, so check it straight away.
  check(found);
} else {
  show("none", "paste");
  $("addr").focus();
}

const say = (text) => {
  $("msg").textContent = text;
  $("msg").hidden = !text;
};

// Pasting a recovery phrase anywhere is how people lose money: clear it at once, send it nowhere.
$("addr").addEventListener("input", () => {
  if (looksSecret($("addr").value)) {
    $("addr").value = "";
    say("That looks like a recovery phrase or private key, so it was cleared. Never share it with anyone.");
  } else {
    say("");
  }
});

$("paste").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("addr").value.trim();
  const kind = e.submitter?.value === "wallet" ? "wallet" : "coin";
  // A pasted link works too.
  const fromLink = /^https:\/\//.test(text) ? detect(text) : null;
  if (fromLink) return check(fromLink);
  if (!isAddress(text)) return say("That isn't a Solana address. It should be 32 to 44 letters and numbers.");
  say("");
  check({ address: text, kind });
});

// One quiet example link under the paste box (an example only shows when asked for).
document.querySelectorAll(".ex-link").forEach((b) => b.addEventListener("click", () => check({ address: b.dataset.address, kind: "coin" })));

$("r-open").addEventListener("click", () => openSite(current));
$("oops-open").addEventListener("click", () => openSite(current));
$("r-again").addEventListener("click", () => {
  run++;
  $("addr").value = "";
  show("paste");
  $("addr").focus();
});

// ---------- Price alerts ----------
async function loadWatch() {
  const { watch = [] } = await chrome.storage.local.get("watch").catch(() => ({}));
  return Array.isArray(watch) ? watch : [];
}
async function saveWatch(list) {
  watchList = list;
  await chrome.storage.local.set({ watch: list });
  chrome.runtime.sendMessage({ type: "watch-changed" }).catch(() => {});
  renderWatching();
  renderWatchBox();
  if (!$("result").hidden || !$("none").hidden) $("watching").hidden = !list.length;
}
function renderWatchBox() {
  const s = lastSummary;
  const on = s && watchList.find((e) => e.address === s.address);
  $("w-off").hidden = Boolean(on);
  $("w-on").hidden = !on;
  $("w-on-text").textContent = on ? `Watching · alert at −${on.dropPct}%` : "";
  const noValue = s && !(s.kind === "wallet" ? s.screenUsd > 0 : s.priceUsd > 0);
  $("w-note").hidden = !(on || noValue);
  $("w-note").textContent = noValue
    ? "There's no price to follow, so you'd only be alerted if it gets a red flag."
    : on ? "Checked every 30 minutes while your browser is open. It only warns you: it never sells." : "";
}
function renderWatching() {
  $("w-count").textContent = `(${watchList.length}/${MAX_WATCH})`;
  $("w-list").replaceChildren(...watchList.map((e) => {
    const b = el("button", null);
    b.type = "button";
    b.title = `Check ${e.address}`;
    b.append(el("span", `tdot ${e.tone}`), el("span", "wl", e.label), el("span", "wc", changeText(e) || e.title));
    b.addEventListener("click", () => check({ address: e.address, kind: e.kind }));
    const li = el("li", null);
    li.append(b);
    return li;
  }));
}

$("w-add").addEventListener("click", async () => {
  const entry = newEntry(lastSummary, Number($("w-drop").value));
  if (!entry) return;
  const full = watchList.length >= MAX_WATCH && !watchList.some((e) => e.address === entry.address);
  await saveWatch(addEntry(watchList, entry));
  if (full) { $("w-note").hidden = false; $("w-note").textContent = `You can watch ${MAX_WATCH} at a time, so the oldest was dropped.`; }
});
$("w-stop").addEventListener("click", async () => {
  await saveWatch(watchList.filter((e) => e.address !== lastSummary?.address));
});

$("settings").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});
