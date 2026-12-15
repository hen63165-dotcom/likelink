// 🧱 The durable-growth lab (radar-v3/lib/durableLab.js): read only, no future seen, the verdict only on durable2
// and only on the later half; the funnel reads the market only from the radar's memory (unread is never counted).
import test from "node:test";
import assert from "node:assert/strict";
import { DURABLE_CONTENDERS, DURABLE_LAB, durableRun, durableVerdict, funnelAt, marketMemory } from "../radar-v3/lib/durableLab.js";

const DAYMS = 86_400_000;
const dayStr = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);
const start = Math.round(Date.parse("2026-11-01T00:00:00Z") / DAYMS);

function world({ n = 90, days = 45, seed = 1 } = {}) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const pool = {}, items = {};
  for (let i = 0; i < n; i++) {
    const id = String(1000 + i);
    pool[id] = { title: `shiny widget${i % 30} holder${i % 7} gadget`, first: dayStr(start), shop: `s${i % 40}` };
    let o = 20 + Math.floor(rnd() * 200);
    const g = rnd() * 0.06 - 0.01;
    items[id] = [];
    for (let d = 0; d < days; d++) { items[id].push([dayStr(start + d), Math.round(o)]); o *= 1 + g; }
  }
  return { pool, items, prices: {}, hauls: {}, noise: { sig: {} }, window: { hist: {} } };
}

test("the market memory counts only names the radar read, the newest within 21 days", () => {
  const m = marketMemory({ window: { hist: { "p:shiny+widget": { r: [["2026-11-01", 900], ["2026-11-20", 2500]] }, "p:old+thing": { r: [["2026-10-01", 50]] } } } }, "2026-11-25");
  assert.equal(m.size, 1);
  assert.equal([...m.values()][0], 2500);
});

test("the funnel never counts an unread market as saturated or open", () => {
  const f = funnelAt(world(), dayStr(start + 30));
  for (const x of [...f.stages, ...f.alone, ...f.bases]) { assert.equal(x.read, 0); assert.equal(x.saturated, 0); assert.equal(x.satPct, null); }
  assert.ok(f.stages[0].rows > 0);
});

test("no morning sees its future: changing readings after a morning's 14 days leaves its picks as they were", () => {
  const a = world();
  const today = dayStr(start + 45);
  const q = DURABLE_LAB.questions[0];
  const ra = durableRun(a, today, q);
  assert.ok(ra.length > 0);
  const b = structuredClone(a);
  const lastMorning = ra.at(-1).d;
  const cutoff = Math.round(Date.parse(`${lastMorning}T00:00:00Z`) / DAYMS) + 14 + 3;
  for (const s of Object.values(b.items)) for (const r of s) if (Math.round(Date.parse(`${r[0]}T00:00:00Z`) / DAYMS) > cutoff) r[1] *= 7;
  const rb = durableRun(b, today, q);
  assert.deepEqual(rb.map((r) => [r.d, r.n, r.winners]), ra.map((r) => [r.d, r.n, r.winners]));
  for (const c of DURABLE_CONTENDERS) assert.deepEqual(rb.map((r) => r.v[c].k), ra.map((r) => r.v[c].k));
});

test("the verdict reads only durable2 on the later half, and says when the mornings are too few", () => {
  const rows = durableRun(world(), dayStr(start + 45), DURABLE_LAB.questions[0]);
  const v = durableVerdict(rows.slice(0, 4));
  assert.equal(v.enough, false);
  assert.equal(v.leads, false);
});
