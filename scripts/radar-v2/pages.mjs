// 📄 Radar V2's proof pages as the site's own static files (29.11). Supabase's Edge Functions serve data, not web
// pages: a GET that answers text/html (and, as measured on 29.11, application/xml) reaches the browser as
// text/plain, so a proof page served by the function shows as raw text and an answer engine reads no JSON-LD.
// Supabase's own guidance is to render HTML on the site's frontend host, so the pages live there:
//   1. this script (Actions → "Radar V2 pages", after every V2 run and every six hours, main only) asks the
//      function for its sitemap and for each proof page's text — commitments and results only, built by
//      radar-v2/edge/geo.js from the public ledger and the graded record;
//   2. it checks every page (a full HTML document for that id, its canonical address, its JSON-LD, nothing the
//      zero-leakage rules forbid) and writes proof/<id>.html, sitemap-v2.xml and index.json;
//   3. the workflow keeps them on the branch ops/proof (only when something changed) and asks the GitHub Pages
//      deploy to copy them into the mirror; the site serves /proof/<id> and /sitemap-v2.xml from there
//      (vercel.json), as text/html and application/xml.
// A failed read writes nothing, so the branch keeps the last good copy.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { leaks } from "../../radar-v2/edge/public.js";
import { PROOF_ID } from "../../radar-v2/edge/geo.js";

const FN = "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2";
const SITE = "https://likelink2.vercel.app";
const MAX_PAGES = 2000;

/** The proof ids a sitemap names (the site's own host only, each once, in its order). Pure. */
export function proofIds(xml) {
  const ids = [];
  for (const m of String(xml || "").matchAll(/<loc>https:\/\/likelink2\.vercel\.app\/proof\/([a-z0-9-]{6,40})<\/loc>/g)) {
    if (PROOF_ID.test(m[1]) && !ids.includes(m[1])) ids.push(m[1]);
  }
  return ids.slice(0, MAX_PAGES);
}

/** A sitemap is kept only when it is the function's own: an XML urlset on the site's host. Pure. */
export function sitemapOk(xml) {
  const t = String(xml || "");
  if (!t.startsWith('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">') || !t.endsWith("</urlset>")) return false;
  const locs = [...t.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  return locs.length > 0 && locs.every((u) => u.startsWith(`${SITE}/`));
}

/** The visible words of a page (tags, styles, scripts and the doctype left out). Pure. */
export const visibleText = (html) => String(html || "").replace(/<!doctype[^>]*>/gi, " ").replace(/<style\b[\s\S]*?<\/style[^>]*>/gi, " ").replace(/<script\b[\s\S]*?<\/script[^>]*>/gi, " ").replace(/<[^>]+>/g, " ");

/** Why a page is refused, or null when it is the function's proof page for this id. Pure. */
export function pageProblem(id, html, { en = false } = {}) {
  const t = String(html || "");
  if (!(en ? /^<!doctype html><html lang="en" dir="ltr">/ : /^<!doctype html><html lang="he" dir="rtl">/).test(t) || !t.endsWith("</html>")) return "not_a_page";
  if (!t.includes(`<link rel="canonical" href="${SITE}/${en ? "en/" : ""}proof/${id}">`)) return "other_canonical";
  const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(t);
  try { if (!ld || !JSON.parse(ld[1])["@graph"]?.some((x) => x["@type"] === "Dataset")) return "no_dataset"; } catch { return "bad_json_ld"; }
  if (/<script(?![^>]*application\/ld\+json)/i.test(t)) return "script";
  if (leaks(visibleText(t)) || leaks(ld[1])) return "forbidden_word";
  if (/!/.test(visibleText(t))) return "exclamation";
  return null;
}

// The function's own rate limiter answers 429 when the pages are asked too fast (13.12: two of the day's four
// runs stopped at "page_en_…_429" and kept the last good copy). The reader slows down instead: a short pause
// between pages, and on a 429 it waits (the server's Retry-After when sent, else 5 s, 15 s, 30 s) and asks the same
// page again, three times at most. The limiter itself is not touched.
export const POLITE = Object.freeze({ pauseMs: 250, waitsMs: [5_000, 15_000, 30_000], maxWaitMs: 60_000 });
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
async function text(url, fetchImpl, { sleep = nap, log = () => {} } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    const r = await fetchImpl(url, { headers: { "user-agent": "likelink-radar-v2-pages" }, signal: AbortSignal.timeout(30_000) });
    const body = await r.text();
    if (r.status !== 429 || attempt >= POLITE.waitsMs.length) return { status: r.status, body };
    const asked = Number(r.headers?.get?.("retry-after"));
    const wait = Math.min(POLITE.maxWaitMs, Number.isFinite(asked) && asked > 0 ? asked * 1000 : POLITE.waitsMs[attempt]);
    log(`proof pages: 429, waiting ${Math.round(wait / 1000)} s (try ${attempt + 1} of ${POLITE.waitsMs.length})`);
    await sleep(wait);
  }
}

/** Reads the sitemap and every proof page and writes them under `out`. Returns a summary; throws on a failed read. */
export async function buildPages(out, fetchImpl = fetch, { sleep = nap, log = console.log } = {}) {
  const opts = { sleep, log };
  const sm = await text(`${FN}/api/v2/sitemap.xml`, fetchImpl, opts);
  if (sm.status !== 200 || !sitemapOk(sm.body)) throw new Error(`sitemap_${sm.status}`);
  const ids = proofIds(sm.body);
  const pages = [];
  for (const id of ids) {
    await sleep(POLITE.pauseMs);
    const p = await text(`${FN}/proof/${id}`, fetchImpl, opts);
    if (p.status !== 200) throw new Error(`page_${id}_${p.status}`);
    const why = pageProblem(id, p.body);
    if (why) throw new Error(`page_${id}_${why}`);
    pages.push({ id, body: p.body, sha256: createHash("sha256").update(p.body).digest("hex") });
    // The English page of the same proof (/en/proof/<id>, saved as proof/en/<id>.html).
    await sleep(POLITE.pauseMs);
    const q = await text(`${FN}/en/proof/${id}`, fetchImpl, opts);
    if (q.status !== 200) throw new Error(`page_en_${id}_${q.status}`);
    const whyEn = pageProblem(id, q.body, { en: true });
    if (whyEn) throw new Error(`page_en_${id}_${whyEn}`);
    pages.push({ id: `en/${id}`, body: q.body, sha256: createHash("sha256").update(q.body).digest("hex") });
  }
  mkdirSync(join(out, "proof", "en"), { recursive: true });
  for (const p of pages) writeFileSync(join(out, "proof", `${p.id}.html`), p.body);
  writeFileSync(join(out, "sitemap-v2.xml"), sm.body);
  writeFileSync(join(out, "proof", "index.json"), `${JSON.stringify({ pages: pages.map(({ id, sha256 }) => ({ id, sha256 })) }, null, 1)}\n`);
  return { pages: pages.length, sitemap: sm.body.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] || "proof-out";
  buildPages(out).then((s) => { console.log(`proof pages: ${s.pages} · sitemap ${s.sitemap} bytes → ${out}`); }, (e) => { console.log(`not written (${String(e?.message || "error").slice(0, 80)}): the last good copy stays`); process.exit(1); });
}
