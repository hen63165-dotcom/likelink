#!/usr/bin/env node
// Image audit (the owner, 30.11: "the pictures look broken; make them clean, natural and professional, like ASOS and
// Apple"). A real browser on a runner, where the store's photo hosts load as they do for a shopper, walks the buyer's
// pages at phone and desktop width and measures every picture: broken, never loaded, a loading shimmer or a branded
// cover still showing, enlarged past its own pixels (blurry on a phone's 2× screen), stretched, or too small. Then it
// reads each product photo with OCR (tesseract, English and Hebrew) for burned-in text, banners and watermarks.
// Output: report.json, full-page screenshots, and one contact sheet of the pictures that fail, each with its reason.
// Analytics POSTs are aborted (no fake views or clicks) and store links are never opened.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const OUT = process.env.AUDIT_OUT || path.join(process.env.RUNNER_TEMP || ".", "image-audit");
mkdirSync(OUT, { recursive: true });
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASES = String(process.env.AUDIT_BASES || "live=https://likelink2.vercel.app").split(",").map((x) => x.split("=")).map(([k, v]) => ({ name: k, url: v.replace(/\/$/, "") }));
const PAGES = [["home", "/"], ["shop", "/shop"], ["products", "/products"], ["reels", "/reels"], ["radar", "/radar"], ["deals", "/deals"], ["trends", "/trends"]];
const MAX_PRODUCTS = Number(process.env.AUDIT_PRODUCTS || 8);

const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
const report = { at: new Date().toISOString(), bases: {} };
const photos = new Map(); // src → { pages: Set, products: Set }

async function scrollThrough(page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += Math.round(window.innerHeight * 0.8)) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 300));
    }
    window.scrollTo(0, 0);
  }).catch(() => null);
  await page.waitForTimeout(2500);
}

// Every visible picture on the page, measured.
const measure = () => {
  const out = [];
  const seen = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 24 && r.height > 24 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05; };
  for (const img of document.querySelectorAll("img")) {
    const r = img.getBoundingClientRect();
    const st = getComputedStyle(img);
    const box = img.closest(".ll-ed-stage") || img.parentElement;
    const shown = seen(img) || (box && seen(box) && img.complete && img.naturalWidth > 0);
    if (!shown && !(box && seen(box))) continue;
    const w = Math.round(r.width || box?.getBoundingClientRect().width || 0), h = Math.round(r.height || box?.getBoundingClientRect().height || 0);
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const card = img.closest("a[href^='/p/'], [data-product], article");
    const fit = st.objectFit;
    const issues = [];
    if (img.complete && nw === 0) issues.push("broken");
    if (!img.complete) issues.push("not_loaded");
    if (nw > 0 && w > 0 && w * 2 > nw * 1.25) issues.push(`blurry_${(w * 2 / nw).toFixed(1)}x`);
    if (nw > 0 && h > 0 && fit !== "cover" && fit !== "contain" && Math.abs(w / h - nw / nh) / (nw / nh) > 0.05) issues.push("stretched");
    if (nw > 0 && nw < 300 && w > 150) issues.push(`small_${nw}px`);
    out.push({ src: img.currentSrc || img.src, w, h, nw, nh, fit, alt: img.alt.slice(0, 60), href: card?.getAttribute?.("href") || card?.dataset?.product || null, issues });
  }
  const visible = (sel) => [...document.querySelectorAll(sel)].filter(seen).length;
  return { imgs: out, shimmer: visible(".ll-ed-loading"), covers: visible(".ll-ed-cover"), overflowX: document.documentElement.scrollWidth > window.innerWidth + 1, height: document.documentElement.scrollHeight };
};

for (const base of BASES) {
  report.bases[base.name] = { url: base.url, pages: [] };
  for (const [vp, w, h] of [["m", 390, 844], ["d", 1280, 800]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: "he-IL", deviceScaleFactor: 1 });
    await ctx.route("**/api/store**", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
    await ctx.route("**/api/v2/f/**", (r) => r.abort());
    const page = await ctx.newPage();
    const list = [...PAGES];
    let productLinks = null;
    for (let i = 0; i < list.length; i++) {
      const [name, p] = list[i];
      await page.goto(base.url + p, { waitUntil: "load", timeout: 45000 }).catch(() => null);
      await page.waitForTimeout(2500);
      await scrollThrough(page);
      const m = await page.evaluate(measure).catch(() => ({ imgs: [], shimmer: 0, covers: 0 }));
      if (name === "products" && !productLinks) {
        productLinks = await page.evaluate(() => [...new Set([...document.querySelectorAll("a[href^='/p/']")].map((a) => a.getAttribute("href").split("?")[0]))]).catch(() => []);
        for (const href of productLinks.slice(0, MAX_PRODUCTS)) list.push([`p-${href.slice(3)}`, href]);
      }
      const file = `${base.name}-${vp}-${name}.jpg`;
      await page.screenshot({ path: path.join(OUT, file), type: "jpeg", quality: 55, fullPage: true }).catch(() => null);
      const bad = m.imgs.filter((x) => x.issues.length);
      report.bases[base.name].pages.push({ vp, name, path: p, shot: file, pictures: m.imgs.length, bad: bad.length, shimmer: m.shimmer, covers: m.covers, overflowX: m.overflowX, issues: bad.slice(0, 40) });
      console.log(`${base.name} ${vp} ${name}: ${m.imgs.length} pictures, ${bad.length} with issues, shimmer ${m.shimmer}, covers ${m.covers}${m.overflowX ? ", SIDEWAYS SCROLL" : ""}`);
      for (const x of bad.slice(0, 8)) console.log(`   ✗ ${x.issues.join(",")} ${x.w}×${x.h} from ${x.nw}×${x.nh} ${x.href || ""} ${String(x.src).slice(0, 90)}`);
      for (const x of m.imgs) {
        if (!/^https?:/.test(x.src) || /\.svg(\?|$)/.test(x.src)) continue;
        const own = name.startsWith("p-") ? `/p/${name.slice(2)}` : null;
        if (!x.href && !own) continue;
        const e = photos.get(x.src) || { pages: new Set(), products: new Set(), issues: new Set(), nw: x.nw, nh: x.nh };
        e.pages.add(`${base.name}:${name}`); e.products.add(x.href || own); for (const k of x.issues) e.issues.add(k.replace(/_.*/, ""));
        photos.set(x.src, e);
      }
    }
    await ctx.close();
  }
}

// Burned-in text: OCR every product picture once (English + Hebrew, sparse text), words read with confidence ≥ 75.
const ocrDir = path.join(OUT, "ocr");
mkdirSync(ocrDir, { recursive: true });
const flagged = [];
let n = 0;
for (const [src, e] of photos) {
  if (n >= Number(process.env.AUDIT_OCR || 160) || !e.products.size) continue;
  n++;
  const f = path.join(ocrDir, `${n}.img`);
  try {
    const r = await fetch(src, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) { flagged.push({ src, products: [...e.products], reasons: [`http_${r.status}`] }); continue; }
    writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    const png = `${f}.png`;
    execFileSync("ffmpeg", ["-y", "-v", "error", "-i", f, "-frames:v", "1", png]);
    const tsv = execFileSync("tesseract", [png, "-", "-l", "eng+heb", "--psm", "11", "tsv"], { stdio: ["ignore", "pipe", "ignore"], timeout: 30000 }).toString();
    const words = tsv.split("\n").slice(1).map((l) => l.split("\t")).filter((c) => c.length >= 12 && Number(c[10]) >= 75 && /[A-Za-zא-ת0-9]{3,}/.test(c[11] || "")).map((c) => c[11]);
    const reasons = [...e.issues];
    if (words.length >= 2) reasons.push(`text: ${words.slice(0, 6).join(" ")}`);
    if (reasons.length) flagged.push({ src, products: [...e.products], reasons, nw: e.nw, nh: e.nh });
  } catch (err) { flagged.push({ src, products: [...e.products], reasons: [`read_failed`] }); }
}
report.photos = { checked: n, flagged };
console.log(`product photos checked: ${n}; flagged: ${flagged.length}`);
for (const f of flagged.slice(0, 40)) console.log(`   ✗ ${f.reasons.join(" | ")} ${f.products.join(" ")} ${String(f.src).slice(0, 80)}`);

// One contact sheet of the flagged pictures, each with its reason.
if (flagged.length) {
  const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:24px;font:14px system-ui;background:#fafaf9;display:grid;grid-template-columns:repeat(4,1fr);gap:16px}figure{margin:0;background:#fff;border:1px solid #e7e5e4;border-radius:12px;overflow:hidden}img{width:100%;aspect-ratio:4/5;object-fit:cover;display:block;background:#f4f2ee}figcaption{padding:8px 10px;color:#7c2d12;direction:ltr}b{color:#0f172a}</style>${flagged.slice(0, 80).map((f) => `<figure><img src="${f.src}"><figcaption><b>${f.products.join(" ")}</b><br>${f.reasons.join(" · ").replace(/</g, "&lt;")}</figcaption></figure>`).join("")}`;
  const sheet = path.join(OUT, "sheet.html");
  writeFileSync(sheet, html);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`file://${sheet}`, { waitUntil: "load" }).catch(() => null);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(OUT, "flagged-sheet.jpg"), type: "jpeg", quality: 70, fullPage: true }).catch(() => null);
  await ctx.close();
}
writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
await browser.close();
