// 🏹 The hunter's morning (radar-v3/lib/hunter.js): runs AFTER the radar's own run, on the radar's
// encrypted state opened read only on the runner. It writes nothing back to the radar.
//   node scripts/radar-v3/run.mjs <dir with the unpacked radar state> <out dir>
// Out (both encrypted; the repository and its releases are public):
//   hunter.enc — the hunter's own state (its sealed sheets, their picks and grades), sealed like the
//                radar's state (AES-256-GCM, scrypt), opened only with the machine's key;
//   view.enc   — the morning's candidates for the owner's eyes, sealed to radar-v3/view-key.pem.
// The log prints numbers and the sheet's SHA-256 only: never a name, a title or an item id.
// Network (after the radar finished; HUNTER_NET=0 turns it off): at most HUNTER.quietReads names are
// asked the radar's own two questions (the listings AliExpress counts for the name; Google's public
// suggestions for it, robots.txt first).
// 👁️ Look only until the owner says otherwise (radar-v3/mode.json, 3.12: "no stamp before I saw the
// output with my own eyes"): while `seal` is false no sheet is written and nothing goes to the
// OpenTimestamps calendars. The first run sealed a sheet before she saw anything (no call, two
// controls); it is kept as a trial sheet, graded like any other, outside the record.
import { constants, createCipheriv, createHash, publicEncrypt, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cohortLines, cohortStep, cohortTables, markHunterDoors } from "../../radar-v3/lib/cohort.js";
import { GATE, RULE, addToSheet, markTrials, launchControlsWanted, AHEAD, aheadVerdict, gradeAhead, pictureRow, eyesTally, launchVerdict, replicasOf, LAUNCHES, mergeLaunches, unnamedLaunches, parseLaunches, customsLines, HUNTER, ageDaysOf, boxReport, gradePick, headOf, hunt, idClock, oldestOf, picksOf, publicLines, quietOf, recordOf, seasonOf, sheetText, storesNear, marketPasses, worldMark, storyRefusal } from "../../radar-v3/lib/hunter.js";
import { KINDS } from "../../src/lib/growth/newKinds.js";
import { WIKI, viewsUrl } from "../../src/lib/growth/wikiSignal.js";
import { unknownCheck } from "../../src/lib/growth/freshRisers.js";
import { ASIA } from "../../src/lib/growth/asiaSignal.js";
import { SUGGEST_HOST, SUGGEST_PATH, parseSuggest, robotsAllows, suggestUrl } from "../../src/lib/growth/israelGap.js";
import { OTS_CALENDARS, hexBytes, otsProof, toBase64 } from "../../src/lib/growth/radarSeal.js";
import { aeBanSeconds, aeCall as aeCallRaw, aeEnv, aeErrorCode } from "../../api/_utils/aliexpressAffiliate.mjs";

// 🧾 The store's answers this run, by outcome (9.12: every market read of the morning failed and nothing said why).
// A short frequency ban that names its seconds (≤ 10) is waited out and asked again, twice at most, like the
// radar's own run; every other refusal keeps its code. Counts only, never a key.
export const STORE_ASKS = { answered: 0, empty: 0, refused: {} };
const refuse = (code) => { STORE_ASKS.refused[code] = (STORE_ASKS.refused[code] || 0) + 1; };
async function aeCall(method, biz, opts) {
  for (let attempt = 0; ; attempt++) {
    try { return await aeCallRaw(method, biz, opts); } catch (err) {
      const ban = aeBanSeconds(err);
      if (ban === null || ban > 10 || attempt >= 2) { refuse(aeErrorCode(err)); throw err; }
      await new Promise((ok) => setTimeout(ok, Math.max(1, ban) * 1000 + 500));
    }
  }
}
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { loadEye } from "./eye.mjs";
import { controlPass, lookPass, namePass, readAgain, storyPass } from "./look.mjs";
import { loadNamer } from "./namer.mjs";
import { sparkPass } from "./sparks.mjs";
import { BOX_ASKS, boxDown, boxLine, boxRecover, noteBox } from "./world.mjs";
import { businessText } from "./state-guard.mjs";
import { birthsOf, recordBirths, birthText, doorWeights, controlsOf, recordControls, birthDue, recordBirthWorld, birthTables, birthLines } from "../../radar-v3/lib/birth.js";
import { birthDupePass } from "./birthDupes.mjs";
import { worldReader, boxDoor } from "./world.mjs";
import { racePass, raceDuePass, readCore } from "./race.mjs";
import { dueIds, worldDue } from "../../radar-v3/lib/race.js";
import { RECEIPTS_FILE, writeReceipts } from "./receipts.mjs";
import { SPARKS, birthName, sparkLang, tidyEnglish } from "../../radar-v3/lib/sparks.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const SEARCH = "aliexpress.affiliate.product.query";
export const HUNTER_STATE = "hunter.enc";
export const VIEW_FILE = "view.enc";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (p, fallback) => { try { return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : fallback; } catch { return fallback; } };
const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");

/** One stored vector (int8, base64: scripts/catalog/radar-embed.mjs packVector). */
export function unpackVector(s) {
  const b = Buffer.from(String(s || ""), "base64");
  return Array.from(new Int8Array(b.buffer, b.byteOffset, b.length), (x) => x / 127);
}
export function packVector(v) {
  const b = new Int8Array(v.length);
  for (let i = 0; i < v.length; i++) b[i] = Math.max(-127, Math.min(127, Math.round(v[i] * 127)));
  return Buffer.from(b.buffer).toString("base64");
}

/** For the owner's eyes only: a random AES-256-GCM key wrapped with the viewing key (RSA-OAEP, SHA-256). */
export function sealView(obj, publicPem) {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(Buffer.from(JSON.stringify(obj), "utf8")), c.final()]);
  const wrapped = publicEncrypt({ key: publicPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, key);
  return Buffer.from(JSON.stringify({ v: 1, alg: "RSA-OAEP-256+A256GCM", k: wrapped.toString("base64"), iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), body: body.toString("base64") }));
}

/** The radar's state as the hunter reads it. */
export function loadState(dir) {
  const pool = readJson(join(dir, "fresh.json"), {});
  const embeds = readJson(join(dir, "embeds.json"), {});
  const vecs = embeds?.vecs && typeof embeds.vecs === "object" ? embeds.vecs : {};
  const vectors = {};
  for (const id of Object.keys(pool)) if (vecs[id]) vectors[id] = unpackVector(vecs[id]);
  return {
    pool,
    items: readJson(join(dir, "items.json"), {}),
    vectors,
    prelaunch: readJson(join(dir, "prelaunch.json"), {}),
    hauls: readJson(join(dir, "hauls.json"), {}),
    shopWords: readJson(join(dir, "shop-words.json"), {}),
    noise: readJson(join(dir, "noise.json"), {}),
    // The radar's own market readings, read only: by item (saturation.json) and by phrase (the window clock).
    saturation: readJson(join(dir, "saturation.json"), {}),
    window: readJson(join(dir, "window.json"), {}),
    discovered: readJson(join(dir, "discovered.json"), []),
    trade: readJson(join(dir, "trade.json"), null),
    tradeUk: readJson(join(dir, "trade-uk.json"), null),
    tradeUs: readJson(join(dir, "trade-us.json"), null),
    // The store's own category tree (the radar refreshes it weekly): the names behind "world-<id>".
    categoryTree: readJson(join(dir, "world-categories.json"), {})?.list || [],
  };
}

/** The day of the reading the hunter reads: the newest day a listing was seen. */
export const readingDay = (pool = {}) => Object.values(pool).map((e) => e?.seen).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""))).sort().pop() || null;

/**
 * The listings the radar's sentence model never reached (its morning budget ends first; on 3.12 it
 * left 1,841 of 6,000 without a vector, so the hunter could not see them): the hunter makes those
 * vectors itself with the same open model and keeps them in its own state. No model → they stay unseen.
 */
/** The launch feeds (hunter.js LAUNCHES): each door's robots.txt first, then its feed, once a run. */
async function launchReads(mine, today, { net, fetchImpl, log }) {
  const doors = [];
  let st = mine.launches || { items: {}, days: [] };
  const fresh = [];
  for (const d of LAUNCHES.doors) {
    if (!net) { doors.push({ id: d.id, state: "NOT_ASKED" }); continue; }
    try {
      const rb = await fetchImpl(`${d.site}/robots.txt`, { headers: { "user-agent": UA, accept: "text/plain" }, signal: AbortSignal.timeout(12_000) });
      const rules = rb.status === 200 ? await rb.text() : "";
      if (/^\s*<(?:!doctype\s+html|html)[\s>]/i.test(rules) || !robotsAllows(rb.status, rules, d.feed)) { doors.push({ id: d.id, state: "CLOSED_BY_ITS_RULES" }); continue; }
      const r = await fetchImpl(`${d.site}${d.feed}`, { headers: { "user-agent": UA, accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(20_000) });
      if (r.status !== 200) { doors.push({ id: d.id, state: `HTTP_${r.status}` }); continue; }
      // A door with a `match` (a press wire of every industry) keeps only the entries whose own title fits it.
      const entries = parseLaunches(await r.text(), today).filter((x) => !d.match || d.match.test(x.title));
      const before = new Set(Object.keys(st.items || {}));
      const got = mergeLaunches(st, d.id, entries, today);
      st = got.state;
      // New in this run: first seen this morning (a maker's first reading only fills the memory with its older products).
      for (const e of entries.slice(0, d.perRead || Infinity)) if (!before.has(e.link) && st.items[e.link]?.seen === today) fresh.push({ door: d.id, ...e, title: st.items[e.link].t });
      doors.push({ id: d.id, state: entries.length ? "OK" : "EMPTY", entries: entries.length, fresh: got.fresh });
    } catch { doors.push({ id: d.id, state: "FAILED" }); }
  }
  mine.launches = st;
  const names = readJson(join(ROOT, "radar-v3", "launch-names.json"), {})?.names || {};
  return { doors, kept: Object.keys(st.items || {}).length, days: (st.days || []).length, fresh, unnamed: unnamedLaunches(st, names, today) };
}

/**
 * Each named launch on the marketplace (radar-v3/launch-names.json): the store's 50 best sellers for
 * the name (one call, the radar's own search), the listings that hold the name, their stores and
 * orders, and the radar's own quiet check. Measured again after a week; at most 30 names a run.
 */
/** One name on the marketplace: the listings counted for it, its replicas among the 50 best sellers, the quiet check. */
export async function measureName(name, { e, suggest, fetchImpl, pages = 1 }) {
  let similar = null;
  let rep = null;
  let suggestions = null;
  let read = 0;
  const all = [];
  for (let page = 1; page <= pages; page++) {
    try {
      const res = await aeCall(SEARCH, { keywords: name, tracking_id: e.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: "EN", ship_to_country: "IL", page_size: "50", ...(page > 1 ? { page_no: String(page) } : {}), sort: "LAST_VOLUME_DESC" }, { env: e, fetchImpl, now: Date.now() });
      const rr = res?.aliexpress_affiliate_product_query_response?.resp_result;
      if (Number(rr?.resp_code) === 200) { STORE_ASKS.answered++; if (page === 1) similar = Number(rr.result?.total_record_count); const raw = rr.result?.products?.product; all.push(...(Array.isArray(raw) ? raw : raw ? [raw] : [])); read = page; }
      else if (Number(rr?.resp_code) === 405) { STORE_ASKS.empty++; if (page === 1) similar = 0; read = page; break; }
      else { refuse(rr ? `resp_${Number(rr.resp_code) || "x"}` : "no_answer"); break; }
    } catch { break; }
    // A further page is asked only while the store matched more than the pages already read hold.
    if (!Number.isFinite(similar) || similar <= page * AHEAD.pageSize) break;
    await pause(400);
  }
  if (read > 0) rep = Number.isFinite(similar) ? replicasOf(all, name) : null;
  // Every listing the store answered, for the eye (their photos decide which show the same object).
  // (`image2`: the listing's next gallery photo, read when the first one leaves the eye unsure.)
  const second = (p) => { const list = p?.product_small_image_urls?.string; const main = String(p?.product_main_image_url || ""); return (Array.isArray(list) ? list : []).map(String).find((u) => u && u !== main) || ""; };
  const rows = all.map((p) => ({ id: String(p?.product_id || ""), title: String(p?.product_title || "").slice(0, 160), shop: String(p?.shop_id ?? ""), orders: Number(p?.lastest_volume), price: Number(p?.target_sale_price ?? p?.sale_price), image: String(p?.product_main_image_url || ""), image2: second(p) })).filter((r) => r.id);
  if (suggest) {
    try { const r = await fetchImpl(suggestUrl(name, { hl: "en", gl: "us" }), { headers: { "user-agent": UA, accept: "*/*" }, signal: AbortSignal.timeout(12_000) }); suggestions = r.status === 200 ? parseSuggest(await r.text()) : null; noteBox({ status: r.status, usable: Array.isArray(suggestions), retryAfter: r.headers?.get?.("retry-after") }); } catch (error) { noteBox({ error }); }
    await pause(700);
  }
  return { similar, rep, rows, pages: read, check: unknownCheck({ phrase: name, similar: Number.isFinite(similar) ? similar : null, suggestions }) };
}
async function suggestDoor(fetchImpl) {
  try { const r = await fetchImpl(`${SUGGEST_HOST}/robots.txt`, { headers: { "user-agent": UA, accept: "*/*" }, signal: AbortSignal.timeout(12_000) }); return robotsAllows(r.status, r.status === 200 ? await r.text() : "", SUGGEST_PATH); } catch { return false; }
}

async function launchChecks(mine, today, { net, env, fetchImpl, log }) {
  const names = readJson(join(ROOT, "radar-v3", "launch-names.json"), {})?.names || {};
  const items = mine.launches?.items || {};
  const rows = [];
  const e = aeEnv(env);
  const store = Boolean(e.ALIEXPRESS_APP_KEY && e.ALIEXPRESS_APP_SECRET);
  let asked = 0;
  let whole = 0;
  let suggest = null;
  for (const [link, name] of Object.entries(names)) {
    const it = items[link];
    if (!it || typeof name !== "string" || !name.trim()) continue;
    // A measurement taken before the impulse gate holds no price, and one taken before the whole reading
    // (4.12) has none: each is taken again, once.
    const stale = !it.m || it.m.name !== name || it.m.price === undefined || it.a === undefined || Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${it.m.d}T00:00:00Z`)) / 86_400_000) >= 7;
    if (stale && net && store && asked < 30) {
      asked++;
      if (suggest === null) suggest = await suggestDoor(fetchImpl);
      const got = await measureName(name, { e, suggest, fetchImpl });
      const { similar, rep, check } = got;
      it.m = { d: today, name, similar: Number.isFinite(similar) ? similar : null, ...(rep || { listings: null, stores: null, orders: null, price: null }), quiet: quietOf(check), reason: check.reason, buzz: check.buzz || [] };
      // 🥚 Before the first store: when the first page shows under three stores and the store matched more
      // than one page holds, the whole answer is read (up to AHEAD.pages pages), so "under three" is a count.
      it.a = { ...it.m, pages: 1 };
      if (Number.isFinite(it.m.similar) && Number.isFinite(it.m.stores) && it.m.stores < HUNTER.band.min && it.m.similar > AHEAD.pageSize && it.m.similar <= AHEAD.pages * AHEAD.pageSize && it.m.quiet === "QUIET" && whole < AHEAD.perRun) {
        whole++;
        const all = await measureName(name, { e, suggest: false, fetchImpl, pages: AHEAD.pages });
        if (all.rep && Number.isFinite(all.similar)) it.a = { ...it.m, similar: all.similar, ...all.rep, pages: all.pages };
      }
    }
    const a = it.a || (it.m ? { ...it.m, pages: 1 } : null);
    rows.push({ link, title: it.t, door: it.door, seen: it.seen, name, m: it.m || null, verdict: launchVerdict(it.m), a, ahead: aheadVerdict(a) });
  }
  const verdicts = {};
  const ahead = {};
  for (const r of rows) { verdicts[r.verdict] = (verdicts[r.verdict] || 0) + 1; ahead[r.ahead] = (ahead[r.ahead] || 0) + 1; }
  return { named: rows.length, measured: rows.filter((r) => r.m).length, asked, verdicts, ahead, rows };
}

// A title in another language, in English: the same open translation model the radar uses (NLLB-200
// distilled, on this runner; no key, nothing paid). A press title is cleaned first (its bracketed tags,
// its site's tail, its marks), and the model may not repeat itself (4.12's first reading gave "a new
// product, a new product, a new product" for a title that opened with 【新製品】).
let translatorOnce;
const getTranslator = () => (translatorOnce ??= (async () => {
  try {
    const { pipeline, env } = await import("@huggingface/transformers");
    env.allowLocalModels = false;
    const t = await pipeline("translation", ASIA.model, { dtype: "q8" });
    return async (text, src) => { const out = await t(String(text), { src_lang: src, tgt_lang: "eng_Latn", max_new_tokens: 48, no_repeat_ngram_size: 3 }); return String((Array.isArray(out) ? out[0] : out)?.translation_text || ""); };
  } catch { return null; }
})());
const langOf = (t) => (/[\u3040-\u30ff]/.test(t) ? "jpn_Jpan" : /[\uac00-\ud7af]/.test(t) ? "kor_Hang" : /[\u4e00-\u9fff]/.test(t) ? "zho_Hans" : null);
/** A press title before it is translated: no bracketed tags, no site tail, no marks. */
export const cleanForeign = (title = "") => String(title || "").replace(/&#0?124;|&#x7c;/gi, "|").replace(/&[a-z]{2,8};|&#\d{1,7};/gi, " ").replace(/【[^】]{0,20}】|\[[^\]]{0,20}\]|＜[^＞]{0,20}＞|（[^）]{0,20}）|\([^)]{0,20}\)/g, " ").replace(/\s*[|｜]\s*[^|｜]{0,30}$/u, "").replace(/[「」『』“”"]/g, " ").replace(/[！!？?☆★♪◎●■□▼▲※〜~]+/gu, " ").replace(/\p{Extended_Pictographic}/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120);
/**
 * The product's own name inside a press title, when the title carries one: the words a Japanese
 * headline puts in 【…】 or 「…」 (a short tag such as 【新製品】 "new product" is a tag, not a name).
 * A name is a noun phrase, and a model reads a noun phrase far more surely than a headline.
 */
const TAGS = /^(?:新製品|新商品|新発売|新作|新色|新登場|初登場|PR|動画|レビュー|速報|予約|限定|数量限定|再販|復刻|アンコール|先行|先着|日本初|世界初|送料無料|お知らせ|プレゼント|キャンペーン|特集|連載|コラム|ニュース)$/i;
export function productNameIn(title = "") {
  const t = String(title || "").replace(/&#0?124;|&#x7c;/gi, "|").replace(/&[a-z]{2,8};|&#\d{1,7};/gi, " ");
  const found = [...t.matchAll(/【([^】]{3,40})】|「([^」]{3,40})」|『([^』]{3,40})』/g)].map((m) => (m[1] || m[2] || m[3] || "").trim()).filter((x) => x && !TAGS.test(x));
  if (!found.length) return null;
  return found.sort((a, b) => b.length - a.length)[0].replace(/[！!？?☆★♪♡❤〜~]+/gu, " ").replace(/\p{Extended_Pictographic}/gu, " ").replace(/\s+/g, " ").trim() || null;
}
export async function toEnglish(title) {
  const lang = langOf(String(title || ""));
  if (!lang) return null;
  const t = await getTranslator();
  const text = cleanForeign(title);
  return t && text ? t(text, lang) : null;
}

let modelOnce;
const getEmbed = () => (modelOnce ??= (async () => { try { return await (await import("../catalog/radar-embed.mjs")).loadModel(KINDS.model); } catch { return null; } })());

/** The customs lines' own words as vectors (kept in the hunter's state; only new lines are embedded). */
async function customsVectors(state, mine, { net, log }) {
  const lines = customsLines(state);
  const cache = mine.customs?.model === KINDS.model && mine.customs.vecs ? { ...mine.customs.vecs } : {};
  const vecs = {};
  const todo = [];
  for (const l of lines) { if (cache[l.id]?.label === l.label) vecs[l.id] = unpackVector(cache[l.id].v); else todo.push(l); }
  if (todo.length && net) {
    const embed = await getEmbed();
    if (embed) {
      try {
        const out = await embed(todo.map((l) => l.label.toLowerCase()));
        todo.forEach((l, k) => { if (Array.isArray(out[k])) { vecs[l.id] = out[k]; cache[l.id] = { label: l.label, v: packVector(out[k]) }; } });
      } catch { /* the lines stay unread today */ }
    }
  }
  mine.customs = { model: KINDS.model, vecs: Object.fromEntries(lines.filter((l) => cache[l.id]).map((l) => [l.id, cache[l.id]])) };
  state.customs = { lines: lines.filter((l) => vecs[l.id]), vecs };
  const by = (m) => lines.filter((l) => l.market === m).length;
  log(`customs: lines that doubled — EU ${by("EU")} · UK ${by("UK")} · US ${by("US")} · read into vectors ${state.customs.lines.length}`);
}

async function ownVectors(state, mine, { net, log, budgetMs = 420_000 }) {
  const cache = mine.vecs?.model === KINDS.model && mine.vecs.vecs ? { ...mine.vecs.vecs } : {};
  const radars = Object.keys(state.vectors).length;
  const todo = [];
  for (const e of Object.values(state.pool)) {
    if (!e?.id || state.vectors[e.id]) continue;
    if (cache[e.id]) state.vectors[e.id] = unpackVector(cache[e.id]); else if (e.title) todo.push(e);
  }
  let made = 0;
  if (todo.length && net) {
    const embed = await getEmbed();
    if (embed) {
      const t0 = Date.now();
      for (let i = 0; i < todo.length && Date.now() - t0 < budgetMs; i += 64) {
        const batch = todo.slice(i, i + 64);
        let vecs = null;
        try { vecs = await embed(batch.map((e) => e.title)); } catch { vecs = null; }
        if (!vecs) break;
        batch.forEach((e, k) => { if (Array.isArray(vecs[k])) { state.vectors[e.id] = vecs[k]; cache[e.id] = packVector(vecs[k]); made++; } });
      }
    } else log("title vectors: the open model is not on this runner");
  }
  mine.vecs = { model: KINDS.model, vecs: Object.fromEntries(Object.entries(cache).filter(([id]) => state.pool[id])) };
  const all = Object.keys(state.vectors).length;
  log(`title vectors: the radar's ${radars} · the hunter's own ${all - radars} (made now ${made}) · still unseen ${Object.keys(state.pool).length - all}`);
}

/** The kind's year, from the readers of its own Wikipedia article by month (Wikimedia's open Pageviews API). */
async function seasonReads(names, today, { fetchImpl, log }) {
  const out = {};
  const stats = { asked: 0, seasonal: 0, steady: 0, unmeasured: 0 };
  let open = false;
  try {
    const r = await fetchImpl(`${WIKI.views.host}/robots.txt`, { headers: { "user-agent": WIKI.ua, accept: "*/*" }, signal: AbortSignal.timeout(12_000) });
    open = robotsAllows(r.status, r.status === 200 ? await r.text() : "", WIKI.views.path);
  } catch { open = false; }
  log(`year-ago reading: Wikimedia's door ${open ? "open" : "closed or unread"}`);
  if (!open) return { season: out, stats };
  const from = `${Number(today.slice(0, 4)) - 2}-01-01`;
  const byHead = new Map();
  const read = async (head) => {
    if (byHead.has(head)) return byHead.get(head);
    let res = { state: "UNMEASURED" };
    try {
      const r = await fetchImpl(viewsUrl("en.wikipedia", head[0].toUpperCase() + head.slice(1), { from, to: today, granularity: "monthly" }), { headers: { "user-agent": WIKI.ua, accept: "application/json" }, signal: AbortSignal.timeout(12_000) });
      if (r.status === 200) res = seasonOf(((await r.json())?.items || []).map((x) => [String(x.timestamp || "").slice(0, 6), Number(x.views)]), today);
    } catch { /* unmeasured */ }
    byHead.set(head, res);
    await pause(150);
    return res;
  };
  // Four kinds everyone knows, read first: the reading itself is checked against them every morning.
  const known = [];
  for (const k of ["scarf", "swimsuit", "humidifier", "wig"]) { const r = await read(k); known.push(`${k} ${r.state}${r.ratio ? ` x${r.ratio}` : ""}`); }
  log(`year-ago self-check (this month in earlier years against that year's median month): ${known.join(" · ")}`);
  // The reading is believed only when it sees what everyone knows: a scarf comes back every winter
  // (November–February), a swimsuit every summer (May–August). Otherwise it is not used today.
  const m = Number(today.slice(5, 7));
  const proof = [11, 12, 1, 2].includes(m) ? "scarf" : [5, 6, 7, 8].includes(m) ? "swimsuit" : null;
  stats.trusted = proof ? byHead.get(proof)?.state === "SEASONAL" : false;
  if (!stats.trusted) { log("year-ago reading: failed its own self-check, so nothing is refused or cleared by it today"); return { season: out, stats }; }
  for (const { key } of names) {
    const head = headOf(key);
    if (!head) continue;
    stats.asked++;
    const res = await read(head);
    out[key] = res;
    if (res.state === "SEASONAL") stats.seasonal++; else if (res.state === "STEADY") stats.steady++; else stats.unmeasured++;
  }
  return { season: out, stats };
}

async function marketReads(names, { env, fetchImpl, log, clock = null }) {
  const out = {};
  const age = {};
  const oldest = {};
  const stats = { asked: names.length, read: 0, quiet: 0, known: 0, unread: 0 };
  const e = aeEnv(env);
  const store = Boolean(e.ALIEXPRESS_APP_KEY && e.ALIEXPRESS_APP_SECRET);
  let suggest = false;
  try {
    const r = await fetchImpl(`${SUGGEST_HOST}/robots.txt`, { headers: { "user-agent": UA, accept: "*/*" }, signal: AbortSignal.timeout(12_000) });
    suggest = robotsAllows(r.status, r.status === 200 ? await r.text() : "", SUGGEST_PATH);
  } catch { suggest = false; }
  log(`market: store keys ${store ? "present" : "missing"} · suggestions door ${suggest ? "open" : "closed or unread"}`);
  for (const { key, name } of names) {
    let similar = null;
    let suggestions = null;
    if (store) {
      try {
        // One call, as before: the count of listings for the name, and with it the name's 50 best sellers.
        const res = await aeCall(SEARCH, { keywords: name, tracking_id: e.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: "EN", ship_to_country: "IL", page_size: "50", sort: "LAST_VOLUME_DESC" }, { env: e, fetchImpl, now: Date.now() });
        const rr = res?.aliexpress_affiliate_product_query_response?.resp_result;
        if (Number(rr?.resp_code) === 200) {
          similar = Number(rr.result?.total_record_count);
          const raw = rr.result?.products?.product;
          const o = oldestOf(Array.isArray(raw) ? raw : raw ? [raw] : [], name);
          oldest[key] = { matched: o.matched, orders: o.oldest?.orders ?? null };
          const a = o.oldest ? ageDaysOf(o.oldest.id, clock) : null;
          if (Number.isFinite(a)) age[key] = a;
        } else if (Number(rr?.resp_code) === 405) similar = 0;
      } catch { /* unread stays unread */ }
    }
    if (suggest) {
      try {
        const r = await fetchImpl(suggestUrl(name, { hl: "en", gl: "us" }), { headers: { "user-agent": UA, accept: "*/*" }, signal: AbortSignal.timeout(12_000) });
        suggestions = r.status === 200 ? parseSuggest(await r.text()) : null;
        noteBox({ status: r.status, usable: Array.isArray(suggestions), retryAfter: r.headers?.get?.("retry-after") });
      } catch (error) { noteBox({ error }); suggestions = null; }
      await pause(700);
    }
    const check = unknownCheck({ phrase: name, similar: Number.isFinite(similar) ? similar : null, suggestions });
    out[key] = check;
    const q = quietOf(check);
    if (q === "UNMEASURED") stats.unread++; else { stats.read++; if (q === "QUIET") stats.quiet++; else stats.known++; }
  }
  return { checks: out, stats, age, oldest };
}

async function stamp(sha, fetchImpl) {
  const proofs = [];
  for (const cal of OTS_CALENDARS) {
    try {
      const res = await fetchImpl(`${cal}/digest`, { method: "POST", headers: { Accept: "application/vnd.opentimestamps.v1", "Content-Type": "application/x-www-form-urlencoded" }, body: hexBytes(sha), signal: AbortSignal.timeout(20_000) });
      if (res.status === 200) proofs.push({ cal, b64: toBase64(otsProof(sha, new Uint8Array(await res.arrayBuffer()))) });
    } catch { /* the other calendar may answer */ }
  }
  return proofs;
}

/** The morning's business result from the hunter's own state: today's race sheet and what is still due (counts only). */
export function businessOf(mine = {}, today, { race = true, net = true } = {}) {
  const book = mine.race && Array.isArray(mine.race.sheets) ? mine.race : { sheets: [] };
  const sheet = !race || book.sheets.some((x) => x.d === today);
  const ordersDue = race ? dueIds(book, today).length : 0;
  const worldDueN = race ? worldDue(book, today).length : 0;
  const birthsDue = birthDue(mine.birth?.book || {}, today).length;
  // Spark seeds left unread today (the pass's question budget, or the host's refusal), said on the business line. Not
  // part of `complete`: the database's recovery start (supabase/ops/hunter_recover.sql) reads the same definition,
  // and changing it is a production change that waits for the owner; the seeds rotate daily instead (sparks.mjs).
  const sparksLeft = mine.sparks?.left?.d === today ? Number(mine.sparks.left.n) || 0 : 0;
  // One order reading missing is the store not returning a listing (it happens daily); the sheet and the
  // world's grades are what a quiet second pass can still complete.
  return { sheet, ordersDue, worldDue: worldDueN, birthsDue, sparksLeft, complete: !net || (sheet && worldDueN === 0 && birthsDue === 0) };
}

/** radar-v3/mode.json: whether a sheet is sealed at all, and the days whose sheets are trials. */
export const readMode = () => { const m = readJson(join(ROOT, "radar-v3", "mode.json"), {}); return { seal: m?.seal === true, trial: Array.isArray(m?.trial) ? m.trial.map(String) : [], dry: m?.dry === true }; };

export async function run({ dir, out, env = process.env, fetchImpl = globalThis.fetch, log = console.log, mode = readMode(), now = Date.now(), eye = undefined } = {}) {
  const state = loadState(dir);
  const today = env.HUNTER_TODAY || readingDay(state.pool);
  if (!today) { log("hunter: no reading in the state"); return { ok: false, reason: "no_reading" }; }
  // A run that must follow the morning's reading: the state's day is today's, by the UTC or the Israel calendar.
  const calendar = [new Date(now).toISOString().slice(0, 10), new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now))];
  if (env.HUNTER_REQUIRE_TODAY === "1" && !calendar.includes(today)) {
    log(`hunter: the radar's reading in the state is of ${today}, not of today: nothing is done until the morning's reading is there`);
    return { ok: true, skipped: true, today };
  }
  const watch = readJson(join(ROOT, "scripts", "catalog", "radar-concepts.json"), {});
  const concepts = [...(Array.isArray(watch?.concepts) ? watch.concepts : []), ...(Array.isArray(state.discovered) ? state.discovered : [])];
  const net = env.HUNTER_NET !== "0";
  const sealing = mode?.seal === true;
  log(`hunter v${HUNTER.v}: the reading of ${today} · network ${net ? "on" : "off"} · ${sealing ? "sealing" : "look only: nothing is sealed, nothing is stamped"}`);

  // Its own state, from the last morning (first morning: empty).
  let mine = { v: HUNTER.v, sheets: [], runs: [] };
  const prev = join(out, HUNTER_STATE);
  if (existsSync(prev)) {
    const { files } = openAny(readFileSync(prev), stateKeys(env));
    mine = JSON.parse(files["hunter.json"]);
    log(`hunter: own state opened · ${mine.sheets.length} sheets`);
  } else log("hunter: first morning, no state of its own yet");
  {
    const marked = markTrials(mine.sheets, mode?.trial || []);
    mine.sheets = marked.sheets;
    if (marked.repaired.unmarked || marked.repaired.dropped) {
      mine.repairs = [...(mine.repairs || []), { at: new Date().toISOString(), what: "practice sheets marked trial by the day alone (fault of 3.12)", ...marked.repaired }];
      log(`hunter: repair: ${marked.repaired.unmarked} practice sheet(s) had a trial mark taken off · ${marked.repaired.dropped} copy/copies the fault wrote were dropped (none graded)`);
    }
  }
  if (mine.sheets.some((s) => s.trial)) log(`hunter: ${mine.sheets.filter((s) => s.trial).length} trial sheet(s) kept, outside the record`);

  await ownVectors(state, mine, { net, log });
  await customsVectors(state, mine, { net, log });
  const launches = await launchReads(mine, today, { net, fetchImpl, log });
  // 👁️ The eye (the open picture model on this runner; HUNTER_EYE=1 asks for it, a test hands its own).
  const theEye = eye !== undefined ? eye : net && env.HUNTER_EYE === "1" ? await loadEye({ fetchImpl, log }) : null;
  const lc = await launchChecks(mine, today, { net, env, fetchImpl, log });
  // One way to ask the store, for the eye's passes: the name's best sellers (their photos with them),
  // and the radar's own quiet check when asked for.
  const e0 = aeEnv(env);
  let door0 = null;
  const measure = net && e0.ALIEXPRESS_APP_KEY && e0.ALIEXPRESS_APP_SECRET ? async (name, { suggest = false, pages = 1 } = {}) => {
    if (suggest && door0 === null) door0 = await suggestDoor(fetchImpl);
    return measureName(name, { e: e0, suggest: Boolean(suggest && door0), fetchImpl, pages });
  } : null;
  const look = await lookPass({ mine, today, eye: theEye, log, measure });
  const handNames = readJson(join(ROOT, "radar-v3", "launch-names.json"), {})?.names || {};
  // ✨ Sparks at the first makers and unboxers, read from the search box (radar-v3/lib/sparks.js): what
  // the box completes after their opening words in the US, Korea and Japan, remembered every morning. A
  // thing the box did not offer on any earlier morning is a spark, and is asked about on the marketplace
  // by its name and by the stores' own pictures.
  // ⏰ What is due today is read first (13.12): on 10–13.12 the morning's 3,884 spark questions came before the
  // grades' readings, and after them the suggestion host answered nothing for the rest of the run (0 of 8 world
  // grades on 13.12). The race's due orders and world grades, and the births already in the book, ask before the
  // discovery passes. A reading made here is kept and not asked again below; no rule, day or line changes.
  if (env.HUNTER_RACE !== "0") await raceDuePass({ mine, today, net, env, fetchImpl, log });
  if (net && env.HUNTER_BIRTH_GRADE !== "0" && mine.birth?.book) {
    const due = birthDue(mine.birth.book, today).slice(0, 40);
    if (due.length && (await boxDoor(fetchImpl))) {
      const readings = {};
      for (const x of due) {
        if (boxDown() && !(await boxRecover(fetchImpl, { log })).ok) break;
        const w = await readCore(fetchImpl, x.key, today, { polite: fetchImpl === globalThis.fetch ? 300 : 0, shop: false });
        if (w && Number.isFinite(w.searched)) readings[x.key] = { searched: w.searched };
      }
      mine.birth.book = recordBirthWorld(mine.birth.book, readings, today);
      log(`births' world readings due from earlier mornings: due ${due.length}, read from the 13 countries ${Object.keys(readings).length}`);
    }
  }
  const sk = net ? await sparkPass({ mine, today, fetchImpl, log }) : { sparks: [], tally: null };
  // 🔤 The open naming model (radar-v3/lib/naming.js NAMER; until 5.12 a translation model that could not
  // name a product). Loaded before the stories are asked about (outside their time budget), and only on
  // a morning a story or a spark in another language may be asked about at all.
  const foreignStory = Object.values(mine.launches?.items || {}).some((it) => it?.seen && langOf(String(it.t || "")) && Date.parse(`${today}T00:00:00Z`) - Date.parse(`${it.seen}T00:00:00Z`) <= 3 * 86_400_000);
  const naming = Boolean(theEye && look.trusted && net && env.HUNTER_TRANSLATE !== "0" && (foreignStory || sk.sparks.some((x) => x.hl !== "en")));
  const namer = naming ? await loadNamer({ log }) : null;
  if (naming) log(`names for stories written in Japanese (an open translation model on this runner, no key): ${namer ? "on this runner" : "not on this runner: such a story is asked about by its picture's kinds only"}`);
  const sp = await storyPass({ mine, state, names: handNames, today, eye: theEye, look, measure, translate: namer ? (title) => namer({ own: productNameIn(title), title }) : null, log });
  Object.assign(launches, { named: lc.named, measured: lc.measured, verdicts: lc.verdicts, ahead: lc.ahead });
  // A spark in another language needs its English name from the open naming model; without one it is counted and waits.
  const sparkRows = [];
  const nameSpark = namer ? (term) => namer({ own: term, title: term }) : null;
  if (sk.sparks.length) {
    const asked = (mine.sparks.asked ||= {});
    for (const [k, v] of Object.entries(asked)) if (!v?.d || Date.parse(`${today}T00:00:00Z`) - Date.parse(`${v.d}T00:00:00Z`) > 60 * 86_400_000) delete asked[k];
    const things = [];
    const tally = { sparks: sk.sparks.length, refused: 0, unnamed: 0, already: 0, asked: 0, translated: 0, named: 0, verdicts: {} };
    for (const sp of sk.sparks) {
      const key = `box:${sp.seed}:${sp.term}`;
      if (asked[key]) { tally.already++; continue; }
      let english = sp.hl === "en" ? sp.term : (nameSpark ? await nameSpark(sp.term).catch(() => null) : null);
      // 🔤 Every other language (23.12): the open translation model on this runner, its answer kept only as a
      // clean 2–6 word name. Not asked once the run already has its sparks to ask about.
      if (!english && sp.hl !== "en" && net && env.HUNTER_TRANSLATE !== "0" && things.length < SPARKS.perRun && tally.translated < SPARKS.translatePerRun && sparkLang(sp.hl)) {
        const tr = await getTranslator();
        tally.translated++;
        english = tr ? tidyEnglish(await tr(sp.term, sparkLang(sp.hl)).catch(() => "")) : null;
        if (english) tally.named++;
      }
      if (!english) { tally.unnamed++; continue; }
      if (storyRefusal(english) || english.split(" ").length < 2) { tally.refused++; asked[key] = { d: today, english, verdict: "REFUSED" }; continue; }
      if (things.length < SPARKS.perRun) things.push({ key, name: english, seed: sp.seed, term: sp.term, first: sp.first, ...(sp.hl !== "en" ? { translated: true } : {}) });
    }
    for (const r of await namePass({ mine, state, things, today, eye: theEye, measure, budgetMs: SPARKS.askBudgetMs })) {
      if (r.verdict !== "UNREAD") asked[r.key] = { d: today, english: r.name, verdict: r.verdict };
      tally.asked++;
      tally.verdicts[r.verdict] = (tally.verdicts[r.verdict] || 0) + 1;
      // Why a name found nothing (counts only): the store listed nothing for it at all, or listed things whose titles do
      // not hold the name; and whether the name was the box's own English or a translation.
      if (r.verdict === "NO_LISTING_HOLDS_THE_NAME") {
        const k = `${r.translated ? "translated" : "english"}:${r.similar === 0 ? "store_lists_nothing" : Number.isFinite(r.similar) ? "listed_but_no_title_holds_it" : "count_unread"}`;
        (tally.why ||= {})[k] = (tally.why[k] || 0) + 1;
      } else if (r.verdict !== "UNREAD") { const k = r.translated ? "translated" : "english"; (tally.found ||= {})[k] = (tally.found[k] || 0) + 1; }
      sparkRows.push(r);
    }
    log(`sparks asked about on the marketplace (by name, and by the stores' own pictures): new today ${tally.sparks} · asked earlier ${tally.already} · read in English by the open translation model ${tally.named} of ${tally.translated} asked · waiting for an English name ${tally.unnamed} · refused by their words ${tally.refused} · asked now ${tally.asked}: ${Object.entries(tally.verdicts).map(([k, n]) => `${k} ${n}`).join(" · ") || "-"} · a listing held the name: ${Object.entries(tally.found || {}).map(([k, n]) => `${k} ${n}`).join(", ") || "-"} · none held it: ${Object.entries(tally.why || {}).map(([k, n]) => `${k} ${n}`).join(", ") || "-"}`);
  }
  const box = boxReport(state, today);
  const clock = idClock(state.pool);
  const h = hunt(state, today, { concepts });
  // 📒 The cohort book: every unsold name inside the band, written forward each morning with the doors
  // outside the marketplace that named it, graded later by the stores that came (radar-v3/lib/cohort.js).
  const co = cohortStep(mine.cohort, state, today);
  mine.cohort = co.book;
  const coTables = cohortTables(co.book.sheets);
  for (const line of cohortLines(co, coTables)) log(line);
  // 🗄️ YouTube's Developer Policies (III.E.4: Non-Authorized Data at most 30 days; III.E.6: no aggregated,
  // new or derived data): the hunter keeps no memory of YouTube-derived data and drops any older copy.
  delete mine.creators;
  // 🏁 The early race (radar-v3/lib/race.js): the radar's way, the simple ranking and chance write five each
  // from the radar's pool, each pick read in the market and the world that day, graded by the store later.
  // 🌍 The doors outside the marketplace race too: the makers' new products, the press's stories and YouTube's sparks.
  const doorNames = [
    ...lc.rows.map((r) => ({ name: r.name, door: "maker", seen: r.seen })),
    ...(sp.rows || []).map((r) => ({ name: r.name, door: "story", seen: r.d })),
    ...sparkRows.map((r) => ({ name: r.name, door: "spark", seen: r.first || today })),
  ];
  // 👶 The birth certificate (radar-v3/lib/birth.js): a thing named by doors that know nothing of each other within the
  // same week — the search boxes per country, the makers, the press — is born, at a computed rarity. Look only: the
  // encrypted state keeps the book, the log prints counts and the day's SHA-256.
  const countryOfDoor = (id) => LAUNCHES.doors.find((d) => d.id === id)?.country || null;
  const birthSignals = [
    // A door is its box and its country: Google's web box and YouTube's box are two doors (birth.js).
    ...(sk.sparks || []).map((x) => ({ name: birthName(x), door: `spark-${x.box === "web" || x.box === "shop" ? x.box : "yt"}`, country: x.gl || null, first: x.first })),
    ...lc.rows.map((r) => ({ name: r.name, door: "maker", country: countryOfDoor(r.door), first: r.seen })),
    ...(sp.rows || []).map((r) => ({ name: r.name, door: "story", country: countryOfDoor(r.door), first: r.d })),
  ].filter((x) => x.name);
  // 📒 The cohort book's wider doors (24.12): today's sheet also marks every unsold name the hunter's own doors named
  // (the world's search boxes, the makers, the press), kept apart from the earlier record. Counts only.
  // Today's sheet, written now or by an earlier run of the day, is marked once while it has no grade.
  const coToday = co.wrote || co.book.sheets.find((x) => x.d === today && !x.h2);
  if (coToday) {
    const marked = markHunterDoors(coToday, birthSignals, today);
    const any = coToday.rows.filter((r) => r[6] > 0 || r[7] > 0).length;
    log(`cohort book, wider doors: signals ${birthSignals.length} · unsold names in the band the hunter's own doors named ${marked} (boxes ${coToday.rows.filter((r) => r[7] & 1).length}, makers ${coToday.rows.filter((r) => r[7] & 2).length}, press ${coToday.rows.filter((r) => r[7] & 4).length}) · named by any door outside ${any} of ${coToday.rows.length}`);
  }
  const bornToday = birthsOf(birthSignals, today, { weights: doorWeights(mine.birth?.book || {}) });
  mine.birth = { book: recordBirths(mine.birth?.book || {}, bornToday.births, today), v: 1 };
  log(`births (the birth certificate: one thing named by unrelated doors in the same week, rarity computed): signals ${bornToday.tally.signals}, new this week ${bornToday.tally.fresh}, doors ${bornToday.tally.doors}, things ${bornToday.tally.things}, born today ${bornToday.tally.births}, in the book ${Object.keys(mine.birth.book).length}${bornToday.births.length ? ` · sha256 ${sha256(birthText(bornToday.births, today))}` : ""}`);
  // 🎓 The grade (birth.js): today's control (things only one door named), then every birth and control due for a
  // world reading (its birth day, 7, 14, 28 days) read from the 13 core countries' search box. Counts only in the log.
  const birthControls = controlsOf(bornToday.singles, bornToday.births, today);
  mine.birth.book = recordControls(mine.birth.book, birthControls, today);
  if (net && env.HUNTER_BIRTH_GRADE !== "0") {
    const due = birthDue(mine.birth.book, today).slice(0, 40);
    if (due.length && (await boxDoor(fetchImpl))) {
      const readings = {};
      const polite = fetchImpl === globalThis.fetch ? 300 : 0;
      let stopped = false;
      for (const x of due) {
        if (boxDown() && !(await boxRecover(fetchImpl, { log })).ok) { stopped = true; break; }
        const w = await readCore(fetchImpl, x.key, today, { polite, shop: false });
        if (w && Number.isFinite(w.searched)) readings[x.key] = { searched: w.searched };
      }
      mine.birth.book = recordBirthWorld(mine.birth.book, readings, today);
      log(`births' world readings today: due ${due.length}, read from the 13 countries ${Object.keys(readings).length} · controls added today ${birthControls.length}${stopped ? " · WORLD_UNMEASURED for the rest: SUGGESTIONS_UNAVAILABLE" : ""}`);
    } else if (due.length) log(`births' world readings today: due ${due.length}: the suggestion host's own rules are closed or unread, read again tomorrow within their slack`);
  }
  for (const line of birthLines(birthTables(mine.birth.book, today))) log(line);
  const bd = net && env.HUNTER_BIRTH_DUPES !== "0" ? await birthDupePass({ mine, today, env, fetchImpl, log }) : { tally: null, ready: [] };
  // HUNTER_RACE=0 turns the race off (its reads are its own: the hunter's other passes are unchanged by it).
  const raceT = env.HUNTER_RACE === "0" ? null : await racePass({ mine, state, today, net, env, fetchImpl, log, measure, doorNames, practice: env.HUNTER_RACE_PRACTICE === "1", seal: sealing, stamp: net ? (sha) => stamp(sha, fetchImpl) : null });
  if (net) log(`store asks so far: answered ${STORE_ASKS.answered} · empty ${STORE_ASKS.empty} · refused ${Object.entries(STORE_ASKS.refused).map(([k, v]) => `${k} ${v}`).join(", ") || "0"}`);
  if (net) log(boxLine());
  // 🧾 The morning's business result, apart from the run's technical one (13.12): a run can end green with no
  // sheet and with grades unread. Counts only. The workflow reads this file for one later, quieter pass.
  const business = businessOf(mine, today, { race: env.HUNTER_RACE !== "0", net });
  // One source for the business result's word (state-guard.mjs businessText → statusOf): the log line here, the
  // run's report, the annotation and the owner's control view all say the same BUSINESS_STATUS.
  const businessRecord = { day: today, ...business, box: { asked: BOX_ASKS.asked, answered: BOX_ASKS.answered, codes: BOX_ASKS.codes }, store: STORE_ASKS };
  log(businessText(businessRecord).line);
  if (net) try { writeFileSync(join(out, "business.json"), JSON.stringify(businessRecord)); } catch { /* the log line stands */ }

  // The market's own answer, for the candidates and as many of the control pool as the sheet may need.
  let checks = {};
  let reads = { asked: 0, read: 0, quiet: 0, known: 0, unread: 0 };
  const extra = { season: {}, age: {}, oldest: {} };
  let seasonStats = null;
  const due = mine.sheets.flatMap((s) => s.picks.filter((p) => !p.grade && today >= p.due).map((p) => ({ key: p.key, name: p.name })));
  if (net) {
    const want = [...h.candidates, ...h.near, ...h.controlPool.slice(0, HUNTER.maxControls * 2)].map((o) => ({ key: o.key, name: o.name })).slice(0, HUNTER.quietReads);
    const seen = new Set();
    const names = [...due, ...want].filter((x) => x.key && !seen.has(x.key) && seen.add(x.key));
    const got = await marketReads(names, { env, fetchImpl, log, clock });
    checks = got.checks;
    reads = got.stats;
    extra.age = got.age;
    extra.oldest = got.oldest;
    const quiet = names.filter((x) => quietOf(checks[x.key]) === "QUIET");
    const yr = await seasonReads(quiet, today, { fetchImpl, log });
    extra.season = yr.season;
    seasonStats = yr.stats;
  }

  // 🌍 Gate 5 (the owner, 5.12: "worldwide, not only AliExpress"): the world's reader. Nothing is written
  // down today before the world was read for its name (radar-v3/lib/world.js).
  const worldDoor = net ? worldReader({ mine, today, fetchImpl, log }) : null;

  // Yesterday's sheets: grade what is due, by the rule sealed with each sheet. Never edited after.
  {
    const e = aeEnv(env);
    const canAsk = net && Boolean(e.ALIEXPRESS_APP_KEY && e.ALIEXPRESS_APP_SECRET);
    let door = null;
    let aheadAsked = 0;
    for (const s of mine.sheets) {
      const next = [];
      for (const p of s.picks) {
        if (p.role === "ahead") {
          // Before the first store: read again every few days, so the day the stores arrive is seen (the lead).
          const last = mine.aheadReads?.[p.key]?.d || p.at;
          const dueNow = today >= p.due;
          const since = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000);
          if (p.grade || today <= p.at || !(dueNow || since >= AHEAD.recheckDays) || !canAsk || aheadAsked >= AHEAD.perRun) { next.push(p.grade || today <= p.at ? p : gradeAhead(p, null, today)); continue; }
          aheadAsked++;
          let m = null;
          if (p.via === "picture") {
            // Written by the picture's word: read again the same way (its questions, the photos beside its picture).
            const again = await readAgain({ pick: p, mine, eye: theEye, measure, today });
            m = again ? { stores: again.stores, listings: again.listings, orders: again.orders, price: again.price, similar: again.similar } : null;
          } else {
            const got = await measureName(p.name, { e, suggest: false, fetchImpl, pages: AHEAD.pages });
            m = got.rep && Number.isFinite(got.similar) ? { ...got.rep, similar: got.similar, pages: got.pages } : null;
          }
          if (m) (mine.aheadReads ||= {})[p.key] = { d: today, stores: m.stores, listings: m.listings, orders: m.orders, price: m.price ?? null, similar: m.similar };
          next.push(gradeAhead(p, m, today));
          continue;
        }
        if (p.grade || today < p.due) { next.push(p); continue; }
        if ((p.role === "launch" || p.role === "launch-control") && p.via === "picture") {
          const again = await readAgain({ pick: p, mine, eye: theEye, measure, today });
          next.push(gradePick(p, again ? { stores: again.stores, listings: again.listings, orders: again.orders, check: again.check } : {}, today));
        } else if (p.role === "launch" || p.role === "launch-control") {
          let got = null;
          if (canAsk) { if (door === null) door = await suggestDoor(fetchImpl); got = await measureName(p.name, { e, suggest: door, fetchImpl }); }
          next.push(gradePick(p, got?.rep ? { stores: got.rep.stores, listings: got.rep.listings, orders: got.rep.orders, check: got.check } : {}, today));
        } else {
          const near = storesNear(unpackVector(p.centre), state.pool, state.vectors);
          next.push(gradePick(p, { ...near, check: checks[p.key] || null }, today));
        }
      }
      s.picks = next;
    }
  }

  // The world on the day of a grade, beside the pick's own grade (shown, never counted): did the world come after it?
  if (worldDoor) for (const s of mine.sheets) for (const p of s.picks) if (p.gradedOn === today && p.world && !p.worldAt) { const w = await worldDoor.read(p.name); if (w) p.worldAt = worldMark(w); }

  // Today's sheet (one a day: a second run the same day keeps the first).
  const already = mine.sheets.find((s) => s.d === today && !s.trial && !s.practice);
  // 🌍 The world, read for every name the market's own answer would let through: the calls first, then
  // as many of the control pool as the sheet may need. A name without a reading waits for tomorrow.
  if (worldDoor) {
    extra.world = {};
    extra.worldRead = {};
    const readFor = async (o) => { const got = await worldDoor.why(o.name); extra.world[o.key] = got.why; if (got.world) extra.worldRead[o.key] = got.world; return !got.why; };
    let calls = 0;
    for (const o of h.candidates) if (marketPasses(o, checks, extra) && (await readFor(o))) calls++;
    const want = Math.min(HUNTER.maxControls, Math.max(HUNTER.minControls, calls));
    let ok = 0;
    for (const o of h.controlPool) { if (ok >= want) break; if (marketPasses(o, checks, extra) && (await readFor(o))) ok++; }
  }
  const picks = picksOf(h, checks, today, { extra });
  let sha = already?.sha || null;
  let ots = already ? already.ots.length : null;
  // 👁️ From gate 4 a story's pick needs two keys, its name and its picture (the owner, 4.12: "the match
  // was made by the name alone, never by the picture"). A story measured by its name alone is shown in
  // the view and is never a pick; without the eye on the runner there are no story picks that day.
  const hadStory = new Set(mine.sheets.flatMap((s) => s.picks || []).filter((p) => p.role === "launch" || p.role === "ahead").map((p) => p.link));
  const storyRows = (sp.rows || []).filter((r) => r.d === today && r.p && !hadStory.has(r.link));
  const storyPick = (r, role, world) => ({ ...pictureRow(r.name, role === "ahead" ? r.a : r.m, r.p, role, today, { link: r.link, door: r.door, v: r.s, queries: r.queries, world }), named: r.named });
  const byKey = (a, b) => (a.key < b.key ? -1 : 1);
  // 🌍 Each story the two keys would write is read in the world first: by its name from every country,
  // and by its own name in its own language from the country of its door (the place it was born).
  const countryOf = (id) => LAUNCHES.doors.find((d) => d.id === id)?.country || null;
  const storyWorld = [];
  for (const r of storyRows.filter((x) => x.verdict === "EARLY" || x.verdict === "AHEAD")) {
    const got = worldDoor ? await worldDoor.why(r.name, { country: countryOf(r.door), own: productNameIn(r.title) }) : { why: "WORLD_UNREAD", world: null };
    storyWorld.push({ r, why: got.why, world: got.world });
  }
  // ✨ A spark the two keys find inside the band joins the same way, under the same world reading.
  // A spark named in another language has no picture of its own to hold a translation against (a wrong
  // translation would ask about another, real product): it is shown, and never written as a pick.
  for (const r of sparkRows.filter((x) => x.verdict === "EARLY" && x.p && !x.translated && !hadStory.has(x.key))) {
    const got = worldDoor ? await worldDoor.why(r.name) : { why: "WORLD_UNREAD", world: null };
    storyWorld.push({ r: { ...r, link: r.key, door: `box-${r.seed}`, title: r.name }, why: got.why, world: got.world });
  }
  const fromLaunches = storyWorld.filter((g) => !g.why && g.r.verdict === "EARLY").map((g) => storyPick(g.r, "launch", g.world)).sort(byKey);
  // 🥚 Before the first store: nothing the store answered, by its name or by its look, is sold by three stores.
  const fromAhead = storyWorld.filter((g) => !g.why && g.r.verdict === "AHEAD").map((g) => storyPick(g.r, "ahead", g.world)).sort(byKey);
  const mineToday = mine.sheets.find((s) => s.d === today && !s.trial);
  // Beside the launch picks, controls measured the same way (by name and picture, on the marketplace):
  // objects of the day's control pool, each one's own best seller's photo standing where a story's picture stands.
  const launchControls = [];
  {
    const have = (mineToday?.picks || []).filter((p) => p.role === "launch-control" && (p.gate || 1) === GATE).length;
    const lp = fromLaunches.length + (mineToday?.picks || []).filter((p) => p.role === "launch" && (p.gate || 1) === GATE).length;
    const want = launchControlsWanted(lp) - have;
    if (want > 0 && fromLaunches.length && measure && theEye) {
      const taken = new Set((mineToday?.picks || []).filter((p) => p.role === "launch-control").map((p) => p.key));
      const objects = h.controlPool.filter((o) => !taken.has(o.name)).map((o) => ({ name: o.name, image: o.samples?.[0]?.image || "" })).filter((o) => o.image);
      for (const c of await controlPass({ mine, state, objects, want, today, eye: theEye, measure, log })) {
        // A control stands beside a pick only when it passed the same world reading.
        const got = worldDoor ? await worldDoor.why(c.name) : { why: "WORLD_UNREAD", world: null };
        if (!got.why) launchControls.push({ ...pictureRow(c.name, c.m, c.p, "launch-control", today, { v: c.s, queries: c.queries, world: got.world }), named: "pool" });
      }
    }
  }
  // The base every pool pick is graded against: the same measurement the grade will use.
  const based = (p) => (p.centre && !p.base ? { ...p, base: (({ stores, orders }) => ({ stores, orders }))(storesNear(p.centre, state.pool, state.vectors)) } : p);
  const pack = (p) => (p.centre ? { ...p, centre: packVector(p.centre) } : p);
  if (mineToday?.practice) {
    const ofGate = (p) => (p.gate || 1) === GATE;
    const want = Math.min(HUNTER.maxControls, Math.max(HUNTER.minControls, mineToday.picks.filter((p) => p.role === "call" && ofGate(p)).length + picks.calls.length));
    const room = Math.max(0, want - mineToday.picks.filter((p) => p.role === "control" && ofGate(p)).length);
    const onSheet = new Set(mineToday.picks.map((p) => `${p.role}|${p.key}`));
    const more = [...picks.calls, ...fromLaunches, ...fromAhead, ...launchControls, ...picks.controls.filter((p) => !onSheet.has(`control|${p.key}`)).slice(0, room)].map(based).map(pack);
    const next = addToSheet(mineToday, more);
    if (next !== mineToday) {
      next.sha = sha256(next.text);
      mine.sheets[mine.sheets.indexOf(mineToday)] = next;
      log(`hunter: today's practice sheet gained ${next.picks.length - mineToday.picks.length} pick(s); the earlier ones stay as written`);
    } else log("hunter: today's practice sheet was written by an earlier run and stays as it is");
    sha = null;
    ots = null;
  } else if (mineToday) {
    log("hunter: today's sheet was sealed by an earlier run and stays as it is");
  } else {
    const all = [...picks.calls, ...fromLaunches, ...fromAhead, ...launchControls, ...picks.controls].map(based);
    const text = sheetText(today, all);
    if (sealing) {
      sha = sha256(text);
      const proofs = net ? await stamp(sha, fetchImpl) : [];
      ots = proofs.length;
      mine.sheets.push({ d: today, rule: RULE, text, sha, ots: proofs, picks: all.map(pack) });
    } else {
      // Look only: the day's picks are written down and graded on their day like any others, and
      // nothing goes to the calendars. A practice record, kept apart from a sealed one.
      sha = null;
      ots = null;
      mine.sheets.push({ d: today, rule: RULE, practice: true, text, sha: sha256(text), ots: [], picks: all.map(pack) });
    }
  }
  mine.runs = [...(mine.runs || []), { d: today, at: new Date().toISOString(), tally: h.tally, reads, sealed: sealing }].slice(-60);
  if (worldDoor) {
    worldDoor.report();
    const held = Object.values(picks.world || {});
    const tallyOf = (list) => Object.entries(list.reduce((t, w) => ({ ...t, [w]: (t[w] || 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join(" · ") || "-";
    log(`gate 5, the world: objects of the pool the market read quiet and the world held back: ${tallyOf(held)} · stories the two keys would write and the world held back: ${tallyOf(storyWorld.filter((g) => g.why).map((g) => g.why))} · written before the world: ${picks.calls.length} call(s), ${picks.controls.length} control(s), ${fromLaunches.length + fromAhead.length} story pick(s)`);
  }

  const record = recordOf(mine.sheets);
  // The owner's marks (radar-v3/eyes.json), each under the SHA-256 of a candidate's key or a launch's link.
  const marks = readJson(join(ROOT, "radar-v3", "eyes.json"), {})?.marks || [];
  const eyeOf = (id) => marks.find((m) => m?.k === sha256(String(id)))?.mark || null;
  const eyes = eyesTally(marks);
  const practiceRecord = recordOf(mine.sheets, { practice: true });
  // Picks written under an earlier gate stay in the book and are graded on their day, counted apart.
  const earlierRecord = GATE > 1 ? recordOf(mine.sheets, { practice: true, before: GATE }) : null;
  const earlier = earlierRecord && ["call", "launch", "control", "launchControl", "ahead"].some((k) => earlierRecord[k].picks > 0) ? earlierRecord : null;
  for (const line of publicLines({ box, tally: h.tally, picks, record, sha, ots, reads, sealing, clock, season: seasonStats, launches, eyes, practiceRecord, earlier })) log(line);

  mkdirSync(out, { recursive: true });
  const key = stateKeys(env)[0].key;
  const sealed = sealStrong({ "hunter.json": JSON.stringify(mine) }, key);
  // Round trip before anything is kept: what was sealed opens to the same text.
  if (openAny(sealed, stateKeys(env)).files["hunter.json"] !== JSON.stringify(mine)) throw new Error("hunter state did not survive its own seal");
  // A dry run (radar-v3/mode.json `dry`, a working branch while something new is being read by eye)
  // shows its view and keeps nothing: the hunter's state stays as the last real run left it.
  if (mode?.dry) log("hunter: dry run: the view is written, the hunter's own state is left as it was");
  else writeFileSync(join(out, HUNTER_STATE), sealed);

  const pem = readFileSync(join(ROOT, "radar-v3", "view-key.pem"), "utf8");
  const show = (o) => ({ key: o.key, price: o.price ?? null, categoryNames: o.categoryNames || [], eye: eyeOf(o.key), customs: o.customs || null, keys: o.keys, season: extra.season[o.key] || null, ageDays: extra.age[o.key] ?? null, oldest: extra.oldest[o.key] || null, name: o.name, stores: o.stores, before: o.before, fresh: o.fresh, orders: o.orders, grew: o.grew, category: o.category, first: o.first, listings: o.n, families: o.families, market: checks[o.key] || null, quiet: quietOf(checks[o.key]), samples: o.samples });
  const view = { v: 1, day: today, sealing, births: { today: bornToday.births, tally: bornToday.tally, book: mine.birth.book, dupes: { tally: bd.tally, ready: bd.ready } }, cohort: coTables, race: raceT, trial: mine.sheets.filter((s) => s.trial).map((s) => ({ d: s.d, sha: s.sha, picks: s.picks.map((p) => ({ key: p.key, role: p.role, due: p.due, grade: p.grade || null })) })), box, launches: { doors: launches.doors, kept: launches.kept, days: launches.days, fresh: launches.fresh.slice(0, 40), unnamed: launches.unnamed, checked: lc.rows.map((r) => ({ ...r, auto: mine.launches?.items?.[r.link]?.auto || null, eye: eyeOf(r.link) })) }, look: { ...look, labels: undefined, thumbs: undefined }, stories: { tally: sp.tally || null, asked: (sp.view || []).map((r) => ({ ...r, eye: eyeOf(r.link) })), kept: (sp.rows || []).map((r) => ({ link: r.link, door: r.door, title: r.title, d: r.d, name: r.name, named: r.named, queries: r.queries, verdict: r.verdict, m: r.m, a: r.a, p: r.p })) }, eyes, practiceRecord, earlierRecord: earlier, gate: GATE, sparks: { tally: sk.tally, today: sk.sparks, asked: sparkRows.map((r) => ({ key: r.key, name: r.name, term: r.term, seed: r.seed, first: r.first, verdict: r.verdict, m: r.m || null, a: r.a || null, p: r.p || null, similar: r.similar ?? null })) }, world: { held: picks.world || {}, readings: extra.worldRead || {}, stories: storyWorld.map((g) => ({ link: g.r.link, name: g.r.name, verdict: g.r.verdict, why: g.why, world: g.world })), run: worldDoor?.run || null }, sheetToday: (mine.sheets.find((s) => s.d === today && !s.trial)?.picks || []).map((p) => ({ key: p.key, role: p.role, gate: p.gate || 1, stores: p.stores, orders: p.orders, due: p.due })), ahead: mine.sheets.filter((s) => !s.trial).flatMap((s) => s.picks.filter((p) => p.role === "ahead").map((p) => ({ key: p.key, door: p.door || null, link: p.link || null, at: p.at, due: p.due, base: p.base, grade: p.grade || null, by: p.by || null, lead: p.lead ?? null, storesAt: p.storesAt ?? null, priceAt: p.priceAt ?? null, last: mine.aheadReads?.[p.key] || null }))), clock, seasonStats, refusedLate: { seasonal: picks.seasonal, old: picks.old }, tally: h.tally, reads, sha, record, waiting: h.waiting, calls: picks.calls.map((p) => p.key), controls: picks.controls.map((p) => p.key), candidates: h.candidates.map(show), near: h.near.map(show), controlPool: h.controlPool.slice(0, HUNTER.maxControls * 2).map(show), graded: mine.sheets.flatMap((s) => s.picks.filter((p) => p.gradedOn === today).map((p) => ({ key: p.key, role: p.role, at: p.at, grade: p.grade, by: p.by || null, stores: p.stores, storesAt: p.storesAt ?? null }))) };
  writeFileSync(join(out, VIEW_FILE), sealView(view, pem));
  log(`hunter: kept ${HUNTER_STATE} and ${VIEW_FILE} (both encrypted)`);
  // 🧾 The early receipts (radar-v3/lib/receipts.js; the owner, 12.12): the one file of the hunter kept in the clear.
  // A race sheet's picks enter it only from the sheet's opening day (7 days after its sealed morning); a younger
  // sheet is its fingerprint and counts. The workflow uploads it from main only.
  if (!mode?.dry && mine.race) {
    const rc = writeReceipts(mine.race, today, out);
    log(`receipts: ${RECEIPTS_FILE} written · sealed sheets ${rc.sheets.length}, opened ${rc.sheets.filter((x) => x.opened).length}, still closed ${rc.sheets.filter((x) => !x.opened).length}`);
  }
  return { ok: true, today, calls: picks.calls.length, controls: picks.controls.length, sha };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir = "hunter-in", out = "hunter-out"] = process.argv.slice(2);
  // The request meter (lib/meter.js): it watches the run's own fetch and hands every call on unchanged. The run
  // still sees `globalThis.fetch` itself (its polite pauses depend on that), now the watched one.
  const { createMeter, meterLines } = await import("../../radar-v3/lib/meter.js");
  const meter = createMeter();
  globalThis.fetch = meter.wrap(globalThis.fetch);
  let res;
  try { res = await run({ dir, out }); } finally { try { for (const line of meterLines(meter.summary())) console.log(line); } catch { /* a meter's line never fails a run */ } }
  if (!res.ok) process.exit(1);
}
