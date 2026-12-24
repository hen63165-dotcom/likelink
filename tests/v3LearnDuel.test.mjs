// 🎓 The learn duel (radar-v3/lib/learnDuel.js): the sealed forward test of the learn lab's finding.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LEARN_DUEL, addSheet, cleanSheet, learnLines } from "../radar-v3/lib/learnDuel.js";
import { duelText, duelVerdict, gradeBook } from "../radar-v3/lib/missDuel.js";

const rules = LEARN_DUEL;
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const picks = (from) => Array.from({ length: 20 }, (_, i) => [String(1000000 + from + i), 20]);
const raw = { d: "2026-12-24", pool: 4000, sides: { ranking: picks(0), learned3: picks(10), learned7: picks(20) } };

test("the rule is written before the first sheet", () => {
  assert.deepEqual([rules.k, rules.minMornings, rules.claims[3], rules.claims[7], rules.version], [20, 10, "learned3", "learned7", "learn-duel-1"]);
});

test("only a whole sheet of this very morning is kept, and it holds item numbers and base orders only", () => {
  assert.deepEqual(cleanSheet({ ...raw, title: "x" }, "2026-12-24"), raw);
  assert.equal(cleanSheet(raw, "2026-12-25"), null, "an older sheet is never sealed as today's");
  assert.equal(cleanSheet({ ...raw, sides: { ...raw.sides, learned7: picks(0).slice(1) } }, raw.d), null);
  assert.equal(cleanSheet({ ...raw, sides: { ...raw.sides, learned3: Array(20).fill(["1000000", 20]) } }, raw.d), null);
  assert.equal(cleanSheet(null, raw.d), null);
  assert.match(duelText(raw, { rules }), /^learn-duel-1\|2026-12-24\|pool=4000\nranking\|/);
});

test("graded once from the radar's readings; an unread pick is counted apart and never a hit", () => {
  const items = {};
  for (let i = 0; i < 40; i++) items[String(1000000 + i)] = [["2026-12-27", i >= 20 ? 30 : 20], ["2026-12-28", 20]];
  delete items["1000029"];
  const book = gradeBook(addSheet({}, raw, "h"), items, { rules });
  assert.equal(book.v, "learn-duel-1");
  const g = book.sheets["2026-12-24"].grades[3];
  assert.deepEqual(g.ranking, { hits: 0, of: 20, unread: 0 });
  assert.deepEqual(g.learned3, { hits: 9, of: 19, unread: 1 });
  assert.equal(duelVerdict(book, 3, { rules }).state, "MEASURING");
  const lines = learnLines(book).join("\n");
  assert.ok(lines.includes("measuring") && !/\d{7}/.test(lines), "counts only, never an item");
});

test("the learned order is taught only by outcomes already behind the morning, without the length of a series", () => {
  const py = read("../scripts/radar-v3/learn-eval.py");
  assert.equal(py.split("(D + h + 1 <= n)").length - 1, 2);
  assert.ok(py.includes("(D + h + 1 <= last)"));
  assert.ok(py.includes('not in ("readings", "age", "leaving", "older_pace")') && py.includes("s = scores(X, Y, tr, live, STRICT)"));
  assert.ok(!/urllib|requests|http/.test(py), "no network");
});

test("it runs with the hunter's morning, keeps only an encrypted file, and only from main", () => {
  const wf = read("../.github/workflows/radar-v3.yml");
  assert.ok(wf.includes('node scripts/radar-v3/learn-duel.mjs hunter-in hunter-out "$RUNNER_TEMP/learn-sheet.json"'));
  assert.ok(/LEARN_DUEL_WRITE: \$\{\{ github\.ref == 'refs\/heads\/main' && github\.event_name != 'push'/.test(wf));
  assert.ok(!/upload[^\n]*learn-sheet/.test(wf), "the sheet itself is never uploaded");
  const src = read("../scripts/radar-v3/learn-duel.mjs") + read("../radar-v3/lib/learnDuel.js");
  assert.ok(!/fetch\(|aeCall|writeFileSync\([^)]*stateDir/.test(src));
});
