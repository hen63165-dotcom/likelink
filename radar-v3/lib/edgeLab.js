// 🧭 The edge lab: does information the simple ranking lacks pick the products that take off better than it?
// (the owner, 5.12: "find the way that is a breakthrough, check it a million times, and only then connect").
//
// Why this question: the lab (src/lib/growth/radarLab.js, 26–28.11) reordered each listing by its OWN order
// counts in about twenty ways — paces, the counting noise, learned models, votes, price cuts — and none beat
// the simple ranking (the fastest last-week pace) clearly; the sealed duel shows the same (5.12). Reordering
// the same numbers cannot add what they do not hold. What the simple ranking never reads is the listing's
// neighbours: the other listings of the same store (a factory that starts to run lifts what it lists) and the
// other listings sold under the same two-word name (a kind that starts to run lifts each listing of it).
// Both are in the radar's own pool (fresh.json: the store's id and the title of each new listing) and its
// daily readings (items.json), read only.
//
// A look back, said as one, never a sealed result: each morning d sees only the readings up to d and the
// listings first seen by d; the outcome reads d + h alone (a test pins it). Every rule is chosen on the
// earlier half of the mornings and checked on the later half, which the choice never saw, against the simple
// ranking morning by morning (sign test). What it cannot see: a listing the pool dropped after 21 days unseen
// is missing from the past mornings, for every rule alike.
// Pure: no network, no file. It imports the radar's own helpers read only and changes nothing of them.
import { PROMISE, targetAt } from "../../src/lib/growth/radarPromise.js";
import { richFeatures } from "../../src/lib/growth/radarModels.js";
import { auc, reached, signTest } from "../../src/lib/growth/radarBacktest.js";
import { freshPhrase } from "../../src/lib/growth/freshRisers.js";

const DAYMS = 86_400_000;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAYMS);
const dayStr = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export const EDGE = Object.freeze({
  k: 20, // picks a morning per rule
  minPool: 40, // a morning with fewer testable listings is left out
  minSibs: 2, // a store or a name counts only with at least this many other listings measured that morning
  maxDays: 30, // the mornings looked at
});

// x = { f: the listing's own features (radarModels.richFeatures), store, kind } — store/kind are
// { med, n } (the median weekly pace of the OTHER listings of that store / name that morning) or null.
const sib = (s) => (s ? s.med : null);
export const RULES = Object.freeze([
  { id: "ranking", score: (x) => x.f.pace },
  { id: "store", score: (x) => sib(x.store) ?? -9 },
  { id: "kind", score: (x) => sib(x.kind) ?? -9 },
  { id: "ranking+store", score: (x) => x.f.pace + (sib(x.store) ?? 0) },
  { id: "ranking+kind", score: (x) => x.f.pace + (sib(x.kind) ?? 0) },
  { id: "ranking+both", score: (x) => x.f.pace + (sib(x.store) ?? 0) + (sib(x.kind) ?? 0) },
  { id: "ranking-if-store", score: (x) => (sib(x.store) > 0 ? x.f.pace : x.f.pace - 1) },
  { id: "ranking-if-kind", score: (x) => (sib(x.kind) > 0 ? x.f.pace : x.f.pace - 1) },
  { id: "store-confirms", score: (x) => (x.store ? Math.min(x.f.pace, x.store.med) : x.f.pace - 1) },
  { id: "kind-confirms", score: (x) => (x.kind ? Math.min(x.f.pace, x.kind.med) : x.f.pace - 1) },
]);

/** The neighbours' pace on morning d: per store and per name, every listing first seen by d with a pace then. */
export function neighboursAt(pool = {}, items = {}, d, { promise = PROMISE } = {}) {
  const paces = new Map();
  const byStore = new Map();
  const byKind = new Map();
  for (const [id, e] of Object.entries(pool || {})) {
    if (!e || !DAY.test(String(e.first || "")) || e.first > d) continue;
    const f = richFeatures(items[id], d, { promise });
    if (!f || !Number.isFinite(f.pace)) continue;
    paces.set(id, f);
    if (e.shop) { const l = byStore.get(e.shop) || []; l.push(id); byStore.set(e.shop, l); }
    const k = freshPhrase(e.title || "");
    if (k) { const l = byKind.get(k) || []; l.push(id); byKind.set(k, l); }
  }
  return { paces, byStore, byKind };
}

const others = (list, id, paces, minSibs) => {
  if (!list) return null;
  const ps = list.filter((x) => x !== id).map((x) => paces.get(x).pace);
  return ps.length >= minSibs ? { med: median(ps), n: ps.length } : null;
};

/**
 * Every rule, morning by morning, horizon h: the pool is the listings first seen by d with a store id, a size
 * in [minO, maxO] and a reading at d + h; a hit is the radar's own line (radarBacktest.reached).
 */
export function edgeRun(pool = {}, items = {}, today, { h = 3, line = null, minO = null, maxO = Infinity, rules = EDGE, list = RULES, promise = PROMISE } = {}) {
  const ln = Number.isFinite(line) ? line : promise.chanceLine[h];
  const lo = Number.isFinite(minO) ? minO : promise.minOrders;
  const days = [...new Set(Object.values(items || {}).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))]
    .filter((d) => DAY.test(String(d)) && dayNum(d) >= dayNum(today) - rules.maxDays && dayNum(d) + h + 1 <= dayNum(today)).sort();
  const out = [];
  for (const d of days) {
    const nb = neighboursAt(pool, items, d, { promise });
    const rows = [];
    for (const [id, f] of nb.paces) {
      const e = pool[id];
      if (!e?.shop || f.o < lo || f.o > maxO) continue;
      const y = targetAt(items[id], dayStr(dayNum(d) + h), { rules: promise });
      if (!y) continue;
      rows.push({ id, f, store: others(nb.byStore.get(e.shop), id, nb.paces, rules.minSibs), kind: others(nb.byKind.get(freshPhrase(e.title || "")), id, nb.paces, rules.minSibs), hit: reached(f.o, y.v, ln) });
    }
    if (rows.length < rules.minPool) continue;
    const kk = Math.min(rules.k, Math.floor(rows.length / 5));
    const row = { d, n: rows.length, rate: rows.filter((r) => r.hit).length / rows.length, withStore: rows.filter((r) => r.store).length, withKind: rows.filter((r) => r.kind).length, v: {} };
    for (const r of list) {
      const s = rows.map((x) => ({ s: r.score(x), pace: x.f.pace, id: x.id, hit: x.hit }));
      const top = [...s].sort((a, b) => b.s - a.s || b.pace - a.pace || (a.id < b.id ? -1 : 1)).slice(0, kk);
      row.v[r.id] = { hits: top.filter((x) => x.hit).length, k: kk, auc: auc(s.map((x) => x.s), s.map((x) => (x.hit ? 1 : 0))) };
    }
    out.push(row);
  }
  return out;
}

/** Totals of a stretch of mornings per rule, and its mornings won/lost against the simple ranking. */
export function edgeTotals(rows = [], list = RULES) {
  return Object.fromEntries(list.map((r) => {
    const part = rows.filter((x) => x.v[r.id]);
    const of = part.reduce((s, x) => s + x.v[r.id].k, 0);
    const hits = part.reduce((s, x) => s + x.v[r.id].hits, 0);
    const aucs = part.map((x) => x.v[r.id].auc).filter((a) => a !== null);
    let wins = 0, losses = 0, ties = 0;
    for (const x of part) { const a = x.v[r.id].hits, b = x.v.ranking?.hits ?? 0; if (a > b) wins++; else if (a < b) losses++; else ties++; }
    return [r.id, { days: part.length, hits, of, rate: of ? Math.round((hits / of) * 1000) / 10 : null, auc: aucs.length ? Math.round((aucs.reduce((a, b) => a + b, 0) / aucs.length) * 1000) / 1000 : null, wins, losses, ties, p: signTest(wins, losses) }];
  }));
}

/** The walk-forward verdict: the best rule on the earlier half, and how it did on the later half. */
export function edgeVerdict(rows = [], list = RULES) {
  const half = Math.floor(rows.length / 2);
  const early = edgeTotals(rows.slice(0, half), list);
  const late = edgeTotals(rows.slice(half), list);
  const chosen = list.map((r) => r.id).filter((id) => id !== "ranking" && early[id].rate !== null)
    .sort((a, b) => early[b].rate - early[a].rate || (early[b].auc ?? 0) - (early[a].auc ?? 0) || (a < b ? -1 : 1))[0] || null;
  const c = chosen ? late[chosen] : null;
  const leads = !!c && c.rate !== null && late.ranking.rate !== null && c.rate > late.ranking.rate && c.wins > c.losses && c.p !== null && c.p <= 0.05;
  return { mornings: rows.length, early, late, chosen, leads, from: rows[0]?.d || null, to: rows[rows.length - 1]?.d || null, splitAt: rows[half]?.d || null };
}
