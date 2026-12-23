// 🪞 The echo lab on the runner (radar-v3/lib/echoLab.js): does knowing which orders leave the store's 30-day
// window pick what grows in 3 and 7 days better than the simple ranking? Read only, no network; totals only.
//   node scripts/radar-v3/echo-eval.mjs <radar state dir>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ECHO, ECHO_SIDES, dayNum, dayStr, echoRun, echoVerdict } from "../../radar-v3/lib/echoLab.js";

const readJson = (p, f) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return f; } };

/** The lines a verdict prints: totals only, never an item. */
export function echoLines(name, v) {
  if (!v.mornings) return [`echo ${name}: no morning to grade yet`];
  const lines = [`echo ${name}: ${v.mornings} mornings ${v.from}..${v.to} · the pool's own share that grew ${v.baseRate}%`];
  for (const side of ECHO_SIDES) {
    const s = v.sides[side];
    lines.push(`  ${side.padEnd(8)} ${s.hits}/${s.of} (${s.rate}%)${side === "ranking" ? "" : ` · mornings won ${s.won} lost ${s.lost} tied ${s.tied} (sign p ${s.p === null ? "-" : s.p.toFixed(3)}) · pooled Fisher p ${s.fisher === null ? "-" : s.fisher.toFixed(4)} · leads the simple ranking: ${s.leads ? "YES" : "no"}`}`);
  }
  return lines;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const dir = process.argv[2] || "hunter-in";
  const items = readJson(join(dir, "items.json"), {});
  const days = [...new Set(Object.values(items).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))].filter(Boolean).sort();
  if (!days.length) { console.log("echo: no readings"); process.exit(0); }
  const today = days[days.length - 1];
  const informedFrom = dayStr(dayNum(days[0]) + ECHO.window);
  console.log(`echo: ${Object.keys(items).length} measured items · ${days.length} reading days ${days[0]}..${today} · the leaving orders are real history from ${informedFrom} (before it, a flat prior) · a look back, never a sealed result`);
  for (const h of [3, 7]) {
    const rows = echoRun(items, today, h);
    const name = `${h} days, +${ECHO.lines[h]}%`;
    console.log(`echo ${name}: pool a morning ${rows.map((r) => r.n).join("/") || "-"} · of it echo-informed ${rows.map((r) => r.informed).join("/") || "-"} · the echo's top 20 shared with the ranking's ${rows.map((r) => r.shared).join("/") || "-"}`);
    for (const l of echoLines(`${name}, every morning`, echoVerdict(rows))) console.log(l);
    const informed = rows.filter((r) => r.d >= informedFrom);
    for (const l of echoLines(`${name}, echo-informed mornings (from ${informedFrom})`, echoVerdict(informed))) console.log(l);
    const late = informed.slice(Math.floor(informed.length / 2));
    for (const l of echoLines(`${name}, the later half of them`, echoVerdict(late))) console.log(l);
  }
}
