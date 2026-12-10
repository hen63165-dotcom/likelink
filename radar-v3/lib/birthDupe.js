// 👶→🛍️ From a birth to its dupe (the owner, 7.12: "build the connection for every product in the world"). The birth
// certificate (birth.js) names a thing that unrelated doors named in the same week; this file turns that name into the
// look-alike the channel can offer, in any category, with no fixed list:
//
//   1. the birth's own words (Latin words only: the store is searched in English; a Hebrew-only name waits) become a
//      search, and the same search with "no logo plain" (the plain version of the same design);
//   2. a listing is kept only when its title names no brand, maker, model, licensed character or copy claim
//      (storeGate.js identityRefusal, the same check as every channel post), it sells to Israel in shekels with a photo,
//      its buyers' satisfaction is ≥ 95% and it has ≥ 300 orders in 30 days — the best three of a birth;
//   3. each kept listing is read again every morning by its item number; it is READY for the channel only once two
//      readings at least 3 days apart show its orders rising ≥ 20% a week (the dupe lane's own bar) — a newborn's dupe
//      that does not sell is never offered;
//   4. a logo is never hidden: the channel's photo screen still refuses a photo where a mark is seen.
// Pure: no network.
import { identityRefusalStrict as identityRefusal } from "../../src/lib/growth/storeGate.js";
import { isNotListedKind } from "../../src/lib/growth/deals.js";

export const BIRTH_DUPE = Object.freeze({
  version: "birth-dupe-1.0",
  perBirth: 3,
  maxBirths: 10,
  minPositive: 95,
  minOrders: 300,
  minWeekPct: 20,
  minDays: 3,
  keepDays: 30,
  plain: " no logo plain",
});

/** The store search for a birth: its Latin words (2–5 of them), or null when it has none. */
export function dupeQueryOf(key = "") {
  const words = String(key).toLowerCase().split(/\s+/).filter((w) => /^[a-z][a-z0-9'-]{1,}$/.test(w));
  return words.length >= 1 && words.length <= 5 && words.join("").length >= 4 ? words.join(" ") : null;
}

const num = (v) => { const n = parseFloat(String(v ?? "").replace("%", "")); return Number.isFinite(n) ? n : null; };

/** The listings of one birth that may become its dupe (the store's search rows), best-selling first. */
export function pickDupes(rows = [], { rules = BIRTH_DUPE } = {}) {
  const out = [];
  const seen = new Set();
  for (const x of rows) {
    const id = String(x?.product_id || "");
    if (!/^\d{6,20}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    const title = String(x.product_title || "");
    if (identityRefusal(title) || isNotListedKind(title)) continue;
    const price = num(x.target_sale_price ?? x.sale_price);
    if (!(price > 0) || !/^https:\/\//.test(String(x.product_main_image_url || "").replace(/^\/\//, "https://"))) continue;
    const pos = num(x.evaluate_rate);
    const orders = num(x.lastest_volume);
    if (!(pos >= rules.minPositive) || !(orders >= rules.minOrders)) continue;
    out.push({ itemId: id, title: title.slice(0, 160), price, orders, positive: pos, image: String(x.product_main_image_url).replace(/^\/\//, "https://") });
  }
  return out.sort((a, b) => b.orders - a.orders).slice(0, rules.perBirth);
}

const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** The tracked dupes: new finds join with today's reading; known ones get today's orders. */
export function trackDupes(book = {}, found = [], readings = {}, today, { rules = BIRTH_DUPE } = {}) {
  const next = {};
  for (const [id, e] of Object.entries(book)) if (daysBetween(e.found, today) <= rules.keepDays) next[id] = { ...e, reads: { ...(e.reads || {}) } };
  for (const f of found) {
    if (!next[f.itemId]) next[f.itemId] = { birth: f.birth, title: f.title, image: f.image, found: today, reads: {} };
    next[f.itemId].reads[today] = f.orders;
  }
  for (const [id, orders] of Object.entries(readings)) if (next[id] && Number.isFinite(orders)) next[id].reads[today] = orders;
  return next;
}

/** A dupe's weekly growth from its oldest and newest readings ≥ minDays apart, or null. */
export function weekPctOf(reads = {}, { rules = BIRTH_DUPE } = {}) {
  const days = Object.keys(reads).sort();
  if (days.length < 2) return null;
  const a = days[0]; const b = days.at(-1);
  const span = daysBetween(a, b);
  if (span < rules.minDays || !(reads[a] > 0)) return null;
  return Math.round(((reads[b] - reads[a]) / reads[a]) * (7 / span) * 1000) / 10;
}

/** The dupes ready for the channel: measured rising, enough orders, newest reading today. */
export function readyDupes(book = {}, today, { rules = BIRTH_DUPE } = {}) {
  return Object.entries(book)
    .map(([itemId, e]) => ({ itemId, ...e, weekPct: weekPctOf(e.reads, { rules }), orders: e.reads?.[today] ?? null }))
    .filter((e) => e.orders >= rules.minOrders && e.weekPct >= rules.minWeekPct)
    .sort((a, b) => b.weekPct - a.weekPct);
}

