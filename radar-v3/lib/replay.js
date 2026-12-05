// 🔁 The replay: the hunter's own rule run again on the radar's real past mornings, graded by what the
// store's readings showed afterwards (the owner, 5.12: "the record must show a real lead, not words").
// A pick is graded only on its day (the first: 18.12), so this asks the question now on history: on each
// past morning, which objects would the hunter's box have named, and did they take off within the window,
// against the simple ranking (the fastest-growing objects of the same band) and chance (the same band in
// an order seeded by the day)?
//
// A look back, said as one, never a sealed result. What it cannot replay is said with the result:
//   • the market's quiet check and the world's reading (gate 5) are asked live and were never kept per
//     day, so the box's calls here are before those two gates (the live picks are fewer, never more);
//   • the pool keeps a listing 21 days after it was last seen, so a listing that vanished is missing from
//     the past mornings (all three contenders lose it alike);
//   • a door's signal kept by its last day (the noise doors) counts only on that day's own window.
// Nothing here reads a day after the morning it replays (a test pins it): the morning sees the listings
// first seen by then and their readings up to then; the grade alone reads the days after.
// Pure: no network, no file.
import { HUNTER, fnv, hunt, storesNear } from "./hunter.js";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export const REPLAY = Object.freeze({
  horizons: Object.freeze([7, 14]), // the hunter's own rule is 14 days; 7 is shown beside it
  perDay: 5, // the simple ranking's and chance's picks a morning
  weekBefore: 7, // a morning needs a week of the pool before it (the box counts stores against a week earlier)
  readSlack: 3, // a grade reads the newest reading up to this many days past due
});

/** The newest reading on or before `day` in a series [[day, orders]…], or null. */
export function readingAt(series, day) {
  let best = null;
  for (const r of Array.isArray(series) ? series : []) {
    if (!Array.isArray(r) || !DAY.test(String(r[0])) || !Number.isFinite(Number(r[1])) || r[0] > day) continue;
    if (!best || r[0] > best[0]) best = [String(r[0]), Number(r[1])];
  }
  return best;
}

/**
 * The radar's state as it stood on the morning of `day`: the listings first seen by then, each with its
 * newest reading up to then (a listing with no reading by then is left out), and the readings cut there.
 * The doors' signals are kept whole: the box reads them only inside its own window ending on `day`.
 */
export function asOf(state = {}, day) {
  const pool = {};
  const items = {};
  for (const [id, e] of Object.entries(state.pool || {})) {
    if (!e || !DAY.test(String(e.first || "")) || e.first > day) continue;
    const r = readingAt(state.items?.[id], day);
    if (!r) continue;
    pool[id] = { ...e, orders: r[1], seen: r[0] };
    items[id] = (state.items[id] || []).filter((x) => Array.isArray(x) && DAY.test(String(x[0])) && x[0] <= day);
  }
  return { ...state, pool, items };
}

/**
 * An object's grade by the hunter's rule 2 on `due`: the orders of the same listings at least doubled
 * (each listing read on the due day or up to `slack` days after it, against its own reading on the
 * morning), or the stores selling it reached the line. A due day past the newest reading is OPEN (never
 * graded early); listings none of which were read around the due day are UNREAD (never counted).
 */
export function gradeObject(o, state = {}, due, { rules = HUNTER, slack = REPLAY.readSlack, last = null } = {}) {
  if (last && due > last) return { grade: "OPEN" };
  let was = 0;
  let now = 0;
  let read = 0;
  for (const id of o.members || []) {
    const b = readingAt(state.items?.[id], o.at);
    const r = readingAt(state.items?.[id], addDays(due, slack));
    if (!b || !r || r[0] < addDays(due, -1)) continue;
    was += b[1];
    now += r[1];
    read++;
  }
  if (!read) return { grade: "UNREAD" };
  const later = asOf(state, due).pool;
  const stores = storesNear(o.centre, later, state.vectors, { rules }).stores;
  if (was > 0 && now >= 2 * was) return { grade: "HIT", by: "orders", was, now, stores, read };
  if (stores >= rules.hitStores && (Number(o.stores) || 0) < rules.hitStores) return { grade: "HIT", by: "stores", was, now, stores, read };
  return { grade: "MISS", was, now, stores, read };
}

/** The pace the simple ranking orders by: the object's own orders growth per day over its measured span. */
const paceOf = (o) => (o.grew && o.grew.was > 0 && o.grew.days > 0 ? (o.grew.now / o.grew.was - 1) / o.grew.days : -Infinity);

/**
 * One past morning: the box's calls (two families, one from outside the marketplace), its marketplace-only
 * pairs (shown apart), the simple ranking and chance, each graded on every horizon.
 */
export function replayDay(state = {}, day, { rules = HUNTER, concepts = [], replay = REPLAY } = {}) {
  const s0 = asOf(state, day);
  const last = lastReading(state);
  const h = hunt(s0, day, { rules, concepts });
  const band = [...(h.candidates || []), ...(h.near || []), ...(h.controlPool || [])];
  const strip = (o) => ({ key: o.key, at: day, members: o.members, centre: o.centre, stores: o.stores, orders: o.orders, families: (o.families || []).map((f) => f.family) });
  const rank = band.filter((o) => Number.isFinite(paceOf(o))).sort((a, b) => paceOf(b) - paceOf(a) || (a.key < b.key ? -1 : 1)).slice(0, replay.perDay);
  const chance = [...band].sort((a, b) => fnv(`replay|${day}|${a.key}`) - fnv(`replay|${day}|${b.key}`) || (a.key < b.key ? -1 : 1)).slice(0, replay.perDay);
  const sides = { box: (h.candidates || []).map(strip), near: (h.near || []).map(strip), rank: rank.map(strip), chance: chance.map(strip) };
  const graded = {};
  for (const [side, picks] of Object.entries(sides)) {
    graded[side] = picks.map((p) => ({ key: p.key, families: p.families, stores: p.stores, orders: p.orders, grades: Object.fromEntries(replay.horizons.map((hz) => [hz, gradeObject(p, state, addDays(day, hz), { rules, last })])) }));
  }
  return { day, band: band.length, objects: h.tally?.objects ?? null, families: h.tally?.families ?? null, sides: graded };
}

/** The newest day any listing was read. */
export function lastReading(state = {}) {
  let last = null;
  for (const s of Object.values(state.items || {})) for (const r of Array.isArray(s) ? s : []) if (Array.isArray(r) && DAY.test(String(r[0])) && (!last || r[0] > last)) last = r[0];
  return last;
}

/** The mornings a replay can grade: a week of pool before each, and the readings past the longest horizon. */
export function replayDays(state = {}, { replay = REPLAY } = {}) {
  const firsts = Object.values(state.pool || {}).map((e) => e?.first).filter((d) => DAY.test(String(d || ""))).sort();
  const last = lastReading(state);
  if (!firsts.length || !last) return [];
  const from = addDays(firsts[0], replay.weekBefore);
  const until = addDays(last, -Math.min(...replay.horizons));
  const out = [];
  for (let d = from; d <= until; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The tables: per side and horizon, picks, graded, hits and the share; and the mornings each side named anything. */
export function replayTables(days = [], { replay = REPLAY } = {}) {
  const sides = ["box", "near", "rank", "chance"];
  const out = {};
  for (const side of sides) {
    out[side] = {};
    for (const hz of replay.horizons) {
      let picks = 0, graded = 0, hits = 0, unread = 0, mornings = 0;
      // The same object named on many mornings is one thing: counted once more, by the first morning that named it and was graded.
      const first = new Map();
      for (const d of [...days].sort((x, y) => (x.day < y.day ? -1 : 1))) {
        const list = d.sides?.[side] || [];
        if (list.length) mornings++;
        for (const p of list) {
          const g = p.grades?.[hz]?.grade;
          if (!g || g === "OPEN") continue;
          picks++;
          if (g === "UNREAD") { unread++; continue; }
          graded++;
          if (g === "HIT") hits++;
          if (!first.has(p.key)) first.set(p.key, g);
        }
      }
      const objects = first.size;
      const objectHits = [...first.values()].filter((g) => g === "HIT").length;
      out[side][hz] = { picks, graded, hits, unread, mornings, sharePct: graded ? Math.round((1000 * hits) / graded) / 10 : null, objects, objectHits, objectSharePct: objects ? Math.round((1000 * objectHits) / objects) / 10 : null };
    }
  }
  return out;
}
