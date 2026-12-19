// 🔎 The radar state's inventory (research, read only): every file the unpacked state holds, its shape, how many
// entries, the field names its entries carry and which of them are dated series — counts and names only, never an
// item number, a title, a link or a value. Used to find data the radar already keeps that the product memory drops.
//   node scripts/research/state-inventory.mjs <unpacked state dir>
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isSeries = (v) => Array.isArray(v) && v.length > 0 && v.every((r) => Array.isArray(r) && DAY.test(String(r[0])));
export function shapeOf(v) {
  if (Array.isArray(v)) return { type: "array", n: v.length, series: isSeries(v) };
  if (!v || typeof v !== "object") return { type: typeof v };
  const keys = Object.keys(v);
  const sample = keys.slice(0, 400).map((k) => v[k]);
  const fields = {};
  let series = 0, objects = 0, idKeys = keys.filter((k) => /^\d{6,20}$/.test(k)).length, dayKeys = keys.filter((k) => DAY.test(k)).length;
  for (const e of sample) {
    if (isSeries(e)) { series += 1; continue; }
    if (e && typeof e === "object" && !Array.isArray(e)) { objects += 1; for (const [f, x] of Object.entries(e)) { const t = isSeries(x) ? "series" : Array.isArray(x) ? "array" : typeof x; (fields[f] ||= {})[t] = (fields[f][t] || 0) + 1; } }
  }
  return { type: "object", n: keys.length, idKeys, dayKeys, sampled: sample.length, seriesEntries: series, objectEntries: objects, fields: Object.fromEntries(Object.entries(fields).map(([f, t]) => [f, Object.entries(t).map(([a, b]) => `${a}:${b}`).join(",")])), topKeys: idKeys || dayKeys ? undefined : keys.slice(0, 30) };
}

if (process.argv[2]) {
  const dir = process.argv[2];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (!statSync(p).isFile() || !name.endsWith(".json")) { console.log(`${name}: ${statSync(p).size} bytes (not json)`); continue; }
    try { console.log(`${name}: ${statSync(p).size} bytes · ${JSON.stringify(shapeOf(JSON.parse(readFileSync(p, "utf8"))))}`); }
    catch (e) { console.log(`${name}: unreadable (${String(e.message).slice(0, 60)})`); }
  }
}
