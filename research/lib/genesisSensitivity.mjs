// EXP-010, a dependence-aware sensitivity analysis of EXP-009 (registered 18.12, after EXP-009's look back was read
// and before this analysis ran; EXP-009 itself is unchanged). Pure, research only.
//
// THE PROTOCOL (research/experiments/EXP-010.json pins the hash of this block):
//   Input        : EXP-009's own evaluation-half mornings and lists, exactly as challenge() returns them.
//   Overlap      : a listing is followed for 7 days, so consecutive mornings share outcome windows. (a) Spaced: only
//                  mornings at least 7 days apart, starting from the first evaluation morning; genesis against radar
//                  by EXP-009's morning duel (both sides >= 10 graded picks), sign test.
//   Repeats      : the same listing is often picked on several mornings. (b) Once: each listing counted once per
//                  strategy, at its first on-time-graded appearance in the evaluation half; pooled precision of genesis
//                  against radar, one-sided Fisher exact test.
//   Reading      : GENESIS's look-back lead counts as robust to dependence only if (a) won more spaced mornings than
//                  it lost AND (b) has a higher once-per-listing precision with Fisher p <= 0.05. Otherwise NOT ROBUST.
//                  Either way this is a look back and proves nothing about the future.

import { signTest } from "./winnerStudy.js";
import { fisherGreater, GC } from "./genesisChallenge.mjs";

export function sensitivity(evals, { from, to }) {
  const test = evals.filter((e) => e.d >= from && e.d <= to).sort((a, b) => (a.d < b.d ? -1 : 1));
  const spaced = [];
  for (const e of test) if (!spaced.length || (Date.parse(e.d) - Date.parse(spaced.at(-1).d)) / 86400000 >= 7) spaced.push(e);
  let won = 0, lost = 0, tied = 0, unread = 0;
  for (const e of spaced) {
    const a = e.grades.genesis, b = e.grades.radar;
    if (!a || !b || a.graded < GC.minRead || b.graded < GC.minRead) { unread += 1; continue; }
    const pa = a.hits / a.graded, pb = b.hits / b.graded;
    if (pa > pb) won += 1; else if (pa < pb) lost += 1; else tied += 1;
  }
  const once = (side) => {
    const seen = new Set();
    let graded = 0, hits = 0;
    for (const e of test) {
      const g = e.grades[side];
      if (!g) continue;
      const hit = new Set(g.hitIds);
      for (const id of g.gradedIds || []) { if (seen.has(id)) continue; seen.add(id); graded += 1; if (hit.has(id)) hits += 1; }
    }
    return { listings: graded, hits, precision: graded ? hits / graded : null };
  };
  const g = once("genesis"), r = once("radar");
  const fisher = fisherGreater(g.hits, g.listings, r.hits, r.listings);
  const robust = won > lost && g.precision !== null && r.precision !== null && g.precision > r.precision && fisher !== null && fisher <= 0.05;
  return { version: "genesis-sensitivity-1", spaced: { mornings: spaced.map((e) => e.d), won, lost, tied, unread, p: signTest(won, lost) }, once: { genesis: g, radar: r, fisher }, verdict: robust ? "ROBUST" : "NOT_ROBUST", lookBackOnly: true };
}
