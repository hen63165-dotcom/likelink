#!/usr/bin/env node
// The trend shelf's daily choice (the owner, 30.11: "only the hottest dupes of every category, always upgrading
// itself"; 1.12: "check again and again, 100% — only hot trends, never a product the market is saturated with, in any
// form, renewed every time so it is never boring").
//
// Until 1.12 this took the best seller of each look, with no market check: the best seller of a look is exactly the
// saturated one. Now every candidate goes through the store's gate (src/lib/growth/storeGate.js), the radar's own
// rules and nothing looser:
//   1. never a brand, a maker's brand or model code, an unlisted kind or a copy claim;
//   2. under 5,000 orders in 30 days;
//   3. hot now: its own 30-day orders ≥ +10% a week against a reading 3–14 days older (≥ 300 orders) — read here every
//      morning into the shelf's history, so one reading is never hot;
//   4. a rise beyond counting noise (p ≤ 0.05 against a flat week);
//   5. the market read today: the look itself ≤ 2,000 store listings for its own search words (the call gate's rule for
//      a kind), and ≤ 2,000 listings for the item's own most specific name with no tiktok / viral / trending / amazon in
//      Google's US suggestions; unread is never open.
// Then the owner's iron rule of 1.12 for the photos and the price ("the exact look of the original — zero logos, zero
// registered brand names, zero '1:1' / 'original', in the photos and in the titles — at a worthwhile price, high rated"):
//   6. every photo of the listing (main + gallery) screened (logo-check.mjs): no printed word, and no brand logo or
//      monogram by an open image model; an unread photo refuses it;
//   7. a worthwhile price: at or under the median shekel price of the same look's listings that passed the quality
//      floor (≥ 95%, ≥ 300 orders) — measured on the morning's own listings.
// Shoes and bags join only when the image model screened them (it loaded and found no logo); otherwise they wait for
// her eye, as before. New to the shop, one per look, at most 8, the fastest rise first, never the biggest seller. A
// morning where nothing passes adds nothing ("עוד שקט"). The report counts every refusal by its reason.
//
// ✨ The dupe lane on the site (the owner, 9.12: "כן למסלול דיופים גם באתר באיכות הכי גבוהה בעולם"; the channel's lane
// of 6.12, dupeLane.js, read only): from 2 to 8.12 the shelf chose nothing every morning — the looks people buy are
// exactly the ones thousands of sellers copy (a hair claw 6,961 listings, Mary Janes 21,971). A candidate that passed
// every check but the market's (its look or its own name read saturated, or buzzing) joins the shop through this lane
// only above the channel lane's own bar: rising ≥ +20% a week beyond counting noise, ≥ 500 orders in 30 days (still
// under 5,000), ≥ 95% satisfaction (the look candidates' floor), no brand, maker's brand, model code, character or
// copy claim, a price at or under the look's median, every photo screened. Unread is never a dupe. At most two a day,
// one per look, after the main lane (a look the market has not filled always goes first).
import { traceShelf } from "./observationTrace.mjs";
import { dailyShelfReceipts } from "./daily-trend-evidence.mjs";
import { followDeals } from "./deal-followup.mjs";
import { shelfTiming } from "./deal-timing.mjs";
import { dailyPricePool, screenOK, MARKS_REQUIRED } from "./daily-price-pool.mjs";
import { isShekel } from "../../src/lib/growth/shekelPrice.js";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { addItemReading } from "../../src/lib/growth/radarOpportunity.js";
import { SUGGEST_HOST, SUGGEST_PATH, parseSuggest, robotsAllows, suggestUrl } from "../../src/lib/growth/israelGap.js";
import { beforeMarket, marketPhrase, marketPool, risingGate, storeVerdict, tally } from "../../src/lib/growth/storeGate.js";
import { screenListing } from "./logo-check.mjs";
import { DUPE_LANE } from "../../src/lib/growth/dupeLane.js";

// 📈 The owner, 23.12: "widen it from 37 to no limit, with no style defined… take the 'not saturated' rule off and
// keep only what rises strongly." From that morning the shelf's gate is `risingGate` (identity, hot now, a rise
// beyond the counting noise): the market's reading — the look's listings, the item's own name, the buzz, 5,000+
// orders a month — is still made and kept beside each pick as a fact, and refuses nothing. The price rule and the
// photo screen stay as they were. `SHELF_RULE.saturationRefuses = true` restores the gate of 1.12 exactly.
export const SHELF_RULE = Object.freeze({ saturationRefuses: false, since: "2026-12-23", screenTop: 40 });
const gateOf = (c, series) => (SHELF_RULE.saturationRefuses ? beforeMarket({ title: c.title, orders: c.orders, series }) : risingGate({ title: c.title, series }));

export const SHELF = Object.freeze({
  perDay: 8,
  perLook: 1,
  marketReads: 24, // the radar's own daily limit for this check (FRESH.checkUpTo)
  keepDays: 21, // an item no look returned for three weeks leaves the history
  needsHerEye: MARKS_REQUIRED,
});

// 🔁 The re-awakening lane (17.12, an outside audit: a product already on the site that is hot again never got a
// fresh daily receipt, because the shelf reads only listings new to the shop). A listing on the site that passed every
// check before the market today is read by the same market rule, price rule and photo screen, inside the same daily
// read budget (SHELF.marketReads; the leftover only, at most `maxReads`). It is never added twice: it only earns
// today's receipt (daily-trend-evidence.mjs), which trend-finder.mjs stamps on the existing product. Quiet = none.
export const SHELF_REAWAKE = Object.freeze({ maxReads: 3 });

/** Pure: which listings already on the site are read for re-awakening today — fastest rise first, a look once. */
export function reawakeOrder(onSiteOk = [], used = 0, { rules = SHELF_REAWAKE, shelf = SHELF } = {}) {
  const room = Math.max(0, Math.min(rules.maxReads, shelf.marketReads - used));
  const seen = new Set();
  const out = [];
  for (const c of [...onSiteOk].sort((a, b) => (b.rise || 0) - (a.rise || 0))) {
    if (out.length >= room) break;
    if (!(Number.isFinite(c.listings) && c.listings <= 2000) || seen.has(c.look)) continue;
    seen.add(c.look);
    out.push(c);
  }
  return out;
}

// The site's dupe lane: the channel lane's own numbers (DUPE_LANE), never looser.
export const SHELF_DUPES = Object.freeze({
  perDay: 2, // the site adds at most two a day (the channel posts up to DUPE_LANE.perDay)
  minWeekPct: DUPE_LANE.minWeekPct,
  minOrders: DUPE_LANE.minOrders,
  // Only the market's refusals: everything else (identity, mass, cooling, noise) already refused it before.
  marketReasons: Object.freeze(["kind_saturated", "saturated_sellers", "already_buzzing"]),
});

const DAY = 86_400_000;
const israelDay = (now = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now));

/** Pure: today's readings added to the shelf's history; items unseen for `keepDays` dropped. */
export function withReadings(history = {}, candidates = [], today, { rules = SHELF } = {}) {
  const items = { ...(history?.items || {}) };
  for (const c of candidates) {
    const n = Number(c?.orders);
    if (!c?.id || !Number.isFinite(n)) continue;
    items[String(c.id)] = addItemReading(items[String(c.id)] || [], [today, n]);
  }
  const cut = new Date(Date.parse(`${today}T00:00:00Z`) - rules.keepDays * DAY).toISOString().slice(0, 10);
  for (const [id, s] of Object.entries(items)) if (!Array.isArray(s) || !s.length || s.at(-1)[0] < cut) delete items[id];
  return { at: today, items };
}

// Preserve every existing gate and the per-look cap. Where a slot is
// contested, prefer a candidate that could earn a daily receipt today.
const priority = compare => (a,b) => Number(Boolean(compare(b))) - Number(Boolean(compare(a)));
const noPriceHint = () => null;

/** Pure: the day's picks from the gated candidates (each with `rise`), the ids on the site and those with photo text. */
export function choose(passed = [], { timed = () => 0, onSite = new Set(), withText = new Set(), rules = SHELF, compare = noPriceHint } = {}) {
  const out = [];
  const perLook = new Map();
  const byPrice = priority(compare);
  const ids = new Set();
  for (const c of [...passed].sort((a, b) => byPrice(a,b) || timed(b)-timed(a) || (b.rise || 0) - (a.rise || 0) || (a.orders || 0) - (b.orders || 0))) {
    if (out.length >= rules.perDay) break;
    if (ids.has(String(c.id)) || onSite.has(String(c.id)) || withText.has(String(c.id))) continue;
    // Shoes and bags: only when the image model screened every photo (a logo is likelier there).
    if (rules.needsHerEye.test(String(c.look || "")) && c.screen?.marks !== "checked") continue;
    if ((perLook.get(c.look) || 0) >= rules.perLook) continue;
    ids.add(String(c.id));
    perLook.set(c.look, (perLook.get(c.look) || 0) + 1);
    out.push(c);
  }
  return out;
}

/** Pure: a candidate the market's read alone refused, hot enough for the dupe lane. Unread is never a dupe. */
export function dupeEligible(c = {}, verdict = null, { rules = SHELF_DUPES } = {}) {
  if (!verdict || verdict.ok || !rules.marketReasons.includes(verdict.reason)) return false;
  return Number(c.rise) >= rules.minWeekPct && Number(c.orders) >= rules.minOrders;
}

/** Pure: the day's dupes after the main lane's picks — one per look, a look the main lane took is skipped, ≤ perDay. */
export function chooseDupes(dupes = [], { picks = [], onSite = new Set(), withText = new Set(), rules = SHELF_DUPES, shelf = SHELF, compare = noPriceHint } = {}) {
  const taken = new Set(picks.map((p) => p.look));
  const ids = new Set(picks.map((p) => String(p.id)));
  const room = Math.max(0, Math.min(rules.perDay, shelf.perDay - picks.length));
  const pool = dupes.filter((c) => !taken.has(c.look) && !ids.has(String(c.id)));
  return choose(pool, { onSite, withText, compare, rules: { ...shelf, perDay: room } }).map((c) => ({ ...c, lane: "dupe" }));
}

/**
 * Pure: the channel's dupes of the morning (the owner, 9.12: "לא רק ברנד דיופ אלא כל דיופ בעולם שהוא טרנד חם ולהיט וכל
 * פעם משודרג בהתאם ליום ולטרנד"): every look-alike that passed the gate's checks before the market (identity, under
 * 5,000 orders, hot by two readings, beyond noise), at the dupe lane's bar, at or under its look's median price —
 * open or saturated alike — the two fastest of each look, the fastest first, ≤ `max`. The channel screens the photos.
 */
export function channelDupes(ok = [], medians = new Map(), { rules = SHELF_DUPES, max = 20, perLook = 2 } = {}) {
  const byLook = new Map();
  const out = [];
  for (const c of [...ok].sort((a, b) => (b.rise || 0) - (a.rise || 0))) {
    if (out.length >= max) break;
    if (!(Number(c.rise) >= rules.minWeekPct && Number(c.orders) >= rules.minOrders && worthwhile(c, medians))) continue;
    if ((byLook.get(c.look) || 0) >= perLook) continue;
    byLook.set(c.look, (byLook.get(c.look) || 0) + 1);
    out.push({ itemId: String(c.id), title: String(c.title || "").slice(0, 160), image: c.image || null, look: c.look, lookHe: c.he || null, weekPct: c.rise, orders: c.orders });
  }
  return out;
}

/** Pure: the median shekel price of each look's listings (the quality floor already passed in look-candidates.mjs). */
export function lookMedians(candidates = []) {
  const by = new Map();
  // 17.12: only a price read in shekels joins a median; another or an unknown currency never does.
  for (const c of candidates) { const v = Number(c?.price); if (c?.look && isShekel(c)) by.set(c.look, [...(by.get(c.look) || []), v]); }
  const out = new Map();
  for (const [look, list] of by) { const s = [...list].sort((a, b) => a - b); const m = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; out.set(look, Math.round(m * 100) / 100); }
  return out;
}

/** Pure: a worthwhile price — at or under the look's median; an unknown price or median is never worthwhile. */
export function worthwhile(c = {}, medians = new Map()) {
  const v = Number(c.price);
  const m = medians.get(c.look);
  return isShekel(c) && Number.isFinite(v) && v > 0 && Number.isFinite(m) && v <= m;
}

/** Pure: the order the market is read in — the fastest rise first, one look at a time before a second of the same look. */
export function readOrder(ok = [], { rules = SHELF, compare = noPriceHint } = {}) {
  const byPrice = priority(compare);
  const byRise = [...ok].sort((a, b) => byPrice(a,b) || (b.rise || 0) - (a.rise || 0));
  const seen = new Map();
  const first = [];
  const rest = [];
  for (const c of byRise) { const n = seen.get(c.look) || 0; seen.set(c.look, n + 1); (n === 0 ? first : rest).push(c); }
  return [...first, ...rest].slice(0, rules.marketReads);
}


const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function suggestionsAllowed() {
  try {
    const res = await fetch(`${SUGGEST_HOST}/robots.txt`, { headers: { "user-agent": UA }, redirect: "manual", signal: AbortSignal.timeout(12_000) });
    const text = await res.text();
    if (res.status === 200 && /^\s*<(?:!doctype\s+html|html)[\s>]/i.test(text)) return false;
    return robotsAllows(res.status, text, SUGGEST_PATH);
  } catch { return false; }
}

async function listingsFor(phrase, env) {
  try {
    const res = await aeCall("aliexpress.affiliate.product.query", { keywords: phrase, tracking_id: env.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: "EN", ship_to_country: "IL", page_size: "1" }, { env });
    const rr = res?.aliexpress_affiliate_product_query_response?.resp_result;
    return Number(rr?.resp_code) === 200 && Number.isFinite(Number(rr.result?.total_record_count)) ? Number(rr.result.total_record_count) : null;
  } catch { return null; }
}

async function suggestionsFor(phrase) {
  try {
    const res = await fetch(suggestUrl(phrase, { hl: "en", gl: "us" }), { headers: { "user-agent": UA }, signal: AbortSignal.timeout(12_000) });
    return res.status === 200 ? parseSuggest(await res.text()) : null;
  } catch { return null; }
}

const readJson = (p, fallback) => { try { return p && existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : fallback; } catch { return fallback; } };

if (import.meta.url === `file://${process.argv[1]}`) {
  const now = Date.now();
  const today = israelDay(now);
  const env = aeEnv(process.env);
  const doc = readJson(process.argv[2], {});
  const cands = (doc.picks || []).filter((c) => c && c.id);
  // The shelf's own history (the `trend-shelf` pre-release); on its first morning, the look candidates read on 30.11.
  let history = readJson(process.env.SHELF_HISTORY, null);
  if (!history?.items) {
    const seed = readJson(process.env.SHELF_SEED, null);
    const seedDay = /^\d{4}-\d{2}-\d{2}/.test(String(seed?.at || "")) ? israelDay(Date.parse(seed.at)) : null;
    history = seedDay && seedDay < today ? withReadings({}, seed.picks || [], seedDay) : { items: {} };
  }
  // The radar's own daily readings of the open candidates (open-candidates.mjs, read only): a longer series wins.
  for (const [id, sr] of Object.entries(doc.series || {})) if (Array.isArray(sr) && sr.length > (history.items?.[id]?.length || 0)) (history.items ||= {})[id] = sr;
  const priorTrace = history.observationTrace;
  const priorDeals = history.timingDays;
  history = withReadings(history, cands, today);


  const kv = readJson("public/snapshot/kv.json", {});
  const onSite = new Set((kv.keys?.["marketplace:products"] || []).map((p) => String(p.id || "").replace(/^ae-/, "")));
  const fresh = cands.filter((c) => !onSite.has(String(c.id)));
  const verdicts = new Map();
  const ok = [];
  for (const c of fresh) {
    const v = gateOf(c, history.items[String(c.id)] || []);
    verdicts.set(String(c.id), v);
    if (v.ok) ok.push({ ...c, rise: v.momentum.weekPct, momentum: v.momentum });
  }
  // The channel reads the shop's own dupes too (9.12: a dupe the shelf added the evening before left the channel's
  // list the next run, because only listings new to the shop were read); the same checks before the market.
  const okForChannel = [...ok];
  for (const c of cands.filter((x) => onSite.has(String(x.id)))) {
    const v = gateOf(c, history.items[String(c.id)] || []);
    if (v.ok) okForChannel.push({ ...c, rise: v.momentum.weekPct, momentum: v.momentum });
  }
  const pool = marketPool([...(Array.isArray(doc.pool) ? doc.pool : []), ...cands.map((c) => c.title)]);
  const canSuggest = await suggestionsAllowed();
  const compare = dailyPricePool(cands);
  const passed = [];
  let reads = 0;
  for (const c of readOrder(ok, { compare })) {
    if (SHELF_RULE.saturationRefuses && !(Number.isFinite(c.listings) && c.listings <= 2000)) { verdicts.set(String(c.id), { ok: false, reason: Number.isFinite(c.listings) ? "kind_saturated" : "kind_unread" }); continue; }
    const phrase = marketPhrase(c.title, pool);
    if (phrase) reads += 1;
    const similar = phrase ? await listingsFor(phrase, env) : null;
    const suggestions = phrase && canSuggest ? await suggestionsFor(phrase) : null;
    await pause(300);
    const v = storeVerdict({ title: c.title, orders: c.orders, series: history.items[String(c.id)] || [], kindListings: Number.isFinite(c.listings) ? c.listings : null }, { phrase, similar, suggestions });
    if (!SHELF_RULE.saturationRefuses) {
      // Rising only: the reading is a fact beside the pick (its state and count), never a refusal.
      passed.push({ ...c, market: { state: v.market?.state || (v.ok ? "OPEN" : "UNMEASURED"), similar: v.market?.similar ?? similar ?? null, phrase: v.market?.phrase || phrase || null, kindListings: Number.isFinite(c.listings) ? c.listings : null } });
      continue;
    }
    verdicts.set(String(c.id), v);
    if (v.ok) passed.push({ ...c, market: v.market });
  }
  // Rising only: a riser beyond today's market reads is still a riser; its market stays unread, said as unread.
  if (!SHELF_RULE.saturationRefuses) for (const c of ok) if (!passed.some((p) => p.id === c.id)) passed.push({ ...c, market: { state: "UNREAD", similar: null, phrase: null, kindListings: Number.isFinite(c.listings) ? c.listings : null } });
  passed.sort((a, b) => (b.rise || 0) - (a.rise || 0));
  // The re-awakening lane: listings already on the site, the same market read, inside today's leftover reads.
  const reawakeRead = [];
  const reawakePassed = [];
  for (const c of reawakeOrder(okForChannel.filter((x) => onSite.has(String(x.id)) && compare(x)), reads)) {
    const phrase = marketPhrase(c.title, pool);
    if (!phrase) continue;
    reads += 1;
    const similar = await listingsFor(phrase, env);
    const suggestions = canSuggest ? await suggestionsFor(phrase) : null;
    await pause(300);
    const v = storeVerdict({ title: c.title, orders: c.orders, series: history.items[String(c.id)] || [], kindListings: c.listings }, { phrase, similar, suggestions });
    reawakeRead.push({ id: c.id, look: c.look, ok: v.ok, reason: v.ok ? null : v.reason });
    if (v.ok) reawakePassed.push({ ...c, market: v.market });
  }
  // Read but beyond today's market reads: a look read saturated needs no further read; the rest wait for tomorrow,
  // never assumed open.
  for (const c of SHELF_RULE.saturationRefuses ? ok : []) {
    const v = verdicts.get(String(c.id));
    if (!v?.ok || passed.some((p) => p.id === c.id)) continue;
    verdicts.set(String(c.id), Number.isFinite(c.listings) && c.listings > 2000 ? { ok: false, reason: "kind_saturated" } : { ok: false, reason: "market_read_tomorrow" });
  }
  // The dupe lane's candidates: refused by the market's read alone, above the lane's bar.
  const dupeCands = ok.filter((c) => dupeEligible(c, verdicts.get(String(c.id))));

  // The iron rule: a worthwhile price, then every photo screened (words and logos).
  const medians = lookMedians(cands);
  const withText = new Set();
  const screened = [];
  // The photo screen reads every photo of a listing; the fastest `screenTop` risers are screened each morning and
  // the rest wait for the next one (never added unscreened).
  for (const c of passed.slice(SHELF_RULE.screenTop)) { verdicts.set(String(c.id), { ok: false, reason: "screen_tomorrow" }); withText.add(String(c.id)); }
  for (const c of passed.slice(0, SHELF_RULE.screenTop)) {
    // A look's median compares listings of one look. A listing from the radar's whole pool has no look to be
    // compared with, so that rule is not asked of it (a category's median would refuse half of every category).
    if (c.source !== "radar-pool" && !worthwhile(c, medians)) { verdicts.set(String(c.id), { ok: false, reason: "price_above_look_median" }); withText.add(String(c.id)); continue; }
    // The image model screens shoes and bags (where a logo is likeliest); every listing's photos are read for words.
    const sc = await screenListing(c, { marks: SHELF.needsHerEye.test(String(c.look || "")) });
    c.screen = sc;
    screened.push({ id: c.id, look: c.look, ...sc });
    if (!sc.clean) { verdicts.set(String(c.id), { ok: false, reason: sc.reason }); withText.add(String(c.id)); }
  }
  // A branch run can screen a sample of today's candidates, so the logo screen is seen working on real photos.
  const sampleN = Number(process.env.SHELF_LOGO_SAMPLE || 0);
  const sample = [];
  for (const c of sampleN > 0 ? cands.filter((x) => !onSite.has(String(x.id))).slice(0, sampleN) : []) {
    const sc = await screenListing(c, { marks: SHELF.needsHerEye.test(String(c.look || "")) });
    sample.push({ id: c.id, look: c.look, clean: sc.clean, reason: sc.reason, marks: sc.marks, logo: sc.logo, words: sc.words });
  }
  // Prefer an exact same-day match among price-qualified picks only.
  const timed = c => compare(c) && shelfTiming(c,today)?.state === "signal" ? 1 : 0;
  const mainPicks = choose(passed, { onSite, withText, compare, timed });
  // The dupe lane: the same price and photo checks, then at most two looks the main lane left.
  const dupeScreened = [];
  for (const c of dupeCands) {
    if (!worthwhile(c, medians)) { verdicts.set(String(c.id), { ok: false, reason: "dupe_price_above_look_median" }); continue; }
    const sc = await screenListing(c, { marks: SHELF.needsHerEye.test(String(c.look || "")) });
    c.screen = sc;
    screened.push({ id: c.id, look: c.look, lane: "dupe", ...sc });
    if (!sc.clean) { verdicts.set(String(c.id), { ok: false, reason: `dupe_${sc.reason}` }); continue; }
    dupeScreened.push(c);
  }
  const dupePicks = chooseDupes(dupeScreened, { picks: mainPicks, onSite, withText, compare });
  for (const d of dupePicks) verdicts.set(String(d.id), { ok: true, reason: null, lane: "dupe" });
  // Re-awakened: the same price rule and photo screen; on the site already, so only today's receipt follows.
  const reawakened = [];
  for (const c of reawakePassed) {
    if (!worthwhile(c, medians)) { reawakeRead.find((r) => r.id === c.id).reason = "price_above_look_median"; continue; }
    const sc = await screenListing(c, { marks: SHELF.needsHerEye.test(String(c.look || "")) });
    c.screen = sc;
    screened.push({ id: c.id, look: c.look, lane: "reawake", ...sc });
    if (!screenOK(c)) { reawakeRead.find((r) => r.id === c.id).reason = sc.reason || "logo_screen_unavailable"; continue; }
    reawakened.push({ ...c, lane: "reawake" });
  }
  const picks = [...mainPicks, ...dupePicks, ...reawakened];
  try {
    const receipts = dailyShelfReceipts(doc,picks,{now});
    const result = followDeals(priorDeals,today,receipts,cands);
    history.timingDays = result.days;
    console.error("shelf timing +10% on days 3/7/14/28",JSON.stringify(result.report));
  } catch {
    if (priorDeals) history.timingDays = priorDeals;
    console.error("shelf timing: no update, check history");
  }
  history.observationTrace = traceShelf(priorTrace,cands,picks,verdicts,reawakeRead,today);
  writeFileSync(process.env.SHELF_HISTORY_OUT || "shelf-history.json", JSON.stringify(history));
  const report = {
    day: today,
    candidates: cands.length,
    onSite: cands.length - fresh.length,
    suggestions: canSuggest ? "read" : "closed_or_unread",
    verdicts: tally([...verdicts.values()]),
    refusedAtPhotoOrPrice: withText.size,
    screened,
    logoSample: sample,
    // Counts only. These are not attestations, sends, sales or predictions.
    dailyPrice: {
      freshAfterDemandGate: ok.length,
      freshWithBenchmarkDiscount: ok.filter(compare).length,
      existingAfterDemandGate: okForChannel.length - ok.length,
      existingWithBenchmarkDiscount: okForChannel.filter(c => onSite.has(String(c.id)) && compare(c)).length,
      chosenWithBenchmarkDiscount: picks.filter(compare).length,
    },
    dupeCandidates: dupeCands.length,
    marketReads: reads,
    reawake: { read: reawakeRead.length, passed: reawakened.length, refused: tally(reawakeRead.filter((r) => !r.ok || r.reason).map((r) => ({ ok: false, reason: r.reason }))) },
    chosen: picks.map((p) => ({ id: p.id, look: p.look, lane: p.lane || "main", orders: p.orders, weekPct: p.rise, from: p.momentum?.from, ordersBefore: p.momentum?.ordersBefore, similar: p.market?.similar, phrase: p.market?.phrase, market: p.market?.state || null, source: p.source || "look" })),
    rule: SHELF_RULE.saturationRefuses ? "store-gate-1.12" : "rising-only-23.12",
    open: doc.open || null,
  };
  // The channel's dupes of the morning, to the server from main only (op=shelf-dupes, AUTOPILOT_SECRET).
  const forChannel = channelDupes(okForChannel, medians);
  report.channelDupes = forChannel.length;
  if (process.env.GITHUB_REF === "refs/heads/main" && process.env.AUTOPILOT_SECRET) {
    try {
      const r = await fetch("https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/api/store?mode=growth-engine&op=shelf-dupes", {
        method: "POST", headers: { authorization: `Bearer ${process.env.AUTOPILOT_SECRET}`, "content-type": "application/json" },
        body: JSON.stringify({ items: forChannel }), signal: AbortSignal.timeout(20_000),
      });
      report.channelDupesSent = r.ok ? forChannel.length : `http_${r.status}`;
    } catch (err) { report.channelDupesSent = String(err?.message || err).slice(0, 40); }
  }
  writeFileSync(process.env.SHELF_OUT || "shelf-picks.json", JSON.stringify(picks, null, 1));
  writeFileSync(process.env.SHELF_REPORT || "shelf-report.json", JSON.stringify(report, null, 1));
  console.error(`channel dupes of the morning: ${forChannel.length}${report.channelDupesSent === undefined ? " (sent from main only)" : ` · sent: ${report.channelDupesSent}`}`);
  console.error(`shelf ${today}: ${cands.length} candidates, ${fresh.length} new to the shop · ${JSON.stringify(report.verdicts)} · ${mainPicks.length + dupePicks.length} chosen (${dupePicks.length} by the dupe lane of ${dupeCands.length}) · re-awakened on the site ${reawakened.length} of ${reawakeRead.length} read · market reads ${reads}${picks.length ? `: ${picks.map((p) => `${p.look}${p.lane === "dupe" ? " (dupe)" : ""} +${p.rise}%/wk`).join(", ")}` : " (עוד שקט)"}`);
  console.log(picks.map((p) => p.id).join(","));
}
