// 🎥 The creators lab on the runner (radar-v3/lib/creatorLab.js): do creators whose earlier early showings
// were followed by demand name the next one before the orders show it? Read only, no network; the log prints
// totals only, never a phrase or a channel.
//   node scripts/radar-v3/creator-eval.mjs <radar state dir>   (Actions → "Radar V3 probe")
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { CREATOR_RULES, creatorRun, creatorVerdict, firstShowings, memoryAsHauls, phraseListings } from "../../radar-v3/lib/creatorLab.js";

const readJson = (p, f) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return f; } };
const SETTINGS = [{ h: 3, line: null, name: "3 days, +10%" }, { h: 7, line: null, name: "7 days, +25%" }, { h: 7, line: 100, name: "7 days, doubled" }];

export function verdictLines(name, v) {
  const t = (s) => (s ? `${s.rate ?? "-"}% (${s.hits}/${s.of}), won ${s.wins} lost ${s.losses} tied ${s.ties}, p ${s.p === null ? "-" : s.p.toFixed(3)}` : "-");
  const lines = [`creators ${name}: ${v.mornings} mornings ${v.from || "-"}..${v.to || "-"}, later half from ${v.splitAt || "-"}`];
  if (!v.mornings) return lines;
  for (const r of CREATOR_RULES) lines.push(`  later half · ${r.id}: ${t(v.late[r.id])}`);
  lines.push(`  chosen on the earlier half: ${v.chosen || "-"} · leads the simple ranking on the later half: ${v.leads ? "YES" : "no"}`);
  const p = (x) => `${x.proven.rate ?? "-"}% (${x.proven.hits}/${x.proven.n}) vs the rest ${x.rest.rate ?? "-"}% (${x.rest.hits}/${x.rest.n}), Fisher p ${x.p === null ? "-" : x.p.toFixed(4)}`;
  lines.push(`  proven discoverers' phrases, all mornings: ${p(v.provenAll)}`);
  lines.push(`  proven discoverers' phrases, later half: ${p(v.provenLate)} · holds: ${v.provenHolds ? "YES" : "no"}`);
  return lines;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const dir = process.argv[2] || "hunter-in";
  // The hunter's long creator memory when its state was opened beside the radar's (creators.json), else V1's 21 days.
  const memory = readJson(join(dir, "creators.json"), null);
  const hauls = memory?.p ? memoryAsHauls(memory) : readJson(join(dir, "hauls.json"), {});
  const since = memory?.since || null;
  console.log(`creators: memory source ${memory?.p ? `the hunter's own, kept since ${since}` : "the radar's haul memory (21 days)"}`);
  const pool = readJson(join(dir, "fresh.json"), {});
  const items = readJson(join(dir, "items.json"), {});
  const days = [...new Set(Object.values(items).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))].filter(Boolean).sort();
  const today = days.length ? new Date(Date.parse(`${days[days.length - 1]}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : null;
  const { start, phrases } = firstShowings(hauls, { start: since });
  const channels = new Set(Object.values(hauls).flatMap((d) => Object.values(d || {}).flat()));
  const matched = phraseListings(pool, new Set(phrases.keys()));
  console.log(`creators: memory from ${start || "-"} · phrases ${phrases.size} · channels ${channels.size} · phrases the store's new listings hold ${matched.size} · reading days ${days.length} through ${today || "-"}`);
  if (!today || !phrases.size) process.exit(0);
  for (const s of SETTINGS) for (const l of verdictLines(s.name, creatorVerdict(creatorRun(hauls, pool, items, today, { h: s.h, line: s.line, start: since })))) console.log(l);
}
