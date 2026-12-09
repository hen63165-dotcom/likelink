// 🚀 The launch door on the runner (radar-v3/lib/launch.js). Each morning: the world's launch news of the last week
// (GDELT DOC 2.0, free, no key, one request every 5 s) and Google's public search box after each house's name (its own
// robots.txt first) → plain look phrases (never a house's name) → today's calls and control, their AliExpress
// listing counts as the base (the owner's affiliate keys), the sheet's SHA-256 printed BEFORE any outcome, the due
// entries read again and graded. The book is kept encrypted (launch.enc) only on a morning run (LAUNCH_WRITE=1).
// The log prints counts, the hash and the rule's tables; never a phrase, a house or a link.
//   node scripts/radar-v3/launch.mjs <out dir>
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { aeCall } from "../../api/_utils/aliexpressAffiliate.mjs";
import { NEWS } from "../../src/lib/growth/newsSignal.js";
import { askBox, boxDoor } from "./world.mjs";
import { HOUSES, LAUNCH, MISSES, gradeLaunches, housesFor, launchLeads, launchCandidates, launchDue, launchSheet, launchSheetText, launchSignals, launchTables, mergeSignals, pruneLaunches } from "../../radar-v3/lib/launch.js";

export const LAUNCH_FILE = "launch.enc";
const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// Small questions, one kind group each: GDELT answers a long OR-chain with nothing (the 9.12 probe got no article).
export const NEWS_QUERIES = Object.freeze([
  '(launches OR unveils OR debuts) (blush OR lipstick OR gloss OR mascara)',
  '(launches OR unveils OR debuts) (bag OR handbag OR tote)',
  '(launches OR unveils OR debuts) (sneakers OR shoes OR sandals OR boots)',
  '(launches OR unveils OR debuts) (sunglasses OR watch OR bracelet OR earrings)',
  '(launches OR unveils OR debuts) (perfume OR fragrance OR palette OR highlighter)',
  '"new collection" (bag OR shoes OR blush OR jewelry)',
  '(collaboration OR collab OR "teams up") (doll OR charm OR bag OR sneakers OR blush)',
  // The first public sign of a collaboration is the tease, weeks before the release and the wave of posts.
  '(teases OR "sneak peek" OR "coming soon" OR "first look") (collaboration OR collab OR doll OR bag OR blush OR sneakers)',
]);

/** The last week's launch articles from GDELT: [{ title, domain, d }], or null when no question got a valid answer. */
export async function launchNews(fetchImpl = globalThis.fetch, { log = () => {} } = {}) {
  const all = [];
  let answered = 0;
  for (const q of NEWS_QUERIES) {
    const params = new URLSearchParams({ query: `${q} sourcelang:english`, mode: "artlist", maxrecords: "100", timespan: "7d", sort: "datedesc", format: "json" });
    let got = null;
    for (let i = 0; i < 3 && got === null; i += 1) {
      try {
        const r = await fetchImpl(`${NEWS.host}${NEWS.path}?${params}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(40_000) });
        if (r.status === 429) { await pause(NEWS.backoffMs * (i + 1)); continue; }
        const t = await r.text();
        if (r.status !== 200) { log(`launch news: HTTP ${r.status}`); break; }
        let j;
        try { j = JSON.parse(t); } catch { log(`launch news: not JSON (${t.slice(0, 80).replace(/\s+/g, " ")})`); break; }
        got = Array.isArray(j?.articles) ? j.articles : (j && typeof j === "object" && !Object.keys(j).length ? [] : null);
      } catch (e) { log(`launch news: ${String(e?.name || e).slice(0, 40)}`); await pause(5000); }
    }
    if (got !== null) answered += 1;
    for (const a of got || []) {
      const m = /^(\d{4})(\d{2})(\d{2})/.exec(String(a.seendate || ""));
      if (a.title && m) all.push({ title: String(a.title), domain: String(a.domain || ""), d: `${m[1]}-${m[2]}-${m[3]}` });
    }
    await pause(NEWS.politeMs);
  }
  return answered ? all : null;
}

/** Google's box after each house's name ("<house> new", "<house> blush"…): [{ q, completions, d }]. */
export async function launchBoxes(fetchImpl, today, { suffixes = ["new", "viral", "dupe"], budgetMs = 9 * 60_000 } = {}) {
  if (!(await boxDoor(fetchImpl))) return null;
  const out = [];
  const t0 = Date.now();
  for (const gl of LAUNCH.countries) {
    for (const h of housesFor(gl, today)) {
      for (const s of suffixes) {
        if (Date.now() - t0 > budgetMs) return out;
        const completions = await askBox(fetchImpl, `${h} ${s}`, { hl: "en", gl });
        if (completions) out.push({ q: `${h} ${s}`, gl, completions, d: today });
        await pause(200);
      }
    }
  }
  return out;
}

/** The AliExpress listing count for one phrase (null when the store gave no valid answer). */
export async function listingCount(phrase, env) {
  try {
    const res = await aeCall("aliexpress.affiliate.product.query", { keywords: phrase, tracking_id: env.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: "EN", ship_to_country: "IL", page_size: "1" }, { env });
    const rr = res?.aliexpress_affiliate_product_query_response?.resp_result;
    if (Number(rr?.resp_code) === 200 && Number.isFinite(Number(rr.result?.total_record_count))) return Number(rr.result.total_record_count);
    if (Number(rr?.resp_code) === 405) return 0;
    return null;
  } catch { return null; }
}

async function counts(phrases, env) {
  const out = {};
  for (const p of phrases) { out[p] = await listingCount(p, env); await pause(300); }
  return out;
}

export async function main(outDir = "hunter-out", { env = process.env, fetchImpl = globalThis.fetch, today = new Date().toISOString().slice(0, 10) } = {}) {
  const write = env.LAUNCH_WRITE === "1";
  const keys = stateKeys(env);
  const file = join(outDir, LAUNCH_FILE);
  let book = { sheets: {}, signals: [] };
  if (existsSync(file)) {
    try { book = JSON.parse(openAny(readFileSync(file), keys).files["launch.json"] || "{}"); } catch (e) { console.log(`launch: the earlier file did not open (${String(e.message).slice(0, 60)}); nothing written`); return; }
  }
  book = pruneLaunches(book, today);

  const news = await launchNews(fetchImpl, { log: console.log });
  const boxes = await launchBoxes(fetchImpl, today);
  console.log(`launch: news ${news === null ? "unread" : `${news.length} articles`} · box ${boxes === null ? "closed or unread" : `${boxes.length} answers from ${new Set(boxes.map((b) => b.gl)).size} countries`}`);
  const fresh = launchSignals({ articles: news || [], boxes: boxes || [] });
  book.signals = mergeSignals(book.signals, fresh, today);
  const phrasesToday = new Set(fresh.map((s) => s.key));
  console.log(`launch: ${fresh.length} signals today (${phrasesToday.size} look phrases), ${book.signals.length} in the ${LAUNCH.windowDays}-day window`);

  // Grade first (the readings of the due phrases), then today's sheet.
  const due = launchDue(book, today);
  const dueCounts = due.length ? await counts(due, env) : {};
  book = gradeLaunches(book, dueCounts, today);

  if (!book.sheets?.[today]) {
    const cand = launchCandidates(book.signals, book, today);
    const ask = [...cand.calls.map((c) => c.key), ...cand.singles.slice(0, LAUNCH.maxControls * 3)];
    const bases = ask.length ? await counts(ask, env) : {};
    const sheet = launchSheet(today, cand, bases);
    book.sheets = { ...(book.sheets || {}), [today]: sheet };
    const calls = sheet.entries.filter((e) => e.role === "call").length;
    console.log(`launch sealed ${today}: sha256 ${createHash("sha256").update(launchSheetText(sheet)).digest("hex")} · calls ${calls}, controls ${sheet.entries.length - calls} · already saturated ${sheet.saturated} · base unread ${sheet.unread}`);
  }
  const t = launchTables(book);
  for (const h of LAUNCH.horizons) {
    const x = t[h];
    console.log(`launch ${h}d: calls ${x.call.arrived}/${x.call.graded} arrived · control ${x.control.arrived}/${x.control.graded} · p ${x.p === null ? "—" : x.p.toFixed(3)} · ${x.works ? "WORKS by the rule" : x.enough ? "no lead by the rule" : `measuring (≥ ${LAUNCH.minGraded} a side)`}`);
  }
  const lead = launchLeads(book);
  console.log(`launch lead: ${lead.atBirth} calls sealed at birth (under ${LAUNCH.birthBase} listings) · ${lead.saturated} reached the saturation line, median ${lead.median === null ? "—" : `${lead.median} days`} after the seal · ${lead.open} still under it`);
  console.log(`launch: misses ledger ${MISSES.length} (${MISSES.filter((m) => m.door === "launch").length} this door is for)`);
  if (!write) { console.log("launch: not a morning run, nothing kept"); return book; }
  const text = JSON.stringify(book);
  const sealed = sealStrong({ "launch.json": text }, keys[0].key);
  if (openAny(sealed, keys).files["launch.json"] !== text) throw new Error("launch file did not survive its own seal");
  writeFileSync(file, sealed);
  console.log(`launch: kept (${Object.keys(book.sheets).length} sheets, encrypted)`);
  return book;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main(process.argv[2] || "hunter-out");
}
