// 🧠 The product memory (the owner, 14.12: "some data are kept in limited time windows… it is not proven that a
// unified commercial memory exists for every product over years"). The radar keeps each item's 30-day orders and
// its shekel price only for a window (its engine prunes them), so a product's history disappears after weeks.
// This is one append-only memory beside the radars: every morning's readings of every item, kept for good, one
// private encrypted file a month. Pure functions only; scripts/memory/run.mjs does the reading and the keeping.
//
// Rules, each tested (tests/productMemory.test.mjs):
//   - read only: it opens the radar's unpacked state and writes nothing back; no radar loads it;
//   - append only: a (day, item) value once written is never changed or removed; a later run may add an item the
//     day lacked (a late reading), never replace one; a differing later value is counted as a conflict and dropped;
//   - identity is the store's item number alone. Nothing is merged across listings (Product DNA has not passed its
//     gate), so a "product" here is one listing;
//   - "first seen" is the first day THE RADAR read the item, never its first day in the world;
//   - a missing reading stays missing: no zero is written for an item the radar did not read that day.

import { createHash } from "node:crypto";

export const MEMORY = Object.freeze({ version: "memory-1", idRe: /^\d{6,20}$/, dayRe: /^\d{4}-\d{2}-\d{2}$/ });
const sha = (s) => createHash("sha256").update(s).digest("hex");
const monthOf = (d) => String(d).slice(0, 7);

/** A series as the radar keeps it: [[day, value], …]; anything else is no series. */
function seriesOf(v) {
  const s = Array.isArray(v) ? v : Array.isArray(v?.s) ? v.s : Array.isArray(v?.r) ? v.r : null;
  if (!s) return [];
  return s.filter((r) => Array.isArray(r) && MEMORY.dayRe.test(String(r[0])) && typeof r[1] === "number" && Number.isFinite(r[1]) && r[1] >= 0);
}

/**
 * Every day's readings found in the radar's state (pure): { day: { o: { id: orders }, p: { id: price } } }.
 * `items` = items.json (30-day orders per day), `prices` = prices.json (shekel "from" price per day).
 */
export function daysIn(state) {
  const { items = {}, prices = {}, fresh = {} } = state && typeof state === "object" ? state : {};
  const out = {};
  const put = (kind, id, d, v) => {
    if (!MEMORY.idRe.test(id)) return;
    const day = (out[d] ||= { o: {}, p: {} });
    (day[kind] ||= {})[id] = v;
  };
  for (const [id, v] of Object.entries(items && typeof items === "object" ? items : {})) for (const [d, n] of seriesOf(v)) put("o", String(id), d, Math.round(n));
  for (const [id, v] of Object.entries(prices && typeof prices === "object" ? prices : {})) for (const [d, p] of seriesOf(v)) if (p > 0) put("p", String(id), d, Math.round(p * 100) / 100);
  // 🧾 What the radar's store answers already carry and the memory dropped until 19.12 (fresh.json, read only): the
  // store's buyer-satisfaction share (evaluate_rate) `s`, the store id `h` and the radar's category `c`, each kept on
  // the day the radar last read that listing (`seen`): a value of that day, never carried to any other day.
  for (const [id, e] of Object.entries(fresh && typeof fresh === "object" ? fresh : {})) {
    const d = String(e?.seen || "");
    if (!MEMORY.dayRe.test(d) || String(e?.id ?? id) !== String(id)) continue;
    if (typeof e.sat === "number" && Number.isFinite(e.sat) && e.sat > 0 && e.sat <= 100) put("s", String(id), d, Math.round(e.sat * 10) / 10);
    if (/^\d{3,20}$/.test(String(e.shop ?? ""))) put("h", String(id), d, String(e.shop));
    if (/^[a-z0-9-]{1,40}$/.test(String(e.category ?? ""))) put("c", String(id), d, String(e.category));
  }
  return out;
}
export const EXTRA_KINDS = Object.freeze(["s", "h", "c"]);

/** The exact text of one day (pure): "o|id|orders" and "p|id|price" lines, sorted. Its SHA-256 names the day. */
export function dayText(day = {}) {
  const lines = [];
  for (const [id, v] of Object.entries(day.o || {})) lines.push(`o|${id}|${v}`);
  for (const [id, v] of Object.entries(day.p || {})) lines.push(`p|${id}|${v}`);
  // The extra kinds (19.12) add lines only where a day holds them: every day kept before them reads as it did.
  for (const k of ["s", "h", "c"]) for (const [id, v] of Object.entries(day[k] || {})) lines.push(`${k}|${id}|${v}`);
  return lines.sort().join("\n");
}
export const dayHash = (day) => sha(dayText(day));
/** The orders and prices of a day only (pure): what every index since 14.12 fingerprinted, unchanged by extra kinds. */
export const coreHash = (day = {}) => sha(dayText({ o: day.o, p: day.p }));
const extraCounts = (day = {}) => Object.fromEntries(["s", "h", "c"].map((k) => [k, Object.keys(day[k] || {}).length]));

/** An empty month shard. */
export const emptyShard = (month) => ({ version: MEMORY.version, month, days: {} });

/**
 * Appends the readings to their month's shard (pure; returns a new shard and what happened). Append only: an
 * existing (day, item) value stays; a new item for an existing day is added (`late`); a differing value is a
 * `conflict` and the first one stays.
 */
export function appendDays(shard, days) {
  const next = { version: MEMORY.version, month: shard?.month, days: { ...(shard?.days || {}) } };
  const report = { newDays: 0, added: 0, late: 0, conflicts: 0, same: 0 };
  for (const [d, incoming] of Object.entries(days || {}).sort()) {
    if (!MEMORY.dayRe.test(d) || monthOf(d) !== next.month) continue;
    const had = next.days[d];
    const day = { o: { ...(had?.o || {}) }, p: { ...(had?.p || {}) } };
    for (const k of ["s", "h", "c"]) if (had?.[k] || incoming?.[k]) day[k] = { ...(had?.[k] || {}) };
    for (const kind of ["o", "p", "s", "h", "c"]) for (const [id, v] of Object.entries(incoming?.[kind] || {})) {
      if (!(id in day[kind])) { day[kind][id] = v; if (had) report.late += 1; else report.added += 1; }
      else if (day[kind][id] === v) report.same += 1;
      else report.conflicts += 1;
    }
    if (!had) report.newDays += 1;
    next.days[d] = day;
  }
  return { shard: next, report };
}

/** The index row of a shard (pure): its days with their counts and hashes, so a later run can prove nothing changed. */
export function shardIndex(shard) {
  const days = {};
  for (const [d, day] of Object.entries(shard?.days || {}).sort()) days[d] = { orders: Object.keys(day.o || {}).length, prices: Object.keys(day.p || {}).length, sha256: coreHash(day), ...(["s", "h", "c"].some((k) => day[k]) ? { extra: extraCounts(day) } : {}) };
  return { month: shard?.month, days };
}

/**
 * What an earlier index promised and the shard now breaks (pure): a day that vanished, or lost a reading. An
 * added reading (a late one) is allowed; anything else is a broken memory and the run must stop before it writes.
 */
export function brokenPromises(before, shard) {
  const broken = [];
  for (const [d, was] of Object.entries(before?.days || {})) {
    const day = shard?.days?.[d];
    if (!day) { broken.push(`${d}: day missing`); continue; }
    const now = { orders: Object.keys(day.o || {}).length, prices: Object.keys(day.p || {}).length };
    if (now.orders < was.orders || now.prices < was.prices) broken.push(`${d}: readings lost (${was.orders}/${was.prices} → ${now.orders}/${now.prices})`);
    // The fingerprint covers the orders and prices (coreHash; for every day kept before 19.12 it equals the whole day's).
    else if (now.orders === was.orders && now.prices === was.prices && coreHash(day) !== was.sha256) broken.push(`${d}: a reading changed`);
    // The extra kinds (19.12) may only grow.
    else if (was.extra && ["s", "h", "c"].some((k) => Object.keys(day[k] || {}).length < (was.extra[k] || 0))) broken.push(`${d}: an extra reading lost`);
  }
  return broken;
}

/**
 * The calendar days between the first and the last day kept that no file holds (pure). A real calendar: a day
 * that exists in no file at all is counted, not only a day one file lists as empty.
 */
export function calendarGaps(days = []) {
  const have = new Set(days);
  const sorted = [...have].sort();
  if (sorted.length < 2) return [];
  const out = [];
  const end = Date.parse(`${sorted.at(-1)}T00:00:00Z`);
  for (let t = Date.parse(`${sorted[0]}T00:00:00Z`); t <= end; t += 86_400_000) {
    const d = new Date(t).toISOString().slice(0, 10);
    if (!have.has(d)) out.push(d);
  }
  return out;
}

/** The whole memory's summary (pure), from the shard indexes. */
export function coverage(indexes = []) {
  const days = indexes.flatMap((x) => Object.keys(x?.days || {})).sort();
  const missing = calendarGaps(days);
  const readings = indexes.reduce((n, x) => n + Object.values(x?.days || {}).reduce((m, d) => m + d.orders + d.prices, 0), 0);
  return { version: MEMORY.version, months: indexes.map((x) => x.month).sort(), days: days.length, firstDay: days[0] || null, lastDay: days.at(-1) || null, readings, missingDays: missing };
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

/**
 * One listing's passport from the memory (pure): everything the radar ever read of it, as read. Facts only —
 * no score, no forecast. `firstSeen` is the radar's first reading, said as such.
 */
export function passportOf(shards = [], id) {
  const item = String(id || "");
  const orders = [], prices = [];
  for (const shard of [...shards].sort((a, b) => (a.month < b.month ? -1 : 1))) for (const [d, day] of Object.entries(shard?.days || {}).sort()) {
    if (item in (day.o || {})) orders.push([d, day.o[item]]);
    if (item in (day.p || {})) prices.push([d, day.p[item]]);
  }
  const seen = [...new Set([...orders, ...prices].map((r) => r[0]))].sort();
  if (!seen.length) return { id: item, status: "NOT_IN_MEMORY", limits: PASSPORT_LIMITS };
  const allDays = shards.flatMap((s) => Object.keys(s?.days || {})).filter((d) => d >= seen[0] && d <= seen.at(-1)).sort();
  const ps = prices.map((r) => r[1]);
  return {
    id: item,
    status: "IN_MEMORY",
    identity: { by: "store_item_number", certainty: "EXACT_LISTING", merged: false },
    firstSeenByRadar: seen[0],
    lastSeenByRadar: seen.at(-1),
    daysRead: seen.length,
    daysUnread: allDays.filter((d) => !seen.includes(d)).length,
    orders30d: orders,
    priceIls: prices,
    price: ps.length ? { low: Math.min(...ps), high: Math.max(...ps), usual: median(ps), readings: ps.length } : null,
    method: MEMORY.version,
    limits: PASSPORT_LIMITS,
  };
}
/**
 * 🕰️ Point in time (14.12): the passport exactly as the memory could have answered on `asOf` — only readings of
 * days up to and including it. A later reading, a late addition or a correction never changes what was known then.
 */
export function passportAsOf(shards = [], id, asOf) {
  const cut = (shard) => ({ ...shard, days: Object.fromEntries(Object.entries(shard?.days || {}).filter(([d]) => d <= asOf)) });
  return { ...passportOf(shards.map(cut), id), as_of: asOf };
}

export const PASSPORT_LIMITS = Object.freeze([
  "one listing by its store item number; the same product at another seller is another passport (no merging before Product DNA passes its gate)",
  "firstSeenByRadar is the radar's first reading of the listing, not the product's first day in the world",
  "orders30d is the store's own 30-day order count for the listing as read that morning; not unique buyers",
  "a day without a reading is unread, never zero",
  "AliExpress only, prices in shekels shipped to Israel",
]);
