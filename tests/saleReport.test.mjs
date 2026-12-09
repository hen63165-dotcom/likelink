// The morning's sale report (src/lib/growth/saleReport.js) on the sale pages (/12-12 …): only the radar's own
// tally, said as it is; nothing without a tally; no "לא"/"אין"/"ללא" in the public words.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { saleReport, saleReportLines, saleReportPost } from "../src/lib/growth/saleReport.js";
import { honestTally } from "../src/lib/growth/realDeal.js";
import { saleSeason, activeSeasons } from "../src/lib/saleSeason.js";

const INDEX = { at: "2026-12-08", first: "2026-11-16", items: 76946, days: 23, tally: { d: "2026-12-08", sales: 1061, real: 498, raised: 547, dropped: 16 }, seals: { "2026-12-08": { n: 17590 } } };

test("the report says the tally as it is", () => {
  const r = saleReport(INDEX);
  assert.equal(r.realPct, 47);
  assert.equal(r.raisedPct, 52);
  const lines = saleReportLines(r);
  assert.match(lines[0], /^בבוקר 8\.12 הרדאר מצא 1,061 מוצרים/);
  assert.match(lines[1], /498 .*\(47%\) מבצע אמיתי/);
  assert.match(lines[2], /547 .*\(52%\) מבצע מזויף/);
  assert.match(lines[3], /16 ירדו/);
  assert.match(lines[4], /באותו בוקר הרדאר רשם את המחיר של 17,590 מוצרים, ובסך הכול נרשמו 76,946 מוצרים מאז 16\.11/);
  assert.doesNotMatch(lines.join(" "), /76,946 מוצרים שנרשמים כל בוקר/, "the total is never said as every morning's");
  for (const l of [...lines, saleReportPost(r, "12.12")]) assert.doesNotMatch(l, /(^|[\s"'(])(לא|אין|ללא)(?=[\s.,:!?)"']|$)/, l);
});

test("no tally, no report", () => {
  assert.equal(saleReport(null), null);
  assert.equal(saleReport({ items: 5 }), null);
  assert.equal(saleReport({ tally: { d: "2026-12-08", sales: 0 } }), null);
  assert.deepEqual(saleReportLines(null), []);
  assert.equal(saleReportPost(null), "");
});

test("the report reads the same tally the price ledger publishes", () => {
  const ledger = { a: [["2026-12-01", 10], ["2026-12-02", 10], ["2026-12-03", 10], ["2026-12-04", 13], ["2026-12-08", 10]] };
  const t = honestTally(ledger, "2026-12-08");
  const r = saleReport({ tally: t, items: 1 });
  assert.equal(r.sales, t.sales);
  assert.equal(r.real + r.raised + r.dropped + r.other, r.sales);
});

test("12.12: a season page with the report, no picks chosen in advance, open 1.12–12.12", () => {
  const s = saleSeason("12-12");
  assert.equal(s.report, true);
  assert.equal(s.priceMemory, true);
  assert.deepEqual([...s.picks], []);
  assert.ok(activeSeasons(Date.parse("2026-12-08T12:00:00+02:00")).some((x) => x.id === "12-12"));
  assert.ok(!activeSeasons(Date.parse("2026-12-13T12:00:00+02:00")).some((x) => x.id === "12-12"));
  const page = readFileSync(new URL("../src/components/discover/pages.jsx", import.meta.url), "utf8");
  assert.match(page, /season\.priceMemory \? <SaleReport \/>/);
});

test("the main home (StoreFront) links the sale report while its season is open", () => {
  const src = readFileSync(new URL("../src/components/discover/StoreFront.jsx", import.meta.url), "utf8");
  assert.match(src, /activeSeasons\(\)\.filter\(\(x\) => x\.report\)/);
});

test("the home's first screen: the morning's measured problem in one look, from the record only", async () => {
  const { saleTruthHero } = await import("../src/lib/growth/saleReport.js");
  const h = saleTruthHero(saleReport(INDEX));
  assert.equal(h.big, "547 מתוך 1,061");
  assert.match(h.line, /בבוקר 8\.12 רק החזירו מחיר שעלה קודם/);
  assert.equal(h.real, "498 היו מבצע אמיתי.");
  assert.match(h.proof, /נרשם הבוקר: 17,590 מוצרים/);
  for (const l of Object.values(h)) assert.doesNotMatch(l, /(^|[\s"'(])(לא|אין|ללא)(?=[\s.,:!?)"']|$)/, l);
  assert.equal(saleTruthHero(null), null);
  // 9.12: the owner's Gemini design (her approval to update this test) left the band off the home; the component stays.
  assert.ok(readFileSync(new URL("../src/components/discover/SaleTruth.jsx", import.meta.url), "utf8").includes("saleTruthHero"));
});
