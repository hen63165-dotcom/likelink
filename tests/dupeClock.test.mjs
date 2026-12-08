// ⏱️ The dupe clock (radar-dupe/), a radar of its own: the look a story names (never a brand or a character), born
// when two outlets name it within a week after a week of memory, sealed with its listings before any outcome,
// graded at 7 and 14 days, and judged by the rule written before the first sheet (born looks against a control of
// looks one outlet named, sign test). It touches none of the other radars.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DUPE, addDays, addSheet, bornToday, dueLooks, gradeOf, looksOf, publicView, recordListings, remember, sheetText, verdict } from "../radar-dupe/lib/dupeClock.js";
import { storiesOf } from "../scripts/radar-dupe/run.mjs";

test("the look a story names, never a brand, a designer or a character", () => {
  assert.deepEqual(looksOf("Cult Gaia’s bamboo cage bag gets Labubu charms. Fuzzy plush bag charms are everywhere."), ["bamboo cage bag", "fuzzy plush bag charm"]);
  assert.deepEqual(looksOf("Gucci leather loafers return"), [], "a known brand at the start of a sentence is refused by the site's lists");
  assert.deepEqual(looksOf("The new Ark bag is here"), [], "a capitalised word is a name and stops the look");
  assert.deepEqual(looksOf("Why everyone wears a chunky gold hoop earring and suede ballet flats"), ["chunky gold hoop earring", "suede ballet flat"]);
  assert.deepEqual(looksOf("the best new bag"), [], "words that describe nothing are no look");
});

test("born after a week of memory, by two outlets, never named before the window; the control is one outlet's", () => {
  const d0 = "2026-12-01";
  let m = {};
  m = remember(m, d0, "a", ["plain linen dress"]);
  assert.equal(bornToday(m, addDays(d0, 3)).warming, true, "no look is new before the memory is a week old");
  m = remember(m, addDays(d0, 8), "a", ["fuzzy plush bag charm", "red shoulder bag"]);
  m = remember(m, addDays(d0, 9), "b", ["fuzzy plush bag charm", "plain linen dress"]);
  const b = bornToday(m, addDays(d0, 9));
  assert.deepEqual(b.calls.map((c) => c.look), ["fuzzy plush bag charm"]);
  assert.deepEqual(b.controls.map((c) => c.look), ["red shoulder bag"], "one outlet only; a look named before the window is neither");
  assert.deepEqual(bornToday(m, addDays(d0, 9), new Set(["fuzzy plush bag charm"])).calls, [], "a look is sealed once");
});

test("sealed with its listings, graded by the same count, judged only by the rule", () => {
  const d = "2026-12-10";
  const sheet = { d, v: 1, calls: [{ look: "fuzzy plush bag charm", outlets: 2, base: 400 }], controls: [{ look: "red shoulder bag", outlets: 1, base: 5000 }] };
  assert.match(sheetText(sheet), /^dupe\|2026-12-10\|v1\ncall\|fuzzy plush bag charm\|400\ncontrol\|red shoulder bag\|5000$/);
  let book = addSheet({}, sheet);
  assert.equal(gradeOf(book, sheet.calls[0], d, 7, addDays(d, 6)), "OPEN");
  assert.deepEqual(dueLooks(book, addDays(d, 7)).sort(), ["fuzzy plush bag charm", "red shoulder bag"]);
  book = recordListings(book, "fuzzy plush bag charm", addDays(d, 7), 560);
  book = recordListings(book, "red shoulder bag", addDays(d, 7), 5100);
  assert.equal(gradeOf(book, sheet.calls[0], d, 7, addDays(d, 7)), "FILLED", "+40% listings");
  assert.equal(gradeOf(book, sheet.controls[0], d, 7, addDays(d, 7)), "STAYED");
  const v = verdict(book, addDays(d, 7));
  assert.equal(v[7].wins, 1);
  assert.equal(v[7].leads, false, "one morning is never significant");
  assert.equal(gradeOf(book, sheet.calls[0], d, 14, addDays(d, 14 + DUPE.slack + 1)), "UNREAD", "an unread reading is never a miss");
  const view = publicView(book, { started: "2026-12-01", looks: {} }, addDays(d, 7));
  assert.equal(view.looks[0].open, true, "400 listings is under the owner's 2,000 line");
  assert.doesNotMatch(JSON.stringify(view), /story|title|description/i);
});

test("each story keeps its own day; a future date is left out", () => {
  const xml = `<rss><item><title>Plush bag charms</title><pubDate>Mon, 07 Dec 2026 10:00:00 GMT</pubDate><description>fuzzy plush bag charms</description></item><item><title>x</title><pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate></item></rss>`;
  const s = storiesOf(xml, "2026-12-08");
  assert.equal(s.length, 1);
  assert.equal(s[0].day, "2026-12-07");
});

test("a radar of its own: it imports none of the other radars' engines and keeps its own release", () => {
  const lib = readFileSync(new URL("../radar-dupe/lib/dupeClock.js", import.meta.url), "utf8");
  const runner = readFileSync(new URL("../scripts/radar-dupe/run.mjs", import.meta.url), "utf8");
  for (const src of [lib, runner]) assert.doesNotMatch(src, /radar-v2\/|radar-v3\/|trend-radar|radarVersus|radarPromise/);
  const wf = readFileSync(new URL("../.github/workflows/radar-dupe.yml", import.meta.url), "utf8");
  assert.match(wf, /gh release upload radar-dupe/);
  assert.match(wf, /DUPE_WRITE: \$\{\{ github.ref == 'refs\/heads\/main' && github.event_name != 'push'/);
});
