// 📜 The guarantee lab: picks the radar can stand behind, with a promise a theorem keeps and the record checks
// (the owner, 5.12 night: "do everything in a breakthrough way, above everyone, really, without lies"). Every lab
// before this one asked "which order beats the simple ranking?" and the answer kept coming back: none, the ranking
// is the strongest order of the store's own counts (giantsLab.js, raceLab.js, edgeLab.js). So this asks another
// question, the one a shop actually needs answered: "how many of today's picks can you stand behind, and how sure
// are you?" — and answers it with conformal selection (Jin & Candès, "Selection by Prediction with Conformal
// p-values", JMLR 2023): from the radar's own graded past, each of today's listings gets a conformal p-value, and
// Benjamini–Hochberg at level α names the set whose share of misses is at most α in expectation, under
// exchangeability with the past (a finite-sample guarantee, no model assumption). On a weak morning it names
// nothing ("עוד שקט"); on a strong one it names more. The check that night (one web search, 5.12) found the
// method in research papers and no product-trend or e-commerce tool that names products with a guaranteed hit share.
//
// Written before its first run, and never moved after it:
//   • the score: the pace (the simple ranking's own order, the strongest the labs found). The p-value depends only
//     on the score, so the guaranteed list is the ranking's top, cut where the guarantee holds; what it adds is
//     knowing how many to name, and when to name none.
//   • calibration on morning d: every row of the mornings d' ≥ d − `calibDays` whose outcome was readable by d
//     (d' + h + 1 ≤ d, the grading day and its one day of slack); ≥ `minCalib` rows and ≥ `minCalibHits` hits,
//     else that morning names nothing. No morning sees its own future.
//   • the p-value: (1 + the calibration's misses scored at least as high) / (calibration rows + 1), ties counted
//     against it (the conservative side).
//   • three levels, all printed, none chosen after the fact: α 0.1, 0.2, 0.3 (at least 90%, 80%, 70% hits promised).
//   • the questions: the giants lab's own (the whole pool, 3 days +10% and 7 days +25%; the early names, 3 days
//     +10% and 7 days doubled).
//   • on each stretch (the earlier half and the later half printed apart, the verdict on the later half):
//       kept    — the mean share of misses per morning (a quiet morning counts 0, as the guarantee defines it) ≤ α;
//       broken  — the pooled share of misses is above α by a one-sided binomial test, p ≤ 0.05;
//       quiet   — the guarantee's own words when it never spoke;
//       and beside it the same budget spent without the guarantee: the ranking's fixed top-K every morning, K the
//       guaranteed list's average a morning, its hit share against the guaranteed list's (Fisher exact, one-sided):
//       does knowing when to stay quiet beat always speaking?
// Honest limits: exchangeability with the past is an assumption about a market that drifts (the calibration is the
// last three weeks to follow it, and the record shows whether it held); the guarantee is on the average over
// mornings, so a single morning can miss more; and a look back on a few weeks is evidence, never a sealed result.
// Pure: no network, no file.
import { PROMISE, targetAt } from "../../src/lib/growth/radarPromise.js";
import { reached } from "../../src/lib/growth/radarBacktest.js";
import { fisherGreater } from "../../src/lib/radar/proven.js";
import { GIANTS_LAB, giantsRows } from "./giantsLab.js";
import { sellersByName } from "./raceLab.js";

const DAYMS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAYMS);
const dayStr = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);
const r1 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const r3 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);

export const GUARANTEE = Object.freeze({
  alphas: Object.freeze([0.1, 0.2, 0.3]),
  calibDays: 21,
  minCalib: 200,
  minCalibHits: 10,
  topKeep: 400, // hits among the ranking's top 1…400 kept per morning, for the fixed-budget yardstick
  p: 0.05,
  questions: GIANTS_LAB.questions,
});

/** The misses' scores, sorted high to low, and the calibration's size: what a conformal p-value needs. */
export function calibrationOf(rows = []) {
  const misses = rows.filter((r) => !r.hit).map((r) => r.s).filter(Number.isFinite).sort((a, b) => b - a);
  return { n: rows.length, hits: rows.filter((r) => r.hit).length, misses };
}

/** How many of the misses (sorted high to low) scored at least `s`. */
function atLeast(misses, s) {
  let lo = 0, hi = misses.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (misses[mid] >= s) lo = mid + 1; else hi = mid; }
  return lo;
}

/** A conformal p-value for a listing scored `s`: (1 + misses scored ≥ s) / (n + 1). */
export function conformalP(s, cal) {
  if (!cal || !cal.n || !Number.isFinite(s)) return 1;
  return (1 + atLeast(cal.misses, s)) / (cal.n + 1);
}

/** Benjamini–Hochberg at level α: how many of the smallest p-values are selected. */
export function bhCount(ps = [], alpha) {
  const s = [...ps].filter(Number.isFinite).sort((a, b) => a - b);
  const m = s.length;
  let k = 0;
  for (let i = 0; i < m; i++) if (s[i] <= (alpha * (i + 1)) / m) k = i + 1;
  return k;
}

/** P(X ≥ x) for X ~ Binomial(n, p), in log space. */
export function binomUpper(x, n, p) {
  if (!(n > 0) || x <= 0) return 1;
  if (x > n) return 0;
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  let lf = [0];
  for (let i = 1; i <= n; i++) lf[i] = lf[i - 1] + Math.log(i);
  let sum = 0;
  for (let k = x; k <= n; k++) sum += Math.exp(lf[n] - lf[k] - lf[n - k] + k * Math.log(p) + (n - k) * Math.log(1 - p));
  return Math.min(1, sum);
}

/** Every morning of one question and line: the guaranteed list at each α, and the ranking's hits by depth. */
export function guaranteeRun(state = {}, today, q, { h, line }, { lab = GIANTS_LAB, guarantee = GUARANTEE, promise = PROMISE, rowsCache = null } = {}) {
  const names = sellersByName(state.pool || {});
  const days = [...new Set(Object.values(state.items || {}).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))]
    .filter((d) => DAY.test(String(d)) && dayNum(d) >= dayNum(today) - lab.maxDays && dayNum(d) + h + 1 <= dayNum(today)).sort();
  const past = []; // { d, s, hit } of every graded row, for the calibration
  const out = [];
  for (const d of days) {
    const all = rowsCache?.get(d) || giantsRows(state, d, names, { lab, promise });
    rowsCache?.set(d, all);
    const rows = [];
    for (const r of all) {
      if (q.early && !r.early) continue;
      const y = targetAt(state.items?.[r.id], dayStr(dayNum(d) + h), { rules: promise });
      if (!y) continue;
      rows.push({ s: r.f.pace, hit: reached(r.f.o, y.v, line), id: r.id });
    }
    if (rows.length < q.k * 3) continue;
    const cal = calibrationOf(past.filter((x) => dayNum(x.d) + h + 1 <= dayNum(d) && dayNum(x.d) >= dayNum(d) - guarantee.calibDays));
    const ready = cal.n >= guarantee.minCalib && cal.hits >= guarantee.minCalibHits;
    const ranked = [...rows].sort((a, b) => b.s - a.s || (a.id < b.id ? -1 : 1));
    const cum = [0];
    for (let i = 0; i < Math.min(ranked.length, guarantee.topKeep); i++) cum.push(cum[i] + (ranked[i].hit ? 1 : 0));
    const ps = ready ? ranked.map((r) => conformalP(r.s, cal)) : [];
    const sel = {};
    for (const a of guarantee.alphas) {
      const k = ready ? bhCount(ps, a) : 0;
      // The BH set is the k smallest p-values; p falls as the score rises, so it is the ranking's top k.
      const hits = ranked.slice(0, k).filter((r) => r.hit).length;
      sel[a] = { k, hits };
    }
    out.push({ d, n: rows.length, hits: rows.filter((r) => r.hit).length, ready, calN: cal.n, calHits: cal.hits, sel, cum });
    for (const r of rows) past.push({ d, s: r.s, hit: r.hit });
  }
  return out;
}

/** One stretch of mornings at one α: the guaranteed list's record, its promise, and the same budget spent blindly. */
export function guaranteeTotals(rows = [], alpha, { guarantee = GUARANTEE } = {}) {
  const spoke = rows.filter((r) => r.sel[alpha]?.k > 0);
  const named = rows.reduce((s, r) => s + (r.sel[alpha]?.k || 0), 0);
  const hits = rows.reduce((s, r) => s + (r.sel[alpha]?.hits || 0), 0);
  const misses = named - hits;
  const meanFdp = rows.length ? rows.reduce((s, r) => s + (r.sel[alpha]?.k ? (r.sel[alpha].k - r.sel[alpha].hits) / r.sel[alpha].k : 0), 0) / rows.length : null;
  const pBroken = named ? binomUpper(misses, named, alpha) : null;
  // The same budget without the guarantee: the ranking's top K every morning, K the guaranteed list's average.
  const K = rows.length && named ? Math.max(1, Math.round(named / rows.length)) : 0;
  let fHits = 0, fOf = 0;
  for (const r of rows) { const k = Math.min(K, r.cum.length - 1); fHits += r.cum[k]; fOf += k; }
  const pVsFixed = named && fOf ? fisherGreater(hits, named, fHits, fOf) : null;
  const base = rows.reduce((s, r) => s + r.n, 0);
  return {
    mornings: rows.length, ready: rows.filter((r) => r.ready).length, spoke: spoke.length, named, hits, ratePct: named ? r1((hits / named) * 100) : null,
    promisePct: Math.round((1 - alpha) * 100), meanFdpPct: meanFdp === null ? null : r1(meanFdp * 100), kept: meanFdp !== null && meanFdp <= alpha + 1e-12,
    broken: pBroken !== null && pBroken <= guarantee.p, pBroken: r3(pBroken),
    fixed: { K, hits: fHits, of: fOf, ratePct: fOf ? r1((fHits / fOf) * 100) : null }, pVsFixed: r3(pVsFixed),
    beatsFixed: pVsFixed !== null && pVsFixed <= guarantee.p,
    basePct: base ? r1((rows.reduce((s, r) => s + r.hits, 0) / base) * 100) : null,
  };
}

/** The verdict on the later half, the earlier half beside it, for every α. */
export function guaranteeVerdict(rows = [], { guarantee = GUARANTEE } = {}) {
  const half = Math.floor(rows.length / 2);
  const per = {};
  for (const a of guarantee.alphas) per[a] = { early: guaranteeTotals(rows.slice(0, half), a, { guarantee }), late: guaranteeTotals(rows.slice(half), a, { guarantee }) };
  return { mornings: rows.length, from: rows[0]?.d || null, to: rows.at(-1)?.d || null, splitAt: rows[half]?.d || null, per };
}

/** The log's lines: totals only, never a name or an item number. */
export function guaranteeLines(label, rows, v, { guarantee = GUARANTEE } = {}) {
  if (!rows.length) return [`guarantee lab ${label}: no morning with enough listings yet`];
  const out = [`guarantee lab ${label}: ${v.mornings} mornings (${v.from} … ${v.to}, the later half from ${v.splitAt}) · calibration ready on ${rows.filter((r) => r.ready).length} · a look back on the radar's own history, never a sealed result`];
  for (const a of guarantee.alphas) {
    for (const [part, t] of [["earlier", v.per[a].early], ["later", v.per[a].late]]) {
      const word = !t.named ? "quiet (named nothing)" : t.broken ? `BROKEN (misses above ${Math.round(a * 100)}%, p ${t.pBroken})` : t.kept ? "kept" : "above the promise on average, within chance";
      out.push(`guarantee lab ${label} ${part} α ${a} (at least ${t.promisePct}% hits promised): spoke on ${t.spoke} of ${t.mornings} mornings, named ${t.named}, hits ${t.hits} (${t.ratePct ?? "-"}%), mean miss share a morning ${t.meanFdpPct ?? "-"}% · ${word} · the same budget without the guarantee (the ranking's top ${t.fixed.K} every morning) ${t.fixed.hits}/${t.fixed.of} (${t.fixed.ratePct ?? "-"}%), Fisher p ${t.pVsFixed ?? "-"}${t.beatsFixed ? " · knowing when to stay quiet BEATS always speaking" : ""} · base rate ${t.basePct ?? "-"}%`);
    }
  }
  return out;
}
