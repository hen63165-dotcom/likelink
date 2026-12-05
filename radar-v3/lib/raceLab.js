// 🎯 The race lab: among the products nobody has heard of yet, can the radar tell which will take off?
// (the owner, 5.12: "aim it, then sharpen it to exactly what I wanted, without lying, and give me one real
// report").
//
// The early race (race.js) measures this forward from 5.12, and its first grades are a week away. This asks
// the same question of the radar's past mornings, read only, so the radar's way can be aimed now and checked
// honestly: every rule below is chosen on the EARLIER half of the mornings and graded only on the LATER half,
// which the choice never saw.
//
// Written before the first run, and never moved after it:
//   • the morning's early names: listings in the radar's pool first seen by the morning, first read under 100
//     orders in 30 days (new), at least 10 orders and a measured pace that morning, no holiday listing, and a
//     name (the title's most specific two-word phrase) that at most 3 different stores of the pool list by
//     that morning. That last part is a PROXY for "the market is open": the radar's real check (≤ 2,000
//     listings on AliExpress, no buzz in Google's suggestions, the world's search box quiet) was not read for
//     the past, so it cannot be replayed; the proxy is said as one, every time.
//   • the lines: 7 days doubled and 14 days +50% (the race's own lines), read by the store's own 30-day orders.
//   • the rules (5 picks a morning each): pace (the race's radar's way today), z (growth beyond the counting
//     noise), confirmed (the smaller of the week's and the last three days' pace), speeding (the last three
//     days' pace), low (the low end of the growth's 95% bound), learned (a logistic model on the week's pace,
//     the three days' pace, their difference and the size, trained each morning only on outcomes known by
//     then: radarModels.learnOnCols).
//   • the yardsticks: the early names' own base rate (what a random early pick hits), and the simple ranking's
//     five (the fastest pace of the whole pool, no checks), its hits and how many of them were early names.
//   • the timing (added 5.12 before this reading, the owner: "compare"): for every hit of every rule, the first
//     morning the simple ranking's five held the same listing — the same morning, so many days later, or never
//     within the mornings read.
//   • the verdict: the rule with the most hits on the earlier half; on the later half it AIMS when its hits
//     beat the early base rate at a one-sided binomial p ≤ 0.05; it SHARPENS the race only when it also beats
//     the race's own rule (pace) on more later mornings than it loses.
// A look back, said as one, never a sealed result. Pure: no network, no file.
import { PROMISE, targetAt } from "../../src/lib/growth/radarPromise.js";
import { learnOnCols, predictCols, richFeatures } from "../../src/lib/growth/radarModels.js";
import { reached, signTest } from "../../src/lib/growth/radarBacktest.js";
import { distinctPhrase, isSeasonal, phraseCounts } from "../../src/lib/growth/freshRisers.js";
import { keyOf } from "../../src/lib/growth/beforeNoise.js";
import { binomTail } from "./leadLab.js";

const DAYMS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAYMS);
const dayStr = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);
const clean = (s) => (Array.isArray(s) ? s : []).filter((r) => Array.isArray(r) && DAY.test(String(r[0])) && Number.isFinite(r[1])).sort((a, b) => (a[0] < b[0] ? -1 : 1));
const r1 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);

export const RACE_LAB = Object.freeze({
  k: 5,
  minOrders: 10,
  newBelow: 100,
  maxSellers: 3, // the proxy for "the market is open": stores of the pool listing the name by that morning
  minEarly: 15, // a morning with fewer early names is left out
  maxDays: 35,
  lines: Object.freeze([Object.freeze({ h: 7, line: 100 }), Object.freeze({ h: 14, line: 50 })]),
});

// Four more rules, written 5.12 before their first reading (the owner: "check, strengthen and upgrade so the radar
// really hits"), each the race's own order with one fact known that morning put first:
//   • cheap — the price that morning (the radar's own price record) at or under the early names' median that
//     morning (an impulse buy is cheap: the squishy was under ₪75);
//   • rated — the store's satisfaction share 95% or more (the share as the pool last read it: said as such);
//   • young — first seen by the radar within the 7 days before the morning;
//   • kind-rate — the pace times one plus its category's takeoff share among early names, learned only from
//     mornings whose outcome was known by then (smoothed toward the base).
export const LAB_RULES = Object.freeze(["pace", "z", "confirmed", "speeding", "low", "learned", "cheap", "rated", "young", "kind-rate"]);
const PUT_FIRST = 10; // a listing that has the fact is ordered before every listing that has not, by its pace
const SCORE = {
  pace: (x) => x.f.pace,
  z: (x) => x.f.z,
  confirmed: (x) => Math.min(x.f.pace, x.f.pace3),
  speeding: (x) => x.f.pace3,
  low: (x) => x.f.low,
  learned: (x) => x.learned,
  cheap: (x) => (x.cheap ? x.f.pace + PUT_FIRST : x.f.pace),
  rated: (x) => (Number(x.sat) >= 95 ? x.f.pace + PUT_FIRST : x.f.pace),
  young: (x) => (x.age !== null && x.age <= 7 ? x.f.pace + PUT_FIRST : x.f.pace),
  "kind-rate": (x) => x.f.pace * (1 + (x.kindRate ?? 0)),
};

/** The price a listing had on morning d by the radar's own price record (the last reading on or before d). */
export function priceAt(prices = {}, id, d) {
  const rs = clean(prices?.[id]).filter((r) => r[0] <= d);
  return rs.length ? rs.at(-1)[1] : null;
}

/** The names of the pool and, per name, the day each different store first listed it (the pool's own stores). */
export function sellersByName(pool = {}) {
  const df = phraseCounts(Object.values(pool).map((e) => String(e?.title || "")));
  const nameOf = new Map();
  const byKey = new Map();
  for (const [id, e] of Object.entries(pool)) {
    const key = keyOf(distinctPhrase(String(e?.title || ""), df) || "");
    if (!key) continue;
    nameOf.set(id, key);
    const shop = String(e?.shop || `item:${id}`);
    const m = byKey.get(key) || new Map();
    if (DAY.test(String(e?.first || "")) && (!m.has(shop) || e.first < m.get(shop))) m.set(shop, e.first);
    byKey.set(key, m);
  }
  const sellersAt = (key, d) => { const m = byKey.get(key); if (!m) return 0; let n = 0; for (const v of m.values()) if (v <= d) n++; return n; };
  return { nameOf, sellersAt };
}

/** One morning, one line: every testable listing with its features, whether it is an early name, and whether it hit. */
export function morningRows(state, d, { h, line }, names, { lab = RACE_LAB, promise = PROMISE } = {}) {
  const rows = [];
  for (const [id, e] of Object.entries(state.pool || {})) {
    if (!e || !DAY.test(String(e.first || "")) || e.first > d || isSeasonal(e.title)) continue;
    const f = richFeatures(state.items?.[id], d, { promise });
    if (!f || f.o < lab.minOrders || !Number.isFinite(f.pace)) continue;
    const y = targetAt(state.items?.[id], dayStr(dayNum(d) + h), { rules: promise });
    if (!y) continue;
    const first = clean(state.items?.[id])[0];
    const key = names.nameOf.get(id) || null;
    const isNew = Boolean(first && first[1] < lab.newBelow);
    const early = isNew && Boolean(key) && names.sellersAt(key, d) <= lab.maxSellers;
    rows.push({ id, f, early, hit: reached(f.o, y.v, line), price: priceAt(state.prices, id, d), sat: Number.isFinite(Number(e.sat)) ? Number(e.sat) : null,
      age: DAY.test(String(e.first || "")) ? dayNum(d) - dayNum(e.first) : null, category: String(e.category || "") || null });
  }
  return rows;
}

const topBy = (rows, score, k) => [...rows].map((x) => ({ x, s: score(x) })).filter((r) => Number.isFinite(r.s))
  .sort((a, b) => b.s - a.s || b.x.f.pace - a.x.f.pace || (a.x.id < b.x.id ? -1 : 1)).slice(0, k).map((r) => r.x);

/**
 * The simple ranking's five on every morning (the fastest pace of the whole pool, no checks): id → the
 * mornings it stood among them. Used to time the radar's way against it (added 5.12, the owner: "compare").
 */
export function rankingMornings(state = {}, days = [], { lab = RACE_LAB, promise = PROMISE } = {}) {
  const at = new Map();
  for (const d of days) {
    const rows = [];
    for (const [id, e] of Object.entries(state.pool || {})) {
      if (!e || !DAY.test(String(e.first || "")) || e.first > d || isSeasonal(e.title)) continue;
      const f = richFeatures(state.items?.[id], d, { promise });
      if (f && f.o >= lab.minOrders && Number.isFinite(f.pace)) rows.push({ id, pace: f.pace });
    }
    rows.sort((a, b) => b.pace - a.pace || (a.id < b.id ? -1 : 1));
    for (const r of rows.slice(0, lab.k)) { const l = at.get(r.id) || []; l.push(d); at.set(r.id, l); }
  }
  return at;
}

/** Every morning of one line: the early names' base rate, each rule's picks among them, the simple ranking's five. */
export function labRun(state = {}, today, { h, line }, { lab = RACE_LAB, promise = PROMISE, learn = learnOnCols } = {}) {
  const names = sellersByName(state.pool || {});
  const days = [...new Set(Object.values(state.items || {}).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))]
    .filter((d) => DAY.test(String(d)) && dayNum(d) >= dayNum(today) - lab.maxDays && dayNum(d) + h + 1 <= dayNum(today)).sort();
  const out = [];
  // The ranking's five on every morning read, up to the newest (it may pick a listing after the morning's line closes).
  const allDays = [...new Set(Object.values(state.items || {}).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))]
    .filter((d) => DAY.test(String(d)) && dayNum(d) >= dayNum(today) - lab.maxDays && d <= today).sort();
  const ranked = rankingMornings(state, allDays, { lab, promise });
  const past = []; // early names of earlier mornings with their outcome: { d, category, hit }
  for (const d of days) {
    const rows = morningRows(state, d, { h, line }, names, { lab, promise });
    const early = rows.filter((r) => r.early);
    if (early.length < lab.minEarly) continue;
    // The learner sees only outcomes known on morning d (richExamples keeps t + h ≤ d).
    const model = learn(state.items || {}, h, d, line);
    for (const x of early) x.learned = model ? predictCols(model, x.f, h) : Number.NaN;
    // cheap: at or under the early names' median price that morning (a listing with no price that morning is not cheap).
    const prices = early.map((x) => x.price).filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
    const med = prices.length ? prices[prices.length >> 1] : null;
    for (const x of early) x.cheap = med !== null && Number.isFinite(x.price) && x.price > 0 && x.price <= med;
    // kind-rate: the category's takeoff share among early names whose outcome was known by morning d.
    const known = past.filter((r) => dayNum(r.d) + h <= dayNum(d));
    const base = known.length ? known.filter((r) => r.hit).length / known.length : 0;
    const byCat = new Map();
    for (const r of known) { const c = byCat.get(r.category) || { n: 0, hits: 0 }; c.n++; if (r.hit) c.hits++; byCat.set(r.category, c); }
    for (const x of early) { const c = byCat.get(x.category); x.kindRate = c ? (c.hits + 20 * base) / (c.n + 20) : base; }
    for (const x of early) past.push({ d, category: x.category, hit: x.hit });
    const rank = topBy(rows, SCORE.pace, lab.k);
    const v = {};
    for (const id of LAB_RULES) {
      const top = topBy(early, SCORE[id], lab.k);
      // For each hit: the simple ranking's first morning with it, on or after this one (null: never in the window).
      const lead = top.filter((x) => x.hit).map((x) => { const r = (ranked.get(x.id) || []).find((m) => m >= d); return r ? dayNum(r) - dayNum(d) : null; });
      v[id] = { k: top.length, hits: top.filter((x) => x.hit).length, lead };
    }
    out.push({ d, n: rows.length, nEarly: early.length, earlyHits: early.filter((x) => x.hit).length, allHits: rows.filter((x) => x.hit).length,
      rank: { k: rank.length, hits: rank.filter((x) => x.hit).length, early: rank.filter((x) => x.early).length, earlyHits: rank.filter((x) => x.early && x.hit).length }, v });
  }
  return out;
}

/** Totals of a stretch of mornings: per rule hits of picks, the early base rate, the binomial tail, mornings against pace. */
export function labTotals(rows = []) {
  const base = rows.reduce((s, r) => s + r.earlyHits, 0) / Math.max(1, rows.reduce((s, r) => s + r.nEarly, 0));
  const per = {};
  for (const id of LAB_RULES) {
    const of = rows.reduce((s, r) => s + r.v[id].k, 0);
    const hits = rows.reduce((s, r) => s + r.v[id].hits, 0);
    let wins = 0, losses = 0, ties = 0;
    for (const r of rows) { const a = r.v[id].hits, b = r.v.pace.hits; if (a > b) wins++; else if (a < b) losses++; else ties++; }
    const lead = rows.flatMap((r) => r.v[id].lead || []);
    const later = lead.filter((x) => x !== null && x > 0).sort((a, b) => a - b);
    per[id] = { hits, of, ratePct: of ? r1((hits / of) * 100) : null, p: of ? binomTail(hits, of, base) : null, wins, losses, ties, pVsPace: signTest(wins, losses),
      vsRanking: { same: lead.filter((x) => x === 0).length, later: later.length, medianDays: later.length ? later[later.length >> 1] : null, never: lead.filter((x) => x === null).length } };
  }
  const rk = rows.reduce((s, r) => s + r.rank.k, 0);
  return { mornings: rows.length, nEarly: rows.reduce((s, r) => s + r.nEarly, 0), earlyHits: rows.reduce((s, r) => s + r.earlyHits, 0), basePct: r1(base * 100),
    allHits: rows.reduce((s, r) => s + r.allHits, 0), n: rows.reduce((s, r) => s + r.n, 0),
    rank: { hits: rows.reduce((s, r) => s + r.rank.hits, 0), of: rk, ratePct: rk ? r1((rows.reduce((s, r) => s + r.rank.hits, 0) / rk) * 100) : null, early: rows.reduce((s, r) => s + r.rank.early, 0), earlyHits: rows.reduce((s, r) => s + r.rank.earlyHits, 0) },
    per };
}

/** The walk-forward verdict: chosen on the earlier half, graded on the later half. */
export function labVerdict(rows = []) {
  const half = Math.floor(rows.length / 2);
  const early = labTotals(rows.slice(0, half));
  const late = labTotals(rows.slice(half));
  const chosen = half ? LAB_RULES.filter((id) => early.per[id].of).sort((a, b) => early.per[b].hits - early.per[a].hits || LAB_RULES.indexOf(a) - LAB_RULES.indexOf(b))[0] || null : null;
  const c = chosen ? late.per[chosen] : null;
  const aims = Boolean(c && c.of && c.p !== null && c.p <= 0.05);
  const sharpens = Boolean(aims && chosen !== "pace" && c.wins > c.losses && (c.pVsPace ?? 1) <= 0.05);
  return { mornings: rows.length, from: rows[0]?.d || null, to: rows[rows.length - 1]?.d || null, splitAt: rows[half]?.d || null, early, late, chosen, aims, sharpens };
}

/** The log's lines: totals only, never a name or an item number. */
export function labLines(label, rows, v) {
  if (!rows.length) return [`race lab ${label}: no morning with enough early names yet`];
  const out = [`race lab ${label}: ${v.mornings} mornings (${v.from} … ${v.to}, the later half from ${v.splitAt}) · early names a morning ${rows.map((r) => r.nEarly).join("/")} · "early" = new and at most ${RACE_LAB.maxSellers} stores of the pool listing the name (a proxy: the real market and world check cannot be replayed)`];
  for (const [part, t] of [["earlier", v.early], ["later", v.late]]) {
    out.push(`race lab ${label} ${part}: early names ${t.nEarly}, of them took off ${t.earlyHits} (base ${t.basePct}%) · the whole pool ${t.n}, took off ${t.allHits} · the simple ranking ${t.rank.hits}/${t.rank.of} (${t.rank.ratePct ?? "-"}%), of its picks early ${t.rank.early}, early hits ${t.rank.earlyHits}`);
    for (const id of LAB_RULES) {
      const x = t.per[id];
      out.push(`race lab ${label} ${part} ${id.padEnd(9)} ${x.hits}/${x.of} (${x.ratePct ?? "-"}%) · against the early base p ${x.p === null ? "-" : Math.round(x.p * 10000) / 10000} · mornings against pace ${x.wins}-${x.losses}-${x.ties} · its hits in the simple ranking's five: the same morning ${x.vsRanking.same}, later ${x.vsRanking.later} (median ${x.vsRanking.medianDays ?? "-"} days), never ${x.vsRanking.never}`);
    }
  }
  const c = v.chosen ? v.late.per[v.chosen] : null;
  out.push(`race lab ${label}: chosen on the earlier half: ${v.chosen ?? "-"} · on the later half ${c ? `${c.hits}/${c.of} (${c.ratePct ?? "-"}%) against the early base ${v.late.basePct}%` : "-"} · ${v.aims ? "AIMS (beats the early base, p ≤ 0.05)" : "does not beat the early base"} · ${v.sharpens ? "SHARPENS the race (beats pace on more later mornings, p ≤ 0.05)" : "the race keeps pace"}`);
  return out;
}
