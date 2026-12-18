// 🔬 The winner study (research/lib/winnerStudy.js; EXP-004, EXP-005). What must hold: a missing reading is never a
// zero, a loss or a win; features use only readings on or before the morning; H-AGE14 runs only on mornings past
// the age censoring; the development half never decides; the protocol is pinned by both registrations; and
// nothing of it touches an engine.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { morning, signTest, winnerStudy, WS } from "../research/lib/winnerStudy.js";
import { protocolHash } from "../scripts/research/winner-study.mjs";
import { shortPaceStudy } from "../research/lib/shortPace.js";
import { createHash } from "node:crypto";

const add = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
function memory() {
  const by = {};
  const start = "2026-11-01";
  for (let i = 0; i < 40; i++) by[add(start, i)] = { o: {}, p: {} };
  for (let i = 0; i < 40; i++) {
    const d = add(start, i);
    by[d].o.old = 100 + i;               // long listed, flat
    by[d].o.fast = 10 * 2 ** (i / 7);    // doubles every week from the first day
    if (i >= 20) by[d].o.young = Math.round(10 * 2 ** ((i - 20) / 7)); // met on day 20, doubles weekly
    if (i <= 22) by[d].o.gone = 50;      // never read again after day 22
    if (i !== 29) by[d].o.gap = 40;      // read on every day but one
    by[d].p.old = 30;
  }
  return by;
}

test("a missing reading is classified by what the memory shows, never a zero or a loss", () => {
  const o = Object.fromEntries(morning(memory(), "2026-11-23").rows.map((r) => [r.id, r]));
  assert.equal(o.gone.obs, "GONE");
  const s = Object.fromEntries(morning(memory(), "2026-11-20").rows.map((r) => [r.id, r]));
  assert.equal(s.gone.obs, "STALE_BEFORE", "read again before the target day only");
  assert.equal(s.gone.last, 50);
  assert.equal(o.gone.win, null);
  const m2 = morning(memory(), "2026-11-23"); // target 30.11 = day 29, the gap
  const g = m2.rows.find((r) => r.id === "gap");
  assert.equal(g.obs, "LATE");
  assert.equal(g.win, null);
});

test("features use only readings on or before the morning, and H-AGE14 waits for the censoring", () => {
  const by = memory();
  const early = morning(by, "2026-11-05");
  assert.equal(early.lists.age14, null, "under 14 days of memory the age is censored");
  const m = morning(by, "2026-11-24");
  const young = m.rows.find((r) => r.id === "young");
  assert.equal(young.age, 3);
  const later = JSON.parse(JSON.stringify(by));
  for (const d of Object.keys(later)) if (d > "2026-11-24") for (const id of Object.keys(later[d].o)) later[d].o[id] *= 7;
  const a = morning(by, "2026-11-24"), b = morning(later, "2026-11-24");
  assert.deepEqual(a.lists.rank.map((r) => r.id), b.lists.rank.map((r) => r.id), "a later reading never changes the morning's lists");
});

test("the study: development reported apart, decision by the sign test, the future apart", () => {
  const r = winnerStudy(memory(), { registeredOn: "2026-12-05" });
  assert.ok(r.mornings > 20);
  assert.ok(r.exp005.development.mornings >= 1 && r.exp005.decision.mornings >= 1);
  assert.ok(["LEADS", "BEHIND", "NOT_PROVEN", "NO_MORNINGS"].includes(r.exp005.decision.verdict));
  assert.equal(signTest(5, 0).toFixed(4), "0.0625");
  assert.equal(signTest(0, 0), null);
});

test("both registrations pin the protocol, and nothing of the study loads an engine", () => {
  for (const id of ["EXP-004", "EXP-005"]) {
    const exp = JSON.parse(readFileSync(`research/experiments/${id}.json`, "utf8"));
    assert.equal(exp.protocol_sha256, protocolHash(), id);
    assert.equal(exp.promotion.startsWith("none"), true);
  }
  const src = readFileSync("research/lib/winnerStudy.js", "utf8");
  assert.doesNotMatch(src, /from\s+["'][^"']*(src\/lib|radar-v2|radar-v3|scripts\/catalog)/);
  assert.equal(WS.line, 100);
});

test("EXP-006 H-SHORT: pinned, and graded on the same mornings as the simple ranking", () => {
  const text = readFileSync("research/lib/shortPace.js", "utf8").split("import {")[0];
  const exp = JSON.parse(readFileSync("research/experiments/EXP-006.json", "utf8"));
  assert.equal(exp.protocol_sha256, createHash("sha256").update(text).digest("hex"));
  const r = shortPaceStudy(memory(), { registeredOn: "2026-12-05" });
  assert.ok(r.decision.mornings >= 1);
  assert.equal(r.decision.rank.graded >= 0, true);
});

test("EXP-007: one sheet a morning, fingerprinted before any outcome, never sealed twice, graded on time only", async () => {
  const { sealNewest, gradeBook, edgeVerdict, sheetText, EDGE } = await import("../research/lib/edgeSeal.js");
  const by = memory();
  const days = Object.keys(by).sort();
  const upto = (d) => Object.fromEntries(days.filter((x) => x <= d).map((x) => [x, by[x]]));
  let book = {};
  const firstSeal = sealNewest(book, upto("2026-11-20"));
  assert.ok(firstSeal.sealed && /^[0-9a-f]{64}$/.test(firstSeal.sealed.sha));
  assert.equal(firstSeal.sealed.sha, createHash("sha256").update(sheetText("2026-11-20", firstSeal.sealed.lists)).digest("hex"));
  book = firstSeal.book;
  assert.equal(sealNewest(book, upto("2026-11-20")).sealed, null, "a morning already sealed is never sealed again");
  const later = JSON.parse(JSON.stringify(by));
  for (const d of Object.keys(later)) if (d > "2026-11-20") for (const id of Object.keys(later[d].o)) later[d].o[id] *= 3;
  assert.deepEqual(sealNewest({}, upto("2026-11-20")).sealed.lists, firstSeal.sealed.lists, "the sheet reads nothing after its morning");
  const graded = gradeBook(book, by);
  assert.equal(graded.length, 1);
  const v = edgeVerdict(graded);
  assert.equal(v.verdict, "IN_TEST", `under ${EDGE.minMornings} graded mornings`);
  const text = readFileSync("research/lib/edgeSeal.js", "utf8").split("import {")[0];
  assert.equal(JSON.parse(readFileSync("research/experiments/EXP-007.json", "utf8")).protocol_sha256, createHash("sha256").update(text).digest("hex"));
});

test("EXP-008: the price advice is judged from earlier prices only, graded by what came after, sealed once", async () => {
  const { adviceOf, priceSeries, outcomeOf, decisionStudy, sealDecisions, gradeSheets, DP } = await import("../research/lib/decisionProof.js");
  const by = {};
  const day = (i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
  // Item a: usual 100, jumps to 120 on day 10 (HIGHER), back to 100 on day 13. Item b: steady 50 (SAME).
  for (let i = 0; i < 30; i++) by[day(i)] = { o: {}, p: { a: i >= 10 && i < 13 ? 120 : 100, b: 50 } };
  const s = priceSeries(by);
  const adv = adviceOf(s, day(10)).list;
  assert.equal(adv.find((x) => x.id === "a").state, "HIGHER");
  assert.equal(adv.find((x) => x.id === "b").state, "SAME");
  const o = outcomeOf(s.a, day(10), 120, "wait");
  assert.equal(o.move, "down"); assert.equal(o.paid, 100); assert.equal(o.waited, 3);
  const later = JSON.parse(JSON.stringify(by));
  for (let i = 11; i < 30; i++) later[day(i)].p.a = 999;
  assert.deepEqual(adviceOf(priceSeries(later), day(10)).list, adv, "the advice reads nothing after its morning");
  const r = decisionStudy(by);
  assert.equal(r.halves.decision.claims.WAIT, "TOO_FEW", `under ${DP.minSide} decisions a side`);
  const upto = Object.fromEntries(Object.entries(by).filter(([d]) => d <= day(10)));
  const first = sealDecisions({}, upto);
  assert.ok(/^[0-9a-f]{64}$/.test(first.sealed.sha));
  assert.equal(sealDecisions(first.book, upto).sealed, null, "a morning already sealed is never sealed again");
  assert.ok(gradeSheets(first.book, by).decisions >= 2);
  const text = readFileSync("research/lib/decisionProof.js", "utf8").split("import {")[0];
  assert.equal(JSON.parse(readFileSync("research/experiments/EXP-008.json", "utf8")).protocol_sha256, createHash("sha256").update(text).digest("hex"));
  assert.doesNotMatch(readFileSync("research/lib/decisionProof.js", "utf8"), /export (const|function) dealVerdict|PRICE\s*=/, "the frozen verdict is imported, never copied or changed");
});

test("EXP-007 decide-2: an unread morning is never a win, the decision is read once on the first 20 counted mornings", async () => {
  const { edgeVerdict, EDGE } = await import("../research/lib/edgeSeal.js");
  const side = (graded, hits) => ({ picks: 20, graded, hits, ratios: [] });
  const day = (i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
  const m = (i, s, r) => ({ d: day(i), per: { short: s, rank: r, random: side(20, 0) }, leads: [] });
  // One hit against a side never read: before decide-2 this read as a win.
  const v1 = edgeVerdict([m(0, side(20, 1), side(0, 0)), m(1, side(0, 0), side(0, 0))]);
  assert.equal(v1.won + v1.lost + v1.tied, 0, "mornings with a side unread count for nothing");
  assert.equal(v1.unread, 2);
  // 20 counted mornings lost by H-SHORT, then 30 won: the decision stays BEHIND.
  const lost = Array.from({ length: EDGE.minMornings }, (_, i) => m(i, side(20, 1), side(20, 5)));
  const won = Array.from({ length: 30 }, (_, i) => m(EDGE.minMornings + i, side(20, 9), side(20, 1)));
  const v = edgeVerdict([...won, ...lost]);
  assert.equal(v.verdict, "BEHIND");
  assert.equal(v.decidedOn, day(EDGE.minMornings - 1));
  assert.equal(v.after.mornings, 30);
  assert.equal(v.after.won, 30, "later mornings are shown apart and never change the decision");
  assert.equal(edgeVerdict(lost.slice(0, 19)).verdict, "IN_TEST");
});

test("EXP-008 decide-2: the sealed advice is read once on its first 20 graded mornings", async () => {
  const { gradeSheets, DP } = await import("../research/lib/decisionProof.js");
  const by = {};
  const day = (i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
  for (let i = 0; i < 40; i++) by[day(i)] = { o: {}, p: { a: 100, b: 50 } };
  const book = {};
  for (let i = 5; i < 30; i++) book[day(i)] = { sha: "x", list: [{ id: "a", state: "SAME", price: 100 }, { id: "b", state: "SAME", price: 50 }] };
  const r = gradeSheets(book, by);
  assert.equal(r.decided, true);
  assert.equal(r.mornings, DP.minMornings, "only the first 20 graded mornings are judged");
  assert.equal(r.afterMornings, 5);
  const few = gradeSheets(Object.fromEntries(Object.entries(book).slice(0, 3)), by);
  assert.equal(few.decided, false);
  assert.equal(few.halves.decision.claims.WAIT, "IN_TEST");
});

test("EXP-008 decide-3: final grades only, one 7-day window, every wait decision counted, no reading = worst case", async () => {
  const { outcomeOf, priceSeries, judge, DP } = await import("../research/lib/decisionProof.js");
  const day = (i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
  const by = {};
  for (let i = 0; i < 12; i++) by[day(i)] = { o: {}, p: { a: i >= 10 ? 120 : 100 } };
  const s = priceSeries(by).a;
  // The window is still open: pending, never graded.
  assert.equal(outcomeOf(s, day(10), 120, "wait", day(11)).status, "PENDING");
  // A grade given once its window closed never changes when later readings arrive.
  const by2 = {}; for (let i = 0; i < 20; i++) by2[day(i)] = { o: {}, p: { a: i === 3 ? 120 : 100 } };
  const s2 = priceSeries(by2).a;
  const first = outcomeOf(s2, day(3), 120, "wait", day(3 + DP.h + DP.slack));
  const later = outcomeOf(s2, day(3), 120, "wait", day(19));
  assert.deepEqual(later, first);
  assert.equal(first.follow, "saved");
  assert.ok(first.waited <= DP.wait, "the wait never runs past the week the move is read on");
  // No price read that week: NO_READING, counted, never dropped.
  const gap = { [day(0)]: { o: {}, p: { a: 120 } } }; for (let i = 9; i < 12; i++) gap[day(i)] = { o: {}, p: { a: 100 } };
  assert.equal(outcomeOf(priceSeries(gap).a, day(0), 120, "wait", day(11)).follow, "NO_READING");
  // The claim holds only in the worst case: 40 saved and 45 with no reading is not supported.
  const rows = [];
  for (let i = 0; i < 40; i++) rows.push({ d: day(1), id: `w${i}`, advice: "wait", price: 100, status: "FINAL", move: "down", later: 90, paid: 90, waited: 2, follow: "saved" });
  for (let i = 0; i < 45; i++) rows.push({ d: day(1), id: `n${i}`, advice: "wait", price: 100, status: "FINAL", move: null, paid: null, follow: "NO_READING" });
  for (let i = 0; i < 40; i++) rows.push({ d: day(1), id: `s${i}`, advice: "same", price: 100, status: "FINAL", move: "flat", later: 100 });
  const r = judge(rows, {}, { single: true });
  assert.equal(r.halves.decision.wait.all, 85);
  assert.equal(r.halves.decision.wait.noReading, 45);
  assert.equal(r.halves.decision.claims.WAIT, "NOT_SUPPORTED", "every no-reading counts as money lost in the claim");
});
