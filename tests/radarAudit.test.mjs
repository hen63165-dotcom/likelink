// The radar page's clarity audit (the owner, 3.12, before the merge: "מנויים" everywhere, no internal request
// counts in the sources box, plain words for every internal term, no named company, counted nouns in Hebrew,
// the hero's numbers agreeing with the envelopes, every label true to the data under it). Display layer only:
// the frozen engine and every sealed text keep their words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kpisOf } from "../src/lib/radar/signals.js";
import { plainWords } from "../src/lib/radar/plainWords.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const page = read("src/components/discover/radar.jsx");
const signals = read("src/components/discover/RadarSignals.jsx");

test("the Hebrew page says מנויים, never מנויות, and addresses no one in the feminine", () => {
  for (const src of [page, signals]) {
    assert.doesNotMatch(src, /(?<!זד)מנויות/);
    assert.doesNotMatch(src, /תבדקי בעצמך|את בניסיון חינם|נשארו לך/);
  }
  assert.match(page, /המנויים רואים עכשיו/);
  assert.match(page, /הקביעות החיות למנויים/);
});

test("the sources box names its sources without the run's request counts", () => {
  const box = signals.slice(signals.indexOf('className="rs-source"'), signals.indexOf('className="rs-ctas"') > signals.indexOf('className="rs-source"') ? signals.indexOf('className="rs-ctas"') : signals.indexOf("{children}"));
  assert.doesNotMatch(box, /מתוך \$\{n\(src\.store\.asked|requests answered|src\.store\.asked/);
  assert.doesNotMatch(read("src/lib/radar/staticEn.js"), /requests in the latest reading/);
});

test("the hero's call count and first check include the sealed envelopes", () => {
  const board = {
    record: { calls: 3, graded: 0, nextDue: "2026-12-05" },
    supply: { record: { calls: 37, graded: 0, nextDue: "2026-12-10" } },
    early: { record: { calls: 0, graded: 0, nextDue: null } },
    envelopes: [{ book: "fresh", sealed: "2026-11-20", due: "2026-12-04" }, { book: "fresh", sealed: "2026-11-26", due: "2026-12-10" }],
  };
  const k = kpisOf(board, null);
  assert.equal(k.sealedCalls, 42);
  assert.equal(k.nextCheck, "2026-12-04", "the hero's first check is the envelope that opens first");
  const open = { ...board, envelopes: [], fresh: { record: { calls: 6, graded: 1, nextDue: "2026-12-04" } } };
  const k2 = kpisOf(open, null);
  assert.equal(k2.sealedCalls, 46);
  assert.equal(k2.graded, 1);
  assert.equal(k2.nextCheck, "2026-12-04");
});

test("internal words are said plainly: doors are sources, a book is a list, robots.txt is the site's access rules", () => {
  assert.equal(plainWords("הבוקר: 4 מוצרים ששתי דלתות קראו להם"), "הבוקר: 4 מוצרים ששני מקורות נפרדים הצביעו עליהם");
  assert.equal(plainWords("הקביעה הראשונה נחתמת כששתי דלתות מסכימות והשוק עוד בשקט."), "הקביעה הראשונה נחתמת כששני מקורות נפרדים מסכימים והשוק עוד בשקט.");
  assert.match(plainWords("טביעת האצבע של הספר נחתמת בביטקוין. מהרגע הזה הספר קבוע, וכל שינוי בו היה נראה מיד."), /של הרשימה נחתמת בביטקוין\. מהרגע הזה הרשימה קבועה, וכל שינוי בה/);
  assert.equal(plainWords("Wikimedia Pageviews API (רשמי, חינמי, לפי robots.txt)"), "Wikimedia Pageviews API (רשמי, חינמי, לפי כללי הגישה של האתר)");
  assert.equal(plainWords("The first call is sealed when two doors agree and the market is still quiet."), "The first call is sealed when two independent sources agree and the market is still quiet.");
  assert.equal(plainWords("Slippers and other indoor footwear"), "Slippers and other indoor footwear", "a product's own words stay");
  assert.doesNotMatch(signals, /שער הקריאה|call gate is still closed/);
});

test("the page names no company it compares itself with, and promises no hit", () => {
  const code = page.split("\n").filter((l) => !/^\s*(\/\/|\*)/.test(l)).join("\n"); // what the page draws, not its comments
  for (const name of ["Trendalytics", "FastMoss", "Jungle Scout", "Exploding Topics", "Kalodata", "Glimpse", "Spate"]) assert.ok(!code.includes(name), name);
  assert.doesNotMatch(code, /הלהיט הבא|the next hit/);
});

test("counted nouns in Hebrew and English, and English dates as 'Dec 4'", () => {
  assert.match(page, /o\.d === 1 \? "יום אחד" : o\.d === 2 \? "יומיים"/);
  assert.match(page, /enN\(o\.d, "day", "days"\)/);
  assert.match(page, /const MONTHS_EN = \["Jan"/);
  assert.match(page, /DATE_LANG = lang === "en" \? "en" : "he";/);
});

test("on a phone the English tabs use short names, so none runs into the next", () => {
  for (const [en, short] of [["The proof", "Proof"], ["Radar tools", "Tools"], ["Deep research", "Research"], ["Plans & pricing", "Pricing"]]) {
    assert.ok(page.includes(`en: "${en}"`) && page.includes(`shortEn: "${short}"`), en);
  }
});

test("the hero's two buttons come right after its opening lines, before the proofs and numbers", () => {
  const i = (s) => signals.indexOf(s);
  assert.ok(i('className="rs-line"') < i('className="rs-ctas"') && i('className="rs-ctas"') < i('className="rs-edges"'));
  assert.match(signals, /לחנויות אונליין, למותגים וליבואנים בכל העולם\./);
});

test("the shared footer says its copyright line in the page's language", () => {
  const shell = read("src/components/discover/PublicShell.jsx");
  assert.match(shell, /LikeLink · \{L\("כל הזכויות שמורות", "All rights reserved"\)\}/);
  assert.doesNotMatch(shell, /LikeLink · כל הזכויות שמורות<\/span>/);
});
