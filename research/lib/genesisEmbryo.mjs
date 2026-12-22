// 🌱 EXP-017, BEFORE THE RUN (22.12; the owner: "for every block find another, real way"). EXP-016 found the root of
// the loss: every rule names a winner only after its run began (3 to 5 of 53 on or before the first winning morning),
// and half the winning rows have no history. So this asks the question one step earlier, on the same memory, free:
// is a winner visible in the memory BEFORE it enters the pool (under 10 orders), and can its entry be called then?
// Research only, pure: no node module, no network; nothing of a radar, the hunter, the site or the archive changes.
// EXP-004..EXP-016 and every sealed forward sheet are not changed.
//
// THE PROTOCOL (research/experiments/EXP-017.json pins the hash of this block; written before it ran on real data):
//   Mornings     : EXP-011's: every memory day d whose d + 7 is in the memory; earlier half DEVELOPMENT, later half
//                  EVALUATION. This embryo pool and its outcome were never read before.
//   Visibility   : for each distinct EXP-004 winner of the evaluation half (first winning morning d0): was it read in
//                  the memory on any day before d0; on how many days; was any such reading under 10 orders. Counts.
//   Embryo pool  : listings read on d with 3 <= orders < 10 (below EXP-004's pool).
//   Outcome      : an on-time reading on d + 7 of 20 or more is a HIT (it entered the pool and doubled past its line);
//                  a reading under 20 is a MISS; no reading on d + 7 is UNREAD (never a hit, never a miss).
//   Baselines    : size (orders on d, descending), random (hash of d|id).
//   Contenders   : gain3   — orders(d) - orders(d-3) with d-3 read (0 counts), descending, ties by orders;
//                  newborn — first seen in the memory within the last 3 days, by orders descending.
//   Budget       : 20 names a morning for every list; 0 store calls.
//   Choice       : ONE contender on DEVELOPMENT (once per listing, >= 30 graded listings; a tie to gain3).
//   Decision     : on EVALUATION, once per listing, against `size`: LEADS_LOOK_BACK only with precision at least 1.2 x
//                  size's, one-sided Fisher p <= 0.05 and more mornings won than lost; BEHIND on the mirror; else
//                  NOT_PROVEN. Every table printed with a 95% Wilson interval, losers too.
//   The link     : of the evaluation half's distinct EXP-004 winners, how many the chosen embryo list named on a
//                  morning BEFORE the winner's first winning morning (EXP-016: 3 to 5 of 53 for the pool's rules, on or
//                  before). Reported as a count; it is a different outcome and is never added to a precision.
//   Limit        : a look back on about 46 days; a lead is exploratory; only a sealed forward test proves.

import { firstSeen, morning, signTest, WS } from "./winnerStudy.js";
import { fisherGreater } from "./genesisNext.mjs";
import { wilson } from "./genesisAutopsy.mjs";

export const GE = Object.freeze({ version: "genesis-embryo-1", lo: 3, hi: 10, line: 20, top: 20, minDev: 30, lift: 1.2, alpha: 0.05 });
export const LISTS = Object.freeze(["size", "random", "gain3", "newborn"]);
const DAY = 86_400_000;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
const fin = (v) => Number.isFinite(v);

/** The embryo lists of one morning (pure; reads only days <= d for the lists, d + 7 for the outcome). */
export function embryoMorning(byDay, d, first) {
  const o = byDay[d]?.o, T = addDays(d, WS.h), t = byDay[T]?.o;
  if (!o || !t) return null;
  const o3 = byDay[addDays(d, -3)]?.o;
  const rows = [];
  for (const [id, b] of Object.entries(o)) {
    if (!fin(b) || b < GE.lo || b >= GE.hi) continue;
    const y = t[id];
    const seen = first.get(id) || d;
    rows.push({ id, b, gain3: o3 && fin(o3[id]) ? b - o3[id] : null, newborn: seen >= addDays(d, -3), on: fin(y), win: fin(y) && y >= GE.line });
  }
  const take = (arr) => arr.slice(0, GE.top);
  const lists = {
    size: take([...rows].sort((a, b) => b.b - a.b || byId(a.id, b.id))),
    random: take([...rows].sort((a, b) => fnv(`${d}|${a.id}`) - fnv(`${d}|${b.id}`) || byId(a.id, b.id))),
    gain3: take(rows.filter((r) => r.gain3 != null && r.gain3 > 0).sort((a, b) => b.gain3 - a.gain3 || b.b - a.b || byId(a.id, b.id))),
    newborn: take(rows.filter((r) => r.newborn).sort((a, b) => b.b - a.b || byId(a.id, b.id))),
  };
  return { d, T, pool: rows.length, onTime: rows.filter((r) => r.on).length, hits: rows.filter((r) => r.win).length, lists };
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
export function embryo(byDay) {
  const days = Object.keys(byDay).sort();
  const first = firstSeen(byDay), memStart = days[0];
  const all = days.filter((d) => byDay[addDays(d, WS.h)]);
  const evals = [];
  const winnersOf = new Map();
  for (const d of all) {
    const m = morning(byDay, d, { first, memStart });
    const e = embryoMorning(byDay, d, first);
    if (!m || !e) continue;
    winnersOf.set(d, m.rows.filter((r) => r.obs === "ON_TIME" && r.win).map((r) => r.id));
    evals.push(e);
  }
  const half = Math.floor(evals.length / 2);
  const dev = evals.slice(0, half), test = evals.slice(half);
  const table = (l) => Object.fromEntries(LISTS.map((k) => [k, onceTable(l, k)]));
  const devT = table(dev), evalT = table(test);
  let chosen = null;
  for (const c of ["gain3", "newborn"]) { const t = devT[c]; if (t.listings < GE.minDev) continue; if (!chosen || t.precision > devT[chosen].precision) chosen = c; }

  // Visibility of the evaluation half's EXP-004 winners before their first winning morning.
  const firstWin = new Map();
  for (const e of test) for (const id of winnersOf.get(e.d) || []) if (!firstWin.has(id)) firstWin.set(id, e.d);
  let seenBefore = 0, under10 = 0; const hist = [];
  for (const [id, d0] of firstWin) {
    let n = 0, small = false;
    for (const d of days) { if (d >= d0) break; const v = byDay[d].o?.[id]; if (fin(v)) { n += 1; if (v < GE.hi) small = true; } }
    if (n) { seenBefore += 1; hist.push(n); } if (small) under10 += 1;
  }
  hist.sort((a, b) => a - b);
  // The link: winners named by an embryo list on a morning before their first winning morning (all mornings count).
  const link = Object.fromEntries(LISTS.map((k) => {
    let n = 0;
    for (const [id, d0] of firstWin) if (evals.some((e) => e.d < d0 && e.lists[k].some((p) => p.id === id))) n += 1;
    return [k, n];
  }));

  let decision = { chosen: null, verdict: "NOT_PROVEN", reason: "no contender reached 30 graded listings on development" };
  if (chosen) {
    const c = evalT[chosen], s = evalT.size;
    const dl = duel(test, chosen, "size");
    const lift = s.precision ? c.precision / s.precision : c.precision > 0 ? Infinity : null;
    const fisher = fisherGreater(c.hits, c.listings, s.hits, s.listings), back = fisherGreater(s.hits, s.listings, c.hits, c.listings);
    const leads = lift != null && lift >= GE.lift && fisher != null && fisher <= GE.alpha && dl.won > dl.lost;
    const behind = lift != null && lift <= 1 / GE.lift && back != null && back <= GE.alpha && dl.lost > dl.won;
    decision = { chosen, lift, fisher, duel: dl, verdict: leads ? "LEADS_LOOK_BACK" : behind ? "BEHIND" : "NOT_PROVEN" };
  }
  const sum = (l, k) => l.reduce((s, e) => s + e[k], 0);
  return {
    version: GE.version, mornings: evals.length,
    development: { from: dev[0]?.d ?? null, to: dev.at(-1)?.d ?? null, n: dev.length },
    evaluation: { from: test[0]?.d ?? null, to: test.at(-1)?.d ?? null, n: test.length },
    pool: { evaluationRows: sum(test, "pool"), onTime: sum(test, "onTime"), hits: sum(test, "hits") },
    developmentTable: devT, evaluationTable: evalT, decision,
    visibility: { winners: firstWin.size, seenBefore, under10, medianDaysRead: hist.length ? hist[Math.floor(hist.length / 2)] : null },
    link,
  };
}

const pct = (x) => (x == null ? "—" : `${(100 * x).toFixed(1)}%`);
/** Log lines (counts only; never an id). */
export function embryoLines(r) {
  const row = (t) => Object.entries(t).map(([k, v]) => `${k} ${v.hits}/${v.listings} ${pct(v.precision)}${v.interval ? ` [${pct(v.interval.lo)}, ${pct(v.interval.hi)}]` : ""}`).join(" · ");
  const d = r.decision, v = r.visibility;
  return [
    `genesis embryo ${r.version}: ${r.mornings} mornings · development ${r.development.from}…${r.development.to} (${r.development.n}) · evaluation ${r.evaluation.from}…${r.evaluation.to} (${r.evaluation.n}) · store calls 0`,
    `  EXP-017 visibility: of ${v.winners} distinct winners, read before the first winning morning ${v.seenBefore} (median ${v.medianDaysRead ?? "—"} days read) · read under 10 orders before it ${v.under10}`,
    `  EXP-017 embryo pool (evaluation): rows ${r.pool.evaluationRows} · on time ${r.pool.onTime} · hits ${r.pool.hits} (${pct(r.pool.onTime ? r.pool.hits / r.pool.onTime : null)})`,
    `  EXP-017 development (once per listing): ${row(r.developmentTable)}`,
    `  EXP-017 evaluation (once per listing): ${row(r.evaluationTable)}`,
    `  EXP-017 link: winners named before their first winning morning: ${Object.entries(r.link).map(([k, n]) => `${k} ${n}`).join(" · ")} of ${v.winners}`,
    d.chosen ? `  EXP-017 decision (look back): chosen on development ${d.chosen} · lift x${Number.isFinite(d.lift) ? d.lift.toFixed(2) : d.lift == null ? "—" : "inf"} against size · Fisher p ${d.fisher?.toFixed(4) ?? "—"} · mornings ${d.duel.won}-${d.duel.lost}-${d.duel.tied} (unread ${d.duel.unread}) → ${d.verdict}` : `  EXP-017 decision (look back): ${d.verdict} · ${d.reason}`,
  ];
}
