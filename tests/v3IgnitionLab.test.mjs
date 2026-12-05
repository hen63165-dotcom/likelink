// 🔥 The ignition lab (radar-v3/lib/ignitionLab.js; the owner, 5.12 night: "find the way without Meta"): does a
// small product's sudden jump at few stores predict what comes next, against the simple ranking's same-count picks?
// These tests pin the rules written before the first run, the jump's reading, that the outcome never chooses the
// jumps, the verdict, and that the log prints totals only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { IGNITION, ignitionLines, ignitionRun, ignitionVerdict, jumpOf } from "../radar-v3/lib/ignitionLab.js";

const D0 = Date.parse("2026-11-01T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);

test("the rules are fixed before the first run", () => {
  assert.equal(IGNITION.smallMax, 30);
  assert.deepEqual([IGNITION.times, IGNITION.plus], [3, 20]);
  assert.deepEqual({ ...IGNITION.strict }, { times: 10, plus: 100 });
  assert.equal(IGNITION.maxSellers, 3);
  assert.deepEqual(IGNITION.lines.map((l) => [l.h, l.line]), [[7, 100], [3, 10]]);
});

test("a jump is read from the store's own counts three days apart, new or dormant", () => {
  const dormant = [[day(0), 12], [day(10), 12], [day(17), 13], [day(20), 60]];
  assert.deepEqual(jumpOf(dormant, day(20)), { o3: 13, o: 60, ign: true, strict: false, kind: "dormant" });
  const fresh = [[day(14), 8], [day(17), 9], [day(20), 140]];
  const j = jumpOf(fresh, day(20));
  assert.equal(j.kind, "new");
  assert.equal(j.strict, true, "×10 and +100: the claim's own line");
  assert.equal(jumpOf([[day(17), 40], [day(20), 200]], day(20)).ign, false, "over 30 three days before: never small");
  assert.equal(jumpOf([[day(17), 10], [day(20), 25]], day(20)).ign, false, "+15 is under +20");
  assert.equal(jumpOf([[day(20), 25]], day(20)), null, "one reading: no jump");
});

// 300 listings read daily, 10 different stores per name except the first 60 (one store each). On day 12 the
// first 60 jump; when `keeps` they keep growing, otherwise they stall. The rest grow steadily (what the ranking sees).
function world({ keeps = true } = {}) {
  const pool = {}, items = {};
  const words = ["alpha", "bravo", "cedar", "delta", "ember", "fable", "gloss", "haven", "ivory", "jolly"];
  for (let n = 0; n < 300; n++) {
    const id = String(6_000_000_000 + n);
    const name = n < 60 ? `${words[n % 10]}${n} ${words[(n * 3) % 10]}${n} gadget` : `${words[n % 10]} ${words[(n * 7 + 3) % 10]} piece`;
    pool[id] = { id, title: name, first: day(0), shop: n < 60 ? `solo${n}` : `s${n}` };
    const s = [];
    let o = n < 60 ? 10 : 40 + (n % 30);
    for (let i = 0; i <= 30; i++) {
      if (n < 60) o = i === 12 ? 60 : i > 12 ? Math.round(o * (keeps ? 1.15 : 1.0)) : o;
      else o = Math.round(o * 1.02);
      s.push([day(i), o]);
    }
    items[id] = s;
  }
  return { pool, items };
}

test("jumps that keep going lead the ranking's same-count picks; jumps that stall do not", () => {
  const up = ignitionRun(world({ keeps: true }), day(30), IGNITION.lines[0]);
  const at12 = up.find((r) => r.d === day(12));
  assert.ok(at12.jumps >= 40, `the jumps at one store are counted (named ones): ${at12.jumps}`);
  assert.equal(at12.jumpHits, at12.jumps, "every one of them kept going");
  const flat = ignitionRun(world({ keeps: false }), day(30), IGNITION.lines[0]);
  assert.equal(flat.find((r) => r.d === day(12)).jumpHits, 0);
  // The outcome never chooses the jumps: the same listings jump in both worlds.
  assert.equal(flat.find((r) => r.d === day(12)).jumps, at12.jumps);
});

test("the verdict reads the later half, and the log prints totals only", () => {
  const rows = ignitionRun(world({ keeps: true }), day(30), IGNITION.lines[1]);
  const v = ignitionVerdict(rows);
  assert.ok(v.splitAt);
  const text = ignitionLines("3 days +10%", rows, v).join("\n");
  assert.match(text, /jumps at few stores/);
  assert.doesNotMatch(text, /6000000|alpha|gadget/);
  const src = readFileSync(new URL("../radar-v3/lib/ignitionLab.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /fetch\(|writeFile|process\.env/);
  const probe = readFileSync(new URL("../.github/workflows/radar-v3-probe.yml", import.meta.url), "utf8");
  assert.match(probe, /radar-v3\/lib\/ignitionLab\.js/);
  assert.match(readFileSync(new URL("../scripts/radar-v3/edge-eval.mjs", import.meta.url), "utf8"), /ignitionRun/);
});
