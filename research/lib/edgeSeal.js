// 🔒 The sealed forward test of H-SHORT (17.12; the owner: "time advantage, proven independently… learning proven
// from its own mistakes… commercial decisions"). Pure but for node:crypto. Research only: nothing of a radar reads
// it or changes. EXP-006 found H-SHORT ahead on a look back it was written after; only mornings sealed BEFORE their
// outcome can show it, so each morning's three lists are written down and fingerprinted that morning.
//
// THE PROTOCOL (research/experiments/EXP-007.json pins the hash of this block):
//   Sheet of morning d : the newest memory day, sealed once; three lists of 20 by EXP-004's population and EXP-006's
//                        rules: `short` (H-SHORT), `rank` (the simple ranking, pace7) and `random` (the day's hash
//                        order); each line `side|position|item|base orders`. Its SHA-256 is printed in the public run
//                        log the morning it is made; the sheet itself is kept encrypted (edge-sheets.enc) and never
//                        edited. A morning already sealed is never sealed again.
//   Grade              : on d + 7, by the memory's on-time reading only (doubled and +1 order = a hit); a pick read
//                        late or never is UNREAD, never a loss or a win.
//   Lead               : for every H-SHORT hit, the first later morning (d+1 … d+6) whose simple-ranking top 20 holds
//                        it, from that morning's own readings: the days H-SHORT named it before the ranking did;
//                        `never` when the ranking did not name it by d + 6; `same` when it was in the ranking's 20 on d.
//   Demand captured    : per side, the median of orders(d+7) / orders(d) over its graded picks (what a merchant who
//                        stocked those 20 would have ridden). A measurement of orders, never money.
//   Decision           : H-SHORT leads only with at least 20 graded mornings, more mornings won than lost against the
//                        simple ranking, two-sided sign test p <= 0.05, and a higher pooled precision. Below 20 graded
//                        mornings the answer is IN_TEST with the numbers as they are.

import { createHash } from "node:crypto";
import { firstSeen, morning, signTest, wilson, WS } from "./winnerStudy.js";
import { shortPaceList } from "./shortPace.js";

export const EDGE = Object.freeze({ version: "edge-seal-1", h: 7, top: 20, minMornings: 20 });
const DAY = 86_400_000;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const sha = (s) => createHash("sha256").update(s).digest("hex");

/** The sheet of morning d (pure): three lists from data on or before d only. */
export function sheetOf(byDay, d, { first = firstSeen(byDay), memStart = Object.keys(byDay).sort()[0] } = {}) {
  const m = morning(byDay, d, { first, memStart }) || morningNoTarget(byDay, d, { first, memStart });
  if (!m) return null;
  const pick = (list) => list.slice(0, EDGE.top).map((r) => ({ id: r.id, base: r.base }));
  const lists = { short: pick(shortPaceList(byDay, m, EDGE.top)), rank: pick(m.lists.rank), random: pick(m.lists.random) };
  const text = sheetText(d, lists);
  return { d, lists, sha: sha(text) };
}

// A morning whose outcome day is not in the memory yet (the newest day): the same lists, no observation.
function morningNoTarget(byDay, d, opts) {
  if (!byDay[d]?.o) return null;
  const T = addDays(d, EDGE.h);
  const ghost = { ...byDay, [T]: byDay[T] || { o: {}, p: {} } };
  return morning(ghost, d, opts);
}

export function sheetText(d, lists) {
  const lines = [`edge|${EDGE.version}|${d}`];
  for (const side of ["short", "rank", "random"]) (lists[side] || []).forEach((p, i) => lines.push(`${side}|${i + 1}|${p.id}|${p.base}`));
  return lines.join("\n");
}

/** Seals the newest memory day when it is not sealed yet (pure): returns the new book and the sheet sealed, if any. */
export function sealNewest(book = {}, byDay) {
  const d = Object.keys(byDay).sort().at(-1);
  if (!d || book[d]) return { book, sealed: null };
  const s = sheetOf(byDay, d);
  if (!s) return { book, sealed: null };
  return { book: { ...book, [d]: s }, sealed: s };
}

const isWin = (base, y) => y + 1e-9 >= base * 2 && y >= base + 1;
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/** Grades every sealed sheet whose outcome day the memory holds (pure). */
export function gradeBook(book = {}, byDay) {
  const days = Object.keys(byDay).sort();
  const first = firstSeen(byDay), memStart = days[0];
  const rankTop = new Map();
  const rankOn = (d) => { if (!rankTop.has(d)) { const m = morning(byDay, d, { first, memStart }) || morningNoTarget(byDay, d, { first, memStart }); rankTop.set(d, new Set((m?.lists.rank || []).slice(0, EDGE.top).map((r) => r.id))); } return rankTop.get(d); };
  const graded = [];
  for (const s of Object.values(book).sort((a, b) => (a.d < b.d ? -1 : 1))) {
    const T = addDays(s.d, EDGE.h);
    const tgt = byDay[T]?.o;
    if (!tgt) continue;
    const per = {};
    for (const side of ["short", "rank", "random"]) {
      const picks = s.lists[side] || [];
      const g = picks.filter((p) => Number.isFinite(tgt[p.id]));
      per[side] = { picks: picks.length, graded: g.length, hits: g.filter((p) => isWin(p.base, tgt[p.id])).length, ratios: g.map((p) => tgt[p.id] / p.base) };
    }
    const leads = [];
    const rank0 = new Set((s.lists.rank || []).map((p) => p.id));
    for (const p of s.lists.short || []) {
      if (!Number.isFinite(tgt[p.id]) || !isWin(p.base, tgt[p.id])) continue;
      if (rank0.has(p.id)) { leads.push("same"); continue; }
      let lead = "never";
      for (let k = 1; k < EDGE.h; k++) if (rankOn(addDays(s.d, k)).has(p.id)) { lead = k; break; }
      leads.push(lead);
    }
    graded.push({ d: s.d, sha: s.sha, per, leads });
  }
  return graded;
}

export function edgeVerdict(graded = []) {
  let won = 0, lost = 0, tied = 0;
  const sum = { short: { graded: 0, hits: 0, ratios: [] }, rank: { graded: 0, hits: 0, ratios: [] }, random: { graded: 0, hits: 0, ratios: [] } };
  const leads = [];
  for (const g of graded) {
    for (const s of Object.keys(sum)) { sum[s].graded += g.per[s].graded; sum[s].hits += g.per[s].hits; sum[s].ratios.push(...g.per[s].ratios); }
    const a = g.per.short.graded ? g.per.short.hits / g.per.short.graded : 0, r = g.per.rank.graded ? g.per.rank.hits / g.per.rank.graded : 0;
    if (a > r) won += 1; else if (a < r) lost += 1; else tied += 1;
    leads.push(...g.leads);
  }
  const prec = (v) => (v.graded ? v.hits / v.graded : null);
  const p = signTest(won, lost);
  const sides = Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, { graded: v.graded, hits: v.hits, precision: prec(v), ci: wilson(v.hits, v.graded), demand: median(v.ratios) }]));
  const ahead = leads.filter((x) => typeof x === "number");
  const verdict = graded.length < EDGE.minMornings ? "IN_TEST"
    : p != null && p <= 0.05 && won > lost && prec(sum.short) > prec(sum.rank) ? "LEADS"
    : p != null && p <= 0.05 && lost > won ? "BEHIND" : "NOT_PROVEN";
  return { version: EDGE.version, mornings: graded.length, won, lost, tied, p, sides, leads: { hits: leads.length, same: leads.filter((x) => x === "same").length, ahead: ahead.length, never: leads.filter((x) => x === "never").length, medianDays: median(ahead) }, verdict };
}

export function edgeLines(v, sealed) {
  const f = (x) => (x == null ? "n/a" : `${(x * 100).toFixed(1)}%`);
  const s = v.sides;
  const L = [];
  if (sealed) L.push(`edge sealed ${sealed.d}: sha256 ${sealed.sha}`);
  L.push(`edge forward test (${v.version}): graded mornings ${v.mornings} of ${EDGE.minMornings} needed · ${v.verdict}`);
  L.push(`  short ${s.short.hits}/${s.short.graded} ${f(s.short.precision)} · rank ${s.rank.hits}/${s.rank.graded} ${f(s.rank.precision)} · random ${s.random.hits}/${s.random.graded} ${f(s.random.precision)} · mornings won ${v.won} lost ${v.lost} tied ${v.tied} · sign p ${v.p == null ? "n/a" : v.p.toFixed(3)}`);
  L.push(`  lead over the simple ranking: of ${v.leads.hits} H-SHORT hits, ${v.leads.same} were in its 20 the same morning, ${v.leads.ahead} entered later (median ${v.leads.medianDays ?? "n/a"} days), ${v.leads.never} never by day 6`);
  L.push(`  demand captured (median orders after 7 days / at the seal): short ${s.short.demand?.toFixed(2) ?? "n/a"} · rank ${s.rank.demand?.toFixed(2) ?? "n/a"} · random ${s.random.demand?.toFixed(2) ?? "n/a"}`);
  return L;
}
