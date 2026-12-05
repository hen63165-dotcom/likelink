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
export const CONTENDERS = Object.freeze(["rank", "council", "fusion", "eb"]);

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

const SCORES = {
  rank: (r) => r.f.pace,
  council: (r, w) => GIANT_LENSES.reduce((s, l) => s + (r.lens[l] === 1 ? w[l] : 0), 0) * 10 + r.f.pace,
  fusion: (r, w) => { const m = GIANT_LENSES.reduce((p, l) => p * (r.lens[l] === 1 ? w[l] : 1), 1); return r.f.pace > 0 ? r.f.pace * m : r.f.pace; },
  eb: (r) => r.eb,
};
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
    const w = liftsOf(known.filter((x) => dayNum(x.d) + h <= dayNum(d)), { lab });
    const v = {};
    for (const c of CONTENDERS) { const top = topBy(rows, (r) => SCORES[c](r, w), q.k); v[c] = { k: top.length, hits: top.filter((x) => x.hit).length }; }
    out.push({ d, n: rows.length, hits: rows.filter((x) => x.hit).length, w, v });
    for (const r of rows) known.push({ d, lens: r.lens, hit: r.hit });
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
  const leads = CONTENDERS.filter((c) => c !== "rank").filter((c) => { const x = late.per[c]; return x.wins > x.losses && (x.p ?? 1) <= lab.p && x.hits > late.per.rank.hits; });
  return { mornings: rows.length, from: rows[0]?.d || null, to: rows.at(-1)?.d || null, splitAt: rows[half]?.d || null, early, late, leads, lifts: rows.at(-1)?.w || null };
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
  out.push(`giants lab ${label}: ${v.leads.length ? `LEADS the simple ranking on the later half: ${v.leads.join(", ")}` : "on the later half no contender leads the simple ranking (more mornings won than lost, p ≤ 0.05, more hits)"}`);
  return out;
}
