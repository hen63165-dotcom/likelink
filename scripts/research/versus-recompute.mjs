// EXP-015, evidence level SIGNED_AND_RECOMPUTED: the sealed duel's totals recomputed on a runner from the radar's own
// graded sheets (versus.json of the unpacked state, read only) by an independent count, and compared with the public
// board. Prints counts only (never an item number). Also the interval by mornings (each morning one cluster), which
// needs no assumed design effect. node scripts/research/versus-recompute.mjs <state dir> <board-public.json>
import { readFileSync } from "node:fs";
import { join } from "node:path";

const [dir, boardPath] = process.argv.slice(2);
const state = JSON.parse(readFileSync(join(dir, "versus.json"), "utf8"));
const board = JSON.parse(readFileSync(boardPath, "utf8"));
const SIDES = ["leader", "noise", "rank", "random"];
let allMatch = true;
for (const h of [3, 7]) {
  const tot = Object.fromEntries(SIDES.map((s) => [s, { hits: 0, of: 0 }]));
  const duel = { leader: { wins: 0, losses: 0, ties: 0 }, noise: { wins: 0, losses: 0, ties: 0 } };
  const diffs = { leader: [], noise: [] };
  let days = 0;
  for (const d of Object.keys(state.days || {}).sort()) {
    const g = state.days[d]?.graded?.[h];
    if (!g) continue;
    days += 1;
    for (const s of SIDES) { tot[s].hits += g[s]?.hits || 0; tot[s].of += g[s]?.of || 0; }
    const rate = (s) => (g[s]?.of ? g[s].hits / g[s].of : null);
    for (const s of ["leader", "noise"]) {
      if (rate(s) == null || rate("rank") == null) continue;
      const x = rate(s) - rate("rank");
      diffs[s].push(x);
      if (x > 0) duel[s].wins += 1; else if (x < 0) duel[s].losses += 1; else duel[s].ties += 1;
    }
  }
  const pub = (board.versus?.horizons || []).find((x) => x.h === h) || {};
  const same = (a, b) => a && b && a.hits === b.hits && a.of === b.of;
  const sameDuel = (a, b) => a && b && a.wins === b.wins && a.losses === b.losses && a.ties === b.ties;
  const ok = SIDES.every((s) => same(tot[s], pub[s])) && sameDuel(duel.leader, pub.leaderDuel) && sameDuel(duel.noise, pub.noiseDuel) && days === pub.days;
  if (!ok) allMatch = false;
  console.log(`versus recompute ${h} days: mornings ${days} (board ${pub.days ?? "-"}) · ${SIDES.map((s) => `${s} ${tot[s].hits}/${tot[s].of} (board ${pub[s]?.hits ?? "-"}/${pub[s]?.of ?? "-"})`).join(" · ")} · leader duel ${duel.leader.wins}-${duel.leader.losses}-${duel.leader.ties} · noise duel ${duel.noise.wins}-${duel.noise.losses}-${duel.noise.ties} → ${ok ? "MATCH" : "DIFFERS"}`);
  for (const s of ["leader", "noise"]) {
    const v = diffs[s], n = v.length;
    if (n < 2) { console.log(`versus by mornings ${h} days, ${s}: fewer than 2 mornings`); continue; }
    const mean = v.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
    const se = sd / Math.sqrt(n);
    console.log(`versus by mornings ${h} days, ${s} minus the simple ranking: mean ${(100 * mean).toFixed(1)} pts over ${n} mornings · 95% interval [${(100 * (mean - 2.1 * se)).toFixed(1)}, ${(100 * (mean + 2.1 * se)).toFixed(1)}] (each morning one cluster)`);
  }
}
console.log(`versus recompute: ${allMatch ? "every total on the public board MATCHES the graded sheets" : "a total DIFFERS from the public board (the board may be of another morning than the state)"}`);
