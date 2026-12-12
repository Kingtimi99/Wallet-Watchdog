import { chromium } from "playwright-core";
import http from "node:http";
import { readFileSync } from "node:fs";
const dir = new URL("./", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"); // fonts and logo: copy inter.woff2, mono.woff2 (from .next/static/media) and logo.svg (src/app/icon.svg) here first
const types = { html: "text/html", json: "application/json", svg: "image/svg+xml", woff2: "font/woff2" };
const srv = http.createServer((q, s) => { const f = q.url.slice(1) || "card.html"; try { s.writeHead(200, { "Content-Type": types[f.split(".").pop()] }); s.end(readFileSync(dir + f)); } catch { s.writeHead(404); s.end(); } });
await new Promise((r) => srv.listen(3197, r));
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto("http://127.0.0.1:3197/card.html");
await page.waitForSelector("body[data-ready]");
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
const out = process.argv[2] ?? dir + "og.png";
await page.screenshot({ path: out });
await browser.close(); srv.close(); console.log("saved", out);
