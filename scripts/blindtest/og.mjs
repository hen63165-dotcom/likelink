// The blind-test page's share pictures (1200×630, Hebrew and English): drawn by the runner's
// Chromium from the page's own fonts, saved as public/blindtest-og-{he,en}.png.
// Run: node scripts/blindtest/og.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // the runner's own install
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const font = (f) => `data:font/woff2;base64,${readFileSync(resolve(root, "public/fonts", f)).toString("base64")}`;
const COPY = {
  he: { dir: "rtl", eyebrow: "LikeLink Radar · מבחן עיוור", title: "אלגוריתם מול דירוג פשוט: מי יבחר טוב יותר מוצרים שההזמנות שלהם יזנקו?", line: "30 בקרים · חוקים נעולים מראש בביטקוין · הדוח הגולמי ב־29.12", chips: ["הרדאר מנצח", "הדירוג הפשוט מנצח", "תיקו"], ask: "מה הניחוש שלך?" },
  en: { dir: "ltr", eyebrow: "LikeLink Radar · Blind test", title: "An algorithm against a simple ranking: which one picks the products whose orders take off?", line: "30 mornings · rules locked in advance in Bitcoin · the raw report on 29 Dec", chips: ["The radar wins", "The simple ranking wins", "A tie"], ask: "What's your call?" },
};
const html = (c) => `<!doctype html><html dir="${c.dir}"><head><meta charset="utf-8"><style>
@font-face{font-family:Heebo;src:url(${font("heebo-hebrew.woff2")}) format("woff2");font-weight:100 900;unicode-range:U+0590-05FF,U+200C-2010,U+20AA,U+FB1D-FB4F}
@font-face{font-family:Inter;src:url(${font("inter-latin.woff2")}) format("woff2");font-weight:100 900}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#fbfaf7;color:#0b0b0c;font-family:Inter,Heebo,sans-serif;padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between}
.eyebrow{display:inline-block;align-self:flex-start;background:#e8f4fd;color:#0b4a75;font-weight:700;font-size:26px;padding:8px 20px;border-radius:999px}
h1{font-weight:800;font-size:58px;line-height:1.14;letter-spacing:-.02em;margin-top:26px;text-wrap:balance}
.line{font-size:27px;color:#4a4f57;margin-top:20px}
.row{display:flex;gap:16px;align-items:center}
.chip{border:2.5px solid #0b0b0c;border-radius:18px;padding:14px 24px;font-weight:700;font-size:27px;background:#fff}
.ask{margin-inline-start:auto;font-weight:800;font-size:30px}
</style></head><body><div><span class="eyebrow">${c.eyebrow}</span><h1>${c.title}</h1><p class="line">${c.line}</p></div>
<div class="row">${c.chips.map((x) => `<span class="chip">${x}</span>`).join("")}<span class="ask">${c.ask}</span></div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
for (const [lang, c] of Object.entries(COPY)) {
  await page.setContent(html(c), { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(resolve(root, `public/blindtest-og-${lang}.png`), await page.screenshot({ type: "png" }));
  console.log(`public/blindtest-og-${lang}.png`);
}
await browser.close();
