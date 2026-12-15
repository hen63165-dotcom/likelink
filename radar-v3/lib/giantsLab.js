// 🏛️ The giants lab: does uniting every giant's lens beat the simple ranking, on the radar's own past mornings?
// (the owner, 5.12: "I am sure you can check, combine, unite and find the method nobody found, that beats everyone
// in the world… I am waiting for you to check, execute and update"). The early race measures the lens council
// forward and its first grades are a week away; this asks the same question of the history the radar already has,
// read only, a look back, never a sealed result.
//
// Written before its first run, and never moved after it:
//   • the mornings: every morning read in the last `maxDays` whose line closed by today; the earlier half and the
//     later half printed apart; the verdict is read on the LATER half only.
//   • two questions:
//       pool  — the whole pool (≥ 10 orders, a measured pace, no holiday listing), 20 picks a morning, the sealed
//               duel's lines: 3 days +10% and 7 days +25%. The question "does it beat the simple ranking?"
//       early — the early names only (new, at most 3 stores of the pool listing the name: raceLab's proxy for "the
//               market is open"), 5 picks a morning, 3 days +10% and 7 days doubled. The question "early AND right".
//   • the contenders, every one reading only what was known that morning:
//       rank    — the simple ranking: the fastest weekly pace (the yardstick).
//       council — the lens council: each lens's vote weighted by its lift, the pace breaking ties.
//       fusion  — momentum × the giants: the pace, multiplied for every lens that voted for the name by that lens's
//                 lift (the strongest signal first, each other giant's lens adjusting it by its own record).
//       eb      — the pace shrunk toward the pool: log((now + 10) / (a week ago + 10)) per day, the counting noise of
//                 small listings damped (empirical-Bayes smoothing, the textbook fix for ranking small counts).
//   • the lenses replayable from the radar's dated memory (lenses.js): momentum (the morning's fastest tenth),
//     microtest (new, the week's and the last three days' pace both above zero), creators (a haul video named it in
//     the 14 days before the morning), sellers (stores first listing it unsold, or a new web shop, in the 7 days
//     before), open (the radar's own listing count for the name, read within the 7 days before, at most 500; unread
//     is never a vote). firstSigns and ads were not read in the past and are left out.
//   • a lens's lift: its hit share with its vote against without it, Beta-smoothed, on the rows of mornings whose
//     outcome was known by that morning (the morning + its line ≤ this morning), 1 until it has 10 hits' worth of
//     rows on each side, clamped 0–3. No morning sees its own future.
//   • the verdict per contender, on the later half: its hits against the ranking's on the same mornings — more
//     mornings won than lost with a two-sided sign test p ≤ 0.05 AND more hits = LEADS. Otherwise it is printed as
//     it is, a loss included.
// Honest limits: the radar's memory files keep about three weeks, so older mornings read fewer creators, sellers and
// open names (a lens that could not read votes 0 for creators and sellers, which only lowers those lenses); and a
// look back on a few weeks is evidence, never a proof: the sealed forward race decides.
// Pure: no network, no file.
import { PROMISE, targetAt } from "../../src/lib/growth/radarPromise.js";
import { richFeatures } from "../../src/lib/growth/radarModels.js";
import { reached, signTest } from "../../src/lib/growth/radarBacktest.js";
import { isSeasonal } from "../../src/lib/growth/freshRisers.js";
import { keyOf } from "../../src/lib/growth/beforeNoise.js";
import { sellersByName } from "./raceLab.js";

const DAYMS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAYMS);
const dayStr = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);
const clean = (s) => (Array.isArray(s) ? s : []).filter((r) => Array.isArray(r) && DAY.test(String(r[0])) && Number.isFinite(r[1])).sort((a, b) => (a[0] < b[0] ? -1 : 1));
const r1 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);

export const GIANTS_LAB = Object.freeze({
  maxDays: 35,
  minOrders: 10,
  newBelow: 100,
  maxSellers: 3,
  momentumTop: 0.1,
  creatorsDays: 14,
  sellersDays: 7,
  memDays: 7,
  openSimilar: 500,
  ready: 10,
  maxLift: 3,
  ebPrior: 10,
  p: 0.05,
  questions: Object.freeze([
    Object.freeze({ id: "pool", k: 20, early: false, lines: Object.freeze([Object.freeze({ h: 3, line: 10 }), Object.freeze({ h: 7, line: 25 })]) }),
    Object.freeze({ id: "early", k: 5, early: true, lines: Object.freeze([Object.freeze({ h: 3, line: 10 }), Object.freeze({ h: 7, line: 100 })]) }),
  ]),
});
export const GIANT_LENSES = Object.freeze(["momentum", "microtest", "creators", "sellers", "open"]);
export const CONTENDERS = Object.freeze(["rank", "council", "fusion", "eb", "stack", "blend", "agree"]);
// 🔗 The fusion and the summed votes together (added 5.12 night, before their first run; the owner: "combine the
// fusion and the summed votes together, smartly, above everyone"), three ways, each reading only what was known:
//   • stack — stacked generalization: a logistic model learned every morning only from the outcomes known by then,
//     on the pace, the three days' pace, the size and every lens's vote (the votes' weights learned, never set);
//   • blend — the two orders averaged: each name's place in the fusion's order and in the summed votes' order;
//   • agree — consensus first: the names both orders put in their top 2k, in the fusion's order, then the rest.
// Choosing the best of many on the same mornings would flatter it, so the verdict chooses ONE contender on the
// earlier half and grades only that one on the later half (the race lab's rule).

/** The radar's dated memory, read as of morning d: creators' names, sellers' names and the newest listing count per name. */
export function memoryAt(state = {}, d, { lab = GIANTS_LAB } = {}) {
  const creators = new Set();
  const cFrom = dayStr(dayNum(d) - lab.creatorsDays);
  for (const [phrase, days] of Object.entries(state.hauls || {})) {
    const k = keyOf(phrase);
    if (k && Object.entries(days || {}).some(([x, ch]) => x > cFrom && x <= d && Array.isArray(ch) && ch.length)) creators.add(k);
  }
  const sellers = new Set();
  const sFrom = dayStr(dayNum(d) - lab.sellersDays);
  for (const [k, per] of Object.entries(state.noise?.sig || {})) {
    if (["prelaunch", "shops"].some((door) => { const f = String(per?.[door]?.first || ""); return DAY.test(f) && f > sFrom && f <= d; })) sellers.add(k);
  }
  const listings = new Map();
  const mFrom = dayStr(dayNum(d) - lab.memDays);
  for (const [k, v] of Object.entries(state.window?.hist || {})) {
    if (!/^p:/.test(k) || !Array.isArray(v?.r)) continue;
    const last = clean(v.r).filter((x) => x[0] >= mFrom && x[0] <= d).pop();
    const key = keyOf(k.slice(2).split("+").join(" "));
    if (last && key && (!listings.has(key) || listings.get(key)[0] < last[0])) listings.set(key, last);
  }
  return { creators, sellers, listings };
}

/** Every testable listing of morning d with its features, its name, whether it is early, and its lens votes. */
export function giantsRows(state = {}, d, names, { lab = GIANTS_LAB, promise = PROMISE } = {}) {
  const rows = [];
  for (const [id, e] of Object.entries(state.pool || {})) {
    if (!e || !DAY.test(String(e.first || "")) || e.first > d || isSeasonal(e.title)) continue;
    const f = richFeatures(state.items?.[id], d, { promise });
    if (!f || f.o < lab.minOrders || !Number.isFinite(f.pace)) continue;
    const first = clean(state.items?.[id])[0];
    const key = names.nameOf.get(id) || null;
    const isNew = Boolean(first && first[1] < lab.newBelow);
    rows.push({ id, f, key, isNew, early: isNew && Boolean(key) && names.sellersAt(key, d) <= lab.maxSellers });
  }
  const paces = rows.map((r) => r.f.pace).sort((a, b) => b - a);
  const cut = paces.length ? paces[Math.max(0, Math.ceil(paces.length * lab.momentumTop) - 1)] : Infinity;
  const mem = memoryAt(state, d, { lab });
  for (const r of rows) {
    const seen = r.key ? mem.listings.get(r.key) : null;
    r.lens = {
      momentum: r.f.pace > 0 && r.f.pace >= cut ? 1 : 0,
      microtest: r.isNew && r.f.pace > 0 && r.f.pace3 > 0 ? 1 : 0,
      creators: r.key ? (mem.creators.has(r.key) ? 1 : 0) : null,
      sellers: r.key ? (mem.sellers.has(r.key) ? 1 : 0) : null,
      open: seen ? (seen[1] <= lab.openSimilar ? 1 : 0) : null,
    };
    // Empirical-Bayes smoothed pace: the counts behind the weekly pace, both pulled toward the prior.
    const before = Math.max(0, (r.f.o + 1) / Math.exp(r.f.pace * 7) - 1);
    r.eb = Math.log((r.f.o + lab.ebPrior) / (before + lab.ebPrior)) / 7;
  }
  return rows;
}

/** Each lens's lift from rows whose outcome is known: { lens: lift }, 1 until ready. */
export function liftsOf(known = [], { lab = GIANTS_LAB } = {}) {
  const out = {};
  for (const l of GIANT_LENSES) {
    let wn = 0, wh = 0, on = 0, oh = 0;
    for (const r of known) {
      const v = r.lens?.[l];
      if (v === 1) { wn++; if (r.hit) wh++; } else if (v === 0) { on++; if (r.hit) oh++; }
    }
    if (wn < lab.ready || on < lab.ready) { out[l] = 1; continue; }
    const lift = ((wh + 1) / (wn + 2)) / ((oh + 1) / (on + 2));
    out[l] = Math.round(Math.min(lab.maxLift, Math.max(0, lift)) * 1000) / 1000;
  }
  return out;
}

/** A row's features for the stacked model: the pace, the three days' pace, the size and every lens's vote. */
export function stackFeatures(r) {
  const v = r.lens || {};
  return [1, r.f.pace * 7, r.f.pace3 * 3, Math.log1p(Math.max(0, r.f.o)) / 5, v.momentum === 1 ? 1 : 0, v.microtest === 1 ? 1 : 0, v.creators === 1 ? 1 : 0, v.sellers === 1 ? 1 : 0, v.open === 1 ? 1 : 0, v.open === null || v.open === undefined ? 0 : 1];
}

/**
 * A logistic model by Newton's method with an L2 penalty (no intercept penalty), on rows { x, hit }. Null below
 * `minRows` rows or `minHits` hits: then the pace alone orders.
 */
export function fitStack(rows = [], { l2 = 1, iters = 8, minRows = 200, minHits = 10 } = {}) {
  const hits = rows.filter((r) => r.hit).length;
  if (rows.length < minRows || hits < minHits || hits === rows.length) return null;
  const k = rows[0].x.length;
  let b = new Array(k).fill(0);
  for (let it = 0; it < iters; it++) {
    const g = new Array(k).fill(0);
    const H = Array.from({ length: k }, () => new Array(k).fill(0));
    for (const r of rows) {
      let z = 0;
      for (let j = 0; j < k; j++) z += b[j] * r.x[j];
      const p = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
      const e = (r.hit ? 1 : 0) - p;
      const w = Math.max(p * (1 - p), 1e-6);
      for (let j = 0; j < k; j++) { g[j] += e * r.x[j]; for (let m = j; m < k; m++) H[j][m] += w * r.x[j] * r.x[m]; }
    }
    for (let j = 0; j < k; j++) { for (let m = 0; m < j; m++) H[j][m] = H[m][j]; if (j > 0) { g[j] -= l2 * b[j]; H[j][j] += l2; } }
    const step = solve(H, g);
    if (!step) break;
    b = b.map((x, j) => x + step[j]);
    if (step.every((x) => Math.abs(x) < 1e-6)) break;
  }
  return b.every(Number.isFinite) ? b : null;
}
function solve(A, y) {
  const n = y.length;
  const M = A.map((row, i) => [...row, y[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

export const SCORES = {
  rank: (r) => r.f.pace,
  council: (r, w) => GIANT_LENSES.reduce((s, l) => s + (r.lens[l] === 1 ? w[l] : 0), 0) * 10 + r.f.pace,
  fusion: (r, w) => { const m = GIANT_LENSES.reduce((p, l) => p * (r.lens[l] === 1 ? w[l] : 1), 1); return r.f.pace > 0 ? r.f.pace * m : r.f.pace; },
  eb: (r) => r.eb,
  stack: (r, w, ctx) => { if (!ctx?.model) return r.f.pace; let z = 0; const x = stackFeatures(r); for (let j = 0; j < x.length; j++) z += ctx.model[j] * x[j]; return z; },
  blend: (r, w, ctx) => -((ctx?.fusionAt?.get(r.id) ?? Infinity) + (ctx?.councilAt?.get(r.id) ?? Infinity)) / 2,
  agree: (r, w, ctx) => (ctx?.both?.has(r.id) ? 1e6 : 0) + SCORES.fusion(r, w),
};
const placeOf = (rows, score) => new Map([...rows].map((x) => ({ x, s: score(x) })).sort((a, b) => b.s - a.s || b.x.f.pace - a.x.f.pace || (a.x.id < b.x.id ? -1 : 1)).map((t, i) => [t.x.id, i]));
const topBy = (rows, score, k) => [...rows].map((x) => ({ x, s: score(x) })).filter((t) => Number.isFinite(t.s))
  .sort((a, b) => b.s - a.s || b.x.f.pace - a.x.f.pace || (a.x.id < b.x.id ? -1 : 1)).slice(0, k).map((t) => t.x);

/** Every morning of one question and line: each contender's picks and hits, walk-forward. */
export function giantsRun(state = {}, today, q, { h, line }, { lab = GIANTS_LAB, promise = PROMISE, rowsCache = null } = {}) {
  const names = sellersByName(state.pool || {});
  const days = [...new Set(Object.values(state.items || {}).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))]
    .filter((d) => DAY.test(String(d)) && dayNum(d) >= dayNum(today) - lab.maxDays && dayNum(d) + h + 1 <= dayNum(today)).sort();
  const known = []; // rows of earlier mornings with their outcome, for the lifts
  const out = [];
  for (const d of days) {
    const all = rowsCache?.get(d) || giantsRows(state, d, names, { lab, promise });
    rowsCache?.set(d, all);
    const rows = [];
    for (const r of all) {
      if (q.early && !r.early) continue;
      const y = targetAt(state.items?.[r.id], dayStr(dayNum(d) + h), { rules: promise });
      if (!y) continue;
      rows.push({ ...r, hit: reached(r.f.o, y.v, line), d });
    }
    if (rows.length < q.k * 3) continue;
    const seen = known.filter((x) => dayNum(x.d) + h <= dayNum(d));
    const w = liftsOf(seen, { lab });
    const model = fitStack(seen);
    const fusionAt = placeOf(rows, (r) => SCORES.fusion(r, w));
    const councilAt = placeOf(rows, (r) => SCORES.council(r, w));
    const both = new Set(rows.filter((r) => fusionAt.get(r.id) < q.k * 2 && councilAt.get(r.id) < q.k * 2).map((r) => r.id));
    const ctx = { model, fusionAt, councilAt, both };
    const v = {};
    for (const c of CONTENDERS) { const top = topBy(rows, (r) => SCORES[c](r, w, ctx), q.k); v[c] = { k: top.length, hits: top.filter((x) => x.hit).length }; }
    out.push({ d, n: rows.length, hits: rows.filter((x) => x.hit).length, w, stacked: Boolean(model), v });
    for (const r of rows) known.push({ d, lens: r.lens, hit: r.hit, x: stackFeatures(r) });
  }
  return out;
}

/** Totals of a stretch of mornings: each contender's hits and its mornings against the ranking. */
export function giantsTotals(rows = []) {
  const per = {};
  for (const c of CONTENDERS) {
    const hits = rows.reduce((s, r) => s + r.v[c].hits, 0);
    const of = rows.reduce((s, r) => s + r.v[c].k, 0);
    let wins = 0, losses = 0, ties = 0;
    for (const r of rows) { const a = r.v[c].hits, b = r.v.rank.hits; if (a > b) wins++; else if (a < b) losses++; else ties++; }
    per[c] = { hits, of, ratePct: of ? r1((hits / of) * 100) : null, wins, losses, ties, p: signTest(wins, losses) };
  }
  const n = rows.reduce((s, r) => s + r.n, 0);
  return { mornings: rows.length, n, basePct: n ? r1((rows.reduce((s, r) => s + r.hits, 0) / n) * 100) : null, per };
}

/** The verdict on the later half (the earlier half printed beside it). */
export function giantsVerdict(rows = [], { lab = GIANTS_LAB } = {}) {
  const half = Math.floor(rows.length / 2);
  const early = giantsTotals(rows.slice(0, half));
  const late = giantsTotals(rows.slice(half));
  const leadsAt = (c) => { const x = late.per[c]; return x.wins > x.losses && (x.p ?? 1) <= lab.p && x.hits > late.per.rank.hits; };
  const leads = CONTENDERS.filter((c) => c !== "rank").filter(leadsAt);
  // ONE contender chosen on the earlier half (most hits; a tie to the one written first), graded on the later half.
  const chosen = half ? CONTENDERS.filter((c) => c !== "rank").sort((a, b) => early.per[b].hits - early.per[a].hits || CONTENDERS.indexOf(a) - CONTENDERS.indexOf(b))[0] : null;
  return { mornings: rows.length, from: rows[0]?.d || null, to: rows.at(-1)?.d || null, splitAt: rows[half]?.d || null, early, late, leads, chosen, chosenLeads: chosen ? leadsAt(chosen) : false, lifts: rows.at(-1)?.w || null, stackedMornings: rows.filter((r) => r.stacked).length };
}

/** The log's lines: totals only, never a name or an item number. */
export function giantsLines(label, rows, v) {
  if (!rows.length) return [`giants lab ${label}: no morning with enough listings yet`];
  const out = [`giants lab ${label}: ${v.mornings} mornings (${v.from} … ${v.to}, the later half from ${v.splitAt}) · a look back on the radar's own history, never a sealed result`];
  for (const [part, t] of [["earlier", v.early], ["later", v.late]]) {
    out.push(`giants lab ${label} ${part}: ${t.mornings} mornings, ${t.n} listings, base rate ${t.basePct ?? "-"}%`);
    for (const c of CONTENDERS) {
      const x = t.per[c];
      out.push(`giants lab ${label} ${part} ${c.padEnd(7)} ${x.hits}/${x.of} (${x.ratePct ?? "-"}%)${c === "rank" ? " · the yardstick" : ` · mornings against the ranking ${x.wins}-${x.losses}-${x.ties} (p ${x.p === null ? "-" : Math.round(x.p * 1000) / 1000})`}`);
    }
  }
  out.push(`giants lab ${label}: the lenses' lifts on the last morning ${v.lifts ? GIANT_LENSES.map((l) => `${l} ${v.lifts[l]}`).join(", ") : "-"}`);
  out.push(`giants lab ${label}: the stacked model learned on ${v.stackedMornings ?? 0} of ${v.mornings} mornings (before that the pace alone)`);
  const c = v.chosen ? v.late.per[v.chosen] : null;
  out.push(`giants lab ${label}: chosen on the earlier half: ${v.chosen ?? "-"} · on the later half ${c ? `${c.hits}/${c.of} (${c.ratePct ?? "-"}%) against the ranking ${v.late.per.rank.hits}/${v.late.per.rank.of} (${v.late.per.rank.ratePct ?? "-"}%), mornings ${c.wins}-${c.losses}-${c.ties}` : "-"} · ${v.chosenLeads ? "LEADS the simple ranking (more mornings won than lost, p ≤ 0.05, more hits)" : "does not lead the simple ranking"}`);
  out.push(`giants lab ${label}: ${v.leads.length ? `beside the verdict, leading on the later half: ${v.leads.join(", ")} (several were tried: only the chosen one is the verdict)` : "beside the verdict: no contender leads the simple ranking on the later half"}`);
  return out;
}
