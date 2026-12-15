// 🧱 The durable-growth lab on the runner (radar-v3/lib/durableLab.js): why the withdrawn durable side read only
// saturated names, and which existing capability finds growth that lasts earlier than the simple ranking.
// Read only, no network; the log prints totals only — never an item, a store or a name.
//   node scripts/radar-v3/durable-eval.mjs <radar state dir>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DURABLE_LAB, durableLines, durableRun, durableVerdict, funnelAt, funnelLines } from "../../radar-v3/lib/durableLab.js";

const readJson = (p, fallback) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return fallback; } };

const dir = process.argv[2] || "hunter-in";
const today = process.env.LAB_TODAY || new Date().toISOString().slice(0, 10);
const state = {
  pool: readJson(join(dir, "fresh.json"), {}), items: readJson(join(dir, "items.json"), {}), prices: readJson(join(dir, "prices.json"), {}),
  hauls: readJson(join(dir, "hauls.json"), {}), noise: readJson(join(dir, "noise.json"), {}), window: readJson(join(dir, "window.json"), {}),
};
console.log(`durable lab: pool ${Object.keys(state.pool).length} listings · ${Object.keys(state.items).length} measured items · ${Object.keys(state.prices).length} price records · a look back, read only, never a sealed result`);
const t0 = Date.now();
const last = [...new Set(Object.values(state.items).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))].filter((d) => d < today).sort().pop() || today;
for (const line of funnelLines(funnelAt(state, last))) console.log(line);
for (const q of DURABLE_LAB.questions) {
  const rows = durableRun(state, today, q);
  for (const line of durableLines(`${q.id} (${q.k} picks a morning)`, rows, durableVerdict(rows))) console.log(line);
}
console.log(`durable lab: took ${Math.round((Date.now() - t0) / 1000)} s`);
