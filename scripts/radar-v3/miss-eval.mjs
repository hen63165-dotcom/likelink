// 🩺 The miss lab on the runner (radar-v3/lib/missLab.js): the simple ranking minus the picks a rule marks as its
// likely misses. Read only, no network; totals only, never an item.   node scripts/radar-v3/miss-eval.mjs <state dir>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MISS, MISS_RULES, missRun, missVerdict } from "../../radar-v3/lib/missLab.js";

const readJson = (p, f) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return f; } };
const items = readJson(join(process.argv[2] || "hunter-in", "items.json"), {});
const days = [...new Set(Object.values(items).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))].filter(Boolean).sort();
if (!days.length) { console.log("miss: no readings"); process.exit(0); }
const today = days[days.length - 1];
console.log(`miss: ${Object.keys(items).length} measured items · reading days ${days[0]}..${today} · a look back, never a sealed result`);
for (const h of [3, 7]) {
  const v = missVerdict(missRun(items, today, h));
  const name = `${h} days, +${MISS.lines[h]}%`;
  if (!v.mornings) { console.log(`miss ${name}: no morning to grade`); continue; }
  console.log(`miss ${name}: ${v.mornings} mornings ${v.from}..${v.to}, the later half from ${v.splitAt}`);
  console.log(`  the ranking's own top 20, by mark (marked hit share against the clear ones): ${MISS_RULES.map((r) => `${r} ${v.marks[r].markedRate ?? "-"}% of ${v.marks[r].marked} vs ${v.marks[r].clearRate ?? "-"}% of ${v.marks[r].clear}`).join(" · ")}`);
  const line = (s, x) => `${s.padEnd(14)} ${x.hits}/${x.of} (${x.rate}%)${s === "ranking" ? "" : ` · won ${x.won} lost ${x.lost} tied ${x.tied} (p ${x.p === null ? "-" : x.p.toFixed(3)})`}`;
  for (const s of ["ranking", ...MISS_RULES]) console.log(`  earlier half · ${line(s, v.early[s])}`);
  for (const s of ["ranking", ...MISS_RULES]) console.log(`  later half   · ${line(s, v.late[s])}`);
  console.log(`  chosen on the earlier half: ${v.chosen} · on the later half ${v.late[v.chosen].rate}% against the simple ranking ${v.late.ranking.rate}% · leads: ${v.leads ? "YES" : "no"}`);
}
