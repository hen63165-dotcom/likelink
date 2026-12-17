// 🔭 The discoverers lab (look only, outside both frozen radars; the owner, 17.12: "the radar must be the one
// that spots it before the market, nothing less, without lies").
//
// The idea comes from outside research, not from the radar: a small group of "discoverers" keeps adopting,
// early, the items that later succeed, and their early adoptions predict success out of sample (Mariani,
// Algesheimer, De Collibus, Tessone, PNAS Nexus 2026, doi 10.1093/pnasnexus/pgag392; the 2020 preprint
// "The wisdom of the few", arXiv 2001.04777). In the radar's own pool the adopter that comes first is the
// STORE that lists a product: does a store whose earlier new listings took off pick the next takeoff, before
// its orders show it? The simple ranking reads the listing's own pace only; a store's record is information
// it never reads. (The edge lab, 5.12, read a store's CURRENT pace and found nothing; this reads its RECORD.)
//
// Everything below is fixed before the first run and never tuned on the result:
//   - a store's record on morning d counts only its listings whose outcome was known before d
//     (first seen at least h + 1 days before d), each graded from its own first reading:
//     a takeoff = at least doubled and at least +10 orders within h days (DISC.recordTakeoff);
//   - the score is the record pulled toward the pool's own takeoff share known by d (prior strength 5);
//   - a "proven discoverer" has at least 3 graded listings and a score of at least twice that share;
//   - the candidates on morning d are the listings first seen in the 7 days up to d, small (10–300 orders),
//     with a measured pace; each is graded at d + h by the radar's own line (radarBacktest.reached), the
//     duel's lines (+10% at 3 days, +25% at 7) and the takeoff (+100%);
//   - rules are chosen on the earlier half of the mornings and judged on the later half against the simple
//     ranking, morning by morning (the edge lab's own verdict, sign test p ≤ 0.05), and the proven
//     discoverers' candidates against all the others by Fisher's exact test (one-sided, p ≤ 0.05).
// A look back on the radar's own records, said as one, never a sealed result; nothing here changes what
// either radar picks. Pure: no network, no file.
import { PROMISE, targetAt } from "../../src/lib/growth/radarPromise.js";
import { richFeatures } from "../../src/lib/growth/radarModels.js";
import { auc, reached } from "../../src/lib/growth/radarBacktest.js";
import { edgeVerdict } from "./edgeLab.js";
import { fisherGreater } from "./race.js";

const DAYMS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAYMS);
const dayStr = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);

export const DISC = Object.freeze({
  k: 20, // picks a morning per rule
  minPool: 40, // a morning with fewer candidates is left out
  newDays: 7, // a candidate was first seen within this many days up to the morning
  minO: 10, // smallest candidate (30-day orders)
  maxO: 300, // largest candidate: still small
  maxDays: 30, // mornings looked at
  recordTakeoff: { times: 2, plus: 10 }, // a store's earlier listing took off: ×2 and +10 orders in h days
  prior: 5, // how strongly a short record is pulled toward the pool's own takeoff share
  minRecord: 3, // graded listings before a store can be a proven discoverer
  provenTimes: 2, // a proven discoverer's score is at least this many times the pool's share
});

/** Did a listing take off within h days of its first reading? null when either reading is missing. */
export function tookOff(series, first, h, { rules = DISC, promise = PROMISE } = {}) {
  const a = targetAt(series, first, { rules: promise });
  const b = targetAt(series, dayStr(dayNum(first) + h), { rules: promise });
  if (!a || !b || !Number.isFinite(a.v) || !Number.isFinite(b.v)) return null;
  return b.v >= a.v * rules.recordTakeoff.times && b.v >= a.v + rules.recordTakeoff.plus;
}

/**
 * Every store's record as known on morning d: only listings first seen at least h + 1 days before d.
 * Returns { base, stores: Map(shop → { n, hits, score, proven }) }.
 */
export function recordsAt(pool = {}, items = {}, d, h, { rules = DISC, promise = PROMISE, cache = null } = {}) {
  const stores = new Map();
  let n = 0, hits = 0;
  const last = dayNum(d) - h - 1;
  for (const [id, e] of Object.entries(pool || {})) {
    if (!e?.shop || !DAY.test(String(e.first || "")) || dayNum(e.first) > last) continue;
    const key = `${id}|${h}`;
    let t;
    if (cache && cache.has(key)) t = cache.get(key);
    else { t = tookOff(items[id], e.first, h, { rules, promise }); if (cache) cache.set(key, t); }
    if (t === null) continue;
    n++; if (t) hits++;
    const s = stores.get(e.shop) || { n: 0, hits: 0 };
    s.n++; if (t) s.hits++;
    stores.set(e.shop, s);
  }
  const base = n ? hits / n : 0;
  for (const s of stores.values()) {
    s.score = (s.hits + rules.prior * base) / (s.n + rules.prior);
    s.proven = s.n >= rules.minRecord && base > 0 && s.score >= rules.provenTimes * base;
  }
  return { base, stores, graded: n };
}

const lift = (x) => (x.store && x.base > 0 ? Math.log(x.store.score / x.base) : 0);
export const DISC_RULES = Object.freeze([
  { id: "ranking", score: (x) => x.f.pace },
  { id: "discoverer", score: (x) => (x.store ? x.store.score : -9) },
  { id: "ranking+record", score: (x) => x.f.pace + lift(x) },
  { id: "proven-first", score: (x) => (x.store?.proven ? 10 + x.f.pace : x.f.pace) },
]);

/**
 * Every rule, morning by morning, horizon h and line (percent): rows in the edge lab's own shape, plus the
 * proven discoverers' candidates against the rest (counts for Fisher's test).
 */
export function discovererRun(pool = {}, items = {}, today, { h = 7, line = null, rules = DISC, list = DISC_RULES, promise = PROMISE } = {}) {
  const ln = Number.isFinite(line) ? line : promise.chanceLine[h];
  const days = [...new Set(Object.values(items || {}).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))]
    .filter((d) => DAY.test(String(d)) && dayNum(d) >= dayNum(today) - rules.maxDays && dayNum(d) + h + 1 <= dayNum(today)).sort();
  const cache = new Map();
  const out = [];
  for (const d of days) {
    const rec = recordsAt(pool, items, d, h, { rules, promise, cache });
    const rows = [];
    for (const [id, e] of Object.entries(pool || {})) {
      if (!e?.shop || !DAY.test(String(e.first || ""))) continue;
      const age = dayNum(d) - dayNum(e.first);
      if (age < 0 || age >= rules.newDays) continue;
      const f = richFeatures(items[id], d, { promise });
      if (!f || !Number.isFinite(f.pace) || f.o < rules.minO || f.o > rules.maxO) continue;
      const y = targetAt(items[id], dayStr(dayNum(d) + h), { rules: promise });
      if (!y) continue;
      rows.push({ id, f, store: rec.stores.get(e.shop) || null, base: rec.base, hit: reached(f.o, y.v, ln) });
    }
    if (rows.length < rules.minPool) continue;
    const kk = Math.min(rules.k, Math.floor(rows.length / 5));
    const proven = rows.filter((r) => r.store?.proven);
    const rest = rows.filter((r) => !r.store?.proven);
    const row = {
      d, n: rows.length, rate: rows.filter((r) => r.hit).length / rows.length, base: rec.base, graded: rec.graded,
      withRecord: rows.filter((r) => r.store).length,
      proven: { n: proven.length, hits: proven.filter((r) => r.hit).length },
      rest: { n: rest.length, hits: rest.filter((r) => r.hit).length },
      v: {},
    };
    for (const r of list) {
      const s = rows.map((x) => ({ s: r.score(x), pace: x.f.pace, id: x.id, hit: x.hit }));
      const top = [...s].sort((a, b) => b.s - a.s || b.pace - a.pace || (a.id < b.id ? -1 : 1)).slice(0, kk);
      row.v[r.id] = { hits: top.filter((x) => x.hit).length, k: kk, auc: auc(s.map((x) => x.s), s.map((x) => (x.hit ? 1 : 0))) };
    }
    out.push(row);
  }
  return out;
}

/** The proven discoverers' candidates against all the others over a stretch of mornings (Fisher, one-sided). */
export function provenTest(rows = []) {
  const a = rows.reduce((s, r) => s + r.proven.hits, 0), n1 = rows.reduce((s, r) => s + r.proven.n, 0);
  const b = rows.reduce((s, r) => s + r.rest.hits, 0), n2 = rows.reduce((s, r) => s + r.rest.n, 0);
  const pct = (x, n) => (n ? Math.round((x / n) * 1000) / 10 : null);
  return { proven: { hits: a, n: n1, rate: pct(a, n1) }, rest: { hits: b, n: n2, rate: pct(b, n2) }, p: fisherGreater(a, n1, b, n2), times: n1 && n2 && b ? Math.round(((a / n1) / (b / n2)) * 10) / 10 : null };
}

/** The whole verdict for one setting: the edge lab's walk-forward duel and the proven-discoverer test, later half too. */
export function discovererVerdict(rows = [], list = DISC_RULES) {
  const v = edgeVerdict(rows, list);
  const half = Math.floor(rows.length / 2);
  const all = provenTest(rows);
  const late = provenTest(rows.slice(half));
  const holds = late.p !== null && late.p <= 0.05 && late.proven.n >= 20 && late.proven.rate > late.rest.rate;
  return { ...v, provenAll: all, provenLate: late, provenHolds: holds };
}
