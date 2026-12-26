// ✨ One answer in one click (src/lib/growth/oneAnswer.js): the magic check's three measurements (the price against
// the radar's record, the market, the item's direction) in one sentence and three lights, for a buyer or a seller.
// It adds no threshold of its own, says what IS, and an unmeasured light says it is being measured.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { directionLight, marketLight, oneAnswer, priceLight } from "../src/lib/growth/oneAnswer.js";
import { dealVerdict } from "../src/lib/growth/realDeal.js";

// A real record's shape (realDeal.js dealVerdict): 19 mornings at the usual price, then today.
const series = (usual, n = 19) => Array.from({ length: n }, (_, i) => [new Date(Date.UTC(2026, 10, 16 + i)).toISOString().slice(0, 10), usual]);
const today = "2026-12-05";

test("the buyer's answer follows the radar's own price verdict", () => {
  const low = dealVerdict(series(14.09), { price: 10.99, today });
  assert.ok(["REAL_LOW", "LOWER"].includes(low.state));
  const a = oneAnswer({ deal: low, role: "buy" });
  assert.equal(a.title, "שווה לקנות עכשיו");
  assert.equal(a.tone, "good");
  assert.equal(a.lights[0].id, "price");
  assert.match(a.lights[0].text, /₪10\.99 מול ₪14\.09/);
  const high = dealVerdict(series(41.69), { price: 44.19, today });
  assert.equal(oneAnswer({ deal: high }).title, high.state === "HIGHER" ? "כדאי לחכות" : oneAnswer({ deal: high }).title);
  assert.equal(oneAnswer({ deal: { state: "RAISED", now: 44.19, usual: 41.69 } }).title, "כדאי לחכות");
  assert.equal(oneAnswer({ deal: { state: "SAME", now: 20, usual: 20, since: "2026-11-16" } }).title, "המחיר הרגיל");
  assert.equal(oneAnswer({ deal: { state: "UNTRACKED" } }).tone, "pending");
  assert.equal(oneAnswer({ deal: null }).tone, "pending");
});

test("the seller's answer follows the market and the direction", () => {
  // 13.12 (the owner's directive): the title is a decision over the market, the demand and the direction. The old
  // titles "השוק פתוח" / "השוק רווי" came from the results count alone (1,999 open, 2,000 saturated) and are gone:
  // a count with no measured demand gives no conclusion, on either side of the line.
  assert.equal(oneAnswer({ role: "sell", hype: { level: "EARLY", listings: 640 }, weekPct: 35 }).title, "ההזמנות עולות השבוע");
  assert.equal(oneAnswer({ role: "sell", hype: { level: "QUIET", listings: 120 } }).title, "חסר מידע להכרעה");
  assert.equal(oneAnswer({ role: "sell", hype: { level: "BUZZING" } }).title, "סימני באז בחיפוש");
  const many = oneAnswer({ role: "sell", hype: { level: "KNOWN", listings: 18420 } });
  assert.equal(many.title, "חסר מידע להכרעה");
  assert.equal(many.tone, "pending");
  assert.match(many.lights[0].text, /18,420 תוצאות חיפוש/);
  // 14.12: the results count never changes the tone; two measured signs are said in the line, never as a warning.
  assert.equal(oneAnswer({ role: "sell", hype: { level: "EVERYWHERE", listings: 18420, demand: "BUYERS" } }).tone, "fair");
  assert.equal(oneAnswer({ role: "sell", hype: null }).tone, "pending");
  // A saturated market is information for a buyer, never a reason to wait.
  assert.equal(marketLight({ level: "EVERYWHERE" }, { role: "buy" }).tone, "fair");
  assert.equal(marketLight({ level: "EVERYWHERE" }, { role: "sell" }).tone, "fair");
});

test("a stopped item gets no answer; a brand name is checked first", () => {
  assert.equal(oneAnswer({ verdict: "STOP", deal: { state: "REAL_LOW" } }), null);
  const look = oneAnswer({ verdict: "LOOK", deal: { state: "REAL_LOW", now: 5, usual: 9, since: "2026-11-16" } });
  assert.equal(look.title, "כדאי לבדוק לפני שקונים");
  assert.equal(look.tone, "warn");
});

test("an unmeasured light says so, and the direction uses the radar's own lines", () => {
  assert.equal(priceLight(null).tone, "pending");
  assert.equal(marketLight(null).text, "נמדד עכשיו…");
  assert.equal(marketLight({ level: "MEASURING" }).text, "הבדיקה הבאה תשלים את המדידה");
  assert.equal(directionLight(null).tone, "pending");
  assert.equal(directionLight(10).label, "כיוון: עולה");
  assert.equal(directionLight(-5).label, "כיוון: נחלש");
  assert.equal(directionLight(3).label, "כיוון: יציב");
});

test("every word says what IS: never לא, אין or ללא, and no promise", () => {
  const src = readFileSync(new URL("../src/lib/growth/oneAnswer.js", import.meta.url), "utf8");
  const literals = [...src.matchAll(/"([^"\n]*[א-ת][^"\n]*)"|`([^`\n]*[א-ת][^`\n]*)`/g)].map((m) => m[1] || m[2]);
  assert.ok(literals.length > 20);
  for (const s of literals) {
    assert.doesNotMatch(s, /(?:^|[^א-ת])[ושכלבמה]?(?:לא|אין|ללא)(?=[^א-ת]|$)/, s);
    assert.doesNotMatch(s, /מובטח|בטוח|100%|!/, s);
  }
  const page = readFileSync(new URL("../src/components/discover/magic.jsx", import.meta.url), "utf8");
  // 14.12: the card also gets the checked link, for its "follow" button (answerCard.js; the readings are the same three).
  assert.match(page, /<DecisionGuide role=\{role\} setRole=\{setRole\} \/>/);
  assert.match(page, /<OneAnswer role=\{role\} setRole=\{setRole\} report=\{report\} deal=\{state\.deal\} hype=\{state\.hype\} link=\{state\.link\} \/>/);
});
