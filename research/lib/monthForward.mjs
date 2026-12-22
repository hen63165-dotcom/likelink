// EXP-021, THE MONTH, FORWARD (22.12). EXP-020 could not decide: its development half graded 2 listings for the
// contender, so by its own protocol nothing was chosen (NOT_PROVEN). Its evaluation table, read as a description
// only, showed steady growth at 14/34 against the simple ranking's 13/54 after 28 days. This is the test of that
// sign on outcomes that did not exist when this was written: the mornings below end after 22.12.2026.
// Research only, pure; nothing of a radar, the hunter, the site or the archive changes; EXP-020 is not changed.
//
// THE PROTOCOL (research/experiments/EXP-021.json pins the hash of this block; written before any outcome existed):
//   Mornings   : the memory days from 2026-11-25 to 2026-12-14 (20 mornings). Their d + 28 falls on 2026-12-23 to
//                2027-01-11: no outcome of theirs was readable on the day of registration.
//   Lists      : EXP-020's own, unchanged (monthMorning): `rank` (the simple ranking) and `steady` (both halves of
//                the week grew by 5% or more, ordered by the smaller pace); `random` beside them. 20 names a morning.
//   Outcome    : EXP-020's: an on-time reading on d + 28 at 1.5 x the orders of d or more is a HIT; lower a MISS;
//                no reading UNREAD, never counted.
//   Reading    : once, when all 20 mornings have their d + 28 in the memory (from 2027-01-11). An earlier run prints
//                WAITING with the mornings so far and decides nothing.
//   Decision   : once per listing, steady against rank: LEADS only with at least 30 graded listings a side,
//                precision at least 1.2 x rank's, one-sided Fisher p <= 0.05 and more mornings won than lost;
//                BEHIND on the mirror; else NOT_PROVEN. Both tables printed with 95% Wilson intervals.
//   Limit      : one marketplace, shipped to one country, 20 mornings with overlapping windows. A lead here is the
//                first forward evidence for a 28-day rule and still one test; a loss is written as a loss.

import { monthMorning } from "./monthLab.mjs";
import { signTest } from "./winnerStudy.js";
import { fisherGreater } from "./genesisNext.mjs";
import { wilson } from "./genesisAutopsy.mjs";

export const MF = Object.freeze({ version: "month-forward-1", from: "2026-11-25", to: "2026-12-14", mornings: 20, min: 30, lift: 1.2, alpha: 0.05 });
const SIDES = ["rank", "steady", "random"];

export function monthForward(byDay) {
  const want = Object.keys(byDay).sort().filter((d) => d >= MF.from && d <= MF.to);
  const evals = want.map((d) => monthMorning(byDay, d)).filter(Boolean);
  const table = Object.fromEntries(SIDES.map((k) => {
    const seen = new Map();
    for (const e of evals) for (const p of e.lists[k]) if (p.on && !seen.has(p.id)) seen.set(p.id, p.win);
    const n = seen.size, h = [...seen.values()].filter(Boolean).length;
    return [k, { listings: n, hits: h, precision: n ? h / n : null, interval: wilson(h, n) }];
  }));
  let won = 0, lost = 0, tied = 0, unread = 0;
  for (const e of evals) {
    const a = e.lists.steady.filter((p) => p.on), b = e.lists.rank.filter((p) => p.on);
    if (a.length < 10 || b.length < 10) { unread += 1; continue; }
    const pa = a.filter((p) => p.win).length / a.length, pb = b.filter((p) => p.win).length / b.length;
    if (pa > pb) won += 1; else if (pa < pb) lost += 1; else tied += 1;
  }
  const s = table.steady, r = table.rank;
  const lift = r.precision ? s.precision / r.precision : s.precision > 0 ? Infinity : null;
  const fisher = fisherGreater(s.hits, s.listings, r.hits, r.listings), back = fisherGreater(r.hits, r.listings, s.hits, s.listings);
  let verdict = "WAITING";
  if (evals.length >= MF.mornings) {
    const enough = s.listings >= MF.min && r.listings >= MF.min;
    verdict = enough && lift != null && lift >= MF.lift && fisher != null && fisher <= MF.alpha && won > lost ? "LEADS"
      : enough && lift != null && lift <= 1 / MF.lift && back != null && back <= MF.alpha && lost > won ? "BEHIND" : "NOT_PROVEN";
  }
  return { version: MF.version, mornings: evals.length, of: MF.mornings, table, duel: { won, lost, tied, unread, p: signTest(won, lost) }, lift, fisher, verdict };
}

const pct = (x) => (x == null ? "-" : `${(100 * x).toFixed(1)}%`);
export function monthForwardLines(r) {
  const t = r.table;
  return [
    `EXP-021 the month, forward (${MF.from}..${MF.to}): ${r.mornings}/${r.of} mornings graded`,
    `  once per listing: ${SIDES.map((k) => `${k} ${t[k].hits}/${t[k].listings} ${pct(t[k].precision)} [${pct(t[k].interval?.lo)}, ${pct(t[k].interval?.hi)}]`).join(" | ")}`,
    `  steady against rank: lift x${r.lift == null ? "-" : Number(r.lift).toFixed(2)}; Fisher p ${r.fisher == null ? "-" : r.fisher.toFixed(4)}; mornings ${r.duel.won}-${r.duel.lost}-${r.duel.tied} (${r.duel.unread} unread): ${r.verdict}`,
  ];
}
