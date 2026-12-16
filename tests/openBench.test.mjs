// The open trend test: commitments, reveals, the cutoff and grading by the radar's own duel rule.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { BENCH, HOUSE, LINES, boardOf, cutoffOf, entryText, gradeIds, houseEntries, judgeEntry, parseCommit, parseReveal, poolOf, sha256Hex, signTest } from "../src/lib/standard/openBench.js";
import { PROMISE } from "../src/lib/growth/radarPromise.js";
import { gradeVersus } from "../src/lib/growth/radarVersus.js";

const D = "2026-12-10";
const ids = Array.from({ length: 6 }, (_, i) => String(1005000000000 + i));
// Orders on D, then on D+3 and D+7: listing 0 grows a lot, 1 a little, 2 is flat, 3 is never read again.
const items = {
  [ids[0]]: [[D, 100], ["2026-12-13", 120], ["2026-12-17", 140]],
  [ids[1]]: [[D, 100], ["2026-12-13", 105], ["2026-12-17", 110]],
  [ids[2]]: [[D, 100], ["2026-12-13", 100], ["2026-12-17", 100]],
  [ids[3]]: [[D, 100]],
  [ids[4]]: [[D, 50], ["2026-12-13", 60], ["2026-12-17", 70]],
  [ids[5]]: [[D, 10], ["2026-12-13", 10], ["2026-12-17", 30]],
};
const sheet = { d: D, pool: [...ids].reverse(), picks: { 3: { leader: [ids[0], ids[1]], rank: [ids[2]], random: [ids[3]] }, 7: { leader: [ids[0]], rank: [ids[1]], random: [ids[2]] } } };
const pool = poolOf(D, sheet, items);

test("the lines are the frozen engine's, and the hash is SHA-256", () => {
  assert.deepEqual(LINES, { 3: PROMISE.chanceLine[3], 7: PROMISE.chanceLine[7] });
  assert.equal(sha256Hex("abc"), createHash("sha256").update("abc").digest("hex"));
});

test("the pool keeps the sealed sample sorted, with each listing's orders that day", () => {
  assert.deepEqual(pool.ids, [...ids].sort());
  assert.equal(pool.base[ids[0]], 100);
  assert.equal(pool.cutoff, "2026-12-11T05:00:00Z");
  assert.equal(cutoffOf("2026-12-31"), "2027-01-01T05:00:00Z");
});

function issue(name, text, at = "2026-12-10T20:00:00Z", by = "alice") {
  return { number: 7, title: `open-bench ${D} ${name}`, body: `my pick\nsha256: ${sha256Hex(text)}`, created_at: at, user: { login: by } };
}
const reveal = (text, by = "alice") => [{ user: { login: by }, body: `here it is:\n\`\`\`\n${text}\n\`\`\`` }];

test("a commitment made before the cutoff and revealed by its author is valid", () => {
  const text = entryText({ day: D, name: "alice-tool", ids: [ids[1], ids[0]] });
  assert.equal(text, `obench|1|${D}|alice-tool\npick|${ids[0]},${ids[1]}`);
  const c = parseCommit(issue("alice-tool", text));
  assert.deepEqual(judgeEntry(c, reveal(text), pool), { state: "VALID", ids: [ids[0], ids[1]] });
  assert.equal(parseReveal(reveal(text)[0].body).text, text);
});

test("late, someone else's reveal, a changed pick, a listing outside the pool and a reserved name are refused", () => {
  const text = entryText({ day: D, name: "alice-tool", ids: [ids[0]] });
  assert.equal(judgeEntry(parseCommit(issue("alice-tool", text, "2026-12-11T05:00:00Z")), reveal(text), pool).state, "LATE");
  assert.equal(judgeEntry(parseCommit(issue("alice-tool", text)), reveal(text, "mallory"), pool).state, "NOT_REVEALED");
  const other = entryText({ day: D, name: "alice-tool", ids: [ids[1]] });
  assert.equal(judgeEntry(parseCommit(issue("alice-tool", text)), reveal(other), pool).state, "HASH_MISMATCH");
  const outside = entryText({ day: D, name: "alice-tool", ids: ["1999999999999"] });
  assert.equal(judgeEntry(parseCommit(issue("alice-tool", outside)), reveal(outside), pool).state, "NOT_IN_POOL");
  const tooMany = entryText({ day: D, name: "alice-tool", ids: Array.from({ length: 21 }, (_, i) => String(1006000000000 + i)) });
  assert.equal(judgeEntry(parseCommit(issue("alice-tool", tooMany)), reveal(tooMany), pool).state, "BAD_SIZE");
  const house = entryText({ day: D, name: HOUSE.leader, ids: [ids[0]] });
  assert.equal(judgeEntry(parseCommit(issue(HOUSE.leader, house)), reveal(house), pool).state, "RESERVED_NAME");
  assert.equal(parseCommit({ title: "open-bench 2026-12-10 Alice", body: "sha256: x" }), null);
});

test("grading is the duel's rule: +10% and one more order at 3 days, unread left out, pending until due", () => {
  assert.equal(gradeIds([ids[0]], pool, items, 3, "2026-12-12").state, "PENDING");
  assert.deepEqual(gradeIds([ids[0], ids[1], ids[2], ids[5]], pool, items, 3, "2026-12-13"), { state: "GRADED", due: "2026-12-13", hits: 1, of: 4, unread: 0 });
  assert.equal(gradeIds([ids[3]], pool, items, 3, "2026-12-14").state, "PENDING");
  assert.deepEqual(gradeIds([ids[0], ids[3]], pool, items, 3, "2026-12-20"), { state: "GRADED", due: "2026-12-13", hits: 1, of: 1, unread: 1 });
  const g7 = gradeIds(ids, pool, items, 7, "2026-12-20");
  assert.equal(g7.hits, 3); // +40%, +40% (50→70) and 10→30
});

test("the house entrants grade exactly as the radar's own sealed duel grades them", () => {
  const today = "2026-12-20";
  const base = Object.fromEntries(ids.map((id) => [id, items[id][0][1]]));
  const duel = gradeVersus({ days: { [D]: { ...sheet, base, graded: {} } } }, items, today).days[D].graded;
  const board = boardOf([{ pool, entries: houseEntries(sheet) }], items, today);
  for (const [key, name] of Object.entries(HOUSE)) {
    const row = board.find((r) => r.name === name);
    for (const h of BENCH.horizons) {
      assert.equal(row.h[h].hits, duel[h][key].hits, `${name} ${h}`);
      assert.equal(row.h[h].graded, duel[h][key].of, `${name} ${h}`);
    }
  }
});

test("the board compares every entrant with the simple ranking on the same mornings", () => {
  const today = "2026-12-20";
  const board = boardOf([{ pool, entries: [...houseEntries(sheet), { name: "alice-tool", ids: [ids[0]] }] }], items, today);
  const alice = board.find((r) => r.name === "alice-tool");
  assert.deepEqual(alice.h[3].vsRanking, { won: 1, lost: 0, tied: 0, p: 1 });
  assert.equal(alice.h[3].share, null); // under 20 graded listings, no share is printed
  assert.equal(board.find((r) => r.name === HOUSE.rank).h[3].vsRanking, undefined);
  assert.equal(signTest(6, 0), 0.031);
  assert.equal(signTest(0, 0), null);
});
