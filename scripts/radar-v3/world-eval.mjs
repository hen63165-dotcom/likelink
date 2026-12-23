// 🌍 The world-wave lab, a look back (the owner, 23.12: "results now"). The radar's own memory holds, for the phrases
// of its sealed calls, what Google's search box showed in 13 countries on each reading day (google-race.json: day,
// countries completing it, countries measured, echo). For every measured listing whose own phrase has such a reading
// on a day it had 10+ orders, this asks: did listings the world was typing that day (3+ countries) grow +10% in the
// next 3 days (+25% in 7) more often than the others, and does that hold inside the same pace band, where the simple
// ranking sees no difference? A reading is used only for outcomes after it. Read only, no network; totals only.
//   node scripts/radar-v3/world-eval.mjs <state dir>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { featuresAt, PROMISE } from "../../src/lib/growth/radarPromise.js";
import { freshPhrase } from "../../src/lib/growth/freshRisers.js";
import { phraseKey } from "../../src/lib/growth/googleRace.js";
import { rowsOf, reached, dayNum } from "../../radar-v3/lib/missLab.js";

const readJson = (p, f) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return f; } };
const LINES = { 3: 10, 7: 25 };
const pct = (a, b) => (b ? `${Math.round((1000 * a) / b) / 10}%` : "-");
// One-sided Fisher exact p that the first share is larger.
export function fisher(a, n1, c, n2) {
  const lf = (n) => { let s = 0; for (let i = 2; i <= n; i++) s += Math.log(i); return s; };
  const b = n1 - a, d = n2 - c, N = n1 + n2, K = a + c;
  const lp = (x) => lf(n1) - lf(x) - lf(n1 - x) + lf(n2) - lf(K - x) - lf(n2 - K + x) - (lf(N) - lf(K) - lf(N - K));
  let p = 0;
  for (let x = a; x <= Math.min(n1, K); x++) if (K - x <= n2) p += Math.exp(lp(x));
  return b < 0 || d < 0 ? null : Math.min(1, p);
}
export function worldCases(items, pool, box) {
  const cases = [];
  for (const [id, e] of Object.entries(pool || {})) {
    const key = phraseKey(freshPhrase(e?.title || ""));
    const reads = key ? box?.[key] : null;
    if (!Array.isArray(reads) || !reads.length) continue;
    const rs = rowsOf(items[id]);
    reads.forEach((r, i) => {
      const [d, searched, measured, echo] = r;
      if (!(measured >= 8)) return;
      const f = featuresAt(items[id], d);
      if (!f || f.o < PROMISE.minOrders) return;
      const n = dayNum(d);
      const prev = i > 0 ? reads[i - 1] : null;
      const c = { id, d, searched, echo: !!echo, pace: f.pace, grew: prev ? searched - prev[1] : null, hit: {} };
      for (const h of [3, 7]) { const after = [0, 1].map((x) => rs.find((y) => y[0] === n + h + x)).find(Boolean); c.hit[h] = after ? reached(f.o, after[1], LINES[h]) : null; }
      cases.push(c);
    });
  }
  return cases;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2] || "hunter-in";
  const items = readJson(join(dir, "items.json"), {});
  const pool = readJson(join(dir, "fresh.json"), {});
  const g = readJson(join(dir, "google-race.json"), {});
  const box = g.box || {};
  const cases = worldCases(items, pool, box);
  console.log(`world lab: phrases with box readings ${Object.keys(box).length} · listings in the pool ${Object.keys(pool).length} · cases (a listing on a reading day with 10+ orders) ${cases.length}, listings ${new Set(cases.map((c) => c.id)).size}, days ${new Set(cases.map((c) => c.d)).size} · a look back, never a sealed result`);
  for (const h of [3, 7]) {
    const graded = cases.filter((c) => c.hit[h] !== null);
    if (!graded.length) { console.log(`world lab ${h} days: nothing graded`); continue; }
    const share = (f) => { const s = graded.filter(f); return [s.filter((c) => c.hit[h]).length, s.length]; };
    const groups = { "quiet (0 countries)": (c) => c.searched === 0, "first signs (1–2)": (c) => c.searched >= 1 && c.searched <= 2, "the world types it (3+)": (c) => c.searched >= 3, "half the countries (7+)": (c) => c.searched >= 7, "echo (tiktok/viral/amazon)": (c) => c.echo, "spreading since the last reading": (c) => c.grew !== null && c.grew > 0, "shrinking since the last reading": (c) => c.grew !== null && c.grew < 0 };
    console.log(`world lab ${h} days (+${LINES[h]}%): all ${pct(...share(() => true))} of ${graded.length} · ${Object.entries(groups).map(([n, f]) => { const [a, b] = share(f); return `${n} ${a}/${b} (${pct(a, b)})`; }).join(" · ")}`);
    const [a, n1] = share((c) => c.searched >= 3), [c0, n2] = share((c) => c.searched < 3);
    console.log(`world lab ${h} days: typed in 3+ countries against under 3: ${pct(a, n1)} of ${n1} against ${pct(c0, n2)} of ${n2} · Fisher one-sided p ${fisher(a, n1, c0, n2)?.toFixed(4) ?? "-"}`);
    // Inside the same pace band (thirds of the cases by pace): the simple ranking sees no difference there.
    const sorted = [...graded].sort((x, y) => x.pace - y.pace);
    const cut = (q) => sorted[Math.floor((sorted.length - 1) * q)].pace;
    const bands = [["slow third", (c) => c.pace <= cut(1 / 3)], ["middle third", (c) => c.pace > cut(1 / 3) && c.pace <= cut(2 / 3)], ["fast third", (c) => c.pace > cut(2 / 3)]];
    console.log(`world lab ${h} days, inside the same pace band: ${bands.map(([n, f]) => { const [x1, m1] = share((c) => f(c) && c.searched >= 3), [x2, m2] = share((c) => f(c) && c.searched < 3); return `${n}: typed ${x1}/${m1} (${pct(x1, m1)}) against not ${x2}/${m2} (${pct(x2, m2)}), p ${fisher(x1, m1, x2, m2)?.toFixed(3) ?? "-"}`; }).join(" · ")}`);
  }
}
