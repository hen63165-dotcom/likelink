// 🏁 The lead lab: who named the products that later took off first — the radar's doors upstream of the
// orders, or the simple ranking? (the owner, 5.12: "upgrade every layer… it has not been proven that it finds a
// product before everyone").
//
// The edge lab (edgeLab.js) showed that within days the simple ranking predicts continued growth best: it reads
// the orders as they move. The radar's claim is the other one — naming a thing BEFORE its orders move. This
// measures exactly that on the radar's own state, read only:
//   • a winner is a listing the radar first read under `from` orders in 30 days that later crossed `to`
//     (the day it crossed is its takeoff day T);
//   • the simple ranking "noticed" it the first morning it was in the ranking's top `k` (R);
//   • each door named it the first day the door named its name (its most specific two-word name, the same key
//     the cohort book and the hunter use): stores — the `stores`-th different store listing the name unsold
//     (prelaunch.json); creators — haul videos naming it (hauls.json); shops — new web shops' names holding it
//     (shop-words.json).
// It reports, per door, how many winners it named before T and before R and by how many days, and how often a
// name it named belonged to a winner at all against the share of every name in the pool (one-sided binomial):
// earliness without precision is noise.
// A look back, said as one, never a sealed result. The doors keep 21–28 days and the pool drops a listing 21
// days after it was last seen, so the oldest winners are missing for every side alike.
// Pure: no network, no file. It imports the radar's own helpers read only.
import { richFeatures } from "../../src/lib/growth/radarModels.js";
import { freshPhrase } from "../../src/lib/growth/freshRisers.js";
import { keyOf } from "../../src/lib/growth/beforeNoise.js";
import { storesByKey } from "./cohort.js";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAYMS = 86_400_000;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAYMS);
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export const LEAD = Object.freeze({ from: 100, to: 300, k: 20, minOrders: 10, stores: 3 });
export const DOORS = Object.freeze(["stores", "creators", "shops"]);

const clean = (s) => (Array.isArray(s) ? s : []).filter((r) => Array.isArray(r) && DAY.test(String(r[0])) && Number.isFinite(r[1])).sort((a, b) => (a[0] < b[0] ? -1 : 1));
export const nameOf = (title = "") => keyOf(freshPhrase(title) || "");

/** Per name: the first day each door named it (null when it never did). */
export function doorDays(state = {}, { lead = LEAD } = {}) {
  const out = new Map();
  const set = (k, door, d) => { if (!k || !DAY.test(String(d))) return; const e = out.get(k) || {}; if (!e[door] || d < e[door]) e[door] = d; out.set(k, e); };
  for (const [k, m] of storesByKey(state.prelaunch)) {
    const days = [...m.values()].sort();
    if (days.length >= lead.stores) set(k, "stores", days[lead.stores - 1]);
  }
  for (const [ph, per] of Object.entries(state.hauls || {})) {
    const k = keyOf(ph);
    for (const [d, ch] of Object.entries(per || {})) if (Array.isArray(ch) && ch.length) set(k, "creators", d);
  }
  for (const [w, per] of Object.entries(state.shopWords?.w || {})) {
    const k = keyOf(w);
    for (const [d, n] of Object.entries(per || {})) if (n > 0) set(k, "shops", d);
  }
  return out;
}

/** The winners: first read under `from`, later at or over `to`; T is the first reading at or over it. */
export function winnersOf(pool = {}, items = {}, { lead = LEAD } = {}) {
  const out = [];
  for (const [id, e] of Object.entries(pool || {})) {
    const rs = clean(items[id]);
    if (rs.length < 2 || rs[0][1] >= lead.from) continue;
    const t = rs.find((r) => r[1] >= lead.to);
    if (t) out.push({ id, key: nameOf(e?.title), T: t[0], first: rs[0][0] });
  }
  return out;
}

/** The first morning each listing stood in the simple ranking's top k (fastest weekly pace, ≥ minOrders). */
export function rankingDays(pool = {}, items = {}, { lead = LEAD } = {}) {
  const days = [...new Set(Object.keys(pool || {}).flatMap((id) => clean(items[id]).map((r) => r[0])))].sort();
  const first = new Map();
  for (const d of days) {
    const rows = [];
    for (const [id, e] of Object.entries(pool || {})) {
      if (!e || !DAY.test(String(e.first || "")) || e.first > d) continue;
      const f = richFeatures(items[id], d);
      if (f && f.o >= lead.minOrders && Number.isFinite(f.pace)) rows.push({ id, pace: f.pace });
    }
    rows.sort((a, b) => b.pace - a.pace || (a.id < b.id ? -1 : 1));
    for (const r of rows.slice(0, lead.k)) if (!first.has(r.id)) first.set(r.id, d);
  }
  return first;
}

/** P(X ≥ k) for X ~ Binomial(n, p). */
export function binomTail(k, n, p) {
  if (!n || k <= 0) return 1;
  if (p <= 0) return k > 0 ? 0 : 1;
  if (p >= 1) return 1;
  let lp = n * Math.log(1 - p);
  let tail = 0;
  for (let i = 0; i <= n; i++) {
    if (i > 0) lp += Math.log((n - i + 1) / i) + Math.log(p / (1 - p));
    if (i >= k) tail += Math.exp(lp);
  }
  return Math.min(1, tail);
}

/** The whole reading: winners, who named each first, and how precise each door's naming was. */
export function leadRun(state = {}, { lead = LEAD } = {}) {
  const pool = state.pool || {};
  const items = state.items || {};
  const doors = doorDays(state, { lead });
  const winners = winnersOf(pool, items, { lead });
  const ranked = rankingDays(pool, items, { lead });
  const winKeys = new Set(winners.map((w) => w.key).filter(Boolean));
  const poolKeys = new Set(Object.values(pool).map((e) => nameOf(e?.title)).filter(Boolean));
  const per = {};
  for (const door of DOORS) {
    const beforeT = [], beforeR = [];
    let named = 0;
    for (const w of winners) {
      const d = w.key ? doors.get(w.key)?.[door] : null;
      if (!d) continue;
      named++;
      if (d < w.T) beforeT.push(dayNum(w.T) - dayNum(d));
      const r = ranked.get(w.id);
      if (r && d < r) beforeR.push(dayNum(r) - dayNum(d));
    }
    // Precision: of the pool's names this door named at all, how many are a winner's name.
    const namedKeys = [...poolKeys].filter((k) => doors.get(k)?.[door]);
    const hits = namedKeys.filter((k) => winKeys.has(k)).length;
    const base = poolKeys.size ? winKeys.size / poolKeys.size : null;
    per[door] = { named, beforeT: beforeT.length, leadT: median(beforeT), beforeR: beforeR.length, leadR: median(beforeR),
      namesNamed: namedKeys.length, namesWon: hits, precisionPct: namedKeys.length ? Math.round((hits / namedKeys.length) * 1000) / 10 : null,
      basePct: base === null ? null : Math.round(base * 1000) / 10, p: namedKeys.length && base !== null ? binomTail(hits, namedKeys.length, base) : null };
  }
  const rankBeforeT = winners.map((w) => ({ r: ranked.get(w.id), T: w.T })).filter((x) => x.r && x.r < x.T).map((x) => dayNum(x.T) - dayNum(x.r));
  return { winners: winners.length, withName: winners.filter((w) => w.key).length, poolNames: poolKeys.size, winnerNames: winKeys.size,
    ranking: { caught: winners.filter((w) => ranked.has(w.id)).length, beforeT: rankBeforeT.length, leadT: median(rankBeforeT) }, doors: per };
}
