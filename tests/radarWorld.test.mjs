// 🌍 The radar is said as what it is: a reader of the world, not of one store (the owner, 30.11: "why does it
// write only AliExpress? the radar verifies what starts to run in the world, before everyone"). The run of
// 30.11.2026 read Google and YouTube searches in 52 countries, new videos, the day's new shop domains and three
// customs markets; AliExpress is where orders are measured and every call is graded. What it pins:
//   · worldReading counts only what the run's own receipt says answered (the real receipt of 30.11);
//   · the radar's hero, its first paint, the Wix page and llms.txt lead with the world, never "only AliExpress";
//   · the new words carry no "לא"/"אין"/"ללא".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RADAR_LINE, worldReading } from "../src/lib/growth/radarWorld.js";
import { radarStaticMain } from "../src/lib/growth/radarStatic.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const RECEIPT = JSON.parse(read("tests/fixtures/radar/receipt-2026-11-30.json"));
const NEGATION = /(^|[^֐-׿])(?:ו|ש|וש|כש|ה|מ)?(?:לא|אין|ללא)(?=[^֐-׿]|$)/;

test("the morning of 30.11.2026, from its own receipt: 52 countries, 3,242 search answers, 581 videos, 70,000 new domains, 3 customs markets", () => {
  assert.deepEqual(worldReading(RECEIPT), { countries: 52, searches: 3242, videos: 581, shops: 70000, customs: 3, wikipedia: 19, talk: 11, store: 556, doors: 8 });
  assert.equal(worldReading(null), null);
  assert.equal(worldReading({ sources: { aliexpress: { asked: 5, answered: 0 } } }), null, "nothing answered, nothing claimed");
  // A door that answered nothing is never counted.
  const quiet = structuredClone(RECEIPT);
  quiet.sources.shops.answered = 0;
  quiet.sources.trade.answered = 0;
  const w = worldReading(quiet);
  assert.equal(w.shops, 0);
  assert.equal(w.customs, 2);
});

test("the radar is said world-first everywhere a visitor or an AI engine reads it", () => {
  // 1.12: "before everyone knows it" left the line (an outside audit: the radar's own Google race had it first on 0
  // of 9 sealed calls); "before everyone" is said only by the graded record.
  assert.match(RADAR_LINE.he, /^מה מתחיל לרוץ בעולם\. /);
  assert.match(RADAR_LINE.en, /^What starts to run worldwide\. /);
  assert.doesNotMatch(`${RADAR_LINE.he} ${RADAR_LINE.en}`, /לפני שכולם|before everyone/);
  for (const f of ["src/components/discover/radar.jsx", "src/wix/WixRadar.jsx"]) {
    assert.doesNotMatch(read(f), /מה מתחיל לרוץ באליאקספרס|What starts to run on AliExpress/, `${f} frames the radar as one store`);
  }
  assert.match(read("src/components/discover/radar.jsx"), /L\(RADAR_LINE\.he, RADAR_LINE\.en\)/);
  const html = radarStaticMain({ receipt: RECEIPT });
  assert.match(html, /כל בוקר הרדאר קורא מה מתחיל לרוץ בעולם/);
  assert.match(html, /<li>הרדאר קרא חיפושים ב־52 מדינות \(3,242 תשובות\), 581 סרטונים חדשים, 70,000 דומיינים חדשים של חנויות בעולם ונתוני מכס ב־3 שווקים\.<\/li>/);
  assert.match(html, /reads what starts to run worldwide/);
  assert.match(read("public/llms.txt"), /every morning it reads what starts to run worldwide/);
});

test("the new words: no לא / אין / ללא", () => {
  const html = radarStaticMain({ receipt: RECEIPT });
  const he = [RADAR_LINE.he, (html.match(/כל בוקר הרדאר קורא מה מתחיל לרוץ בעולם[^<]*/) || [""])[0], (html.match(/<li>הרדאר קרא[^<]*/) || [""])[0], "נקרא הבוקר בעולם", "נקרא בעולם", "דומיינים חדשים", "מכס ב־3 שווקים"];
  for (const t of he) assert.ok(t && !NEGATION.test(t), t);
});
