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
import { HOUSES, LAUNCH, MISSES, gradeLaunches, launchCandidates, launchDue, launchSheet, launchSheetText, launchSignals, launchTables, mergeSignals, pruneLaunches } from "../../radar-v3/lib/launch.js";

export const LAUNCH_FILE = "launch.enc";
const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const LAUNCH_WORDS = '(launches OR launched OR unveils OR "new collection" OR "limited edition" OR debuts OR drops OR "just released")';
const KIND_WORDS = "(blush OR lipstick OR gloss OR mascara OR fragrance OR perfume OR bag OR handbag OR tote OR sneakers OR shoes OR boots OR sandals OR sunglasses OR watch OR bracelet OR necklace OR earrings OR \"nail polish\" OR palette OR highlighter)";

/** The last week's launch articles from GDELT: [{ title, domain, d }], or null when the door gave no valid answer. */
export async function launchNews(fetchImpl = globalThis.fetch) {
  const params = new URLSearchParams({ query: `${LAUNCH_WORDS} ${KIND_WORDS}`, mode: "artlist", maxrecords: "250", timespan: "7d", sort: "datedesc", format: "json" });
  for (let i = 0; i < 3; i += 1) {
    try {
      const r = await fetchImpl(`${NEWS.host}${NEWS.path}?${params}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(40_000) });
      if (r.status === 429) { await pause(NEWS.backoffMs * (i + 1)); continue; }
      if (r.status !== 200) return null;
      const t = await r.text();
      let j;
      try { j = JSON.parse(t); } catch { return null; }
      if (j && typeof j === "object" && !Array.isArray(j) && !Object.keys(j).length) return [];
      if (!Array.isArray(j?.articles)) return null;
      return j.articles.map((a) => {
        const m = /^(\d{4})(\d{2})(\d{2})/.exec(String(a.seendate || ""));
        return { title: String(a.title || ""), domain: String(a.domain || ""), d: m ? `${m[1]}-${m[2]}-${m[3]}` : null };
      }).filter((a) => a.title && a.d);
    } catch { await pause(5000); }
  }
  return null;
}

/** Google's box after each house's name ("<house> new", "<house> blush"…): [{ q, completions, d }]. */
export async function launchBoxes(fetchImpl, today, { houses = HOUSES, suffixes = ["new", "2026", "viral"] } = {}) {
  if (!(await boxDoor(fetchImpl))) return null;
  const out = [];
  for (const h of houses) {
    for (const s of suffixes) {
      const completions = await askBox(fetchImpl, `${h} ${s}`, { hl: "en", gl: "us" });
      if (completions) out.push({ q: `${h} ${s}`, completions, d: today });
      await pause(250);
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

  const news = await launchNews(fetchImpl);
  const boxes = await launchBoxes(fetchImpl, today);
  console.log(`launch: news ${news === null ? "unread" : `${news.length} articles`} · box ${boxes === null ? "closed or unread" : `${boxes.length} answers`}`);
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
