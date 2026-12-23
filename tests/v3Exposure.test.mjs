// 🔦 The exposure study (radar-v3/lib/exposure.js): the marketplace's own hot list per destination country, sealed
// each morning and graded against the simple ranking's own 20. These tests pin the rule written before the first sheet.
import test from "node:test";
import assert from "node:assert/strict";
import { EXPOSURE, exposureDue, exposureSheet, exposureText, exposureVerdict, gradeExposure, seenBefore } from "../radar-v3/lib/exposure.js";

const day = (n) => new Date(Date.parse("2026-12-24T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const lists = () => ({ IL: [{ id: "1000001", vol: 100 }, { id: "1000002", vol: 5 }], US: [{ id: "1000001", vol: 100 }, { id: "1000003", vol: 50 }] });

test("the rule's numbers are the simple ranking's own lines", () => {
  assert.deepEqual(EXPOSURE.lines, { 3: 10, 7: 25 });
  assert.equal(EXPOSURE.minOrders, 10);
  assert.equal(EXPOSURE.minMornings, 10);
  assert.equal(EXPOSURE.countries.length, 25);
});

test("a sheet: one row a listing, its countries counted, entered only from the fourth morning", () => {
  const s = exposureSheet(lists(), day(0));
  assert.deepEqual(s.rows, [["1000001", 100, 2, 0], ["1000002", 5, 1, 0], ["1000003", 50, 1, 0]]);
  const later = exposureSheet(lists(), day(3), new Set(["1000001"]), 3);
  assert.deepEqual(later.rows.map((r) => r[3]), [0, 1, 1]);
  assert.match(exposureText(s), /^exposure\|2026-12-24\|exposure-1\n1000001\|100\|2\|0/);
  assert.equal(exposureSheet({}, day(0)), null);
});

test("grading: only on the due days, a small base never graded, unread never a miss, a grade never changed", () => {
  let book = { sheets: { [day(0)]: exposureSheet(lists(), day(0)) } };
  assert.deepEqual(exposureDue(book, day(2)), []);
  assert.deepEqual(exposureDue(book, day(3)), ["1000001", "1000003"]); // the 5-order listing is outside the rule
  book = gradeExposure(book, { 1000001: 115 }, day(3));
  assert.equal(book.sheets[day(0)].grades[3]["1000001"], 1);
  assert.equal(book.sheets[day(0)].grades[3]["1000003"], undefined);
  book = gradeExposure(book, { 1000001: 50, 1000003: 51 }, day(5));
  assert.equal(book.sheets[day(0)].grades[3]["1000001"], 1); // stands
  assert.equal(book.sheets[day(0)].grades[3]["1000003"], 0); // +2% is under the line
  assert.equal(book.sheets[day(0)].closed[3], true);
  book = gradeExposure(book, { 1000003: 500 }, day(6));
  assert.equal(book.sheets[day(0)].grades[3]["1000003"], 0);
  assert.ok(seenBefore(book, day(1)).has("1000002"));
});

test("the verdict: measuring under ten mornings, a lead only by the sign test and a higher share", () => {
  const sheets = {}, ranking = {};
  for (let i = 0; i < 12; i++) {
    const s = exposureSheet({ IL: [{ id: `20000${10 + i}`, vol: 100 }, { id: `30000${10 + i}`, vol: 100 }] }, day(i));
    s.grades = { 3: { [`20000${10 + i}`]: 1, [`30000${10 + i}`]: 1 } }; s.closed = { 3: true };
    sheets[day(i)] = s; ranking[day(i)] = { 3: { hits: 5, of: 20 } };
  }
  const few = exposureVerdict({ sheets: Object.fromEntries(Object.entries(sheets).slice(0, 5)) }, ranking);
  assert.equal(few[3].listed.state, "MEASURING");
  const v = exposureVerdict({ sheets }, ranking);
  assert.equal(v[3].listed.mornings, 12);
  assert.equal(v[3].listed.state, "LEADS");
  const lose = exposureVerdict({ sheets }, Object.fromEntries(Object.keys(ranking).map((d) => [d, { 3: { hits: 20, of: 20 } }])));
  assert.equal(lose[3].listed.state, "NO_LEAD");
  assert.equal(v[7].listed.state, "MEASURING");
});
