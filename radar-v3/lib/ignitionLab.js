// 🔥 The ignition lab: is a sudden jump of a small product, at few stores, the sign that someone just cracked it?
// (the owner, 5.12 night: "find the way without Meta, above it and above everyone"). The claim, in her own pasted
// words: "a new or dormant product that suddenly jumps from 10 orders to 300 within 48–72 hours at few sellers is
// almost always a sign that one smart marketer just cracked it, before everyone copies it". The orders are real
// purchases the radar reads every morning for every store of the product, so no ad library is needed to see the
// money; this asks whether that jump really predicts what comes next, on the radar's own past mornings.
//
// Written before its first run, and never moved after it:
//   • the pool: the radar's new-listings pool (every listing has a name and its stores), no holiday listing.
//   • the jump on morning d: the reading three days before (d−3, else d−4 or d−2) at most 30 orders in 30 days,
//     and on d at least three times that and at least 20 more ("ignition"). A stricter line printed beside it, never
//     the verdict: ten times and 100 more ("the 10 → 300 of the claim").
//   • few stores: the listing's name (its most specific two-word phrase) listed by at most 3 different stores of the
//     pool by that morning; unnamed listings are left out.
//   • new or dormant, printed apart: new = first read within 14 days of d−3; dormant = read 14+ days before d−3 and
//     grown at most 20% over those days.
//   • the outcome from d: doubled in 7 days (the race's takeoff), and +10% in 3 days (the duel's line).
//   • the yardstick on the same mornings: the simple ranking's picks of the same size — among the pool's listings
//     with 10–300 orders on d, the fastest weekly pace, as many as the jumps that morning (at least one). And the
//     base rate of those listings.
//   • the verdict, on the later half of the mornings: the jump LEADS only with more mornings won than lost against
//     the ranking's same-count picks, two-sided sign test p ≤ 0.05, and more hits in all. Printed raw either way.
// A look back, said as one, never a sealed result. Pure: no network, no file.
import { PROMISE, targetAt } from "../../src/lib/growth/radarPromise.js";
import { richFeatures } from "../../src/lib/growth/radarModels.js";
import { reached, signTest } from "../../src/lib/growth/radarBacktest.js";
import { isSeasonal } from "../../src/lib/growth/freshRisers.js";
import { fisherGreater } from "../../src/lib/radar/proven.js";
import { sellersByName } from "./raceLab.js";

const DAYMS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAYMS);
const dayStr = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);
const clean = (s) => (Array.isArray(s) ? s : []).filter((r) => Array.isArray(r) && DAY.test(String(r[0])) && Number.isFinite(r[1])).sort((a, b) => (a[0] < b[0] ? -1 : 1));
const r1 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const r3 = (x) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);

export const IGNITION = Object.freeze({
  back: 3,
  smallMax: 30,
  times: 3,
  plus: 20,
  strict: Object.freeze({ times: 10, plus: 100 }),
  maxSellers: 3,
  dormantDays: 14,
  dormantGrowth: 0.2,
  band: Object.freeze([10, 300]),
  maxDays: 35,
  p: 0.05,
  lines: Object.freeze([Object.freeze({ h: 7, line: 100, label: "7 days doubled" }), Object.freeze({ h: 3, line: 10, label: "3 days +10%" })]),
});

/** The reading of a series on day d, else the nearest within one day (d−1 first, then d+1). */
export function readingNear(series, d) {
  const s = clean(series);
  for (const dd of [d, dayStr(dayNum(d) - 1), dayStr(dayNum(d) + 1)]) { const r = s.find((x) => x[0] === dd); if (r) return r; }
  return null;
}

/** One listing on morning d: its jump, its kind (new or dormant) and whether it is at few stores. */
export function jumpOf(series, d, { rules = IGNITION } = {}) {
  const s = clean(series);
  const now = s.find((x) => x[0] === d);
  const before = readingNear(s, dayStr(dayNum(d) - rules.back));
  if (!now || !before || before[0] >= d) return null;
  const o3 = before[1], o = now[1];
  const ign = o3 <= rules.smallMax && o >= Math.max(rules.times * o3, o3 + rules.plus);
  const strict = o3 <= rules.smallMax && o >= Math.max(rules.strict.times * o3, o3 + rules.strict.plus);
  const first = s[0];
  const old = s.filter((x) => x[0] <= dayStr(dayNum(before[0]) - rules.dormantDays)).pop();
  const kind = first && dayNum(before[0]) - dayNum(first[0]) < rules.dormantDays ? "new"
    : old && o3 <= Math.max(old[1], 1) * (1 + rules.dormantGrowth) ? "dormant" : "other";
  return { o3, o, ign, strict, kind };
}

/** Every morning of one line: the jumps at few stores and the ranking's same-count picks of the same size. */
export function ignitionRun(state = {}, today, { h, line }, { rules = IGNITION, promise = PROMISE } = {}) {
  const names = sellersByName(state.pool || {});
  const days = [...new Set(Object.values(state.items || {}).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))]
    .filter((d) => DAY.test(String(d)) && dayNum(d) >= dayNum(today) - rules.maxDays && dayNum(d) + h + 1 <= dayNum(today)).sort();
  const out = [];
  for (const d of days) {
    const band = [];
    const jumps = [];
    const strict = [];
    // The sieve, counted step by step (a zero is checked, never assumed): read three days before, small then,
    // jumped (any store count), and the best three-day ratio of a small listing that morning.
    const sieve = { read: 0, small: 0, jumped: 0, named: 0, bestRatio: null };
    for (const [id, e] of Object.entries(state.pool || {})) {
      if (!e || !DAY.test(String(e.first || "")) || e.first > d || isSeasonal(e.title)) continue;
      const series = state.items?.[id];
      const y = targetAt(series, dayStr(dayNum(d) + h), { rules: promise });
      if (!y) continue;
      const f = richFeatures(series, d, { promise });
      const j = jumpOf(series, d, { rules });
      const o = j?.o ?? f?.o;
      if (!Number.isFinite(o)) continue;
      const hit = reached(o, y.v, line);
      if (f && Number.isFinite(f.pace) && o >= rules.band[0] && o <= rules.band[1]) band.push({ id, pace: f.pace, hit });
      if (j) {
        sieve.read++;
        if (j.o3 <= rules.smallMax) { sieve.small++; const ratio = (j.o + 1) / (j.o3 + 1); if (sieve.bestRatio === null || ratio > sieve.bestRatio) sieve.bestRatio = ratio; }
      }
      if (!j || !j.ign) continue;
      sieve.jumped++;
      const key = names.nameOf.get(id);
      if (key) sieve.named++;
      if (!key || names.sellersAt(key, d) > rules.maxSellers) continue;
      jumps.push({ id, kind: j.kind, hit });
      if (j.strict) strict.push({ id, kind: j.kind, hit });
    }
    if (!band.length) continue;
    const k = Math.max(1, jumps.length);
    const rank = [...band].sort((a, b) => b.pace - a.pace || (a.id < b.id ? -1 : 1)).slice(0, k);
    const inRank = new Set(rank.map((x) => x.id));
    out.push({
      d, band: band.length, bandHits: band.filter((x) => x.hit).length,
      jumps: jumps.length, jumpHits: jumps.filter((x) => x.hit).length,
      byKind: Object.fromEntries(["new", "dormant", "other"].map((kd) => [kd, { n: jumps.filter((x) => x.kind === kd).length, hits: jumps.filter((x) => x.kind === kd && x.hit).length }])),
      strict: strict.length, strictHits: strict.filter((x) => x.hit).length,
      rank: rank.length, rankHits: rank.filter((x) => x.hit).length,
      overlap: jumps.filter((x) => inRank.has(x.id)).length,
      sieve,
    });
  }
  return out;
}

/** Totals of a stretch: the jumps against the ranking's same-count picks and the base rate. */
export function ignitionTotals(rows = []) {
  const sum = (f) => rows.reduce((s, r) => s + f(r), 0);
  let wins = 0, losses = 0, ties = 0;
  for (const r of rows.filter((x) => x.jumps > 0)) { if (r.jumpHits > r.rankHits) wins++; else if (r.jumpHits < r.rankHits) losses++; else ties++; }
  const jumps = sum((r) => r.jumps), jumpHits = sum((r) => r.jumpHits);
  const rankN = sum((r) => (r.jumps > 0 ? r.rank : 0)), rankHits = sum((r) => (r.jumps > 0 ? r.rankHits : 0));
  const band = sum((r) => r.band), bandHits = sum((r) => r.bandHits);
  const kinds = {};
  for (const kd of ["new", "dormant", "other"]) kinds[kd] = { n: sum((r) => r.byKind[kd].n), hits: sum((r) => r.byKind[kd].hits) };
  return {
    mornings: rows.length, withJumps: rows.filter((r) => r.jumps > 0).length,
    jumps, jumpHits, jumpPct: jumps ? r1((jumpHits / jumps) * 100) : null,
    rankN, rankHits, rankPct: rankN ? r1((rankHits / rankN) * 100) : null,
    basePct: band ? r1((bandHits / band) * 100) : null,
    strict: sum((r) => r.strict), strictHits: sum((r) => r.strictHits),
    overlap: sum((r) => r.overlap), kinds,
    wins, losses, ties, p: r3(signTest(wins, losses)),
    pVsBase: jumps && band ? r3(fisherGreater(jumpHits, jumps, bandHits, band)) : null,
  };
}

/** The verdict on the later half (the earlier half printed beside it). */
export function ignitionVerdict(rows = [], { rules = IGNITION } = {}) {
  const half = Math.floor(rows.length / 2);
  const early = ignitionTotals(rows.slice(0, half));
  const late = ignitionTotals(rows.slice(half));
  const leads = late.wins > late.losses && late.p !== null && late.p <= rules.p && late.jumpHits > late.rankHits;
  return { mornings: rows.length, from: rows[0]?.d || null, to: rows.at(-1)?.d || null, splitAt: rows[half]?.d || null, early, late, leads };
}

/** The log's lines: totals only, never a name or an item number. */
export function ignitionLines(label, rows, v) {
  if (!rows.length) return [`ignition lab ${label}: no morning with readings yet`];
  const out = [`ignition lab ${label}: ${v.mornings} mornings (${v.from} … ${v.to}, the later half from ${v.splitAt}) · a look back on the radar's own history, never a sealed result`];
  for (const [part, t] of [["earlier", v.early], ["later", v.late]]) {
    out.push(`ignition lab ${label} ${part}: ${t.mornings} mornings, ${t.withJumps} with a jump · jumps at few stores ${t.jumpHits}/${t.jumps} (${t.jumpPct ?? "-"}%) [new ${t.kinds.new.hits}/${t.kinds.new.n}, dormant ${t.kinds.dormant.hits}/${t.kinds.dormant.n}, other ${t.kinds.other.hits}/${t.kinds.other.n}] · the ranking's same-count picks ${t.rankHits}/${t.rankN} (${t.rankPct ?? "-"}%), shared ${t.overlap} · base rate (10–300 orders) ${t.basePct ?? "-"}% (jumps vs base, Fisher p ${t.pVsBase ?? "-"}) · strict ×10 +100: ${t.strictHits}/${t.strict} · mornings against the ranking ${t.wins}-${t.losses}-${t.ties} (p ${t.p ?? "-"})`);
  }
  const sv = rows.reduce((a, r) => ({ read: a.read + (r.sieve?.read || 0), small: a.small + (r.sieve?.small || 0), jumped: a.jumped + (r.sieve?.jumped || 0), named: a.named + (r.sieve?.named || 0), best: Math.max(a.best, r.sieve?.bestRatio || 0) }), { read: 0, small: 0, jumped: 0, named: 0, best: 0 });
  out.push(`ignition lab ${label}: the sieve over all mornings — listings read three days before ${sv.read}, small then (≤ ${IGNITION.smallMax}) ${sv.small}, jumped ×${IGNITION.times} and +${IGNITION.plus} ${sv.jumped}, of them named ${sv.named} · the best three-day ratio of a small listing ×${Math.round(sv.best * 10) / 10}`);
  out.push(`ignition lab ${label}: ${v.leads ? "the jump LEADS the simple ranking on the later half (more mornings won, p ≤ 0.05, more hits)" : "the jump does not lead the simple ranking on the later half"}`);
  return out;
}
