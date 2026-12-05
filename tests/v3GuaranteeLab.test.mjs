// 📜 The guarantee lab (radar-v3/lib/guaranteeLab.js; the owner, 5.12 night: "do everything in a breakthrough way,
// above everyone, really, without lies"): conformal selection names only the listings the radar can stand behind,
// with a share of misses at most α in expectation, and names nothing on a weak morning. These tests pin the
// conformal p-value and Benjamini–Hochberg, that the guarantee holds on an exchangeable world and fails loudly when
// the record breaks it, that no morning sees its own future, and that the log prints totals only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GUARANTEE, binomUpper, bhCount, calibrationOf, conformalP, guaranteeLines, guaranteeRun, guaranteeTotals, guaranteeVerdict } from "../radar-v3/lib/guaranteeLab.js";
import { GIANTS_LAB } from "../radar-v3/lib/giantsLab.js";

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test("the levels and the calibration window are fixed before the first run", () => {
  assert.deepEqual([...GUARANTEE.alphas], [0.1, 0.2, 0.3]);
  assert.equal(GUARANTEE.calibDays, 21);
  assert.equal(GUARANTEE.minCalib, 200);
  assert.equal(GUARANTEE.questions, GIANTS_LAB.questions, "the giants lab's own questions, never new ones");
});

test("the conformal p-value counts the misses scored at least as high, ties against it", () => {
  const cal = calibrationOf([{ s: 5, hit: true }, { s: 4, hit: false }, { s: 3, hit: false }, { s: 3, hit: true }, { s: 1, hit: false }]);
  assert.deepEqual(cal, { n: 5, hits: 2, misses: [4, 3, 1] });
  assert.equal(conformalP(9, cal), 1 / 6, "above every miss");
  assert.equal(conformalP(4, cal), 2 / 6, "a tie counts against it");
  assert.equal(conformalP(0, cal), 4 / 6);
  assert.equal(conformalP(1, { n: 0, misses: [] }), 1, "no calibration: nothing can be named");
});

test("Benjamini–Hochberg names the largest k whose p-value is under α·k/m", () => {
  assert.equal(bhCount([0.001, 0.008, 0.039, 0.041, 0.042, 0.06, 0.074, 0.205, 0.212, 0.216], 0.05), 2);
  assert.equal(bhCount([0.2, 0.3, 0.4], 0.1), 0, "a weak morning names nothing");
  assert.equal(bhCount([0.01, 0.02, 0.03], 0.1), 3);
  assert.ok(Math.abs(binomUpper(3, 10, 0.5) - 0.9453125) < 1e-9);
  assert.equal(binomUpper(0, 10, 0.2), 1);
});

test("on an exchangeable world the share of misses stays at most α on average, and it names more when it is sure", () => {
  const rand = rng(7);
  const draw = () => { const s = rand(); return { s, hit: rand() < s ** 4 }; };
  for (const alpha of [0.1, 0.2, 0.3]) {
    let fdp = 0, named = 0;
    const T = 300;
    for (let t = 0; t < T; t++) {
      const cal = calibrationOf(Array.from({ length: 1500 }, draw));
      const test = Array.from({ length: 300 }, draw).sort((a, b) => b.s - a.s);
      const k = bhCount(test.map((x) => conformalP(x.s, cal)), alpha);
      named += k;
      if (k) fdp += test.slice(0, k).filter((x) => !x.hit).length / k;
    }
    assert.ok(fdp / T <= alpha + 0.02, `α ${alpha}: mean miss share ${fdp / T}`);
    assert.ok(named > 0, "a strong world gets named");
  }
});

// The giants lab's own synthetic world: 400 listings read daily for 34 days, half of them jumping once.
const D0 = Date.parse("2026-11-01T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);
const TODAY = day(34);
function world() {
  const pool = {}, items = {};
  const words = ["alpha", "bravo", "cedar", "delta", "ember", "fable", "gloss", "haven", "ivory", "jolly"];
  for (let n = 0; n < 400; n++) {
    const id = String(5_000_000_000 + n);
    pool[id] = { id, title: `${words[n % 10]} ${words[(n * 7 + 3) % 10]}${n} gadget piece`, first: day(0), shop: `s${n}` };
    const s = [];
    let o = 40 + (n % 17) * 3;
    // A steady grower keeps growing (what the ranking sees), the rest stay flat.
    for (let i = 0; i <= 34; i++) { o = Math.round(o * (n % 4 === 0 ? 1.05 : 1.0)); s.push([day(i), o]); }
    items[id] = s;
  }
  return { pool, items, hauls: {}, noise: { sig: {} }, window: { hist: {} } };
}

test("the run: calibration only from outcomes known that morning, quiet until it is ready, and the promise read on the record", () => {
  const w = world();
  const q = GIANTS_LAB.questions[0];
  const rows = guaranteeRun(w, TODAY, q, q.lines[0]);
  assert.ok(rows.length >= 10);
  assert.equal(rows[0].ready, false, "the first morning has no graded past");
  assert.ok(rows.every((r) => r.ready || Object.values(r.sel).every((x) => x.k === 0)), "never named before the calibration is ready");
  assert.ok(rows.some((r) => r.ready && r.sel[0.1].k > 0), "the growers are named once the past shows them");
  const v = guaranteeVerdict(rows);
  assert.equal(v.per[0.1].late.kept, true);
  assert.equal(v.per[0.1].late.broken, false);
  // No morning sees its future: tripling every reading after day 20 leaves the earlier mornings' lists as they were.
  const b = world();
  for (const id of Object.keys(b.items)) b.items[id] = b.items[id].map(([d, o]) => [d, d > day(20) ? o * 3 : o]);
  const early = (rs) => rs.filter((r) => r.d <= day(14)).map((r) => ({ d: r.d, sel: r.sel, calN: r.calN }));
  assert.deepEqual(early(guaranteeRun(b, TODAY, q, q.lines[0])), early(rows));
});

test("a broken promise is said as broken, and the blind budget is the same number of picks", () => {
  const mk = (k, hits, cum) => ({ d: "2026-11-10", n: 100, hits: 10, ready: true, sel: { 0.1: { k, hits } }, cum });
  const bad = guaranteeTotals(Array.from({ length: 10 }, () => mk(10, 5, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])), 0.1);
  assert.equal(bad.kept, false);
  assert.equal(bad.broken, true, "half missed where 10% was promised");
  assert.equal(bad.fixed.K, 10);
  const quiet = guaranteeTotals([mk(0, 0, [0, 1])], 0.1);
  assert.equal(quiet.named, 0);
  assert.equal(quiet.kept, true, "a quiet morning keeps the promise by naming nothing");
  const text = guaranteeLines("x", [mk(0, 0, [0, 1])], guaranteeVerdict([mk(0, 0, [0, 1]), mk(0, 0, [0, 1])])).join("\n");
  assert.match(text, /quiet \(named nothing\)/);
});

test("the log prints totals only, the lab reads nothing but what it is given, and the probe runs it", () => {
  const w = world();
  const q = GIANTS_LAB.questions[0];
  const rows = guaranteeRun(w, TODAY, q, q.lines[0]);
  const text = guaranteeLines("pool 3 days +10%", rows, guaranteeVerdict(rows)).join("\n");
  assert.match(text, /at least 90% hits promised/);
  assert.doesNotMatch(text, /5000000|alpha|gadget/);
  const src = readFileSync(new URL("../radar-v3/lib/guaranteeLab.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /fetch\(|writeFile|process\.env/);
  const probe = readFileSync(new URL("../.github/workflows/radar-v3-probe.yml", import.meta.url), "utf8");
  assert.match(probe, /radar-v3\/lib\/guaranteeLab\.js/);
  const evalSrc = readFileSync(new URL("../scripts/radar-v3/edge-eval.mjs", import.meta.url), "utf8");
  assert.match(evalSrc, /guaranteeRun/);
});
