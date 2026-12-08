// 🇮🇱 The race's Israel grade (8.12, written before the first world grade): Google's search and shopping box
// asked from Israel on the sheet day and at the world's horizons; already there on the sheet day never counts.
import test from "node:test";
import assert from "node:assert/strict";
import { israelHas, israelOf, israelGradeOf, israelTables, raceSheetText } from "../radar-v3/lib/race.js";

test("a box has the name only when a completion holds every word", () => {
  assert.equal(israelHas("cloud lamp", ["cloud lamps for bedroom"]), true);
  assert.equal(israelHas("cloud lamp", ["cloud bread"]), false);
  assert.equal(israelHas("cloud lamp", null), null, "an unanswered box is unread, never quiet");
  assert.deepEqual(israelOf("cloud lamp", [], ["cloud lamp ksp"], "2026-12-09"), { d: "2026-12-09", web: false, shop: true, has: true });
  assert.equal(israelOf("cloud lamp", null, null, "2026-12-09"), null);
});

test("graded only for an early pick quiet in Israel on its sheet day, read at the horizon", () => {
  const d = "2026-12-09";
  const quiet = { side: "radar", early: true, il: { d, web: false, shop: false, has: false }, w: { 7: { il: { d: "2026-12-16", web: true, shop: false, has: true } } } };
  assert.equal(israelGradeOf(quiet, d, 7, "2026-12-15"), "OPEN");
  assert.equal(israelGradeOf(quiet, d, 7, "2026-12-16"), "ARRIVED");
  assert.equal(israelGradeOf({ ...quiet, il: { d, web: true, shop: false, has: true } }, d, 7, "2026-12-16"), "NOT_BEFORE_ISRAEL");
  assert.equal(israelGradeOf({ ...quiet, il: undefined }, d, 7, "2026-12-16"), "UNREAD");
  assert.equal(israelGradeOf({ ...quiet, w: {} }, d, 7, "2026-12-30"), "UNREAD");
  const book = { sheets: [{ d, picks: [quiet, { side: "rank", early: true, il: { d, web: false, shop: false, has: false }, w: { 7: { il: { d: "2026-12-16", has: false } } } }] }] };
  const t = israelTables(book, "2026-12-16")[7];
  assert.equal(t.side.radar.arrived, 1);
  assert.equal(t.against.radar.wins, 1);
  assert.equal(t.against.radar.leads, false, "one morning is never significant");
});

test("the Israel reading never changes the sealed sheet text", () => {
  const sheet = { d: "2026-12-09", picks: [{ side: "radar", id: "1", base: 10, early: true }] };
  assert.equal(raceSheetText(sheet), raceSheetText({ ...sheet, picks: [{ ...sheet.picks[0], il: { d: "2026-12-09", has: false } }] }));
});
