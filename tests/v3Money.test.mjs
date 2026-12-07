// 💸 The promotion-money study (radar-v3/lib/money.js): the rules written before its first reading, the usual
// rate, the twins chosen without any outcome, each item once, the verdict by sign test, counts-only log lines,
// and only a morning run keeps the file.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MONEY, addSheet, dueIds, lastHot, moneyLines, moneySheet, moneyVerdict, pruneBook, rateOf, recordOutcomes, rememberHot, sideOf } from "../radar-v3/lib/money.js";

test("the rules are the ones written before the first reading", () => {
  assert.deepEqual([...MONEY.tests], ["joined", "more"]);
  assert.equal(MONEY.minOrders, 10);
  assert.equal(MONEY.lastDays, 3);
  assert.equal(MONEY.band, 2);
  assert.equal(MONEY.pairs, 200);
  assert.deepEqual(MONEY.lines.map((l) => [l.h, l.line]), [[3, 10], [7, 25]]);
  assert.equal(MONEY.slack, 1);
  assert.equal(MONEY.p, 0.05);
  assert.ok(Object.isFrozen(MONEY));
});

test("a rate is read from the store's own text, missing stays missing", () => {
  assert.equal(rateOf("7.0%"), 7);
  assert.equal(rateOf("9"), 9);
  assert.equal(rateOf(""), null);
  assert.equal(rateOf(undefined), null);
});

test("sides: a hot rate above the ordinary rate, or none at all; joined needs none at the last reading", () => {
  assert.equal(sideOf("more", { o: 20, rate: 7, hot: 12 }), "item");
  assert.equal(sideOf("more", { o: 20, rate: 9, hot: 8 }), null); // in the programme, but not paying more
  assert.equal(sideOf("more", { o: 20, rate: 7, hot: 0 }), "twin");
  assert.equal(sideOf("more", { o: 20, rate: 7, hot: null }), "twin");
  assert.equal(sideOf("joined", { o: 20, rate: 7, hot: 12 }, 0), "item");
  assert.equal(sideOf("joined", { o: 20, rate: 7, hot: 12 }, null), "item");
  assert.equal(sideOf("joined", { o: 20, rate: 7, hot: 12 }, 12), null); // it already paid
  assert.equal(sideOf("joined", { o: 20, rate: 7, hot: 12 }, undefined), null); // never read before
  assert.equal(sideOf("joined", { o: 20, rate: 7, hot: 0 }, 0), "twin");
  assert.equal(sideOf("joined", { o: 20, rate: 7, hot: 0 }, 9), null);
});

test("the last reading counts only within its 3 days, never today's own", () => {
  let book = rememberHot({}, { 1000001: { o: 20, rate: 7, hot: 0 }, 1000002: { o: 30, rate: 7, hot: 12 } }, "2026-12-06");
  assert.deepEqual(lastHot(book, "2026-12-06"), {});
  assert.deepEqual(lastHot(book, "2026-12-07"), { 1000001: 0, 1000002: 12 });
  assert.deepEqual(lastHot(book, "2026-12-10"), {});
  book = rememberHot(book, { 1000001: { o: 20, rate: 7, hot: 15 } }, "2026-12-07");
  assert.deepEqual(lastHot(book, "2026-12-08"), { 1000001: 15 });
});

function morning() {
  const r = {};
  const paces = {};
  for (let i = 0; i < 40; i++) {
    const id = String(1000000 + i);
    const more = i < 10;
    r[id] = { o: 50 + i, rate: 7, hot: more ? 12 : 0, cat: "20", cat1: "2" };
    paces[id] = i / 100;
  }
  return { r, paces };
}

test("the twins come from the same top category, within the size band, the closest pace, each item once", () => {
  const { r, paces } = morning();
  const s = moneySheet("2026-12-06", r, paces, {});
  const more = s.pairs.filter((p) => p.test === "more");
  assert.equal(more.length, 10);
  const ids = new Set();
  for (const p of more) {
    assert.ok(r[p.a.id].hot === 12 && r[p.b.id].hot === 0);
    assert.ok(p.b.o >= p.a.o / 2 && p.b.o <= p.a.o * 2);
    assert.ok(!ids.has(p.a.id) && !ids.has(p.b.id));
    ids.add(p.a.id); ids.add(p.b.id);
  }
  // Nothing about the future is read: the sheet has no outcome.
  assert.ok(more.every((p) => p.a.y3 === undefined && p.b.y3 === undefined));
  // An item already in the study never enters again.
  const book = addSheet({}, s);
  const again = moneySheet("2026-12-07", r, paces, book.seen);
  assert.equal(again.pairs.filter((p) => p.test === "more").length, 0);
});

test("a different top category or a size outside the band is never a twin", () => {
  const r = { 1000001: { o: 100, rate: 7, hot: 12, cat: "20", cat1: "2" } };
  for (let i = 0; i < 12; i++) r[String(2000000 + i)] = { o: i < 6 ? 100 : 1000, rate: 7, hot: 0, cat: "20", cat1: i < 6 ? "3" : "2" };
  const paces = Object.fromEntries(Object.keys(r).map((id) => [id, 0.1]));
  const s = moneySheet("2026-12-06", r, paces, {});
  assert.equal(s.pairs.filter((p) => p.test === "more").length, 0);
});

test("joined: only with the morning before read; it goes first, and the same item is never in both", () => {
  const { r, paces } = morning();
  const prev = Object.fromEntries(Object.keys(r).map((id, i) => [id, i < 4 ? 0 : r[id].hot]));
  const s = moneySheet("2026-12-07", r, paces, {}, { prev });
  const joined = s.pairs.filter((p) => p.test === "joined");
  const more = s.pairs.filter((p) => p.test === "more");
  assert.equal(joined.length, 4);
  assert.equal(more.length, 6);
  const all = s.pairs.flatMap((p) => [p.a.id, p.b.id]);
  assert.equal(new Set(all).size, all.length);
  assert.equal(moneySheet("2026-12-07", r, paces, {}).pairs.filter((p) => p.test === "joined").length, 0);
});

test("due readings, outcomes and the verdict by sign test", () => {
  const { r, paces } = morning();
  let book = addSheet({}, moneySheet("2026-12-06", r, paces, {}));
  assert.deepEqual(dueIds(book, "2026-12-08"), []);
  const due = dueIds(book, "2026-12-09");
  assert.equal(due.length, 20);
  const orders = {};
  for (const p of book.sheets["2026-12-06"].pairs) { orders[p.a.id] = Math.round(p.a.o * 1.5); orders[p.b.id] = p.b.o; }
  book = recordOutcomes(book, orders, "2026-12-09", { rates: Object.fromEntries(Object.keys(orders).map((id) => [id, 7])) });
  const v = moneyVerdict(book, "more", { h: 3, line: 10 });
  assert.equal(v.graded, 10);
  assert.equal(v.wins, 10);
  assert.equal(v.losses, 0);
  assert.ok(v.p < 0.05 && v.leads);
  // A reading past the slack never grades.
  const late = recordOutcomes(addSheet({}, moneySheet("2026-12-06", r, paces, {})), orders, "2026-12-11");
  assert.equal(moneyVerdict(late, "more", { h: 3, line: 10 }).graded, 0);
  assert.equal(pruneBook(book, "2027-02-01").sheets["2026-12-06"], undefined);
});

test("the log prints counts only, never an item number", () => {
  const { r, paces } = morning();
  const book = addSheet({}, moneySheet("2026-12-06", r, paces, {}));
  const text = moneyLines(book, "2026-12-07").join("\n");
  assert.match(text, /money more 3 days \+10%/);
  assert.doesNotMatch(text, /\d{7,}/);
});

test("only the hunter's morning run keeps the file", () => {
  const wf = readFileSync(new URL("../.github/workflows/radar-v3.yml", import.meta.url), "utf8");
  const step = wf.slice(wf.indexOf("The promotion-money study"));
  assert.match(step, /MONEY_WRITE: \$\{\{ github\.event_name != 'push' && '1' \|\| '' \}\}/);
  assert.match(step, /node scripts\/radar-v3\/money\.mjs hunter-in hunter-out/);
  const src = readFileSync(new URL("../scripts/radar-v3/money.mjs", import.meta.url), "utf8");
  assert.match(src, /MONEY_WRITE === "1"/);
  assert.doesNotMatch(src, /YOUTUBE|youtube/);
});

// 🥊 The money duel (7.12): written before its first sheet.
import { addDuel, duelDueIds, duelSheet, duelVerdict, recordDuel } from "../radar-v3/lib/money.js";

test("the money duel's rule is the one written before its first sheet", () => {
  assert.deepEqual({ ...MONEY.duel }, { k: 20, wide: 40 });
});

test("the money pick is the ranking's own top 40, the sellers who pay more first, pace order kept", () => {
  const reads = {}, paces = {};
  for (let i = 0; i < 60; i++) { const id = String(100000 + i); reads[id] = { o: 50, rate: 7, hot: i === 30 || i === 35 || i === 55 ? 20 : 0 }; paces[id] = 1 - i / 100; }
  const s = duelSheet(reads, paces);
  assert.equal(s.rank.length, 20);
  assert.deepEqual(s.rank, Object.keys(reads).slice(0, 20));
  assert.deepEqual(s.money.slice(0, 2), ["100030", "100035"]); // inside the top 40, first
  assert.ok(!s.money.includes("100055")); // outside the top 40, never
  assert.deepEqual(s.money.slice(2), Object.keys(reads).slice(0, 18));
  assert.equal(s.paying, 2);
  assert.equal(s.base["100030"], 50);
});

test("the duel is graded by the duel's own lines, morning by morning, and the log names no item", () => {
  const reads = {}, paces = {};
  for (let i = 0; i < 40; i++) { const id = String(200000 + i); reads[id] = { o: 100, rate: 7, hot: i >= 25 && i < 30 ? 30 : 0 }; paces[id] = 1 - i / 100; }
  let book = addDuel({}, "2026-12-08", duelSheet(reads, paces));
  assert.equal(duelDueIds(book, "2026-12-10").length, 0);
  const due = duelDueIds(book, "2026-12-11");
  assert.equal(due.length, 25);
  const orders = Object.fromEntries(due.map((id) => [id, Number(id) - 200000 >= 25 ? 120 : 100])); // the paying five grew +20%
  book = recordDuel(book, orders, "2026-12-11");
  const v = duelVerdict(book, { h: 3, line: 10 });
  assert.equal(v.mornings, 1);
  assert.equal(v.money, 5);
  assert.equal(v.rank, 0);
  assert.equal(v.wins, 1);
  assert.equal(v.leads, false); // one morning is never a lead
  const lines = moneyLines(book, "2026-12-11").join("\n");
  assert.match(lines, /money duel money 3 days \+10%: 1 mornings graded/);
  assert.ok(!/2000\d\d/.test(lines));
});

test("money duel: the noise sides, written before the first sheet, ordered by z and graded like the money pick", () => {
  const reads = {}, paces = {}, zs = {};
  for (let i = 0; i < 50; i++) { const id = String(1000 + i); reads[id] = { o: 100, hot: i % 5 === 0 ? 20 : null, rate: 7 }; paces[id] = 0.01 * i; zs[id] = (50 - i) / 10; }
  const plain = duelSheet(reads, paces);
  assert.equal(plain.noise, undefined, "without z the sheet keeps its two sides");
  const s = duelSheet(reads, paces, { zs });
  assert.equal(s.noise.length, 20);
  assert.equal(s.noise[0], "1000", "the highest z first");
  assert.ok(s.noiseMoney.slice(0, 8).every((id) => reads[id].hot), "within the noise top 40, the payers first");
  let book = addDuel({}, "2026-12-08", s);
  const orders = {}; for (const id of Object.keys(s.base)) orders[id] = Number(id) < 1010 ? 120 : 100;
  book = recordDuel(book, orders, "2026-12-11");
  const v = duelVerdict(book, { h: 3, line: 10 }, { side: "noise" });
  assert.equal(v.side, "noise");
  assert.equal(v.mornings, 1);
  assert.equal(v.money, 10);
  assert.equal(v.wins, 1);
  assert.equal(v.leads, false, "one morning is never a lead");
});

test("the decisive test: 3/7/14 days, a chance side, categories, a sealed text, Fisher beside the sign test, unread counted", async () => {
  const { MONEY, duelText, fisherGreater } = await import("../radar-v3/lib/money.js");
  assert.deepEqual(MONEY.duelLines.map((l) => [l.h, l.line]), [[3, 10], [7, 25], [14, 50]]);
  const reads = {}, paces = {}, zs = {};
  for (let i = 0; i < 60; i++) { const id = String(5000 + i); reads[id] = { o: 100, hot: null, rate: 7, cat1: i % 2 ? "Jewelry" : "Home" }; paces[id] = 1 - i / 100; zs[id] = i / 10; }
  const s = duelSheet(reads, paces, { zs, day: "2026-12-08" });
  assert.equal(s.random.length, 20);
  assert.deepEqual(duelSheet(reads, paces, { zs, day: "2026-12-08" }).random, s.random, "the chance side is the day's fixed hash order");
  assert.equal(s.cat["5000"], "Home");
  const t = duelText("2026-12-08", s);
  assert.match(t, /^duel\|2026-12-08\nrank\|/);
  assert.ok(!/Jewelry|Home/.test(t), "the sealed text is item numbers and bases only");
  let book = addDuel({}, "2026-12-08", s);
  assert.ok(duelDueIds(book, "2026-12-22").length > 0, "14-day picks come due");
  const orders = {}; for (const id of Object.keys(s.base)) orders[id] = 160;
  book = recordDuel(book, orders, "2026-12-22");
  const v = duelVerdict(book, { h: 14, line: 50 }, { side: "noise", today: "2026-12-23" });
  assert.equal(v.mornings, 1);
  assert.equal(v.unread, 0);
  assert.ok(v.fisher > 0.5, "equal hits are no edge");
  const late = duelVerdict(book, { h: 3, line: 10 }, { side: "noise", today: "2026-12-23" });
  assert.equal(late.mornings, 0);
  assert.ok(late.unread > 0, "a pick never read on its day is counted, never dropped silently");
  assert.ok(fisherGreater(15, 20, 5, 20) < 0.01);
});
