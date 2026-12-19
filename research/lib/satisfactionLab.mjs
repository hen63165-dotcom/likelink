// 🧪 EXP-012, the buyers' satisfaction share (19.12; the owner: "find real data the system does not use yet, without
// more quota or cost, and prove with a real experiment against the existing radar whether it improves prediction").
// The radar's store answers carry each listing's buyer-satisfaction share (evaluate_rate); the radar keeps the
// latest value on its new listings (fresh.json `sat`) and has never used it to rank. Research only, pure: nothing of a
// radar, the hunter, the site or the archive reads it or changes.
//
// THE PROTOCOL (research/experiments/EXP-012.json pins the hash of this block; written before it ran on real data):
//   Records     : every fresh.json listing with a `sat` value and a valid `seen` day d (the last morning the radar read
//                 it; the value it holds was read on or before d, never after). items.json gives its 30-day orders:
//                 b on d, b7 on d − 7 (both read exactly on that day), y on d + 7 (read exactly on that day).
//                 Eligible: b >= 10, b7 > 0, and d + 7 not after the newest day items.json holds.
//   Outcome     : HIT when y >= 2b and y >= b + 1 (EXP-004's line); a listing not read on d + 7 is UNREAD and left out.
//   Contenders  : per morning d, 20 picks each from the same eligible records.
//                 radar  — pace7 = b / b7 descending (the existing radar's simple ranking);
//                 gate95 — the same order among listings with sat >= 95 (the store's own quality bar used elsewhere).
//                 Each listing appears on one morning only (its last `seen`), so every count is once per listing.
//   Decision    : gate95 is PROVEN only if, pooled over all mornings, its precision >= 1.5 × the radar's with a one-sided
//                 Fisher p <= 0.05, AND it keeps >= 90% of the radar's hit count. Otherwise NOT PROVEN.
//   Diagnostics : the hit share by sat band (<90, 90–95, 95–98, >=98) with Wilson's interval; a logistic model on
//                 [ln pace7, ln b] against [ln pace7, ln b, sat], scored by leave-one-morning-out AUC. Printed only.
//   Known limit : a listing's last `seen` is also the last morning the radar's searches returned it, which can
//                 depend on what came after; both contenders share that pool, the base rate is not the radar's.

import { wilson } from "./winnerStudy.js";
import { fitLogistic, fisherGreater } from "./genesisNext.mjs";

export const SAT = Object.freeze({ version: "satisfaction-lab-1", top: 20, gate: 95, lift: 1.5, alpha: 0.05, coverage: 0.9, minOrders: 10 });
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const at = (series, d) => { if (!Array.isArray(series)) return null; for (const r of series) if (Array.isArray(r) && r[0] === d && Number.isFinite(r[1])) return r[1]; return null; };
const seriesOf = (v) => (Array.isArray(v) ? v : Array.isArray(v?.s) ? v.s : Array.isArray(v?.r) ? v.r : null);

export function records(fresh = {}, items = {}) {
  let newest = "";
  for (const v of Object.values(items)) for (const r of seriesOf(v) || []) if (Array.isArray(r) && r[0] > newest) newest = r[0];
  const out = [];
  const why = { noSat: 0, noSeen: 0, noBase: 0, small: 0, noPace: 0, tooRecent: 0, unread: 0, kept: 0 };
  for (const [id, e] of Object.entries(fresh || {})) {
    const sat = typeof e?.sat === "number" ? e.sat : null;
    if (sat == null) { why.noSat++; continue; }
    const d = String(e.seen || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { why.noSeen++; continue; }
    if (addDays(d, 7) > newest) { why.tooRecent++; continue; }
    const s = seriesOf(items[id]);
    const b = at(s, d), b7 = at(s, addDays(d, -7)), y = at(s, addDays(d, 7));
    if (b == null) { why.noBase++; continue; }
    if (b < SAT.minOrders) { why.small++; continue; }
    if (!(b7 > 0)) { why.noPace++; continue; }
    if (y == null) { why.unread++; continue; }
    why.kept++;
    out.push({ id, d, sat, b, pace: b / b7, hit: y + 1e-9 >= 2 * b && y >= b + 1 });
  }
  return { records: out, why, newest };
}

const band = (s) => (s < 90 ? "<90" : s < 95 ? "90-95" : s < 98 ? "95-98" : ">=98");

export function satisfactionLab(fresh, items) {
  const { records: R, why, newest } = records(fresh, items);
  const byDay = {};
  for (const r of R) (byDay[r.d] ||= []).push(r);
  const order = (a, b) => b.pace - a.pace || b.b - a.b || (a.id < b.id ? -1 : 1);
  const tot = { radar: { n: 0, hits: 0 }, gate95: { n: 0, hits: 0 } };
  for (const rows of Object.values(byDay)) {
    const radar = [...rows].sort(order).slice(0, SAT.top), gate = rows.filter((r) => r.sat >= SAT.gate).sort(order).slice(0, SAT.top);
    tot.radar.n += radar.length; tot.radar.hits += radar.filter((r) => r.hit).length;
    tot.gate95.n += gate.length; tot.gate95.hits += gate.filter((r) => r.hit).length;
  }
  const prec = (t) => (t.n ? t.hits / t.n : null);
  const fisher = fisherGreater(tot.gate95.hits, tot.gate95.n, tot.radar.hits, tot.radar.n);
  const bands = {};
  for (const r of R) { const k = band(r.sat); const t = (bands[k] ||= { n: 0, hits: 0 }); t.n++; if (r.hit) t.hits++; }
  for (const t of Object.values(bands)) { t.share = t.hits / t.n; t.ci = wilson(t.hits, t.n); }
  const auc = (cols) => {
    const days = Object.keys(byDay);
    const scored = [];
    for (const d of days) {
      const train = R.filter((r) => r.d !== d), test = byDay[d];
      const pos = train.filter((r) => r.hit).length;
      if (pos < 5 || train.length - pos < 5) continue;
      const f = fitLogistic(train.map(cols), train.map((r) => (r.hit ? 1 : 0)));
      if (f) for (const r of test) scored.push([f(cols(r)), r.hit]);
    }
    const P = scored.filter((x) => x[1]), N = scored.filter((x) => !x[1]);
    if (!P.length || !N.length) return null;
    let w = 0; for (const p of P) for (const n of N) w += p[0] > n[0] ? 1 : p[0] === n[0] ? 0.5 : 0;
    return w / (P.length * N.length);
  };
  const base = (r) => [Math.log(r.pace), Math.log(r.b)];
  const withSat = (r) => [Math.log(r.pace), Math.log(r.b), r.sat];
  const proven = prec(tot.gate95) != null && prec(tot.radar) != null && prec(tot.gate95) >= SAT.lift * prec(tot.radar) && fisher != null && fisher <= SAT.alpha && tot.gate95.hits >= SAT.coverage * tot.radar.hits;
  return { version: SAT.version, newest, why, mornings: Object.keys(byDay).length, records: R.length, hits: R.filter((r) => r.hit).length, radar: { ...tot.radar, precision: prec(tot.radar) }, gate95: { ...tot.gate95, precision: prec(tot.gate95) }, fisher, bands, auc: { pace: auc(base), paceSat: auc(withSat) }, verdict: proven ? "PROVEN" : "NOT_PROVEN" };
}

export function satLines(r) {
  const pct = (x) => (x == null ? "—" : `${(100 * x).toFixed(1)}%`);
  return [
    `EXP-012 satisfaction (${r.version}): newest reading ${r.newest} · records ${r.records} over ${r.mornings} mornings · hits ${r.hits} · left out ${JSON.stringify(r.why)}`,
    `  radar (pace7) ${r.radar.hits}/${r.radar.n} ${pct(r.radar.precision)} · gate95 ${r.gate95.hits}/${r.gate95.n} ${pct(r.gate95.precision)} · one-sided Fisher p ${r.fisher == null ? "—" : r.fisher.toPrecision(3)}`,
    `  hit share by satisfaction: ${Object.entries(r.bands).sort().map(([k, t]) => `${k} ${t.hits}/${t.n} ${pct(t.share)} [${pct(t.ci?.[0])}–${pct(t.ci?.[1])}]`).join(" · ")}`,
    `  leave-one-morning-out AUC: pace+size ${r.auc.pace == null ? "—" : r.auc.pace.toFixed(3)} · pace+size+satisfaction ${r.auc.paceSat == null ? "—" : r.auc.paceSat.toFixed(3)}`,
    `  EXP-012 verdict: ${r.verdict}`,
  ];
}

/**
 * The same rule on the product memory's daily values (19.12, added after the look back found 0 records and before
 * the memory held any satisfaction value): `s` on d, orders on d, d − 7 and d + 7, all read on those exact days.
 * Same contenders, same decision. Until a day with `s` has its d + 7 in the memory it reports PENDING.
 */
export function memoryLab(byDay = {}) {
  const fresh = {}, items = {};
  for (const [d, day] of Object.entries(byDay)) {
    for (const [id, v] of Object.entries(day.o || {})) (items[id] ||= []).push([d, v]);
    for (const [id, sat] of Object.entries(day.s || {})) if (!fresh[id] || fresh[id].seen < d) fresh[id] = { id, seen: d, sat };
  }
  // Every day with a value is its own record (the memory keeps each day, unlike the radar's newest-only copy).
  const rows = [];
  for (const [d, day] of Object.entries(byDay)) for (const [id, sat] of Object.entries(day.s || {})) rows.push([`${id}|${d}`, { id, seen: d, sat }]);
  const keyed = Object.fromEntries(rows);
  const its = {};
  for (const k of Object.keys(keyed)) its[k] = items[keyed[k].id] || [];
  const r = satisfactionLab(keyed, its);
  return { ...r, pending: r.records === 0, valueDays: Object.values(byDay).filter((x) => x.s && Object.keys(x.s).length).length };
}
