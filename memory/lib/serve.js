// The product memory's serving copy (pure; no node modules, so the API can load it). The memory itself is a few
// large encrypted files on a release; an API answer needs one item fast. So each morning the run makes one compact
// row per listing, in 64 small private groups kept in the site's server-only key store, and the API reads one group
// for one item. What leaves the server follows the magic button's rule: prices as read, and for orders only the
// state and the change, never the count.

export const SERVE = Object.freeze({ version: "memory-serve-1", groups: 64, buyers: 300, seriesMax: 60 });
const ID = /^\d{6,20}$/;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : Math.round(((s[s.length / 2 - 1] + s[s.length / 2]) / 2) * 100) / 100) : null; };

/** The group an item's row is kept in: "00" … "63" (its number modulo 64). */
export function groupOf(id) {
  const s = String(id || "");
  if (!ID.test(s)) return null;
  return String(Number(BigInt(s) % BigInt(SERVE.groups))).padStart(2, "0");
}

/** One compact row per listing from the memory's month files (pure): { id: row }. */
export function servingRows(shards = []) {
  const acc = {};
  for (const shard of [...shards].sort((a, b) => (a.month < b.month ? -1 : 1))) for (const [d, day] of Object.entries(shard?.days || {}).sort()) {
    for (const [id, v] of Object.entries(day.o || {})) { const r = (acc[id] ||= { days: new Set(), o: [], p: [] }); r.days.add(d); r.o.push([d, v]); }
    for (const [id, v] of Object.entries(day.p || {})) { const r = (acc[id] ||= { days: new Set(), o: [], p: [] }); r.days.add(d); r.p.push([d, v]); }
  }
  const out = {};
  for (const [id, r] of Object.entries(acc)) {
    const days = [...r.days].sort();
    const ps = r.p.map((x) => x[1]);
    // 14.12: the day-by-day series (the newest `seriesMax` days read): [days since the first reading, price or
    // null, 30-day orders or null]. The order count stays on the server; an answer says its state and its change.
    const pm = new Map(r.p), om = new Map(r.o), t0 = Date.parse(days[0]);
    const series = days.slice(-SERVE.seriesMax).map((d) => [Math.round((Date.parse(d) - t0) / 86_400_000), pm.has(d) ? pm.get(d) : null, om.has(d) ? om.get(d) : null]);
    out[id] = {
      f: days[0], l: days.at(-1), n: days.length,
      p: ps.length ? [Math.min(...ps), Math.max(...ps), median(ps), r.p.at(-1)[1], r.p.at(-1)[0], ps.length] : null,
      o: r.o.length ? [r.o[0][0], r.o[0][1], r.o.at(-1)[0], r.o.at(-1)[1], r.o.length] : null,
      s: series,
    };
  }
  return out;
}

/** The rows in their groups (pure): { "00": { id: row }, … }, every group present. */
export function groupRows(rows = {}) {
  const out = {};
  for (let i = 0; i < SERVE.groups; i += 1) out[String(i).padStart(2, "0")] = {};
  for (const [id, row] of Object.entries(rows)) { const g = groupOf(id); if (g) out[g][id] = row; }
  return out;
}

/**
 * 14.12, an atomic publish: the serving copy lives in two slots. A new copy is written whole into the slot that
 * is NOT being served, every group is checked there against the sender's fingerprints, and only then one write
 * (the index) moves the readers to it. A publish that stops midway leaves the readers on the previous copy, whole,
 * with its own date. The slot served before stays as it was: the previous version.
 */
export const SLOTS = Object.freeze(["a", "b"]);
export const otherSlot = (slot) => (slot === "a" ? "b" : "a");
/** A group's canonical text (pure): its rows by sorted item number, so both sides fingerprint the same bytes. */
export function groupText(group = {}) {
  return Object.keys(group).sort().map((id) => `${id}|${JSON.stringify(cleanRow(group[id]))}`).join("\n");
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const num = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
/** A row as the API will trust it, or null (the server checks every row it is sent). */
export function cleanRow(row) {
  if (!row || !ISO.test(String(row.f)) || !ISO.test(String(row.l)) || !Number.isInteger(row.n) || row.n < 1 || row.f > row.l) return null;
  const p = row.p === null ? null : Array.isArray(row.p) && row.p.length === 6 && row.p.slice(0, 4).every((v) => num(v) && v > 0) && ISO.test(String(row.p[4])) && Number.isInteger(row.p[5]) ? row.p : undefined;
  const o = row.o === null ? null : Array.isArray(row.o) && row.o.length === 5 && ISO.test(String(row.o[0])) && num(row.o[1]) && ISO.test(String(row.o[2])) && num(row.o[3]) && Number.isInteger(row.o[4]) ? row.o : undefined;
  if (p === undefined || o === undefined || (p === null && o === null)) return null;
  const s = cleanSeries(row.s, row);
  return s ? { f: row.f, l: row.l, n: row.n, p, o, s } : { f: row.f, l: row.l, n: row.n, p, o };
}

/** The series as the API will trust it, or null: ascending day offsets inside the row's own days, each a price or an order count. A bad series is dropped; the row's aggregates stay. */
function cleanSeries(s, row) {
  if (!Array.isArray(s) || !s.length || s.length > SERVE.seriesMax) return null;
  const span = Math.round((Date.parse(row.l) - Date.parse(row.f)) / 86_400_000);
  let prev = -1;
  for (const pt of s) {
    if (!Array.isArray(pt) || pt.length !== 3 || !Number.isInteger(pt[0]) || pt[0] <= prev || pt[0] > span) return null;
    const okP = pt[1] === null || (num(pt[1]) && pt[1] > 0), okO = pt[2] === null || num(pt[2]);
    if (!okP || !okO || (pt[1] === null && pt[2] === null)) return null;
    prev = pt[0];
  }
  return s.map((pt) => [pt[0], pt[1], pt[2]]);
}
const dayAt = (first, off) => new Date(Date.parse(first) + off * 86_400_000).toISOString().slice(0, 10);
const pct1 = (from, to) => (from > 0 ? Math.round(((to - from) / from) * 1000) / 10 : null);

/** The series as it leaves the server (pure): the price as read, the demand as a state and its change since the reading before. Never an order count. */
export function publicSeries(row) {
  const r = cleanRow(row);
  if (!r?.s) return null;
  let lastO = null;
  return r.s.map(([off, p, o]) => {
    const pt = { day: dayAt(r.f, off), price_ils: p, demand_state: o === null ? null : stateOf(o), demand_change_pct: o !== null && lastO !== null ? pct1(lastO, o) : null };
    if (o !== null) lastO = o;
    return pt;
  });
}

/**
 * Is the demand's change speeding up (pure)? The order readings are cut into an earlier and a recent half, each
 * said as its change per week. Arithmetic on the store's own 30-day counts, which overlap from day to day: a
 * description of the record, never a forecast. Null under 4 readings or 6 days.
 */
export function accelerationOf(row, { margin = 5 } = {}) {
  const r = cleanRow(row);
  const pts = (r?.s || []).filter((pt) => pt[2] !== null).map((pt) => [pt[0], pt[2]]);
  if (pts.length < 4 || pts.at(-1)[0] - pts[0][0] < 6) return null;
  const mid = pts[Math.floor((pts.length - 1) / 2)];
  const week = (a, b) => (a[1] > 0 && b[0] > a[0] ? Math.round((((b[1] - a[1]) / a[1]) * 100 * 7) / (b[0] - a[0]) * 10) / 10 : null);
  const earlier = week(pts[0], mid), recent = week(mid, pts.at(-1));
  if (earlier === null || recent === null) return null;
  return {
    earlier: { from: dayAt(r.f, pts[0][0]), to: dayAt(r.f, mid[0]), pct_per_week: earlier },
    recent: { from: dayAt(r.f, mid[0]), to: dayAt(r.f, pts.at(-1)[0]), pct_per_week: recent },
    direction: recent - earlier >= margin ? "FASTER" : earlier - recent >= margin ? "SLOWER" : "SAME",
    margin_points_per_week: margin, readings: pts.length, kind: "VERIFIED_FACT",
    note: "Arithmetic on the store's own 30-day order counts, which overlap between days. It describes the record; it forecasts nothing.",
  };
}

export const PASSPORT_LIMITS = Object.freeze([
  "one listing by its store item number; the same product at another seller is another passport (nothing is merged across listings)",
  "first_read_by_radar is the radar's first reading of the listing, not the product's first day in the world",
  "demand is the store's own 30-day order count for the listing, reported as a state and a change only; it is not a count of unique buyers",
  "a day without a reading is unread, never zero",
  "AliExpress only; prices in shekels shipped to Israel, the store's 'from' price as read that morning",
  "facts as read: no score, no forecast, no advice",
]);

const stateOf = (n) => (n >= SERVE.buyers ? "BUYERS" : n > 0 ? "FEW" : "ZERO");

/** The API's answer for one listing (pure). `coverage` = { firstDay, lastDay, updatedAt } of the whole memory. */
export function publicPassport(id, row, coverage = {}) {
  const base = { ok: true, item: String(id), method: SERVE.version, memory: { first_day: coverage.firstDay || null, last_day: coverage.lastDay || null, updated_at: coverage.updatedAt || null }, limitations: PASSPORT_LIMITS };
  const r = cleanRow(row);
  if (!r) return { ...base, status: "NOT_IN_MEMORY", note: "The radar has no reading of this listing in its memory. That says nothing about the product: only that the radar did not read it." };
  const [of, ov, ol, lv, on] = r.o || [];
  const change = r.o && of !== ol && ov > 0 ? { from: of, to: ol, pct: Math.round(((lv - ov) / ov) * 1000) / 10 } : null;
  return {
    ...base,
    status: "IN_MEMORY",
    identity: { by: "store_item_number", certainty: "EXACT_LISTING", merged: false },
    first_read_by_radar: r.f,
    last_read_by_radar: r.l,
    days_read: r.n,
    price_ils: r.p ? { low: r.p[0], high: r.p[1], usual: r.p[2], last: r.p[3], last_day: r.p[4], readings: r.p[5], kind: "VERIFIED_FACT", status: "MEASURED_VALUE" } : { status: "NOT_MEASURED" },
    demand: r.o
      ? { state_at_last_reading: stateOf(lv), last_day: ol, readings: on, change_between_first_and_last_reading: change, kind: "VERIFIED_FACT", status: lv === 0 ? "MEASURED_ZERO" : "MEASURED_VALUE" }
      : { status: "NOT_MEASURED" },
    // Present only once the serving copy carries the day-by-day series (from the memory's first run after 14.12).
    ...(r.s ? { series: publicSeries(r), acceleration: accelerationOf(r) } : {}),
  };
}
