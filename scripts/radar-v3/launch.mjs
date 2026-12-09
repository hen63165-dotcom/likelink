// 🚀 The launch door on the runner (radar-v3/lib/launch.js). Each morning: the world's launch news of the last week
// (GDELT DOC 2.0, free, no key, one request every 5 s) and Google's public search box after each house's name (its own
// robots.txt first) → plain look phrases (never a house's name) → today's calls and control, their AliExpress
// listing counts as the base (the owner's affiliate keys), the sheet's SHA-256 printed BEFORE any outcome, the due
// entries read again and graded. The book is kept encrypted (launch.enc) only on a morning run (LAUNCH_WRITE=1).
// The morning's log prints counts, the hashes and the rule's tables; never a phrase, a house or a link. `find` prints the
// names the owner asked about, with the day each was sealed.
//   node scripts/radar-v3/launch.mjs <out dir>
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { aeCall } from "../../api/_utils/aliexpressAffiliate.mjs";
import { NEWS } from "../../src/lib/growth/newsSignal.js";
import { askBox, boxDoor } from "./world.mjs";
import { robotsAllows } from "../../src/lib/growth/israelGap.js";
import { parseLaunches } from "../../radar-v3/lib/hunter.js";
import { HOUSES, LAUNCH, LOOK_WATCH, MISSES, findTrend, lookLeads, looksDue, recordLooks, syncLooks, gradeLaunches, housesFor, launchLeads, registerSealText, registerTrends, trendMentions, launchCandidates, launchDue, launchSheet, launchSheetText, launchSignals, launchTables, mergeSignals, pruneLaunches } from "../../radar-v3/lib/launch.js";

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
export async function launchNews(fetchImpl = globalThis.fetch, { log = () => {}, budgetMs = 6 * 60_000 } = {}) {
  const all = [];
  let answered = 0;
  const t0 = Date.now();
  for (const q of NEWS_QUERIES) {
    if (Date.now() - t0 > budgetMs) { log(`launch news: GDELT's ${Math.round(budgetMs / 60_000)}-minute budget ended; the press feeds carry the morning`); break; }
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
      } catch (e) { log(`launch news: ${String(e?.name || e).slice(0, 40)}${e?.cause?.code ? ` (${String(e.cause.code).slice(0, 30)})` : ""}, try ${i + 1} of 3`); await pause(NEWS.backoffMs * (i + 1)); }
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

// 📰 The trade press's own feeds (9.12, the owner: "a door that answers on time, every morning"). GDELT is one server
// that throttles the runners' shared addresses (9.12: connection timeouts, 27 then 9 articles); the houses' launches
// are first written up by the beauty, fashion, sneaker and toy press, each of which publishes a feed for automated
// readers. Many small independent hosts, asked in parallel, each after its own robots.txt: one that fails is one row
// in the log, never the door. Only an entry's title, link and day are kept. Probe 9.12 (run 48307076085): 18 of 24 answered
// in 2 s with 499 entries of the week; the two closed by their own robots.txt, the one whose rules are unreadable, the
// two that answer 404 and the one with no entries were taken out.
export const PRESS_FEEDS = Object.freeze([
  ["wwd", "https://wwd.com", "/feed/"],
  ["allure", "https://www.allure.com", "/feed/rss"],
  ["vogue", "https://www.vogue.com", "/feed/rss"],
  ["teenvogue", "https://www.teenvogue.com", "/feed/rss"],
  ["glamour", "https://www.glamour.com", "/feed/rss"],
  ["elle", "https://www.elle.com", "/rss/all.xml/"],
  ["bazaar", "https://www.harpersbazaar.com", "/rss/all.xml/"],
  ["cosmo", "https://www.cosmopolitan.com", "/rss/all.xml/"],
  ["hypebeast", "https://hypebeast.com", "/feed"],
  ["highsnobiety", "https://www.highsnobiety.com", "/feed/"],
  ["fashionista", "https://fashionista.com", "/.rss/full/"],
  ["glossy", "https://www.glossy.co", "/feed/"],
  ["refinery29", "https://www.refinery29.com", "/en-us/rss.xml"],
  ["toybook", "https://toybook.com", "/feed/"],
  ["toyworld", "https://toyworldmag.co.uk", "/feed/"],
  ["popculture", "https://www.thetoyinsider.com", "/feed/"],
  ["cosmeticsbiz", "https://www.cosmeticsbusiness.com", "/rss"],
  ["fashionunited", "https://fashionunited.com", "/rss-news"],
]);

async function robotsOf(fetchImpl, site) {
  try {
    const r = await fetchImpl(`${site}/robots.txt`, { headers: { "user-agent": UA, accept: "text/plain" }, signal: AbortSignal.timeout(10_000) });
    const text = r.status === 200 ? await r.text() : "";
    if (/^\s*<(?:!doctype\s+html|html)[\s>]/i.test(text)) return null; // a web page is no rules file
    return { status: r.status, text };
  } catch { return null; }
}

/** One morning of the press feeds: { articles: [{ title, domain, d }], doors: [{ id, state, entries }] }. */
export async function launchPress(fetchImpl = globalThis.fetch, today, { feeds = PRESS_FEEDS, days = LAUNCH.windowDays, parallel = 8 } = {}) {
  const cut = new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
  const doors = [];
  const articles = [];
  const one = async ([id, site, path]) => {
    const rb = await robotsOf(fetchImpl, site);
    if (!rb || !robotsAllows(rb.status, rb.text, path)) return doors.push({ id, state: rb ? "CLOSED_BY_ITS_RULES" : "RULES_UNREAD" });
    try {
      const r = await fetchImpl(`${site}${path}`, { headers: { "user-agent": UA, accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(15_000) });
      if (r.status !== 200) return doors.push({ id, state: `HTTP_${r.status}` });
      const entries = parseLaunches(await r.text(), today).filter((e) => e.d >= cut && e.d <= today);
      for (const e of entries) articles.push({ title: e.title, domain: new URL(site).hostname.replace(/^www\./, ""), d: e.d });
      doors.push({ id, state: entries.length ? "OK" : "EMPTY", entries: entries.length });
    } catch (e) { doors.push({ id, state: String(e?.name || "FAILED").slice(0, 24) }); }
  };
  const queue = [...feeds];
  await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, async () => { while (queue.length) await one(queue.shift()); }));
  doors.sort((a, b) => a.id.localeCompare(b.id));
  return { articles, doors };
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

  // The press feeds and GDELT read at the same time as the boxes: a slow server never holds the others back.
  const [press, gdelt, boxes] = await Promise.all([launchPress(fetchImpl, today), launchNews(fetchImpl, { log: console.log }), launchBoxes(fetchImpl, today)]);
  const news = [...press.articles, ...(gdelt || [])];
  const ok = press.doors.filter((d) => d.state === "OK").length;
  console.log(`launch press: ${ok} of ${press.doors.length} feeds answered with this week's entries, ${press.articles.length} entries · ${press.doors.map((d) => `${d.id} ${d.state}${d.entries ? ` ${d.entries}` : ""}`).join(" · ")}`);
  console.log(`launch: news ${press.articles.length} press entries + ${gdelt === null ? "GDELT unread" : `${gdelt.length} GDELT articles`} · box ${boxes === null ? "closed or unread" : `${boxes.length} answers from ${new Set(boxes.map((b) => b.gl)).size} countries`}`);
  // The register: every launch read, its full name, from one source up; the morning's new names sealed together.
  const mentions = trendMentions({ articles: news, boxes: boxes || [] });
  const fromNews = new Set(mentions.filter((m) => m.source.startsWith("news:")).map((m) => m.name)).size;
  const fromBox = new Set(mentions.filter((m) => m.source.startsWith("box:")).map((m) => m.name)).size;
  console.log(`trends: names read today, from the news ${fromNews}, from the boxes ${fromBox}`);
  const reg = registerTrends(book.register || {}, mentions, today);
  book.register = reg.register;
  // Before the market fills: every new name with a look gets the store's listing count for that look on its first day.
  const looks = [...new Set(reg.fresh.map((n) => book.register[n]?.look).filter(Boolean))].slice(0, 40);
  const lookCounts = looks.length ? await counts(looks, env) : {};
  let open = 0, full = 0;
  for (const n of reg.fresh) {
    const look = book.register[n]?.look;
    const c = look ? lookCounts[look] : undefined;
    if (Number.isFinite(Number(c)) && c !== null) {
      book.register[n] = { ...book.register[n], base: Number(c) };
      if (Number(c) <= LAUNCH.saturated) open += 1; else full += 1;
    }
  }
  console.log(`trends: of today's new names with a look, ${open} sealed before the market filled (≤ ${LAUNCH.saturated} listings), ${full} after it`);
  console.log(`trends sealed ${today}: sha256 ${createHash("sha256").update(registerSealText(today, reg.fresh)).digest("hex")} · ${reg.fresh.length} new names today · ${Object.keys(book.register).length} in the register`);
  // ⏱️ The register's own clock: every look sealed under the line, read again every few days until the market fills.
  book.looks = syncLooks(book.looks || {}, book.register);
  const dueLooks = looksDue(book.looks, today);
  const lookReads = dueLooks.length ? await counts(dueLooks, env) : {};
  book.looks = recordLooks(book.looks, lookReads, today);
  const ll = lookLeads(book.looks, today);
  console.log(`trends clock: ${ll.followed} looks sealed under the line followed · read today ${Object.values(lookReads).filter((n) => n !== null).length} of ${dueLooks.length} due · crossed the line ${ll.crossed}${ll.median === null ? "" : `, median ${ll.median} days after the seal`} · still under ${ll.under} · past ${LOOK_WATCH.days} days ${ll.ended}`);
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

/**
 * "Did the radar have it?" — every product in the world, not only launches: the trend register (launch.enc), the
 * hunter's births (things two unrelated doors named in one week, any category, any country) and its sealed sheets
 * (makers, the press, sparks, the race). Each hit with the day it was first sealed.
 */
export function find(outDir, words, { env = process.env } = {}) {
  const keys = stateKeys(env);
  const want = String(words).toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
  const has = (text) => want.length && want.every((w) => String(text || "").toLowerCase().includes(w));
  const hits = [];
  const launchFile = join(outDir, LAUNCH_FILE);
  if (existsSync(launchFile)) {
    const book = JSON.parse(openAny(readFileSync(launchFile), keys).files["launch.json"] || "{}");
    for (const h of findTrend(book.register || {}, words)) hits.push({ where: "launch", d: h.first, name: h.name, more: `${h.sources} sources${h.look ? ` · the look: ${h.look}` : ""}${Number.isFinite(h.base) ? ` · ${h.base} listings that day (${h.base <= LAUNCH.saturated ? "before the market filled" : "the market was already full"})` : ""}` });
  } else console.log("find: the launch register has no file yet (the first morning run writes it)");
  const hunterFile = join(outDir, "hunter.enc");
  if (existsSync(hunterFile)) {
    const mine = JSON.parse(openAny(readFileSync(hunterFile), keys).files["hunter.json"] || "{}");
    const births = Object.keys(mine.birth?.book || {}).length;
    const picks = (mine.sheets || []).reduce((n, sh) => n + (sh.picks || []).length, 0);
    const named = (mine.sheets || []).reduce((n, sh) => n + (sh.picks || []).filter((p) => p.name).length, 0);
    console.log(`find: scanned ${births} births, ${(mine.sheets || []).length} sheets with ${picks} picks (${named} with a name); hunter keys: ${Object.keys(mine).join(", ")}`);
    for (const [k, b] of Object.entries(mine.birth?.book || {})) if (has(`${k} ${b.name || ""}`)) hits.push({ where: "birth", d: b.born, name: b.name || k, more: `${(b.doors || []).length} doors${b.grade ? ` · ${b.grade}` : ""}` });
    for (const sh of mine.sheets || []) for (const pk of sh.picks || []) if (has(`${pk.key} ${pk.name || ""}`)) hits.push({ where: sh.trial ? "practice sheet" : "sealed sheet", d: sh.d, name: pk.name || pk.key, more: `${pk.role || ""}${pk.grade ? ` · ${pk.grade}` : ""}` });
    // Every other book the hunter keeps (makers' launches, sparks, the race, the cohort, the world's readings): any
    // record holding a name, title or key and a day, walked generically, never more than 200,000 nodes.
    let nodes = 0;
    const DAYRE = /^\d{4}-\d{2}-\d{2}/;
    const walk = (x, where, depth = 0) => {
      if (!x || typeof x !== "object" || depth > 6 || nodes > 200_000) return;
      nodes += 1;
      if (!Array.isArray(x)) {
        const text = [x.name, x.title, x.key, x.term].filter((v) => typeof v === "string").join(" ");
        const d = [x.first, x.born, x.seen, x.d, x.at, x.day].find((v) => typeof v === "string" && DAYRE.test(v));
        if (text && d && has(text)) hits.push({ where, d: d.slice(0, 10), name: (x.name || x.title || x.key).slice(0, 90), more: x.door || x.source || x.role || "" });
      }
      for (const v of Array.isArray(x) ? x : Object.values(x)) if (v && typeof v === "object") walk(v, where, depth + 1);
    };
    for (const sec of ["launches", "sparks", "race", "cohort", "world", "birthDupes", "aheadReads"]) walk(mine[sec], sec);
    console.log(`find: walked ${nodes} records in the other books`);
  } else console.log("find: the hunter's own file was not downloaded");
  const uniq = new Map();
  for (const h of hits) { const k = `${h.where}|${h.name}`; if (!uniq.has(k) || uniq.get(k).d > h.d) uniq.set(k, h); }
  hits.splice(0, hits.length, ...uniq.values());
  hits.sort((a, b) => (a.d < b.d ? -1 : 1));
  // The run log is public: each hit says its day, its book and a 12-hex fingerprint of its name (SHA-256), never the
  // name itself or its look (the hunter's rule: counts and fingerprints only). The words asked are the asker's own.
  console.log(`find "${words}": ${hits.length} sealed`);
  for (const h of hits.slice(0, 40)) console.log(`  ${h.d} · ${h.where} · name ${createHash("sha256").update(String(h.name)).digest("hex").slice(0, 12)}`);
  return hits;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv[2] === "find") find(process.argv[3] || "hunter-out", process.argv.slice(4).join(" "));
  else if (process.argv[2] === "press") {
    // A read-only probe of the press door: each feed's state and how many of its entries name a house's launch (counts only).
    const today = new Date().toISOString().slice(0, 10);
    const t0 = Date.now();
    const press = await launchPress(globalThis.fetch, today);
    const named = new Set(trendMentions({ articles: press.articles }).map((m) => m.name)).size;
    console.log(`press probe: ${press.doors.filter((d) => d.state === "OK").length} of ${press.doors.length} feeds OK, ${press.articles.length} entries this week, ${named} launch names, ${Math.round((Date.now() - t0) / 1000)} s`);
    for (const d of press.doors) console.log(`  ${d.id}: ${d.state}${d.entries ? ` (${d.entries})` : ""}`);
  }
  else await main(process.argv[2] || "hunter-out");
}
