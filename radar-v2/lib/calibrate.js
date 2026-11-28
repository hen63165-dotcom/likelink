// ⚖️ Self-calibrating weights (layer 6). The early score's weights start as a stated PRIOR (score.js)
// and change only when graded outcomes say so, never by hand:
//   fit      an L2-regularised logistic regression (Newton's method) of "the growth claim hit" on the
//            features the entities had on their day — learned only from outcomes already known;
//   check    chosen on the earlier half of the days, compared with the weights in use on the later
//            half (log loss AND the top-k hit share); adopted only when it is better on both;
//   version  every adopted set gets an id and is sealed in that day's `w` book, so any later reader
//            sees which weights made which sheet. A day's picks always keep the version they used.
// Pure.
import { FEATURES, PRIOR, scoreOf } from "./score.js";
import { fnv32 } from "./config.js";

export const CALIBRATE = Object.freeze({ l2: 1, iters: 30, minExamples: 300, minPositives: 20, k: 20 });

function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Logistic regression with an L2 penalty (the bias unpenalised). X: rows in FEATURES order; y: 0/1. */
export function fitLogistic(X = [], y = [], { l2 = CALIBRATE.l2, iters = CALIBRATE.iters } = {}) {
  const d = FEATURES.length + 1;
  let b = new Array(d).fill(0);
  for (let it = 0; it < iters; it++) {
    const g = new Array(d).fill(0);
    const H = Array.from({ length: d }, () => new Array(d).fill(0));
    for (let i = 0; i < X.length; i++) {
      const xi = [1, ...X[i]];
      let s = 0;
      for (let j = 0; j < d; j++) s += b[j] * xi[j];
      const p = 1 / (1 + Math.exp(-s));
      const w = p * (1 - p);
      for (let j = 0; j < d; j++) {
        g[j] += (p - y[i]) * xi[j];
        for (let k = j; k < d; k++) H[j][k] += w * xi[j] * xi[k];
      }
    }
    for (let j = 0; j < d; j++) for (let k = 0; k < j; k++) H[j][k] = H[k][j];
    for (let j = 1; j < d; j++) { g[j] += l2 * b[j]; H[j][j] += l2; }
    H[0][0] += 1e-9;
    const step = solve(H, g);
    if (!step) break;
    let moved = 0;
    b = b.map((v, j) => { moved = Math.max(moved, Math.abs(step[j])); return v - step[j]; });
    if (moved < 1e-7) break;
  }
  const r4 = (x) => Math.round(x * 10_000) / 10_000;
  return { bias: r4(b[0]), w: Object.fromEntries(FEATURES.map((k, i) => [k, r4(b[i + 1])])) };
}

export function logLoss(weights, X = [], y = []) {
  if (!X.length) return null;
  let s = 0;
  for (let i = 0; i < X.length; i++) { const p = Math.min(1 - 1e-9, Math.max(1e-9, scoreOf(X[i], weights))); s += y[i] ? -Math.log(p) : -Math.log(1 - p); }
  return Math.round((s / X.length) * 10_000) / 10_000;
}

/** The top-k hit share of `weights` over days: examples grouped by day, the k best scores each day. */
export function topKShare(weights, byDay = [], k = CALIBRATE.k) {
  let hits = 0; let of = 0;
  for (const day of byDay) {
    const top = day.ex.map((e) => [scoreOf(e.x, weights), e.y, e.id]).sort((a, b) => b[0] - a[0] || (a[2] < b[2] ? -1 : 1)).slice(0, k);
    hits += top.reduce((s, t) => s + t[1], 0);
    of += top.length;
  }
  return of ? Math.round((hits / of) * 1000) / 10 : null;
}

/** The simple ranking's top-k hit share over the same days (its order is the weekly pace, feature `pace`). */
export function topKRank(byDay = [], k = CALIBRATE.k) {
  const i = FEATURES.indexOf("pace");
  let hits = 0; let of = 0;
  for (const day of byDay) {
    const top = day.ex.map((e) => [e.x[i], e.y, e.id]).sort((a, b) => b[0] - a[0] || (a[2] < b[2] ? -1 : 1)).slice(0, k);
    hits += top.reduce((s, t) => s + t[1], 0);
    of += top.length;
  }
  return of ? Math.round((hits / of) * 1000) / 10 : null;
}

export const weightsId = (h, d, weights) => `fit-${h}-${d}-${fnv32(JSON.stringify(weights)).toString(16).padStart(8, "0")}`;

/**
 * The weekly decision for one horizon. `byDay`: [{ d, ex: [{ id, x, y }] }] in day order, every
 * outcome already known. `current`: the weights in use. Returns { adopt, weights, why, check }.
 */
export function calibrateHorizon(byDay = [], h, d, current = PRIOR, { rules = CALIBRATE } = {}) {
  const all = byDay.flatMap((x) => x.ex);
  const pos = all.filter((e) => e.y).length;
  if (all.length < rules.minExamples || pos < rules.minPositives) return { adopt: false, weights: current, why: "not_enough_outcomes", check: { examples: all.length, positives: pos } };
  const half = Math.floor(byDay.length / 2);
  const early = byDay.slice(0, half); const late = byDay.slice(half);
  const ex = (days) => ({ X: days.flatMap((x) => x.ex.map((e) => e.x)), y: days.flatMap((x) => x.ex.map((e) => e.y)) });
  if (!early.length || !late.length) return { adopt: false, weights: current, why: "one_half_empty", check: { days: byDay.length } };
  const e = ex(early); const l = ex(late);
  const trial = fitLogistic(e.X, e.y, rules);
  const check = {
    days: byDay.length, examples: all.length, positives: pos,
    later: { from: late[0].d, to: late.at(-1).d, lossNow: logLoss(current, l.X, l.y), lossFit: logLoss(trial, l.X, l.y), topNow: topKShare(current, late, rules.k), topFit: topKShare(trial, late, rules.k), topRank: topKRank(late, rules.k) },
  };
  // Forecast value added, out of sample: on days the fit never saw, better than the weights in use
  // on both measures AND at least as good as the simple ranking. Anything less stays as it is.
  const better = check.later.lossFit < check.later.lossNow && (check.later.topFit ?? -1) >= (check.later.topNow ?? 0);
  if (!better) return { adopt: false, weights: current, why: "not_better_on_later_days", check };
  if ((check.later.topFit ?? -1) < (check.later.topRank ?? 0)) return { adopt: false, weights: current, why: "not_better_than_the_simple_ranking", check };
  const a = ex(byDay);
  const fitted = fitLogistic(a.X, a.y, rules);
  return { adopt: true, weights: { version: weightsId(h, d, fitted), ...fitted }, why: "better_on_later_days", check };
}

/** The weights book: one line per weight, fixed order, so a sealed sheet names exactly what made it. */
export function weightsLines(byH = {}) {
  const lines = [];
  for (const [h, w] of Object.entries(byH).sort((a, b) => Number(a[0]) - Number(b[0]))) {
    lines.push(`w|${h}|version|${w.version}`);
    lines.push(`w|${h}|bias|${w.bias}`);
    for (const k of FEATURES) lines.push(`w|${h}|${k}|${w.w?.[k] ?? 0}`);
  }
  return lines;
}

// 🐤 The canary (the owner, 28.11: "a new version is tested in a shadow sandbox; only one that proves
// a significant improvement is rolled out, with an automatic rollback"). A candidate that passed the
// out-of-sample check above does NOT replace the weights in use: it becomes the canary, sealed every
// morning beside V2 as its own contender, and graded by the same rule. It replaces them only when the
// sealed record proves it; else it is rolled back.
export const CANARY = Object.freeze({ minDays: 10, p: 0.1, maxDays: 45 });

/** promote / rollback / keep, from the canary's sealed record at one horizon (recordOf's row). */
export function canaryDecision(row, since, today, { rules = CANARY, daysBetween } = {}) {
  const duel = row?.canaryDuel;
  const age = since && daysBetween ? daysBetween(since, today) : 0;
  if (!duel || duel.days < rules.minDays) return age > rules.maxDays ? "rollback" : "keep";
  const beatsRank = (row.canary?.rate ?? -1) >= (row.rank?.rate ?? 0);
  if (duel.wins > duel.losses && duel.p !== null && duel.p <= rules.p && beatsRank) return "promote";
  if (duel.losses > duel.wins && duel.p !== null && duel.p <= rules.p) return "rollback";
  return age > rules.maxDays ? "rollback" : "keep";
}

/** The weights book's lines: a commitment only — each set's version and the SHA-256 of its numbers.
 *  The numbers stay in V2's encrypted state (the black box); the hash proves they were fixed in advance. */
export function weightsCommitLines(byH = {}, sha256) {
  const lines = [];
  for (const [h, sets] of Object.entries(byH).sort((a, b) => Number(a[0]) - Number(b[0]))) {
    for (const [role, w] of Object.entries(sets)) if (w) lines.push(`w|${h}|${role}|${w.version}|${sha256(JSON.stringify({ bias: w.bias, w: w.w }))}`);
  }
  return lines;
}
