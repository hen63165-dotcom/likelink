// 🏷️ The deal gate: a product is shown as a deal only by the radar's own price record, never by the seller's
// "before" price (the owner, 5.12: "lead everyone to reliable deals, that can be trusted 100%, that never offers
// people deals for nothing, without lying").
//
// Why: the store's list price (`originalPrice`, AliExpress's `target_original_price`) is the seller's own number.
// The radar's daily price record (realDeal.js, sealed every day) showed how often a "sale" only undoes a raise or
// repeats the usual price; on 5.12 every one of the 145 products in the site's catalog copy carried a list price
// above its price, so every card read "sale". From now on:
//   • a deal is the radar's own verdict for that item — REAL_LOW (the lowest price it recorded) or LOWER (at least
//     5% under the usual price it recorded) — over at least 3 earlier readings spanning 5 days (realDeal.js PRICE);
//   • the verdict must be about the price the visitor sees: the product's price came from the store's own API, was
//     checked within 48 hours, and is within 1% of the price the verdict judged; the verdict itself is at most two
//     days old. Anything unread or different: no deal, the price is shown as it is.
//   • a deal deeper than 40% must have held two mornings in a row (a cheap option the seller adds moves the store's
//     "from" price at once; a real cut holds).
//   • what it says: "X% under the usual price the radar recorded since d.m", never "the price dropped from …".
// What it cannot promise: that no other store in the world sells it cheaper, or that the price holds tomorrow.
// Pure: no network, no file. It reads realDeal.js (frozen) and changes nothing of it.
import { PRICE, dealVerdict, dm, shekel } from "./realDeal.js";

export const DEAL_TRUST = Object.freeze({
  states: Object.freeze(["REAL_LOW", "LOWER"]),
  maxPriceAgeHours: 48, // the product's store price checked within this long
  maxVerdictAgeDays: 2, // the radar's verdict made within this many days
  priceMatchPct: 1, // the shown price and the judged price differ by at most this much
  bigDropPct: 40, // a deal deeper than this must have held two mornings in a row (a cheap option the seller added
  //                 moves the store's "from" price at once; a real price cut holds)
  keepFields: Object.freeze(["state", "now", "usual", "low", "since", "vsUsual", "readings", "day", "held"]),
});

const DAYMS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The AliExpress item number a product is for, or null. */
export function aeItemId(p = {}) {
  const direct = String(p?.aliexpressId ?? "").trim();
  if (/^\d{6,20}$/.test(direct)) return direct;
  const m = /^ae-(\d{6,20})$/.exec(String(p?.id || ""));
  if (m) return m[1];
  for (const u of [p?.storeUrl, p?.sourceUrl, p?.url]) {
    const x = /aliexpress\.[a-z.]+\/item\/(\d{6,20})\.html/i.exec(String(u || ""));
    if (x) return x[1];
  }
  return null;
}

/** The radar's verdict for one item from its daily record, compact (as the public file keeps it). */
export function verdictOf(series = [], { rules = PRICE } = {}) {
  const all = (Array.isArray(series) ? series : []).filter((r) => Array.isArray(r) && DAY.test(String(r[0])) && Number.isFinite(r[1]) && r[1] > 0);
  if (!all.length) return null;
  const day = all.at(-1)[0];
  const v = dealVerdict(all, { today: day }, { rules });
  // Mornings in a row, ending today, at today's price (within 1%).
  let held = 0;
  for (let i = all.length - 1; i >= 0 && Math.abs(all[i][1] / all.at(-1)[1] - 1) * 100 <= DEAL_TRUST.priceMatchPct; i--) held++;
  const out = { day, held };
  for (const k of DEAL_TRUST.keepFields) if (v[k] !== undefined && k !== "day") out[k] = v[k];
  return out;
}

/** The public file of verdicts for the site's own items: { at, items: { itemId: verdict } }. */
export function siteTruth(ledger = {}, ids = [], { rules = PRICE } = {}) {
  const items = {};
  let at = null;
  for (const id of new Set((Array.isArray(ids) ? ids : []).map(String))) {
    const v = verdictOf(ledger[id], { rules });
    if (!v) continue;
    items[id] = v;
    if (!at || v.day > at) at = v.day;
  }
  return { v: 1, at, rules: { minReadings: rules.minReadings, minSpanDays: rules.minSpanDays, belowPct: rules.belowPct }, items };
}

/**
 * The newest store price the site knows for a product (5.12, after the merge: the live site's one real deal, 13% under
 * the usual price the radar recorded, was hidden because the price stored with the product was read on 6.11).
 * The radar reads the store's own price for every item it tracks each morning (AliExpress's API, ILS, the same field
 * the catalog sync stores: on 5.12, 85 of the 85 catalog prices read on a day the radar also read them agreed within
 * 1%, the one gap a UTC/Israel day boundary). So when the radar's reading is from a newer day than the product's own
 * check (or the product has none from the store), the site shows the radar's reading, dated by its day and marked
 * `priceReadBy: "radar"`; the stored price stays in `priceStored`. Same rules as the verdict: at most two days old.
 * Nothing is written anywhere: the shown copy only.
 */
export function radarPriced(product = {}, site = null, { now = Date.now(), trust = DEAL_TRUST } = {}) {
  const id = aeItemId(product);
  const v = id ? site?.items?.[id] : null;
  if (!v || !DAY.test(String(v.day || "")) || !(Number(v.now) > 0)) return product;
  if (now - Date.parse(`${v.day}T00:00:00Z`) > (trust.maxVerdictAgeDays + 1) * DAYMS || Date.parse(`${v.day}T00:00:00Z`) - now > DAYMS) return product;
  const own = product?.priceSource === "aliexpress_api" ? Date.parse(String(product?.priceCheckedAt || "")) : NaN;
  if (Number.isFinite(own) && new Date(own).toISOString().slice(0, 10) >= v.day) return product;
  return {
    ...product,
    price: Number(v.now),
    priceSource: "aliexpress_api",
    priceCheckedAt: v.day,
    priceReadBy: "radar",
    priceStored: { price: product?.price ?? null, priceSource: product?.priceSource ?? null, priceCheckedAt: product?.priceCheckedAt ?? null },
  };
}

/**
 * The verdict a product may carry: only when it is about the price the visitor sees (the store's API price, checked
 * within 48 hours, within 1% of the judged price) and was made at most two days ago. Otherwise null.
 */
export function priceTruthFor(product = {}, site = null, { now = Date.now(), trust = DEAL_TRUST } = {}) {
  const id = aeItemId(product);
  const v = id ? site?.items?.[id] : null;
  if (!v || !DAY.test(String(v.day || ""))) return null;
  const price = Number(product?.price);
  const checked = Date.parse(String(product?.priceCheckedAt || ""));
  if (product?.priceSource !== "aliexpress_api" || !(price > 0) || !Number.isFinite(checked)) return null;
  if (now - checked > trust.maxPriceAgeHours * 3_600_000 || checked - now > 3_600_000) return null;
  if (now - Date.parse(`${v.day}T00:00:00Z`) > (trust.maxVerdictAgeDays + 1) * DAYMS) return null;
  if (!(Number(v.now) > 0) || Math.abs(price / Number(v.now) - 1) * 100 > trust.priceMatchPct) return null;
  return { ...v, item: id };
}

/** A deal, only from the radar's own record: { price, was (the usual price), discountPct, saved, since, state, basis }. */
export function trustedDeal(product = {}, { trust = DEAL_TRUST } = {}) {
  const t = product?.priceTruth;
  if (!t || !trust.states.includes(t.state)) return null;
  const price = Number(product?.price);
  const usual = Number(t.usual);
  if (!(price > 0) || !(usual > price)) return null;
  const discountPct = Math.round((1 - price / usual) * 100);
  if (discountPct < 1) return null;
  if (discountPct > trust.bigDropPct && !(Number(t.held) >= 2)) return null;
  return { price, was: usual, discountPct, saved: Math.round((usual - price) * 100) / 100, since: t.since || null, state: t.state, readings: t.readings ?? null, basis: "radar_history" };
}

/** The deal's line, in what IS: the recorded numbers and the day the record starts. */
export function dealLine(deal, lang = "he") {
  if (!deal) return null;
  const since = deal.since ? dm(deal.since) : "";
  if (lang === "en") {
    return deal.state === "REAL_LOW"
      ? `The lowest price the radar recorded since ${since}: ${deal.discountPct}% under the usual ₪${shekel(deal.was)}`
      : `${deal.discountPct}% under the usual price the radar recorded since ${since} (₪${shekel(deal.was)})`;
  }
  return deal.state === "REAL_LOW"
    ? `המחיר הכי נמוך שהראדאר רשם מאז ${since}: ${deal.discountPct}% מתחת למחיר הרגיל ₪${shekel(deal.was)}`
    : `${deal.discountPct}% מתחת למחיר הרגיל שהראדאר רשם מאז ${since} (₪${shekel(deal.was)})`;
}
