import { DEFAULT_SITE, getSite } from "./config.js";
import { cleanSite } from "./detect.js";

const $ = (id) => document.getElementById(id);
const say = (t, bad = false) => {
  $("msg").textContent = t;
  $("msg").hidden = !t;
  $("msg").style.color = bad ? "var(--bad)" : "var(--acc)";
};

$("site").value = await getSite();
$("hint").textContent = `Checks open on this site. Default: ${DEFAULT_SITE}`;

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const site = cleanSite($("site").value);
  if (!site) return say("Use an https:// address.", true);
  await chrome.storage.sync.set({ site });
  $("site").value = site;
  say("Saved.");
});

$("reset").addEventListener("click", async () => {
  await chrome.storage.sync.remove("site");
  $("site").value = DEFAULT_SITE;
  say("Using the default.");
});
