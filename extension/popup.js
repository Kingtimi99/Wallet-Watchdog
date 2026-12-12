import { getSite } from "./config.js";
import { detect, isAddress, looksSecret, reportUrl } from "./detect.js";

const $ = (id) => document.getElementById(id);
const short = (a) => `${a.slice(0, 6)}…${a.slice(-6)}`;

async function open(found) {
  const url = reportUrl(await getSite(), found);
  await chrome.tabs.create({ url });
  window.close();
}

// The address of the tab you're on. Chrome only shares it because you clicked the button (activeTab).
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
const found = tab?.url ? detect(tab.url) : null;

if (found) {
  $("found").hidden = false;
  $("found-where").textContent = `Found on ${found.site}`;
  $("found-kind").textContent = found.kind === "wallet" ? "Wallet" : "Coin";
  $("found-addr").textContent = short(found.address);
  $("found-addr").title = found.address;
  $("found-go").textContent = found.kind === "wallet" ? "Check this wallet" : "Check this coin";
  $("found-go").addEventListener("click", () => open(found));
  $("found-go").focus();
} else {
  $("none").hidden = false;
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
  if (fromLink) return open(fromLink);
  if (!isAddress(text)) return say("That isn't a Solana address. It should be 32 to 44 letters and numbers.");
  open({ address: text, kind });
});

$("settings").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});
