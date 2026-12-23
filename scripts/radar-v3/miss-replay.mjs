// 🩺 The miss rule on the blind test's own sample, a look back. For every morning of the last 45 days it rebuilds the
// sealed duel's public sample (up to 400 items with 10+ orders, the day's hash order) and the simple ranking's 20 by the
// frozen radar's own pace (read only), then the same order without the picks the miss rule marks, and grades both by the
// duel's lines (+10% in 3 days, +25% in 7) from the radar's own readings. The two claims were fixed by the miss lab
// before this file was written (radar-v3/lib/missDuel.js); the blind test itself is unchanged and this is never its
// result. Read only, no network; totals only, never an item.   node scripts/radar-v3/miss-replay.mjs <state dir>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { featuresAt, PROMISE } from "../../src/lib/growth/radarPromise.js";
import { MISS, MISS_RULES, rowsOf, factsAt, reached, dayNum, dayStr, signP } from "../../radar-v3/lib/missLab.js";
import { MISS_DUEL } from "../../radar-v3/lib/missDuel.js";

const K = 20;
const PER_DAY = 400;
const TEST_FROM = "2026-11-29";
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
const readJson = (p, f) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return f; } };

export function replayMorning(items, index, d, h) {
  const n = dayNum(d);
  const ids = Object.keys(items).filter((id) => /^\d{6,20}$/.test(id) && (featuresAt(items[id], d)?.o ?? -1) >= PROMISE.minOrders)
    .sort((a, b) => fnv(`${d}|${a}`) - fnv(`${d}|${b}`) || (a < b ? -1 : 1)).slice(0, PER_DAY);
  if (ids.length < K * 5) return null;
  const rows = ids.map((id) => {
    const f = featuresAt(items[id], d);
    const rs = index.get(id) || [];
    const after = [0, 1, 2, 3].map((x) => rs.find((r) => r[0] === n + h + x)).find(Boolean);
    return { id, o: f.o, pace: f.pace, marks: factsAt(rs, n)?.marks || {}, hit: after ? reached(f.o, after[1], MISS.lines[h]) : null };
  }).sort((a, b) => b.pace - a.pace || (a.id < b.id ? -1 : 1));
  const side = (list) => { const g = list.filter((x) => x.hit !== null); return { hits: g.filter((x) => x.hit).length, of: g.length }; };
  const out = { d, sides: { ranking: side(rows.slice(0, K)) } };
  for (const r of MISS_RULES) out.sides[r] = side(rows.filter((x) => !x.marks[r]).slice(0, K));
  return out.sides.ranking.of ? out : null;
}

export function replayTotals(mornings, rule) {
  const t = { mornings: mornings.length, hits: 0, of: 0, rHits: 0, rOf: 0, won: 0, lost: 0, tied: 0 };
  for (const m of mornings) {
    const a = m.sides[rule]; const b = m.sides.ranking;
    t.hits += a.hits; t.of += a.of; t.rHits += b.hits; t.rOf += b.of;
    const ra = a.of ? a.hits / a.of : 0; const rb = b.of ? b.hits / b.of : 0;
    if (ra > rb) t.won++; else if (ra < rb) t.lost++; else t.tied++;
  }
  return { ...t, p: signP(t.won, t.lost) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const items = readJson(join(process.argv[2] || "hunter-in", "items.json"), {});
  const index = new Map(Object.entries(items).map(([id, s]) => [id, rowsOf(s)]));
  const days = [...new Set(Object.values(items).flatMap((s) => (Array.isArray(s) ? s.map((r) => r?.[0]) : [])))].filter(Boolean).sort();
  if (!days.length) { console.log("miss replay: no readings"); process.exit(0); }
  const last = dayNum(days[days.length - 1]);
  console.log(`miss replay: the blind test's own sample rebuilt (${PER_DAY} a morning), readings to ${days[days.length - 1]} · a look back, never the sealed result`);
  const pct = (a, b) => (b ? `${Math.round((a / b) * 1000) / 10}%` : "-");
  for (const h of [3, 7]) {
    const all = [];
    for (let n = last - 45; n + h <= last; n++) { const m = replayMorning(items, index, dayStr(n), h); if (m) all.push(m); }
    const test = all.filter((m) => m.d >= TEST_FROM);
    const claim = MISS_DUEL.claims[h];
    for (const [name, set] of [["the blind test's mornings (from 29.11)", test], ["every morning of 45 days", all]]) {
      if (!set.length) { console.log(`miss replay ${h} days · ${name}: no morning`); continue; }
      console.log(`miss replay ${h} days (+${MISS.lines[h]}%) · ${name}: ${set.length} mornings ${set[0].d}..${set[set.length - 1].d}`);
      for (const r of MISS_RULES) {
        const t = replayTotals(set, r);
        console.log(`  ${r === claim ? "CLAIM " : "      "}${r.padEnd(14)} ${t.hits}/${t.of} (${pct(t.hits, t.of)}) against the simple ranking ${t.rHits}/${t.rOf} (${pct(t.rHits, t.rOf)}) · mornings won ${t.won} lost ${t.lost} tied ${t.tied} (sign p ${t.p === null ? "-" : t.p.toFixed(3)})`);
      }
    }
  }
}
