// The decision layer in a real browser (the owner's directive, 13.12): the built site, the magic page, the seller's
// answer at 1,999 and 2,000 results, on a desktop and on an iPhone. The store's answers are stand-ins made by the
// site's own code (magicReport, hypeOf) from a fixed item: a simulation of the data, a real check of the screen.
import http from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";
import { createRequire } from "node:module";
const { chromium, devices } = createRequire(import.meta.url)("playwright");
import { magicReport } from "../../src/lib/growth/magic.js";
import { hypeOf } from "../../src/lib/growth/hypeMeter.js";

const out = process.argv[2] || "decision-shots";
mkdirSync(out, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = join("dist", path);
  if (!existsSync(file) || !extname(file)) file = existsSync(`${file}.html`) ? `${file}.html` : "dist/index.html";
  res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const ID = "1005000000000001";
const item = { product_id: ID, product_title: "מתקן סבון אוטומטי", product_main_image_url: "", target_sale_price: "24.9", target_sale_price_currency: "ILS", promotion_link: "" };
const report = magicReport({ x: item, category: { kind: "home" }, pasted: `https://www.aliexpress.com/item/${ID}.html`, now: Date.now() });
const browser = await chromium.launch();
const results = [];
for (const [device, opts] of [["desktop", { viewport: { width: 1280, height: 900 } }], ["iphone", devices["iPhone 13"]]]) {
  for (const [listings, orders] of [[1999, null], [2000, null], [1999, 500], [2000, 500]]) {
    const ctx = await browser.newContext({ ...opts, locale: "he-IL" });
    const page = await ctx.newPage();
    const h = hypeOf({ phrase: "soap dispenser", suggestions: ["soap dispenser refill"], listings, orders });
    await page.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (u.origin === base && u.pathname.startsWith("/api/")) {
        if (u.searchParams.has("hype")) return route.fulfill({ json: { ok: true, hype: { level: h.level, he: h.he, en: h.en, hint: h.hint, phrase: h.phrase, buzz: h.buzz, listings: h.listings, demand: h.demand, lines: h.lines, evidence: h.evidence, method: h.method, line: h.line, measuredAt: new Date().toISOString() } } });
        if (u.searchParams.get("mode") === "magic") return route.fulfill({ json: { ok: true, report } });
        return route.fulfill({ status: 503, json: { ok: false } });
      }
      if (u.origin !== base) return route.abort();
      return route.continue();
    });
    await page.goto(`${base}/magic?u=${encodeURIComponent(`https://www.aliexpress.com/item/${ID}.html`)}`);
    const answer = page.locator("text=התשובה של הרדאר").first();
    await answer.waitFor({ timeout: 20000 });
    await page.getByRole("button", { name: "למכירה" }).click();
    await page.waitForTimeout(1500);
    const box = answer.locator("xpath=ancestor::div[@aria-live][1]");
    await box.locator("summary").click();
    const text = (await box.innerText()).replace(/\s+/g, " ");
    const title = await box.locator("p").nth(1).innerText();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    const name = `${device}-${listings}-${orders === null ? "no-orders" : "orders"}`;
    await box.screenshot({ path: join(out, `${name}.png`) });
    results.push({ device, listings, orders, title, overflow, missing: /מה חסר:/.test(text), next: /מה כדאי לבדוק:/.test(text), meaning: /מוכר אחד יכול להופיע/.test(text) });
    await ctx.close();
  }
}
await browser.close();
server.close();
console.log(JSON.stringify(results, null, 1));
