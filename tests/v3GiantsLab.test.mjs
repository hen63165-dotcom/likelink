// 🏛️ The giants lab (radar-v3/lib/giantsLab.js; the owner, 5.12: "check, combine, unite and find the method nobody
// found, that beats everyone"): every giant's lens replayed on the radar's own past mornings, united two ways (the
// council's weighted votes, and momentum multiplied by each lens's graded lift), plus an empirical-Bayes pace, each
// against the simple ranking, walk-forward, the verdict on the later half only. These tests pin that the lifts see
// only outcomes known by the morning, that a lens that truly predicts is learned and wins, that a lens that does not
// is never credited, and that the log prints totals only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONTENDERS, GIANTS_LAB, GIANT_LENSES, fitStack, giantsLines, giantsRun, giantsVerdict, liftsOf, memoryAt, stackFeatures } from "../radar-v3/lib/giantsLab.js";
import { sellersByName } from "../radar-v3/lib/raceLab.js";

const D0 = Date.parse("2026-11-01T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);
const TODAY = day(34);

// A world of 400 listings read daily for 34 days, growing 1% a day. Half of them jump once (×1.5 in one day). When
// `creatorsMatter`, a creator's haul video names each such listing the day before its jump, so only the creators
// lens sees it coming; the simple ranking sees the jump after it happened, when the listing is flat again. When it
// does not, the video comes ten days after the jump and predicts nothing. The lab reads creators one day back here
// (`creatorsDays: 1`) so the fixture stays small.
const LAB = { ...GIANTS_LAB, creatorsDays: 1 };
function world({ creatorsMatter = true } = {}) {
  const pool = {}, items = {}, hauls = {};
  const words = ["alpha", "bravo", "cedar", "delta", "ember", "fable", "gloss", "haven", "ivory", "jolly"];
  const jumpOf = (n) => 3 + (n % 28);
  for (let n = 0; n < 400; n++) {
    const id = String(5_000_000_000 + n);
    pool[id] = { id, title: `${words[n % 10]} ${words[(n * 7 + 3) % 10]}${n} gadget piece`, first: day(0), shop: `s${n}` };
    const s = [];
    let o = 40 + (n % 17) * 3;
    for (let i = 0; i <= 34; i++) {
      o = Math.round(o * (n % 2 === 0 && i === jumpOf(n) + 1 ? 1.5 : 1.01));
      s.push([day(i), o]);
    }
    items[id] = s;
  }
  const names = sellersByName(pool);
  for (const [id, key] of names.nameOf) {
    const n = Number(id) - 5_000_000_000;
    if (n % 2 !== 0) continue;
    const seen = creatorsMatter ? jumpOf(n) : jumpOf(n) + 10;
    if (seen <= 34) hauls[key] = { [day(seen)]: ["c1"] };
  }
  return { pool, items, hauls, noise: { sig: {} }, window: { hist: {} } };
}

test("the contenders and lenses are fixed before the first run", () => {
  assert.deepEqual([...CONTENDERS], ["rank", "council", "fusion", "eb", "stack", "blend", "agree"]);
  assert.deepEqual([...GIANT_LENSES], ["momentum", "microtest", "creators", "sellers", "open"]);
  assert.equal(GIANTS_LAB.questions.length, 2);
  assert.deepEqual(GIANTS_LAB.questions.map((q) => q.id), ["pool", "early"]);
});

test("a lens's lift needs enough rows on both sides, and is clamped", () => {
  const rows = (v, hit, n) => Array.from({ length: n }, () => ({ lens: { creators: v }, hit }));
  assert.equal(liftsOf([...rows(1, true, 5), ...rows(0, false, 50)]).creators, 1, "five with its vote is too few");
  const w = liftsOf([...rows(1, true, 30), ...rows(1, false, 10), ...rows(0, true, 5), ...rows(0, false, 95)]);
  assert.equal(w.creators, GIANTS_LAB.maxLift, "a strong lens is clamped at the top");
  assert.equal(liftsOf([...rows(null, true, 99), ...rows(0, false, 5)]).creators, 1, "unread votes count on neither side");
});

test("memory is read as of the morning: creators in 14 days, sellers first seen in 7, listing counts within 7", () => {
  const state = {
    hauls: { "mochi keychain": { [day(10)]: ["c"] }, "old gadget": { [day(1)]: ["c"] } },
    noise: { sig: { "tulip lamp": { prelaunch: { first: day(18), last: day(30) } }, "frog planter": { shops: { first: day(5), last: day(19) } } } },
    window: { hist: { "p:cloud+humidifier": { r: [[day(15), 3000], [day(19), 400], [day(25), 9000]] } } },
  };
  const m = memoryAt(state, day(19));
  assert.ok(m.creators.has("mochi keychain") && !m.creators.has("old gadget"));
  assert.ok(m.sellers.has("tulip lamp"));
  assert.ok(!m.sellers.has("frog planter"), "first seen two weeks earlier: a later sighting is never read back");
  assert.deepEqual(m.listings.get("cloud humidifier"), [day(19), 400], "the reading of the morning, never the later one");
});

test("a lens that truly predicts is learned walk-forward and the united methods lead the ranking", () => {
  const w = world({ creatorsMatter: true });
  const q = GIANTS_LAB.questions[0];
  const rows = giantsRun(w, TODAY, q, q.lines[0], { lab: LAB });
  assert.ok(rows.length >= 10);
  assert.equal(rows[0].w.creators, 1, "the first morning has nothing known: every lens weighs 1");
  assert.ok(rows.at(-1).w.creators > 1.5, "later mornings learned the creators lens");
  const v = giantsVerdict(rows);
  assert.ok(v.leads.includes("fusion") || v.leads.includes("council"), `united methods lead: ${JSON.stringify(v.late.per)}`);
});

test("a lens that predicts nothing earns no weight, and nothing is said to lead", () => {
  const w = world({ creatorsMatter: false });
  const q = GIANTS_LAB.questions[0];
  const rows = giantsRun(w, TODAY, q, q.lines[0], { lab: LAB });
  const last = rows.at(-1).w.creators;
  assert.ok(last <= 1.3, `no real lift: ${last}`);
  assert.ok(!giantsVerdict(rows).leads.includes("council"));
});

test("no morning sees its future: changing what happens after a morning leaves its picks as they were", () => {
  const a = world({ creatorsMatter: true });
  const b = world({ creatorsMatter: true });
  for (const id of Object.keys(b.items)) b.items[id] = b.items[id].map(([d, o]) => [d, d > day(20) ? o * 3 : o]);
  const q = GIANTS_LAB.questions[0];
  const ra = giantsRun(a, TODAY, q, q.lines[0], { lab: LAB }).filter((r) => r.d <= day(14));
  const rb = giantsRun(b, TODAY, q, q.lines[0], { lab: LAB }).filter((r) => r.d <= day(14));
  assert.deepEqual(rb.map((r) => r.w), ra.map((r) => r.w), "the lifts of mornings whose lines closed before the change");
});

test("the log prints totals only, and the lab reads nothing but what it is given", () => {
  const w = world({ creatorsMatter: true });
  const q = GIANTS_LAB.questions[0];
  const rows = giantsRun(w, TODAY, q, q.lines[0], { lab: LAB });
  const text = giantsLines("pool 3 days +10%", rows, giantsVerdict(rows)).join("\n");
  assert.match(text, /the later half from/);
  assert.doesNotMatch(text, /5000000|alpha|gadget/);
  assert.match(text, /creators/);
  const src = readFileSync(new URL("../radar-v3/lib/giantsLab.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /fetch\(|writeFile|process\.env/);
  const probe = readFileSync(new URL("../.github/workflows/radar-v3-probe.yml", import.meta.url), "utf8");
  assert.match(probe, /radar-v3\/lib\/giantsLab\.js/);
});

test("the stacked model: learns a vote that predicts, refuses to learn from too little, and never sees the morning it orders", () => {
  const rows = [];
  for (let i = 0; i < 600; i++) {
    const creators = i % 3 === 0 ? 1 : 0;
    const r = { f: { pace: 0.01 + (i % 7) * 0.001, pace3: 0.01, o: 50 }, lens: { momentum: 0, microtest: 0, creators, sellers: 0, open: null } };
    rows.push({ x: stackFeatures(r), hit: creators ? i % 2 === 0 : i % 25 === 0 });
  }
  const b = fitStack(rows);
  assert.ok(b && b[6] > 1, `the creators vote gets a positive weight: ${b && b[6]}`);
  assert.equal(fitStack(rows.slice(0, 50)), null, "under 200 rows: the pace alone");
  assert.equal(fitStack(rows.map((r) => ({ ...r, hit: false }))), null, "no hit: nothing to learn");
});

test("the verdict chooses ONE contender on the earlier half and grades only it on the later half", () => {
  const w = world({ creatorsMatter: true });
  const q = GIANTS_LAB.questions[0];
  const rows = giantsRun(w, TODAY, q, q.lines[0], { lab: LAB });
  const v = giantsVerdict(rows);
  assert.ok(CONTENDERS.includes(v.chosen) && v.chosen !== "rank");
  const best = Math.max(...CONTENDERS.filter((c) => c !== "rank").map((c) => v.early.per[c].hits));
  assert.equal(v.early.per[v.chosen].hits, best, "the most hits on the earlier half");
  assert.equal(typeof v.chosenLeads, "boolean");
  assert.ok(rows.some((r) => r.stacked), "the stacked model learned once enough outcomes were known");
  assert.equal(rows[0].stacked, false, "the first morning knows no outcome");
  const text = giantsLines("x", rows, v).join("\n");
  assert.match(text, /chosen on the earlier half: \w+/);
  assert.match(text, /only the chosen one is the verdict|no contender leads/);
});
