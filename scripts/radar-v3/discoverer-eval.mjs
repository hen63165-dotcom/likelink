// 🔭 The discoverers lab on the runner (radar-v3/lib/discovererLab.js): does a store whose earlier new
// listings took off pick the next takeoff before its orders show it? Read only, no network; the log prints
// totals only, never an item or a store.
//   node scripts/radar-v3/discoverer-eval.mjs <radar state dir>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DISC_RULES, discovererRun, discovererVerdict } from "../../radar-v3/lib/discovererLab.js";

const readJson = (p, f) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return f; } };
const SETTINGS = [{ h: 3, line: null, name: "3 days, +10%" }, { h: 7, line: null, name: "7 days, +25%" }, { h: 3, line: 100, name: "3 days, doubled" }, { h: 7, line: 100, name: "7 days, doubled" }];

/** The lines a verdict prints: totals only. */
export function verdictLines(name, v) {
  const t = (s) => (s ? `${s.rate ?? "-"}% (${s.hits}/${s.of}), won ${s.wins} lost ${s.losses} tied ${s.ties}, p ${s.p === null ? "-" : s.p.toFixed(3)}` : "-");
  const lines = [`discoverers ${name}: ${v.mornings} mornings ${v.from || "-"}..${v.to || "-"}, later half from ${v.splitAt || "-"}`];
  if (!v.mornings) return lines;
  for (const r of DISC_RULES) lines.push(`  later half · ${r.id}: ${t(v.late[r.id])}`);
  lines.push(`  chosen on the earlier half: ${v.chosen || "-"} · leads the simple ranking on the later half: ${v.leads ? "YES" : "no"}`);
  const p = (x) => `${x.proven.rate ?? "-"}% (${x.proven.hits}/${x.proven.n}) vs the rest ${x.rest.rate ?? "-"}% (${x.rest.hits}/${x.rest.n}), ×${x.times ?? "-"}, Fisher p ${x.p === null ? "-" : x.p.toFixed(4)}`;
  lines.push(`  proven discoverers' new listings, all mornings: ${p(v.provenAll)}`);
  lines.push(`  proven discoverers' new listings, later half: ${p(v.provenLate)} · holds: ${v.provenHolds ? "YES" : "no"}`);
  return lines;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const dir = process.argv[2] || "hunter-in";
  const pool = readJson(join(dir, "fresh.json"), {});
  const items = readJson(join(dir, "items.json"), {});
  const days = [...new Set(Object.values(items).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))].filter(Boolean).sort();
  const today = days.length ? new Date(Date.parse(`${days[days.length - 1]}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : null;
  const shops = Object.values(pool).filter((e) => e?.shop).length;
  console.log(`discoverers: pool ${Object.keys(pool).length} listings (${shops} with a store id) · ${days.length} reading days · through ${today || "-"}`);
  if (!today) process.exit(0);
  for (const s of SETTINGS) for (const l of verdictLines(s.name, discovererVerdict(discovererRun(pool, items, today, { h: s.h, line: s.line })))) console.log(l);
}
