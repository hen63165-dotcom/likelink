// 🔁 The replay on the runner (radar-v3/lib/replay.js): the hunter's own box run again on every past
// morning the radar's state still holds, graded by the readings after it, against the simple ranking and
// chance. A look back, said as one, never a sealed result. It opens the radar's state read only and asks
// no one (no network). The log prints counts only; the picks (names) are sealed to the viewing key.
//   node scripts/radar-v3/replay-eval.mjs <radar state dir> <out dir>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { REPLAY, lastReading, replayDay, replayDays, replayTables } from "../../radar-v3/lib/replay.js";
import { loadState, sealView } from "./run.mjs";
import { cohortLines, cohortReplay, cohortTables } from "../../radar-v3/lib/cohort.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const readJson = (p, fallback) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return fallback; } };

export function tableLines(t, { horizons = REPLAY.horizons } = {}) {
  const name = { box: "the box (two families, one from outside the marketplace; before the market and the world are read)", near: "two families of the marketplace alone", rank: "the simple ranking (the fastest-growing objects of the band)", chance: "chance (the band in the day's own order)" };
  return Object.entries(t).map(([side, per]) => `${name[side] || side}: ${horizons.map((hz) => `${hz} days: ${per[hz].hits} of ${per[hz].graded} picks took off (${per[hz].sharePct ?? "-"}%), unread ${per[hz].unread}; different objects ${per[hz].objectHits} of ${per[hz].objects} (${per[hz].objectSharePct ?? "-"}%)`).join(" · ")} · mornings it named anything ${per[horizons[0]].mornings}`);
}

async function main() {
  const [dir = "hunter-in", out = "hunter-out"] = process.argv.slice(2);
  const t0 = Date.now();
  const state = loadState(dir);
  const watch = readJson(join(ROOT, "scripts", "catalog", "radar-concepts.json"), {});
  const concepts = [...(Array.isArray(watch?.concepts) ? watch.concepts : []), ...(Array.isArray(state.discovered) ? state.discovered : [])];
  const pool = Object.values(state.pool || {});
  const withVec = pool.filter((e) => state.vectors[e.id]).length;
  const days = replayDays(state);
  console.log(`replay: the radar's pool ${pool.length} listings (${withVec} with the radar's own title vector) · readings to ${lastReading(state)} · mornings ${days.length} (${days[0] || "-"} … ${days[days.length - 1] || "-"})`);
  const runs = [];
  for (const d of days) {
    if (Date.now() - t0 > 40 * 60_000) { console.log(`replay: the clock ran out before ${d}`); break; }
    const r = replayDay(state, d, { concepts });
    runs.push(r);
    console.log(`replay ${d}: band ${r.band} · box ${r.sides.box.length} · near ${r.sides.near.length} · families 0/1/2/3/4 ${Object.values(r.families || {}).join("/")}`);
  }
  const t = replayTables(runs);
  for (const line of tableLines(t)) console.log(`replay: ${line}`);
  console.log("replay: what it cannot replay: the market's quiet check and the world's reading (asked live, never kept per day), listings the pool dropped after 21 days unseen, and the hunter's own title vectors (only the radar's are read)");
  // 📒 The cohort book written backwards: every unsold name inside the band on each past morning the radar
  // read its unsold listings, graded by the stores that came after it (radar-v3/lib/cohort.js).
  const cs = cohortReplay(state);
  const ct = cohortTables(cs);
  console.log(`replay, the cohort book: mornings ${cs.map((s) => `${s.d} (${s.rows.length} names)`).join(", ") || "-"}`);
  for (const line of cohortLines(null, ct).slice(1)) console.log(`replay, ${line}`);
  mkdirSync(out, { recursive: true });
  const doc = { v: 1, kind: "replay", at: new Date().toISOString(), rules: REPLAY, days: runs, tables: t, cohort: { tables: ct, sheets: cs.map((s) => ({ d: s.d, n: s.rows.length })) } };
  writeFileSync(join(out, "replay.enc"), sealView(doc, readFileSync(join(ROOT, "radar-v3", "view-key.pem"), "utf8")));
  console.log("replay: kept replay.enc (encrypted)");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
