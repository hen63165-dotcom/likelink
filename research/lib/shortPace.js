// ⏱️ EXP-006, H-SHORT (17.12). Pure, research only. Registered after EXP-004's descriptive reading showed that
// 141 of 197 seven-day winners had no reading 7 days before their morning, so the simple ranking (pace over 7
// days) never saw them, and that the winners it could see stood at its 0.4th percentile.
//
// THE PROTOCOL (research/experiments/EXP-006.json pins the hash of this block):
//   Population, winner, observation and grading: exactly EXP-004's (research/lib/winnerStudy.js `morning`).
//   H-SHORT       : every listing of the population with any earlier reading in the 7 days before the morning
//                   gets a weekly pace from its closest earlier reading k days back (1 <= k <= 7, orders there
//                   >= 1): (orders(d) / orders(d−k)) ^ (7 / k). Ranked by that pace descending, then orders, top 20.
//   Against       : the simple ranking (pace7 only, top 20) and a hash-ordered random 20, same morning, same count.
//   Decision      : look-back mornings (outcome before 2026-12-17) in date order, halves; the earlier half is
//                   development and reported only; the later half decides: H-SHORT leads only with more mornings
//                   won than lost against the simple ranking, two-sided sign test p <= 0.05, and a higher pooled
//                   precision. Mornings with outcome on or after 2026-12-17 are the untouched future test, read
//                   apart by the same rule. One hypothesis; nothing is fitted.

import { firstSeen, morning, signTest, WS } from "./winnerStudy.js";

const DAY = 86_400_000;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export function shortPaceList(byDay, m, top = WS.top) {
  const scored = [];
  for (const r of m.rows) {
    let pace = null;
    for (let k = 1; k <= 7; k++) {
      const prev = byDay[addDays(m.d, -k)]?.o?.[r.id];
      if (Number.isFinite(prev) && prev >= 1) { pace = (r.base / prev) ** (7 / k); break; }
    }
    if (pace != null) scored.push({ ...r, space: pace });
  }
  return scored.sort((a, b) => b.space - a.space || b.base - a.base || (a.id < b.id ? -1 : 1)).slice(0, top);
}

const grade = (list) => { const g = list.filter((r) => r.obs === "ON_TIME"); return { graded: g.length, hits: g.filter((r) => r.win).length }; };

export function shortPaceStudy(byDay, { registeredOn = "2026-12-17", ws = WS } = {}) {
  const days = Object.keys(byDay).sort();
  const first = firstSeen(byDay), memStart = days[0];
  const per = days.map((d) => morning(byDay, d, { first, memStart, ws })).filter(Boolean)
    .map((m) => ({ d: m.d, rank: grade(m.lists.rank), short: grade(shortPaceList(byDay, m, ws.top)), random: grade(m.lists.random) }));
  const half = (list) => {
    let won = 0, lost = 0, tied = 0;
    const sum = { rank: { graded: 0, hits: 0 }, short: { graded: 0, hits: 0 }, random: { graded: 0, hits: 0 } };
    for (const x of list) {
      for (const s of Object.keys(sum)) { sum[s].graded += x[s].graded; sum[s].hits += x[s].hits; }
      const a = x.short.graded ? x.short.hits / x.short.graded : 0, r = x.rank.graded ? x.rank.hits / x.rank.graded : 0;
      if (a > r) won += 1; else if (a < r) lost += 1; else tied += 1;
    }
    const prec = (v) => (v.graded ? v.hits / v.graded : null);
    const p = signTest(won, lost);
    return { mornings: list.length, won, lost, tied, p, ...Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, { ...v, precision: prec(v) }])),
      verdict: !list.length ? "NO_MORNINGS" : p != null && p <= 0.05 && won > lost && prec(sum.short) > prec(sum.rank) ? "LEADS" : p != null && p <= 0.05 && lost > won ? "BEHIND" : "NOT_PROVEN" };
  };
  const past = per.filter((x) => addDays(x.d, ws.h) < registeredOn), future = per.filter((x) => addDays(x.d, ws.h) >= registeredOn);
  const cut = Math.floor(past.length / 2);
  return { version: "short-pace-1", development: half(past.slice(0, cut)), decision: half(past.slice(cut)), future: half(future), days: [past[0]?.d, past[cut]?.d, past.at(-1)?.d] };
}

export function shortLines(r) {
  const f = (v) => (v == null ? "n/a" : `${(v * 100).toFixed(1)}%`);
  const side = (h) => `rank ${h.rank.hits}/${h.rank.graded} ${f(h.rank.precision)} · short ${h.short.hits}/${h.short.graded} ${f(h.short.precision)} · random ${h.random.hits}/${h.random.graded} ${f(h.random.precision)} · won ${h.won} lost ${h.lost} tied ${h.tied} · sign p ${h.p == null ? "n/a" : h.p.toFixed(3)} · ${h.verdict}`;
  return [`EXP-006 H-SHORT (${r.version}): development from ${r.days[0]}, decision from ${r.days[1]} to ${r.days[2]}`,
    `  development (reported only): ${side(r.development)}`, `  decision: ${side(r.decision)}`,
    `  untouched future: ${r.future.mornings ? side(r.future) : "no morning due yet"}`];
}
