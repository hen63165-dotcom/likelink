// 🧱 The durable-growth lab (the owner, 15.12: "a focused study of early detection of growth that lasts, on the
// existing infrastructure only… first a read-only feasibility check on the allowed data, show me real results
// before merging any new side; if there is not enough information to prove an edge, write it plainly").
// Read only, no network, no store reading: the radar's own state as it is, totals only. It changes nothing of
// any radar, race, sheet or threshold, and it is never a sealed result.
//
// Written before its first run, and never moved after it:
//
// PART A — why the withdrawn durable side read 46 of 46 names saturated (its practice run 49550690123).
//   The pool is built the way the race and the giants lab build it (giantsRows: ≥ 10 orders, a measured pace, no
//   holiday listing, one two-word name per listing). Each name's market is read ONLY from the radar's own memory
//   (window.json's listing counts for that name, the newest within 21 days): over `SATURATION.maxSimilar` (2,000)
//   = saturated, at or under = open, never read = unknown (unknown is never counted as either).
//   Printed: the durable rule's stages one after another (a name → 50+ orders → week's pace > 0 → three days' pace
//   > 0 → named by creators or sellers), each condition alone on all named rows, the base at 10/30/50/100/200,
//   the sellers lens split into its two sources (prelaunch = new AliExpress listings, the same marketplace whose
//   listing count decides "saturated"; shops = new web domains from WhoisDS's public list), and the order: the
//   durable rows' fastest 46 by pace against the rest of them. For each line: rows, rows whose market the memory
//   read, saturated share among those. Honest limit: the memory reads only names some instrument asked about, so
//   the share is of read names, never of the whole pool.
//
// PART B — which existing capability finds growth that lasts, earlier, on the radar's past mornings.
//   Mornings: every morning in the last `maxDays` whose 14-day line closed by today. Each morning sees only what
//   was known that morning (walk-forward; the lens lifts learned from earlier mornings' known 7-day outcomes).
//   Outcomes, the radar's own lines: 3 days +10%, 7 days +25%, 14 days +50%; "lasts" = reached the 7-day line AND
//   still grew at least 10% more between day 7 and day 14 (a sustained winner).
//   Two questions, the same budget for every contender: `pool` (every row, 20 picks a morning) and `early` (the
//   giants lab's early proxy: new, at most 3 stores of the pool listing the name, 5 picks a morning).
//   Contenders, each built only from a capability the code already has:
//     rank      — the simple ranking: the fastest week's pace (the yardstick).
//     council   — the lens council (giantsLab SCORES.council).
//     fusion    — the lens council's order today (giantsLab SCORES.fusion).
//     accel     — acceleration against the listing's own history: the last three days' pace above the week's
//                 (richFeatures accel), only rows whose week's pace is above zero.
//     noise     — growth from a small base beyond counting noise: the Poisson z against a +10% week
//                 (richFeatures z, freshRisers growthOverDays).
//     confirmed — growth in both windows: the smaller of the week's and the three days' pace, both above zero.
//     nocut     — growth with no price cut: the ranking's order, leaving out rows whose price fell ≥ 5% in the
//                 7 days before the morning (radarLab dropAt, the radar's own price record).
//     durable2  — THE ONE candidate written for this study: both windows above zero, beyond counting noise
//                 (z > 0), no price cut, ordered by z. No outside-source condition (Part A tests whether it biased).
//   A contender with fewer qualifying rows than its budget picks fewer: that morning counts as an abstention.
//   Measured per contender: hit share at 3/7/14 days, sustained winners among its picks, false alarms (picks that
//   missed the 7-day line), continuity (of its 7-day hits, the share that kept growing to day 14), recall (the
//   morning's sustained winners it picked, against all of them), lead (for each sustained winner it picked: the
//   days until the simple ranking's own picks first held it, 0 when the ranking had it that morning, "never"
//   when the ranking's picks did not hold it within 14 days), abstentions.
//   The verdict: ONLY durable2, ONLY on the later half of the mornings, against the simple ranking on sustained
//   winners per morning: more mornings won than lost, a two-sided sign test p ≤ 0.05, and more sustained winners.
//   Every other contender is printed as it is, never chosen after the run. Too few mornings for a test → said.
// Pure: no network, no file.
import { PROMISE, targetAt } from "../../src/lib/growth/radarPromise.js";
import { reached, signTest } from "../../src/lib/growth/radarBacktest.js";
import { dropAt } from "../../src/lib/growth/radarLab.js";
import { SATURATION } from "../../src/lib/growth/saturation.js";
import { keyOf } from "../../src/lib/growth/beforeNoise.js";
import { sellersByName } from "./raceLab.js";
import { GIANTS_LAB, SCORES, giantsRows, liftsOf } from "./giantsLab.js";

const DAYMS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAYMS);
const dayStr = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const clean = (s) => (Array.isArray(s) ? s : []).filter((r) => Array.isArray(r) && DAY.test(String(r[0])) && Number.isFinite(r[1])).sort((a, b) => (a[0] < b[0] ? -1 : 1));

export const DURABLE_LAB = Object.freeze({
  maxDays: 35,
  memoryDays: 21,
  saturated: SATURATION.maxSimilar,
  durableBase: 50, // the withdrawn side's base
  bases: Object.freeze([10, 30, 50, 100, 200]),
  tries: 46, // what the withdrawn side read on 15.12
  cut: 0.05, // a price fall of 5% (log) in the 7 days before
  keepGrowing: 10, // a sustained winner grew at least this much more between day 7 and day 14
  lines: Object.freeze({ 3: 10, 7: 25, 14: 50 }),
  questions: Object.freeze([Object.freeze({ id: "pool", k: 20, early: false }), Object.freeze({ id: "early", k: 5, early: true })]),
  p: 0.05,
});
export const DURABLE_CONTENDERS = Object.freeze(["rank", "council", "fusion", "accel", "noise", "confirmed", "nocut", "durable2"]);

/** The radar's own listing count per name, the newest within `memoryDays` of d: key → count. */
export function marketMemory(state = {}, d, { lab = DURABLE_LAB } = {}) {
  const out = new Map();
  const from = dayStr(dayNum(d) - lab.memoryDays);
  for (const [k, v] of Object.entries(state.window?.hist || {})) {
    if (!/^p:/.test(k) || !Array.isArray(v?.r)) continue;
    const last = clean(v.r).filter((x) => x[0] >= from && x[0] <= d).pop();
    const key = keyOf(k.slice(2).split("+").join(" "));
    if (last && key && (!out.has(key) || out.get(key)[0] < last[0])) out.set(key, last);
  }
  return new Map([...out].map(([k, v]) => [k, v[1]]));
}

/** The two sources of the sellers lens apart, as of d (the lens's own 7 days). */
export function sellersSources(state = {}, d) {
  const from = dayStr(dayNum(d) - GIANTS_LAB.sellersDays);
  const pre = new Set(), shops = new Set();
  for (const [k, per] of Object.entries(state.noise?.sig || {})) {
    const at = (door) => { const f = String(per?.[door]?.first || ""); return DAY.test(f) && f > from && f <= d; };
    if (at("prelaunch")) pre.add(k);
    if (at("shops")) shops.add(k);
  }
  return { pre, shops };
}

const marketLine = (label, rows, mem, lab) => {
  const read = rows.filter((r) => mem.has(r.key));
  const sat = read.filter((r) => mem.get(r.key) > lab.saturated).length;
  return { label, rows: rows.length, read: read.length, saturated: sat, satPct: pct(sat, read.length) };
};

/** PART A on morning d: the durable rule's funnel and each condition alone, the market read from memory. */
export function funnelAt(state = {}, d, { lab = DURABLE_LAB } = {}) {
  const names = sellersByName(state.pool || {});
  const all = giantsRows(state, d, names).filter((r) => r.key);
  const mem = marketMemory(state, d, { lab });
  const src = sellersSources(state, d);
  const outside = (r) => r.lens.creators === 1 || r.lens.sellers === 1;
  const s1 = all.filter((r) => r.f.o >= lab.durableBase);
  const s2 = s1.filter((r) => r.f.pace > 0);
  const s3 = s2.filter((r) => r.f.pace3 > 0);
  const s4 = s3.filter(outside);
  const byPace = [...s4].sort((a, b) => b.f.pace - a.f.pace || (a.id < b.id ? -1 : 1));
  const stages = [
    marketLine("every named row", all, mem, lab),
    marketLine(`→ base ${lab.durableBase}+`, s1, mem, lab),
    marketLine("→ week's pace > 0", s2, mem, lab),
    marketLine("→ three days' pace > 0", s3, mem, lab),
    marketLine("→ named by creators or sellers (= the durable pool)", s4, mem, lab),
    marketLine(`   its fastest ${lab.tries} by pace (what it read)`, byPace.slice(0, lab.tries), mem, lab),
    marketLine(`   the rest of it`, byPace.slice(lab.tries), mem, lab),
  ];
  const alone = [
    marketLine(`base ${lab.durableBase}+ alone`, s1, mem, lab),
    marketLine("week's pace > 0 alone", all.filter((r) => r.f.pace > 0), mem, lab),
    marketLine("three days' pace > 0 alone", all.filter((r) => r.f.pace3 > 0), mem, lab),
    marketLine("creators lens alone", all.filter((r) => r.lens.creators === 1), mem, lab),
    marketLine("sellers lens alone", all.filter((r) => r.lens.sellers === 1), mem, lab),
    marketLine("  sellers: prelaunch (new AliExpress listings)", all.filter((r) => src.pre.has(r.key)), mem, lab),
    marketLine("  sellers: shops (new web domains)", all.filter((r) => src.shops.has(r.key)), mem, lab),
    marketLine("neither creators nor sellers", all.filter((r) => !outside(r)), mem, lab),
  ];
  const bases = lab.bases.map((b) => marketLine(`base ${b}+ (pace > 0 in both windows)`, all.filter((r) => r.f.o >= b && r.f.pace > 0 && r.f.pace3 > 0), mem, lab));
  const both = all.filter((r) => src.pre.has(r.key) && src.shops.has(r.key)).length;
  return { d, rows: all.length, memory: mem.size, stages, alone, bases, sellersBoth: both, sellersPre: src.pre.size, sellersShops: src.shops.size };
}

const SCORE = {
  rank: (r) => r.f.pace,
  council: (r, w) => SCORES.council(r, w),
  fusion: (r, w) => SCORES.fusion(r, w),
  accel: (r) => (r.f.pace > 0 ? r.f.accel : null),
  noise: (r) => r.f.z,
  confirmed: (r) => (r.f.pace > 0 && r.f.pace3 > 0 ? Math.min(r.f.pace, r.f.pace3) : null),
  nocut: (r) => (r.cut ? null : r.f.pace),
  durable2: (r) => (r.f.pace > 0 && r.f.pace3 > 0 && r.f.z > 0 && !r.cut ? r.f.z : null),
};
const topBy = (rows, score, k) => rows.map((x) => ({ x, s: score(x) })).filter((t) => t.s !== null && Number.isFinite(t.s))
  .sort((a, b) => b.s - a.s || b.x.f.pace - a.x.f.pace || (a.x.id < b.x.id ? -1 : 1)).slice(0, k).map((t) => t.x);

/** PART B: every morning, every contender's picks graded at 3/7/14 days, with leads against the ranking. */
export function durableRun(state = {}, today, q, { lab = DURABLE_LAB, promise = PROMISE } = {}) {
  const names = sellersByName(state.pool || {});
  const allDays = [...new Set(Object.values(state.items || {}).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))]
    .filter((d) => DAY.test(String(d)) && dayNum(d) >= dayNum(today) - lab.maxDays - 14 && dayNum(d) < dayNum(today)).sort();
  const rowsOf = new Map();
  const get = (d) => { if (!rowsOf.has(d)) rowsOf.set(d, giantsRows(state, d, names)); return rowsOf.get(d); };
  // The simple ranking's own picks on every morning (for the lead), the same question's budget.
  const rankTop = new Map();
  for (const d of allDays) { const rows = get(d).filter((r) => !q.early || r.early); rankTop.set(d, new Set(topBy(rows, SCORE.rank, q.k).map((r) => r.id))); }
  const days = allDays.filter((d) => dayNum(d) >= dayNum(today) - lab.maxDays && dayNum(d) + 14 + 1 <= dayNum(today));
  const known = [];
  const out = [];
  for (const d of days) {
    const rows = [];
    for (const r of get(d)) {
      if (q.early && !r.early) continue;
      const y = {};
      for (const h of [3, 7, 14]) y[h] = targetAt(state.items?.[r.id], dayStr(dayNum(d) + h), { rules: promise });
      if (!y[3] || !y[7] || !y[14]) continue;
      const hit = { 3: reached(r.f.o, y[3].v, lab.lines[3]), 7: reached(r.f.o, y[7].v, lab.lines[7]), 14: reached(r.f.o, y[14].v, lab.lines[14]) };
      const kept = hit[7] && reached(y[7].v, y[14].v, lab.keepGrowing);
      rows.push({ ...r, hit, kept, cut: dropAt(state.prices?.[r.id], d) >= lab.cut });
    }
    if (rows.length < q.k * 3) continue;
    const w = liftsOf(known.filter((x) => dayNum(x.d) + 7 <= dayNum(d)));
    const winners = rows.filter((r) => r.kept).length;
    const v = {};
    for (const c of DURABLE_CONTENDERS) {
      const top = topBy(rows, (r) => SCORE[c](r, w), q.k);
      const leads = [];
      let never = 0;
      for (const p of top.filter((x) => x.kept)) {
        const at = allDays.filter((x) => dayNum(x) >= dayNum(d) && dayNum(x) <= dayNum(d) + 14).find((x) => rankTop.get(x)?.has(p.id));
        if (at) leads.push(dayNum(at) - dayNum(d)); else never++;
      }
      v[c] = { k: top.length, h3: top.filter((x) => x.hit[3]).length, h7: top.filter((x) => x.hit[7]).length, h14: top.filter((x) => x.hit[14]).length, kept: top.filter((x) => x.kept).length, leads, never, abstain: top.length < q.k };
    }
    out.push({ d, n: rows.length, winners, v });
    for (const r of rows) known.push({ d, lens: r.lens, hit: r.hit[7] });
  }
  return out;
}

const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1]; };

/** Totals of a stretch of mornings, per contender. */
export function durableTotals(rows = []) {
  const per = {};
  const winners = rows.reduce((s, r) => s + r.winners, 0);
  for (const c of DURABLE_CONTENDERS) {
    const sum = (f) => rows.reduce((s, r) => s + r.v[c][f], 0);
    const k = sum("k"), h7 = sum("h7"), kept = sum("kept");
    const leads = rows.flatMap((r) => r.v[c].leads);
    let wins = 0, losses = 0, ties = 0;
    for (const r of rows) { const a = r.v[c].kept, b = r.v.rank.kept; if (a > b) wins++; else if (a < b) losses++; else ties++; }
    per[c] = {
      picks: k, h3Pct: pct(sum("h3"), k), h7Pct: pct(h7, k), h14Pct: pct(sum("h14"), k), kept, keptPct: pct(kept, k),
      falsePct: pct(k - h7, k), continuityPct: pct(kept, h7), recallPct: pct(kept, winners),
      leadAhead: leads.filter((x) => x > 0).length, leadSame: leads.filter((x) => x === 0).length, leadMedian: median(leads.filter((x) => x > 0)),
      never: rows.reduce((s, r) => s + r.v[c].never, 0), abstain: rows.filter((r) => r.v[c].abstain).length,
      wins, losses, ties, p: signTest(wins, losses),
    };
  }
  return { mornings: rows.length, n: rows.reduce((s, r) => s + r.n, 0), winners, per };
}

/** The verdict: durable2 only, on the later half only, against the simple ranking on sustained winners. */
export function durableVerdict(rows = [], { lab = DURABLE_LAB } = {}) {
  const half = Math.floor(rows.length / 2);
  const early = durableTotals(rows.slice(0, half));
  const late = durableTotals(rows.slice(half));
  const x = late.per.durable2;
  const enough = late.mornings >= 6;
  const leads = enough && x.wins > x.losses && (x.p ?? 1) <= lab.p && x.kept > late.per.rank.kept;
  return { mornings: rows.length, from: rows[0]?.d || null, to: rows.at(-1)?.d || null, splitAt: rows[half]?.d || null, early, late, enough, leads };
}

/** The log's lines: totals only, never a name or an item number. */
export function funnelLines(f) {
  const fmt = (x) => `${x.label}: ${x.rows} rows · market in memory ${x.read} · saturated ${x.saturated}${x.satPct === null ? "" : ` (${x.satPct}%)`}`;
  return [
    `durable lab A ${f.d}: ${f.rows} named rows · ${f.memory} names with a market reading in the radar's memory (21 days)`,
    ...f.stages.map((x) => `durable lab A stage  ${fmt(x)}`),
    ...f.alone.map((x) => `durable lab A alone  ${fmt(x)}`),
    ...f.bases.map((x) => `durable lab A base   ${fmt(x)}`),
    `durable lab A sellers lens sources this week: prelaunch ${f.sellersPre} names · shops ${f.sellersShops} · both ${f.sellersBoth}`,
  ];
}

export function durableLines(label, rows, v) {
  if (!rows.length) return [`durable lab B ${label}: no morning with all three lines closed yet`];
  const out = [`durable lab B ${label}: ${v.mornings} mornings (${v.from} … ${v.to}, the later half from ${v.splitAt}) · sustained winners in the pool ${v.early.winners} / ${v.late.winners}`];
  for (const [half, t] of [["earlier", v.early], ["later", v.late]]) {
    for (const c of DURABLE_CONTENDERS) {
      const x = t.per[c];
      out.push(`durable lab B ${label} ${half} ${c.padEnd(9)} picks ${x.picks} · hits 3d ${x.h3Pct ?? "-"}% 7d ${x.h7Pct ?? "-"}% 14d ${x.h14Pct ?? "-"}% · sustained ${x.kept} (${x.keptPct ?? "-"}%) · false ${x.falsePct ?? "-"}% · continuity ${x.continuityPct ?? "-"}% · recall ${x.recallPct ?? "-"}% · ahead of the ranking ${x.leadAhead} (median ${x.leadMedian ?? "-"} d), same morning ${x.leadSame}, ranking never ${x.never} · abstained ${x.abstain} mornings · vs ranking ${x.wins}-${x.losses}-${x.ties} (p ${x.p === null ? "-" : Math.round(x.p * 1000) / 1000})`);
    }
  }
  out.push(`durable lab B ${label}: verdict on durable2 (written before the run), later half only: ${!v.enough ? `TOO FEW MORNINGS (${v.late.mornings}) to test` : v.leads ? "LEADS the simple ranking on sustained winners (p ≤ 0.05)" : "does not lead"}`);
  return out;
}
