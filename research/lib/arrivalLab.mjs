// EXP-019, "does the world announce Israel": a look back on the radar's own daily Israel readings.
//
// Question: a kind is read quiet in Israel (both Hebrew searches answered and show nothing). Does it start to be
// searched in Israel within 14 days more often when (W) the US search box already completes it a lot, or
// (D) its orders at the store are rising, or both? If yes, "known abroad, quiet at home" names arrivals in
// advance, which is a different question from the one the simple ranking answers (what grows at the store).
//
// Data: awareness.json and readings.json of the radar's state, read only, on a runner. Counts only are printed.
// The state of a day is the radar's own consensus (consensusOf, imported read only), unchanged.
//
// Unit: one kind, once. Anchor: its first quiet day (GAP or QUIET) that has a reading at least HORIZON days later.
// Arrival: the first later day read ARRIVING or ARRIVED whose next reading is also ARRIVING or ARRIVED (one
// flickering reading is never an arrival). Outcome: an arrival on or before anchor + HORIZON days.
// W at the anchor: the reading's US level is at least AWARE (3 completions or more).
// D at the anchor: over the items in both top lists of the anchor's store reading and of the reading 5 to 9 days
// earlier, orders together grew by RISE or more. A kind without such a pair has D unread and is left out of D.
//
// Three tests (W, D, W and D), each the share that arrived with the sign against without it, one-sided Fisher
// exact, Holm-adjusted over the three. PROVEN only with adjusted p <= ALPHA and at least MIN kinds on each side;
// with fewer kinds on a side INCONCLUSIVE; otherwise NOT_PROVEN. The base rate and the days to arrival are printed
// as they are. A look back, exploratory, never a sealed result; nothing of the radar changes.
import { consensusOf } from "../../src/lib/growth/israelGap.js";
import { fisherGreater } from "./genesisNext.mjs";

export const AL = { HORIZON: 14, AWARE: 3, RISE: 0.1, BACK: [5, 9], ALPHA: 0.05, MIN: 15 };

const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);
const QUIET = new Set(["GAP", "QUIET"]), HERE = new Set(["ARRIVING", "ARRIVED"]);

/** One kind's anchor, signs and outcome; null when it has no usable anchor. */
export function kindCase(aw = [], rd = []) {
  const days = aw.filter((r) => r && r.d).sort((a, b) => (a.d < b.d ? -1 : 1)).map((r) => ({ d: r.d, n: dayNum(r.d), s: consensusOf(r).state, world: r.world }));
  if (!days.length) return null;
  const last = days[days.length - 1].n;
  const i = days.findIndex((x) => QUIET.has(x.s) && last - x.n >= AL.HORIZON);
  if (i < 0) return null;
  const a = days[i];
  let arrivedIn = null;
  for (let j = i + 1; j < days.length - 1; j++) {
    if (HERE.has(days[j].s) && HERE.has(days[j + 1].s)) { arrivedIn = days[j].n - a.n; break; }
  }
  const W = Number.isFinite(a.world) ? a.world >= AL.AWARE : null;
  const top = (r) => new Map((r?.top || []).map(([id, v]) => [String(id), Number(v)]));
  const rs = rd.filter((r) => r && r.d).map((r) => ({ n: dayNum(r.d), top: top(r) }));
  const now = rs.find((r) => r.n === a.n);
  const before = rs.filter((r) => a.n - r.n >= AL.BACK[0] && a.n - r.n <= AL.BACK[1]).sort((x, y) => Math.abs(a.n - x.n - 7) - Math.abs(a.n - y.n - 7))[0];
  let D = null;
  if (now && before) {
    let x = 0, y = 0;
    for (const [id, v] of now.top) if (before.top.has(id)) { y += v; x += before.top.get(id); }
    if (x > 0) D = y / x - 1 >= AL.RISE;
  }
  return { anchor: a.d, arrived: arrivedIn !== null && arrivedIn <= AL.HORIZON, days: arrivedIn, W, D };
}

export function holm(ps) {
  const idx = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
  const out = Array(ps.length); let run = 0;
  idx.forEach(([p, i], k) => { run = Math.max(run, Math.min(1, p * (ps.length - k))); out[i] = run; });
  return out;
}

export function arrivalLab(awareness = {}, readings = {}) {
  const cases = Object.keys(awareness).map((id) => kindCase(awareness[id], readings[id] || [])).filter(Boolean);
  const split = (f) => {
    const on = cases.filter((c) => f(c) === true), off = cases.filter((c) => f(c) === false);
    const h = (xs) => xs.filter((c) => c.arrived).length;
    return { on: { n: on.length, hits: h(on) }, off: { n: off.length, hits: h(off) }, p: fisherGreater(h(on), on.length, h(off), off.length) ?? 1 };
  };
  const tests = { W: split((c) => c.W), D: split((c) => c.D), WD: split((c) => (c.W === null || c.D === null ? null : c.W && c.D)) };
  const adj = holm(Object.values(tests).map((t) => t.p));
  Object.values(tests).forEach((t, i) => {
    t.pAdj = adj[i];
    const share = (x) => (x.n ? x.hits / x.n : 0);
    t.verdict = t.on.n < AL.MIN || t.off.n < AL.MIN ? "INCONCLUSIVE" : t.pAdj <= AL.ALPHA && share(t.on) > share(t.off) ? "PROVEN" : "NOT_PROVEN";
  });
  const arr = cases.filter((c) => c.arrived).map((c) => c.days).sort((a, b) => a - b);
  return { kinds: Object.keys(awareness).length, anchored: cases.length, arrived: arr.length, medianDays: arr.length ? arr[Math.floor((arr.length - 1) / 2)] : null, tests };
}

export function arrivalLines(r) {
  const f = (x) => `${x.hits}/${x.n}${x.n ? ` ${(100 * x.hits / x.n).toFixed(1)}%` : ""}`;
  return [
    `EXP-019 arrival: kinds ${r.kinds}, quiet in Israel with ${AL.HORIZON} days after: ${r.anchored}, arrived within ${AL.HORIZON} days: ${r.arrived}${r.medianDays !== null ? ` (median ${r.medianDays} days)` : ""}`,
    ...Object.entries(r.tests).map(([k, t]) => `  ${k}: with ${f(t.on)} | without ${f(t.off)} | Fisher p ${t.p.toFixed(4)} Holm ${t.pAdj.toFixed(4)} | ${t.verdict}`),
  ];
}
