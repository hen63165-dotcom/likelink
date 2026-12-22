// EXP-020, THE MONTH (22.12; the owner: "find another method that really wins, without lying"). Every duel so far
// was graded at 3, 7 or 14 days, where the simple ranking (the fastest weekly pace) ties or wins: what grows now
// keeps growing for a few days. A shop or an importer acts on a longer clock: stock ordered today is sold about a
// month later. This asks the question at that clock, for the first time: after 28 days, does the fastest weekly
// pace still hold, or does steadier growth hold better? Research only, pure: no node module, no network; nothing
// of a radar, the hunter, the site or the archive changes; no earlier experiment or sealed sheet is changed.
//
// THE PROTOCOL (research/experiments/EXP-020.json pins the hash of this block; written before it ran on real data):
//   Mornings   : every memory day d whose d + 28 and d - 7 and d - 3 are in the memory; earlier half DEVELOPMENT,
//                later half EVALUATION. The 28-day outcome was never read before.
//   Pool       : listings read on d, d - 3 and d - 7 with 10 or more orders on d and 1 or more on d - 7.
//   Outcome    : an on-time reading on d + 28 at 1.5 x the orders of d or more is a HIT (the 30-day count is then
//                almost wholly new sales); a lower reading is a MISS; no reading on d + 28 is UNREAD (never counted).
//   Baselines  : rank (orders(d) / orders(d - 7), descending: the simple ranking), random (hash of d|id).
//   Contenders : steady — both halves grew (orders(d-3)/orders(d-7) >= 1.05 and orders(d)/orders(d-3) >= 1.05),
//                         ordered by the smaller of the two paces, descending;
//                calm   — weekly pace from 1.10 to 1.50, ordered by orders on d, descending.
//   Budget     : 20 names a morning for every list; ties by listing number; 0 store calls.
//   Choice     : ONE contender on DEVELOPMENT (once per listing, >= 30 graded listings; a tie to steady).
//   Decision   : on EVALUATION, once per listing, against `rank`: LEADS_LOOK_BACK only with precision at least
//                1.2 x rank's, one-sided Fisher p <= 0.05 and more mornings won than lost; BEHIND on the mirror;
//                else NOT_PROVEN. Every table is printed with a 95% Wilson interval, losers too.
//   Limit      : a look back on a short memory (few mornings have 28 days after them, and their windows overlap);
//                a lead is exploratory; only a sealed forward test proves.

import { signTest } from "./winnerStudy.js";
import { fisherGreater } from "./genesisNext.mjs";
import { wilson } from "./genesisAutopsy.mjs";

export const ML = Object.freeze({ version: "month-lab-1", h: 28, line: 1.5, minOrders: 10, top: 20, minDev: 30, lift: 1.2, alpha: 0.05, half: 1.05, calm: [1.1, 1.5] });
export const LISTS = Object.freeze(["rank", "random", "steady", "calm"]);
const DAY = 86_400_000;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
const fin = (v) => Number.isFinite(v);

/** One morning's lists (pure; the lists read only days <= d, the outcome reads d + 28). */
export function monthMorning(byDay, d) {
  const o = byDay[d]?.o, o3 = byDay[addDays(d, -3)]?.o, o7 = byDay[addDays(d, -7)]?.o, t = byDay[addDays(d, ML.h)]?.o;
  if (!o || !o3 || !o7 || !t) return null;
  const rows = [];
  for (const [id, b] of Object.entries(o)) {
    const a3 = o3[id], a7 = o7[id];
    if (!fin(b) || b < ML.minOrders || !fin(a3) || a3 < 1 || !fin(a7) || a7 < 1) continue;
    const y = t[id];
    rows.push({ id, b, pace: b / a7, early: a3 / a7, late: b / a3, on: fin(y), win: fin(y) && y >= ML.line * b });
  }
  const take = (arr) => arr.slice(0, ML.top);
  const lists = {
    rank: take([...rows].sort((x, y) => y.pace - x.pace || byId(x.id, y.id))),
    random: take([...rows].sort((x, y) => fnv(`${d}|${x.id}`) - fnv(`${d}|${y.id}`) || byId(x.id, y.id))),
    steady: take(rows.filter((r) => r.early >= ML.half && r.late >= ML.half).sort((x, y) => Math.min(y.early, y.late) - Math.min(x.early, x.late) || byId(x.id, y.id))),
    calm: take(rows.filter((r) => r.pace >= ML.calm[0] && r.pace <= ML.calm[1]).sort((x, y) => y.b - x.b || byId(x.id, y.id))),
  };
  return { d, pool: rows.length, onTime: rows.filter((r) => r.on).length, hits: rows.filter((r) => r.win).length, lists };
}

function onceTable(list, k) {
  const seen = new Map();
  for (const e of list) for (const p of e.lists[k]) if (p.on && !seen.has(p.id)) seen.set(p.id, p.win);
  const n = seen.size, h = [...seen.values()].filter(Boolean).length;
  return { listings: n, hits: h, precision: n ? h / n : null, interval: wilson(h, n) };
}
function duel(list, k, other) {
  let won = 0, lost = 0, tied = 0, unread = 0;
  for (const e of list) {
    const a = e.lists[k].filter((p) => p.on), b = e.lists[other].filter((p) => p.on);
    if (a.length < 10 || b.length < 10) { unread += 1; continue; }
    const pa = a.filter((p) => p.win).length / a.length, pb = b.filter((p) => p.win).length / b.length;
    if (pa > pb) won += 1; else if (pa < pb) lost += 1; else tied += 1;
  }
  return { won, lost, tied, unread, p: signTest(won, lost) };
}

/** The whole look back (pure). */
export function monthLab(byDay) {
  const evals = Object.keys(byDay).sort().map((d) => monthMorning(byDay, d)).filter(Boolean);
  const half = Math.floor(evals.length / 2);
  const dev = evals.slice(0, half), test = evals.slice(half);
  const table = (l) => Object.fromEntries(LISTS.map((k) => [k, onceTable(l, k)]));
  const devT = table(dev), evalT = table(test);
  let chosen = null;
  for (const c of ["steady", "calm"]) { const t = devT[c]; if (t.listings < ML.minDev) continue; if (!chosen || t.precision > devT[chosen].precision) chosen = c; }
  let decision = { chosen: null, verdict: "NOT_PROVEN", reason: "no contender reached 30 graded listings on development" };
  if (chosen) {
    const c = evalT[chosen], s = evalT.rank, dl = duel(test, chosen, "rank");
    const lift = s.precision ? c.precision / s.precision : c.precision > 0 ? Infinity : null;
    const fisher = fisherGreater(c.hits, c.listings, s.hits, s.listings), back = fisherGreater(s.hits, s.listings, c.hits, c.listings);
    const leads = lift != null && lift >= ML.lift && fisher != null && fisher <= ML.alpha && dl.won > dl.lost;
    const behind = lift != null && lift <= 1 / ML.lift && back != null && back <= ML.alpha && dl.lost > dl.won;
    decision = { chosen, lift, fisher, duel: dl, verdict: leads ? "LEADS_LOOK_BACK" : behind ? "BEHIND" : "NOT_PROVEN" };
  }
  const sum = (l, k) => l.reduce((s, e) => s + e[k], 0);
  return {
    version: ML.version, mornings: evals.length,
    development: { from: dev[0]?.d ?? null, to: dev.at(-1)?.d ?? null, n: dev.length },
    evaluation: { from: test[0]?.d ?? null, to: test.at(-1)?.d ?? null, n: test.length },
    pool: { evaluationRows: sum(test, "pool"), onTime: sum(test, "onTime"), hits: sum(test, "hits") },
    developmentTable: devT, evaluationTable: evalT, decision,
  };
}

const pct = (x) => (x == null ? "-" : `${(100 * x).toFixed(1)}%`);
export function monthLines(r) {
  const row = (t) => LISTS.map((k) => `${k} ${t[k].hits}/${t[k].listings} ${pct(t[k].precision)} [${pct(t[k].interval?.[0] ?? t[k].interval?.lo)}, ${pct(t[k].interval?.[1] ?? t[k].interval?.hi)}]`).join(" | ");
  const d = r.decision;
  return [
    `EXP-020 the month (${ML.h} days, x${ML.line}): mornings ${r.mornings}; development ${r.development.from}..${r.development.to} (${r.development.n}), evaluation ${r.evaluation.from}..${r.evaluation.to} (${r.evaluation.n})`,
    `  evaluation pool: ${r.pool.evaluationRows} rows, ${r.pool.onTime} on time, ${r.pool.hits} hits (${pct(r.pool.onTime ? r.pool.hits / r.pool.onTime : null)})`,
    `  development, once per listing: ${row(r.developmentTable)}`,
    `  evaluation, once per listing:  ${row(r.evaluationTable)}`,
    d.chosen ? `  decision: chosen ${d.chosen}; lift x${d.lift == null ? "-" : Number(d.lift).toFixed(2)}; Fisher p ${d.fisher == null ? "-" : d.fisher.toFixed(4)}; mornings ${d.duel.won}-${d.duel.lost}-${d.duel.tied} (${d.duel.unread} unread): ${d.verdict}` : `  decision: ${d.verdict} (${d.reason})`,
  ];
}
