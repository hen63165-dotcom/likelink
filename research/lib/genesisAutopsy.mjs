// 🔬 EXP-016, THE GENESIS AUTOPSY (21.12; the owner: "study every wrong decision of GENESIS against the methods that
// beat it; find the root of the failure; test alternative mathematical, deterministic methods; check whether the simple
// method wins because the complex system adds noise; before and after, losses included; never a victory that is not
// proven"). Research only, pure: no node module, no network; nothing of a radar, the hunter, the site or the archive
// reads it or changes. It reuses EXP-004's morning and outcome and EXP-011's features (genesisNext.nextLists).
// EXP-009..EXP-014 and every sealed forward sheet are not changed.
//
// THE PROTOCOL (research/experiments/EXP-016.json pins the hash of this block; written before any EXP-016 contender
// was run on real data):
//   Mornings     : as EXP-011: every memory day d whose d + 7 is in the memory; earlier half DEVELOPMENT, later half
//                  EVALUATION. Known limit, said first: this evaluation half was already read for EXP-009, EXP-010 and
//                  EXP-011's contenders. A lead here is LEADS_LOOK_BACK, exploratory; only a sealed forward test proves.
//   Pool, outcome: EXP-004's (>= 10 orders on d; an on-time reading on d + 7 that doubled and added an order is a HIT;
//                  late or missing is UNREAD, never a hit, never a miss). 20 names a morning. 0 store calls.
//   Baselines    : momentum3 (rate3 descending, the simple method that beat GENESIS), radar (pace7 descending), random.
//   Root cause   : (a) where the hits live: the evaluation pool's on-time rows by base bucket x rate3 bucket, hits and
//                  rows; (b) the ceiling: per morning min(20, winners in the pool), summed (the best any 20 could do);
//                  (c) recall: of the distinct winning listings, how many each method ever named, and how many on or
//                  before the listing's first winning morning; (d) EXP-009's own lists: picks only GENESIS named
//                  against picks only momentum named, hits and graded.
//   The window   : the store's count is a 30-day sum, so doubling in 7 days needs the next 7 days' new orders to reach
//                  the whole count (minus what leaves the window). The contenders below test that reading.
//   Contenders   : linear — v = (b - b3)/3 > 0; margin (7v - b) / sqrt(7v * 10/3), descending (will the present
//                           daily pace, kept flat, carry the count to double; in counting-noise units);
//                  kin    — linear with the listing's own acceleration: vp = (b3 - b10)/7 when read, a = (v - vp)/5,
//                           gain = 7v + 0.25 * 49 * max(a, 0); margin (gain - b) / sqrt(gain * 10/3);
//                  shrunk — ln((b + 5)/(b3 + 5))/3, descending (momentum3 with small counts pulled toward zero);
//                  vote   — the sum of the listing's ranks by rate3 and by pace7 (both read), ascending;
//                  ladder — a walk-forward logistic (EXP-011's fit, trained only on outcomes dated before d) on nested
//                           feature sets: L1 [has3, rate3]; L2 + [lnb]; L3 + [has7, lnPace7]; L4 every EXP-011 feature.
//                           If L1 is not beaten by L2..L4, the added features carry no information here.
//   Choice       : ONE contender, on DEVELOPMENT only: the best once-per-listing precision among those with >= 30
//                  graded listings; a tie goes to the earlier in the order linear, kin, shrunk, vote, L1, L2, L3, L4.
//   Decision     : on EVALUATION, once per listing, against momentum3: LEADS_LOOK_BACK only when its precision is at
//                  least 1.2 x momentum3's, one-sided Fisher p <= 0.05, AND it won more mornings than it lost; BEHIND
//                  when momentum3 meets the same against it; otherwise NOT_PROVEN. Every contender's table is printed,
//                  the losers too, with a 95% Wilson interval. Nothing here changes a forward sheet; a forward test of
//                  the chosen contender starts only with the owner's yes.

import { firstSeen, WS } from "./winnerStudy.js";
import { nextLists, fitLogistic, capTrain, once, morningDuel, fisherGreater, FEATURES } from "./genesisNext.mjs";

export const GA = Object.freeze({ version: "genesis-autopsy-1", top: 20, minDev: 30, lift: 1.2, alpha: 0.05, minPos: 20 });
export const ORDER = Object.freeze(["linear", "kin", "shrunk", "vote", "L1", "L2", "L3", "L4"]);
export const LADDER = Object.freeze({
  L1: ["has3", "rate3"],
  L2: ["has3", "rate3", "lnb"],
  L3: ["has3", "rate3", "lnb", "has7", "lnPace7"],
  L4: [...FEATURES],
});
const DAY = 86_400_000;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** The deterministic scores of one listing from its own features (pure). null = the contender does not rank it. */
export function scoresOf(f) {
  const out = { linear: null, kin: null, shrunk: null };
  if (f.b == null || f.b3 == null) return out;
  const v = (f.b - f.b3) / 3;
  out.shrunk = Math.log((f.b + 5) / (f.b3 + 5)) / 3;
  if (v > 0) {
    out.linear = (7 * v - f.b) / Math.sqrt((7 * v * 10) / 3);
    let gain = 7 * v;
    if (f.b10 != null) { const a = (v - (f.b3 - f.b10) / 7) / 5; gain += 0.25 * 49 * Math.max(a, 0); }
    out.kin = (gain - f.b) / Math.sqrt((gain * 10) / 3);
  }
  return out;
}

/** 95% Wilson interval of a share (pure). */
export function wilson(h, n) {
  if (!n) return null;
  const z = 1.96, p = h / n, den = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / den, half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return { lo: Math.max(0, mid - half), hi: Math.min(1, mid + half) };
}

const BASE_B = [[10, 19], [20, 49], [50, 199], [200, Infinity]];
const RATE_B = [[-Infinity, 0], [0, 0.05], [0.05, 0.1], [0.1, 0.2], [0.2, Infinity]];
const bucket = (edges, v) => edges.findIndex(([lo, hi]) => v > lo - 1e-12 && v <= hi) ;
const baseBucket = (b) => BASE_B.findIndex(([lo, hi]) => b >= lo && b <= hi);
const rateBucket = (r) => (r == null ? -1 : r <= 0 ? 0 : bucket(RATE_B.slice(1), r) + 1);

/** The lists of one morning (pure; training rows are outcomes dated before d only). */
export function autopsyLists(byDay, d, { first, memStart, train = [] } = {}) {
  const L = nextLists(byDay, d, { first, memStart, train: [] });
  if (!L) return null;
  const rows = L.rows.map((r) => ({ ...r, s: scoresOf(r.f) }));
  const take = (arr) => arr.slice(0, GA.top).map((r) => r.id);
  const desc = (arr, key) => [...arr].sort((a, b) => key(b) - key(a) || b.base - a.base || byId(a.id, b.id));
  const lists = { momentum3: L.lists.momentum3, radar: L.lists.radar, random: L.lists.random };
  for (const k of ["linear", "kin", "shrunk"]) lists[k] = take(desc(rows.filter((r) => r.s[k] != null), (r) => r.s[k]));
  const both = rows.filter((r) => r.f.rate3 != null && r.f.pace7 != null);
  const rk = (key) => new Map(desc(both, key).map((r, i) => [r.id, i]));
  const r3 = rk((r) => r.f.rate3), r7 = rk((r) => r.f.pace7);
  lists.vote = take([...both].sort((a, b) => r3.get(a.id) + r7.get(a.id) - (r3.get(b.id) + r7.get(b.id)) || byId(a.id, b.id)));
  const pos = train.reduce((s, r) => s + r.y, 0);
  for (const [name, cols] of Object.entries(LADDER)) {
    if (pos < GA.minPos || train.length - pos < GA.minPos) { lists[name] = null; continue; }
    const idx = cols.map((c) => FEATURES.indexOf(c));
    const fit = fitLogistic(train.map((r) => idx.map((i) => r.x[i])), train.map((r) => r.y));
    lists[name] = fit ? take(desc(rows, (r) => fit(idx.map((i) => r.x[i])))) : null;
  }
  return { m: L.m, rows, lists };
}

const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };

/** The whole look back (pure). `challengeEvals` = EXP-009's evals (lists + grades), for root cause (d) only. */
export function autopsy(byDay, { challengeEvals = [] } = {}) {
  const days = Object.keys(byDay).sort();
  const first = firstSeen(byDay), memStart = days[0];
  const all = days.filter((d) => byDay[addDays(d, WS.h)]);
  const evals = [], train = [], pending = [];
  for (const d of all) {
    for (const p of pending.filter((x) => x.T < d)) { train.push(...p.rows); pending.splice(pending.indexOf(p), 1); }
    const L = autopsyLists(byDay, d, { first, memStart, train: capTrain(train) });
    if (!L) continue;
    pending.push({ T: L.m.T, rows: L.rows.filter((r) => r.obs === "ON_TIME").map((r) => ({ x: r.x, y: r.win ? 1 : 0, h: fnv(`${d}|${r.id}`), T: L.m.T })) });
    const rowOf = new Map(L.rows.map((r) => [r.id, r]));
    const picks = {};
    for (const [k, ids] of Object.entries(L.lists)) picks[k] = ids ? ids.map((id) => { const r = rowOf.get(id); return { id, on: r.obs === "ON_TIME", win: r.obs === "ON_TIME" && r.win, added: r.obs === "ON_TIME" ? r.y - r.base : null, price: r.f.price }; }) : null;
    const on = L.rows.filter((r) => r.obs === "ON_TIME");
    const cells = {};
    for (const r of on) { const k = `${baseBucket(r.base)}|${rateBucket(r.f.rate3)}`; const c = (cells[k] ||= { rows: 0, hits: 0 }); c.rows += 1; if (r.win) c.hits += 1; }
    evals.push({ d, picks, cells, winners: on.filter((r) => r.win).map((r) => r.id), pool: L.rows.length, onTime: on.length });
  }
  const half = Math.floor(evals.length / 2);
  const dev = evals.slice(0, half), test = evals.slice(half);
  const keys = ["momentum3", "radar", "random", ...ORDER];
  const table = (list) => Object.fromEntries(keys.map((k) => { const t = once(list, k); return [k, { listings: t.listings, hits: t.hits, precision: t.precision, interval: wilson(t.hits, t.listings), repeat: t.repeat }]; }));
  const devT = table(dev), evalT = table(test);
  let chosen = null;
  for (const c of ORDER) { const t = devT[c]; if (t.listings < GA.minDev) continue; if (!chosen || t.precision > devT[chosen].precision) chosen = c; }

  // Root cause (a): where the hits live, on evaluation.
  const cells = {};
  for (const e of test) for (const [k, c] of Object.entries(e.cells)) { const x = (cells[k] ||= { rows: 0, hits: 0 }); x.rows += c.rows; x.hits += c.hits; }
  // (b) the ceiling.
  const ceiling = test.reduce((s, e) => s + Math.min(GA.top, e.winners.length), 0);
  const picksTotal = test.length * GA.top;
  // (c) recall of distinct winners, and named on or before the first winning morning.
  const firstWin = new Map();
  for (const e of test) for (const id of e.winners) if (!firstWin.has(id)) firstWin.set(id, e.d);
  const recall = Object.fromEntries(keys.map((k) => {
    const firstNamed = new Map();
    for (const e of test) for (const p of e.picks[k] || []) if (!firstNamed.has(p.id)) firstNamed.set(p.id, e.d);
    let named = 0, early = 0;
    for (const [id, d] of firstWin) { const n = firstNamed.get(id); if (n) { named += 1; if (n <= d) early += 1; } }
    return [k, { winners: firstWin.size, named, onOrBeforeFirstWin: early }];
  }));
  // (d) EXP-009's own lists: genesis-only against momentum-only picks, on its evaluation mornings.
  const inTest = new Set(test.map((e) => e.d));
  const only = { genesis: { graded: 0, hits: 0 }, momentum: { graded: 0, hits: 0 }, shared: { graded: 0, hits: 0 } };
  for (const e of challengeEvals) {
    if (!inTest.has(e.d) || !e.lists?.genesis || !e.lists?.momentum) continue;
    const G = new Set(e.lists.genesis), M = new Set(e.lists.momentum);
    const gg = new Set(e.grades.genesis.gradedIds), gh = new Set(e.grades.genesis.hitIds), mg = new Set(e.grades.momentum.gradedIds), mh = new Set(e.grades.momentum.hitIds);
    for (const id of G) { const side = M.has(id) ? only.shared : only.genesis; if (gg.has(id)) { side.graded += 1; if (gh.has(id)) side.hits += 1; } }
    for (const id of M) if (!G.has(id) && mg.has(id)) { only.momentum.graded += 1; if (mh.has(id)) only.momentum.hits += 1; }
  }

  let decision = { chosen: null, verdict: "NOT_PROVEN", reason: "no contender reached 30 graded listings on development" };
  if (chosen) {
    const c = evalT[chosen], m = evalT.momentum3;
    const duel = morningDuel(test, chosen, "momentum3");
    const lift = m.precision ? c.precision / m.precision : null;
    const fisher = fisherGreater(c.hits, c.listings, m.hits, m.listings);
    const back = fisherGreater(m.hits, m.listings, c.hits, c.listings);
    const leads = lift != null && lift >= GA.lift && fisher != null && fisher <= GA.alpha && duel.won > duel.lost;
    const behind = lift != null && lift <= 1 / GA.lift && back != null && back <= GA.alpha && duel.lost > duel.won;
    decision = { chosen, lift, fisher, duel, verdict: leads ? "LEADS_LOOK_BACK" : behind ? "BEHIND" : "NOT_PROVEN" };
  }
  return {
    version: GA.version, mornings: evals.length,
    development: { from: dev[0]?.d ?? null, to: dev.at(-1)?.d ?? null, n: dev.length },
    evaluation: { from: test[0]?.d ?? null, to: test.at(-1)?.d ?? null, n: test.length },
    developmentTable: devT, evaluationTable: evalT, decision,
    rootCause: { cells, ceiling: { best: ceiling, picks: picksTotal, share: picksTotal ? ceiling / picksTotal : null }, recall, exp009Only: only },
  };
}

const pct = (x) => (x == null ? "—" : `${(100 * x).toFixed(1)}%`);
/** Log lines (counts only; never an id or a name). */
export function autopsyLines(r) {
  const row = (t) => Object.entries(t).map(([k, v]) => `${k} ${v.hits}/${v.listings} ${pct(v.precision)}${v.interval ? ` [${pct(v.interval.lo)}, ${pct(v.interval.hi)}]` : ""}`).join(" · ");
  const L = [];
  L.push(`genesis autopsy ${r.version}: ${r.mornings} mornings · development ${r.development.from}…${r.development.to} (${r.development.n}) · evaluation ${r.evaluation.from}…${r.evaluation.to} (${r.evaluation.n}) · store calls 0`);
  L.push(`  EXP-016 development (once per listing): ${row(r.developmentTable)}`);
  L.push(`  EXP-016 evaluation (once per listing): ${row(r.evaluationTable)}`);
  const c = r.rootCause;
  L.push(`  EXP-016 root cause (a) hits by base x rate3 (evaluation, on-time rows): ${Object.entries(c.cells).sort().map(([k, v]) => `[${k}] ${v.hits}/${v.rows}`).join(" ")}`);
  L.push(`  EXP-016 root cause (b) ceiling: the best any 20 could do ${c.ceiling.best}/${c.ceiling.picks} (${pct(c.ceiling.share)})`);
  L.push(`  EXP-016 root cause (c) recall of ${Object.values(c.recall)[0]?.winners ?? 0} distinct winners: ${Object.entries(c.recall).map(([k, v]) => `${k} named ${v.named}, on or before the first winning morning ${v.onOrBeforeFirstWin}`).join(" · ")}`);
  L.push(`  EXP-016 root cause (d) EXP-009 lists: only GENESIS ${c.exp009Only.genesis.hits}/${c.exp009Only.genesis.graded} · only momentum ${c.exp009Only.momentum.hits}/${c.exp009Only.momentum.graded} · shared ${c.exp009Only.shared.hits}/${c.exp009Only.shared.graded}`);
  const d = r.decision;
  L.push(d.chosen ? `  EXP-016 decision (look back): chosen on development ${d.chosen} · lift x${d.lift?.toFixed(2) ?? "—"} against momentum3 · Fisher p ${d.fisher?.toFixed(4) ?? "—"} · mornings ${d.duel.won}-${d.duel.lost}-${d.duel.tied} (unread ${d.duel.unread}) → ${d.verdict}` : `  EXP-016 decision (look back): ${d.verdict} · ${d.reason}`);
  return L;
}
