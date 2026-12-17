// 🎥 The creators lab (look only, outside both frozen radars; the owner, 17.12, over an outside correction:
// "a store that lists a product is not a buyer who discovers it — change the research method, check it for
// real, without lies").
//
// The discoverers research (Mariani et al., PNAS Nexus 2026) is about PEOPLE whose early adoptions keep
// preceding success. The radar's own record of people adopting a product early is the creators it reads every
// morning: the haul and finds videos (V1's hauls.json: phrase → day → the channels that showed it, 21 days,
// read only). This lab asks, on that record: does a phrase shown by creators whose earlier early showings
// were followed by demand get demand next, beyond what the simple ranking already sees in the orders?
//
// Everything below is fixed before the first run and never tuned on the result:
//   - a phrase's demand on a day = the 30-day orders, that day, of the radar's new listings whose title holds
//     the phrase (radarDiscovery.phrasesOf), summed over the listings read on both days compared;
//   - a phrase is a candidate on morning d when the creators first showed it in the 3 days up to d (and not
//     on the memory's first 2 days, which may hide an older start) and its demand on d is at least 10;
//   - it is graded at d + h: demand grew by the line (+25% at 7 days, +10% at 3, or doubled) and by 10 orders;
//   - a channel's record on morning d counts only the phrases it showed EARLY (within 2 days of the phrase's
//     first showing) whose grade was known before d; its score is pulled toward the known share (prior 5);
//     a "proven discoverer" has at least 3 graded early showings and twice the share;
//   - rules are chosen on the earlier half of the mornings and judged on the later half against the simple
//     ranking (the demand's own 3-day pace), morning by morning (the edge lab's verdict, sign test p ≤ 0.05),
//     and the proven discoverers' phrases against all the others by Fisher's exact test (one-sided).
// A look back on the radar's own records, said as one, never a sealed result; nothing here changes what
// either radar picks. Pure: no network, no file.
import { PROMISE, targetAt } from "../../src/lib/growth/radarPromise.js";
import { phrasesOf } from "../../src/lib/growth/radarDiscovery.js";
import { auc } from "../../src/lib/growth/radarBacktest.js";
import { edgeVerdict } from "./edgeLab.js";
import { fisherGreater } from "./race.js";

const DAYMS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAYMS);
const dayStr = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);

export const CREATOR = Object.freeze({
  k: 5, // picks a morning per rule
  minPool: 10, // a morning with fewer candidate phrases is left out
  newDays: 3, // a candidate was first shown within this many days up to the morning
  edgeDays: 2, // a phrase first seen on the memory's first days may be older: left out
  earlyDays: 2, // a channel showed a phrase early when within this many days of its first showing
  minDemand: 10, // the phrase's demand (30-day orders of its listings) on the morning
  plus: 10, // a hit also needs this many more orders
  paceDays: 3, // the simple ranking's pace: demand now against this many days earlier
  prior: 5,
  minRecord: 3,
  provenTimes: 2,
});

/** Which haul phrases the store's listings hold: phrase → [listing ids]. */
export function phraseListings(pool = {}, phrases = new Set()) {
  const out = new Map();
  for (const [id, e] of Object.entries(pool || {})) {
    for (const p of phrasesOf(String(e?.title || ""))) {
      if (!phrases.has(p)) continue;
      const list = out.get(p) || [];
      list.push(id);
      out.set(p, list);
    }
  }
  return out;
}

/** A phrase's demand on day a against day b, over the listings read on both: { a, b } or null. */
export function demandPair(ids = [], items = {}, a, b, { promise = PROMISE } = {}) {
  let sa = 0, sb = 0, n = 0;
  for (const id of ids) {
    const x = targetAt(items[id], a, { rules: promise }), y = targetAt(items[id], b, { rules: promise });
    if (!x || !y || !Number.isFinite(x.v) || !Number.isFinite(y.v)) continue;
    sa += x.v; sb += y.v; n++;
  }
  return n ? { a: sa, b: sb, n } : null;
}

const grew = (d0, d1, line, rules) => d1 >= d0 * (1 + line / 100) && d1 >= d0 + rules.plus;

/** The creators' first day per phrase and the channels that showed it early (`start`: the memory's own first day). */
export function firstShowings(hauls = {}, { rules = CREATOR, start: since = null } = {}) {
  const all = Object.values(hauls || {}).flatMap((days) => Object.keys(days || {})).filter((d) => DAY.test(d)).sort();
  const start = DAY.test(String(since || "")) ? since : all[0] || null;
  const out = new Map();
  for (const [p, days] of Object.entries(hauls || {})) {
    const ds = Object.keys(days || {}).filter((d) => DAY.test(d)).sort();
    if (!ds.length) continue;
    const first = ds[0];
    const early = new Set(ds.filter((d) => dayNum(d) - dayNum(first) <= rules.earlyDays).flatMap((d) => days[d] || []));
    const by = (d) => new Set(ds.filter((x) => x <= d).flatMap((x) => days[x] || []));
    out.set(p, { first, early, by, edge: !!start && dayNum(first) - dayNum(start) < rules.edgeDays });
  }
  return { start, phrases: out };
}

export const CREATOR_RULES = Object.freeze([
  { id: "ranking", score: (x) => x.pace },
  { id: "channels", score: (x) => x.channels },
  { id: "discoverer", score: (x) => x.best },
  { id: "ranking+record", score: (x) => x.pace + (x.best > 0 && x.base > 0 ? Math.log(x.best / x.base) : 0) },
  { id: "proven-first", score: (x) => (x.proven ? 10 + x.pace : x.pace) },
]);

/**
 * Every rule, morning by morning, at horizon h and line (percent): rows in the edge lab's shape, plus the
 * proven discoverers' phrases against the rest.
 */
export function creatorRun(hauls = {}, pool = {}, items = {}, today, { h = 7, line = null, rules = CREATOR, list = CREATOR_RULES, promise = PROMISE, start = null } = {}) {
  const ln = Number.isFinite(line) ? line : promise.chanceLine[h];
  const { phrases } = firstShowings(hauls, { rules, start });
  const listings = phraseListings(pool, new Set(phrases.keys()));
  const grade = new Map(); // phrase → hit (true/false) at its own first day, or null
  const gradeOf = (p) => {
    if (grade.has(p)) return grade.get(p);
    const s = phrases.get(p);
    const ids = listings.get(p) || [];
    const dp = s && ids.length ? demandPair(ids, items, s.first, dayStr(dayNum(s.first) + h), { promise }) : null;
    const g = dp && dp.a >= rules.minDemand ? grew(dp.a, dp.b, ln, rules) : null;
    grade.set(p, g);
    return g;
  };
  const days = [...new Set([...phrases.values()].map((s) => s.first))].filter((d) => dayNum(d) + h + 1 <= dayNum(today)).sort();
  const out = [];
  for (const d of days) {
    // Every channel's record as known on morning d.
    const ch = new Map();
    let n = 0, hits = 0;
    for (const [p, s] of phrases) {
      if (s.edge || dayNum(s.first) + h + 1 > dayNum(d)) continue;
      const g = gradeOf(p);
      if (g === null) continue;
      n++; if (g) hits++;
      for (const c of s.early) { const r = ch.get(c) || { n: 0, hits: 0 }; r.n++; if (g) r.hits++; ch.set(c, r); }
    }
    const base = n ? hits / n : 0;
    for (const r of ch.values()) { r.score = (r.hits + rules.prior * base) / (r.n + rules.prior); r.proven = r.n >= rules.minRecord && base > 0 && r.score >= rules.provenTimes * base; }
    const rows = [];
    for (const [p, s] of phrases) {
      const age = dayNum(d) - dayNum(s.first);
      if (s.edge || age < 0 || age >= rules.newDays) continue;
      const ids = listings.get(p) || [];
      if (!ids.length) continue;
      const now = demandPair(ids, items, dayStr(dayNum(d) - rules.paceDays), d, { promise });
      const fut = demandPair(ids, items, d, dayStr(dayNum(d) + h), { promise });
      if (!now || !fut || fut.a < rules.minDemand) continue;
      const chans = [...s.by(d)];
      const recs = chans.map((c) => ch.get(c)).filter(Boolean);
      rows.push({
        id: p, pace: Math.log((now.b + 1) / (now.a + 1)), channels: chans.length,
        best: recs.length ? Math.max(...recs.map((r) => r.score)) : -9, base, proven: recs.some((r) => r.proven),
        withRecord: recs.length > 0, hit: grew(fut.a, fut.b, ln, rules),
      });
    }
    if (rows.length < rules.minPool) continue;
    const kk = Math.min(rules.k, Math.floor(rows.length / 2));
    const proven = rows.filter((r) => r.proven), rest = rows.filter((r) => !r.proven);
    const row = {
      d, n: rows.length, rate: rows.filter((r) => r.hit).length / rows.length, base, graded: n, withRecord: rows.filter((r) => r.withRecord).length,
      proven: { n: proven.length, hits: proven.filter((r) => r.hit).length }, rest: { n: rest.length, hits: rest.filter((r) => r.hit).length }, v: {},
    };
    for (const r of list) {
      const sc = rows.map((x) => ({ s: r.score(x), pace: x.pace, id: x.id, hit: x.hit }));
      const top = [...sc].sort((a, b) => b.s - a.s || b.pace - a.pace || (a.id < b.id ? -1 : 1)).slice(0, kk);
      row.v[r.id] = { hits: top.filter((x) => x.hit).length, k: kk, auc: auc(sc.map((x) => x.s), sc.map((x) => (x.hit ? 1 : 0))) };
    }
    out.push(row);
  }
  return out;
}

/** The whole verdict: the walk-forward duel and the proven discoverers' phrases against the rest (later half too). */
export function creatorVerdict(rows = [], list = CREATOR_RULES) {
  const v = edgeVerdict(rows, list);
  const test = (rs) => {
    const a = rs.reduce((s, r) => s + r.proven.hits, 0), n1 = rs.reduce((s, r) => s + r.proven.n, 0);
    const b = rs.reduce((s, r) => s + r.rest.hits, 0), n2 = rs.reduce((s, r) => s + r.rest.n, 0);
    const pct = (x, n) => (n ? Math.round((x / n) * 1000) / 10 : null);
    return { proven: { hits: a, n: n1, rate: pct(a, n1) }, rest: { hits: b, n: n2, rate: pct(b, n2) }, p: fisherGreater(a, n1, b, n2) };
  };
  const half = Math.floor(rows.length / 2);
  const late = test(rows.slice(half));
  return { ...v, provenAll: test(rows), provenLate: late, provenHolds: late.p !== null && late.p <= 0.05 && late.proven.n >= 20 && late.proven.rate > late.rest.rate };
}

// 🗄️ The hunter's own long creator memory (17.12; the lab's first reading found the radar keeps its creators'
// record 21 days, too short for any record to form). Each morning the hunter keeps, from V1's haul memory read only,
// each phrase's first showing and the channels that showed it early — nothing else, so it stays small — for
// CREATOR_MEMORY.keepDays. `since` is the first morning it was kept: a phrase first seen in its first days may be older.
export const CREATOR_MEMORY = Object.freeze({ keepDays: 180, maxEarly: 20 });

/** Today's haul memory folded into the long one: { v, since, p: { phrase: [first day, [early channels]] } }. */
export function mergeCreatorMemory(memory = null, hauls = {}, today, { rules = CREATOR, mem = CREATOR_MEMORY } = {}) {
  if (!DAY.test(String(today || ""))) return memory;
  const all = Object.values(hauls || {}).flatMap((days) => Object.keys(days || {})).filter((d) => DAY.test(d)).sort();
  const since = memory?.since && DAY.test(memory.since) ? memory.since : all[0] || today;
  const p = { ...(memory?.p || {}) };
  for (const [phrase, days] of Object.entries(hauls || {})) {
    const ds = Object.keys(days || {}).filter((d) => DAY.test(d)).sort();
    if (!ds.length) continue;
    const prev = Array.isArray(p[phrase]) ? p[phrase] : null;
    const first = prev && prev[0] < ds[0] ? prev[0] : ds[0];
    const early = new Set(prev ? prev[1] : []);
    for (const d of ds) if (dayNum(d) - dayNum(first) <= rules.earlyDays) for (const c of days[d] || []) if (early.size < mem.maxEarly) early.add(c);
    p[phrase] = [first, [...early]];
  }
  const oldest = dayStr(dayNum(today) - mem.keepDays);
  for (const [k, v] of Object.entries(p)) if (!Array.isArray(v) || v[0] < oldest) delete p[k];
  return { v: 1, since, p };
}

/** The long memory in the haul memory's own shape (phrase → day → channels), for the lab. */
export const memoryAsHauls = (memory) => Object.fromEntries(Object.entries(memory?.p || {}).map(([k, [d, ch]]) => [k, { [d]: ch }]));
