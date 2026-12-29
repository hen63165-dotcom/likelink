// ⏱️ The dupe clock on the runner (radar-dupe/lib/dupeClock.js): a radar of its own, beside the others and touching
// none of them. Every morning: the fashion press's own feeds (each after its robots.txt; a closed or failed feed is
// named in the log and skipped) → the looks their stories name → the looks born this morning and their control,
// each measured by AliExpress's own count of listings for its words (the owner's affiliate keys, the official API)
// → the sheet, its SHA-256 printed here before any outcome and sent to the OpenTimestamps calendars → graded at 7
// and 14 days by the same count. Keeps its own encrypted state (dupe.enc) and writes the page's public file
// (dupe-public.json: looks, grades, the record, the seals — no story text, no brand, no outlet's words).
// Only a run that keeps (DUPE_WRITE=1, the scheduled run on main) stamps and writes; any other run reads and logs.
//   node scripts/radar-dupe/run.mjs <state dir in> <out dir>
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { robotsAllows } from "../../src/lib/growth/israelGap.js";
import { OTS_CALENDARS, hexBytes, otsProof, toBase64 } from "../../src/lib/growth/radarSeal.js";
import { observeSignals, recentSignals } from "../../radar-dupe/lib/namedSignals.js";
import { DUPE, addSheet, bornToday, dueLooks, looksOf, publicView, recordListings, remember, sheetText, verdict } from "../../radar-dupe/lib/dupeClock.js";

export const STATE_FILE = "dupe.enc";
export const PUBLIC_FILE = "dupe-public.json";
const UA = "LikeLink2-dupe-clock/1.0 (+https://likelink.ai/trends)";

// The fashion press, by the feeds each publishes for readers. Every one is asked its robots.txt first, every run.
export const FEEDS = Object.freeze([
  ["fratello", "https://www.fratellowatches.com", "/feed/"],
  ["wornandwound", "https://wornandwound.com", "/feed/"],
  ["purseblog", "https://www.purseblog.com", "/feed/"],
  ["timeandtide", "https://timeandtidewatches.com", "/feed/"],
  ["vogue", "https://www.vogue.com", "/feed/rss"],
  ["teenvogue", "https://www.teenvogue.com", "/feed/rss"],
  ["glamour", "https://www.glamour.com", "/feed/rss"],
  ["harpersbazaar", "https://www.harpersbazaar.com", "/rss/all.xml/"],
  ["elle", "https://www.elle.com", "/rss/all.xml/"],
  ["cosmopolitan", "https://www.cosmopolitan.com", "/rss/all.xml/"],
  ["marieclaire", "https://www.marieclaire.com", "/feeds/all"],
  ["whowhatwear", "https://www.whowhatwear.com", "/rss"],
  ["refinery29", "https://www.refinery29.com", "/en-us/rss.xml"],
  ["fashionista", "https://fashionista.com", "/.rss/full/"],
  ["wwd", "https://wwd.com", "/feed/"],
  ["footwearnews", "https://footwearnews.com", "/feed/"],
  ["hypebeast", "https://hypebeast.com", "/feed"],
  ["highsnobiety", "https://www.highsnobiety.com", "/feed/"],
  ["thezoereport", "https://www.thezoereport.com", "/rss"],
  ["byrdie", "https://www.byrdie.com", "/rss"],
  ["instyle", "https://www.instyle.com", "/rss"],
  ["stylist", "https://www.stylist.co.uk", "/feed"],
  ["fashionunited", "https://fashionunited.com", "/rss-feeds/news"],
  ["fashionforward", "https://www.fashionforward.co.il", "/feed/"],
]);

async function get(url, accept = "*/*") {
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept }, redirect: "follow", signal: AbortSignal.timeout(20_000) });
    return { status: r.status, text: (await r.text()).slice(0, 3_000_000) };
  } catch (e) { return { status: 0, text: "", err: String(e?.cause?.code || e?.name || e).slice(0, 30) }; }
}

/** The stories of a feed with their own day (its published date; the reading day when it has none). */
export function storiesOf(xml = "", today) {
  const blocks = String(xml).match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  const tag = (b, t) => { const m = new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`, "i").exec(b); return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, "") : ""; };
  const out = [];
  for (const b of blocks) {
    const when = Date.parse(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date"));
    const day = Number.isFinite(when) ? new Date(when).toISOString().slice(0, 10) : today;
    if (day > today) continue;
    const link = tag(b,"link") || b.match(/<link\b[^>]*?href=["']([^"']+)["']/i)?.[1] || "";
    out.push({ day, headline:tag(b,"title"), published:Number.isFinite(when)?new Date(when).toISOString():"", url:link.trim().replace(/&amp;/g,"&"), text: `${tag(b, "title")}. ${tag(b, "description") || tag(b, "summary")}` });
  }
  return out;
}

/** AliExpress's own count of listings for a look's words (ship to Israel); null when unread. */
async function listingsOf(phrase, call) {
  try {
    const res = await call("aliexpress.affiliate.product.query", { keywords: phrase, page_size: "1", page_no: "1", sort: "LAST_VOLUME_DESC", ship_to_country: "IL" });
    const r = res?.aliexpress_affiliate_product_query_response?.resp_result;
    if (Number(r?.resp_code) === 405) return 0;
    if (Number(r?.resp_code) !== 200) return null;
    const n = Number(r.result?.total_record_count);
    return Number.isFinite(n) ? n : null;
  } catch { return null; }
}

async function stamp(sha) {
  const proofs = [];
  for (const cal of OTS_CALENDARS) {
    try {
      const res = await fetch(`${cal}/digest`, { method: "POST", headers: { Accept: "application/vnd.opentimestamps.v1", "Content-Type": "application/x-www-form-urlencoded" }, body: hexBytes(sha), signal: AbortSignal.timeout(20_000) });
      if (res.status === 200) proofs.push({ cal, b64: toBase64(otsProof(sha, new Uint8Array(await res.arrayBuffer()))) });
    } catch { /* the other calendar may answer */ }
  }
  return proofs;
}

export async function run({ inDir, outDir, env = process.env, today = new Date().toISOString().slice(0, 10), log = console.log } = {}) {
  const write = env.DUPE_WRITE === "1";
  const keys = stateKeys(env);
  let state = { memory: {}, book: { sheets: [] } };
  const file = join(inDir, STATE_FILE);
  if (existsSync(file)) {
    try { state = JSON.parse(openAny(readFileSync(file), keys).files["dupe.json"]); } catch (e) { log(`dupe clock: the earlier state did not open (${String(e.message).slice(0, 60)}); nothing written`); return { ok: false }; }
  }
  let { memory, book, signals = {} } = state;

  // 1. The press, each after its own rules.
  let read = 0, stories = 0, named = 0;
  for (const [id, site, path] of FEEDS) {
    const rb = await get(`${site}/robots.txt`, "text/plain");
    if (!(rb.status === 200 || rb.status === 404) || !robotsAllows(rb.status, rb.text, path)) { log(`dupe clock: ${id} skipped (robots ${rb.status || rb.err})`); continue; }
    const f = await get(`${site}${path}`, "application/rss+xml, application/atom+xml, application/xml, text/xml");
    if (f.status !== 200) { log(`dupe clock: ${id} feed ${f.status || f.err}`); continue; }
    // Each story is remembered on its own day, so the feed's back issues fill the memory from the first morning.
    const list = storiesOf(f.text, today);
    if (!list.length) { log(`dupe clock: ${id} no readable stories`); continue; }
    signals = observeSignals(signals,list,id,site,new Date().toISOString());
    let n = 0;
    for (const st of list) { const looks = looksOf(st.text); n += looks.length; memory = remember(memory, st.day, id, looks); }
    read++; stories += list.length; named += n;
    log(`dupe clock: ${id} · ${list.length} stories (${list.map((x) => x.day).sort()[0] || "-"} to ${today}) · ${n} look mentions`);
  }
  log(`dupe clock: ${read} of ${FEEDS.length} feeds read · ${stories} stories · ${named} look mentions · ${Object.keys(memory.looks || {}).length} looks in memory since ${memory.started || today}`);
  // The looks in memory, most outlets first (look words only; never a story's text or a brand), for a person's eye.
  const top = Object.entries(memory.looks || {}).map(([k, e]) => [k, new Set(Object.values(e.days || {}).flat()).size, e.first]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 40);
  log(`dupe clock: looks in memory: ${top.map(([k, n, f]) => `${k} (${n}, first ${f})`).join(" · ") || "-"}`);

  // 2. Born this morning, and the control; measured, sealed before any outcome.
  const e = aeEnv(env);
  const call = e.ALIEXPRESS_APP_KEY && e.ALIEXPRESS_APP_SECRET ? (method, biz) => aeCall(method, { target_currency: "ILS", target_language: "EN", tracking_id: e.ALIEXPRESS_TRACKING_ID, ...biz }, { env: e, now: Date.now() }) : null;
  if (!call) log("dupe clock: the store's keys are missing; no listing is counted");
  const sealed = new Set((book.sheets || []).flatMap((s) => (s.calls || []).map((c) => c.look)));
  if (!(book.sheets || []).some((s) => s.d === today)) {
    const born = bornToday(memory, today, sealed);
    if (born.warming) log(`dupe clock: the memory is warming until ${memory.started ? new Date(Date.parse(`${memory.started}T00:00:00Z`) + DUPE.warmupDays * 86_400_000).toISOString().slice(0, 10) : "-"}; no look is called new before then`);
    else if (!born.calls.length) log("dupe clock: no look born this morning (עוד שקט)");
    else {
      for (const x of [...born.calls, ...born.controls]) {
        x.base = call ? await listingsOf(x.look, call) : null;
        if (Number.isFinite(x.base)) book = recordListings(book, x.look, today, x.base);
      }
      const sheet = { d: today, v: DUPE.v, calls: born.calls, controls: born.controls };
      sheet.sha = createHash("sha256").update(sheetText(sheet)).digest("hex");
      sheet.ots = write ? await stamp(sheet.sha) : [];
      book = addSheet(book, sheet);
      log(`dupe clock sealed ${today}: sha256 ${sheet.sha} · ${born.calls.length} looks born, ${born.controls.length} control · bitcoin calendars answered ${sheet.ots.length}${write ? "" : " (not a keeping run)"}`);
      for (const c of born.calls) log(`   born: "${c.look}" · ${c.outlets} outlets · ${c.base ?? "unread"} listings · ${Number.isFinite(c.base) ? (c.base <= DUPE.open ? "open" : "full") : "unread"}`);
    }
  } else log(`dupe clock: today's sheet was sealed by an earlier run and stays as it is`);

  // 3. The due looks read again, then the record.
  const due = dueLooks(book, today);
  for (const look of due) { const n = call ? await listingsOf(look, call) : null; if (Number.isFinite(n)) book = recordListings(book, look, today, n); }
  if (due.length) log(`dupe clock: ${due.length} due looks read again`);
  const v = verdict(book, today);
  for (const h of DUPE.horizons) { const r = v[h]; log(`dupe clock ${h} days (listings +${DUPE.lines[h]}%): born ${r.call.filled}/${r.call.n} filled · control ${r.control.filled}/${r.control.n} · mornings ${r.wins}-${r.losses}-${r.ties} (p ${r.p ?? "-"}) · ${r.leads ? "THE CLOCK LEADS" : "no lead shown"}`); }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, PUBLIC_FILE), JSON.stringify({...publicView(book, memory, today), signals:recentSignals(signals,Date.now()), coverage:{read,total:FEEDS.length,stories}}));
  if (!write) { log("dupe clock: not a keeping run, the state stays as it was"); return { ok: true, kept: false }; }
  const text = JSON.stringify({ memory, book, signals });
  const out = sealStrong({ "dupe.json": text }, keys[0].key);
  if (openAny(out, keys).files["dupe.json"] !== text) throw new Error("the state did not survive its own seal");
  writeFileSync(join(outDir, STATE_FILE), out);
  log(`dupe clock: kept (${(book.sheets || []).length} sheets, encrypted)`);
  return { ok: true, kept: true };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [inDir = "dupe-in", outDir = "dupe-out"] = process.argv.slice(2);
  run({ inDir, outDir }).catch((e) => { console.log(`dupe clock: stopped (${String(e.message).slice(0, 80)})`); process.exitCode = 1; });
}
