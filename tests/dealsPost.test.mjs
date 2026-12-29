// The deals-group post (src/lib/growth/dealsPost.js; the owner, 7.12): an album of clean store photos, a personal
// opening, the store's own dated proof, "לרכישה 👇" and the link — never a brand, a copy claim, an invented size tip
// or a negative word, and always the disclosure.
import test from "node:test";
import assert from "node:assert/strict";
import { dealsPost, cleanPhotosOf, proofLine, DEALS_POST } from "../src/lib/growth/dealsPost.js";

const NOW = Date.parse("2026-12-07T12:00:00Z");
const pick = { itemId: "1005006000000001", lane: "dupe", source: "brand_look", match: { label: "DUPE", look: "מגפוני זמש עם פלטפורמה" }, title: "מגפוני זמש עם פלטפורמה לנשים", link: "https://s.click.aliexpress.com/e/_abc" };
const facts = { price: 129.9, sat: "97+", orders: 1240, title: "Women Suede Platform Snow Boots Warm Plush Short Ankle Boots" };
const photos = ["https://ae01.alicdn.com/kf/a.jpg", "https://ae01.alicdn.com/kf/b.jpg", "https://ae01.alicdn.com/kf/c.jpg"];

test("a dupe post: album, opening, dupe line, dated proof, price, buy link, join, disclosure", () => {
  const p = dealsPost(pick, { facts, photos, now: NOW });
  assert.equal(p.refused, undefined);
  assert.deepEqual(p.photos, photos);
  assert.match(p.lines[0], /^מגפוני זמש עם פלטפורמה, /);
  assert.doesNotMatch(p.caption, /כולן רוצות|מטורףףף/);
  assert.match(p.caption,/אורך כף הרגל/);
  assert.ok(p.lines.includes("חלופה בסגנון דומה · קישור לפריט שבתמונות"));
  assert.ok(p.lines.some((l) => l.includes("מעל 97% שביעות רצון") && l.includes("1,240 הזמנות בחודש האחרון") && l.includes("7.12")));
  assert.ok(p.lines.includes("129.90 ₪ · משלוח לישראל"));
  const at = p.lines.indexOf("לרכישה 👇");
  assert.equal(p.lines[at + 1], pick.link);
  assert.equal(p.lines.at(-1), "#פרסומת · קישור שותפים");
  assert.ok(p.caption.length <= DEALS_POST.maxCaption);
});

test("never a copy claim, a brand-like 1:1, or a negative word", () => {
  for (const look of ["דיופ 1:1", "אחד לאחד", "איכות מקורי"]) {
    const p = dealsPost({ ...pick, match: { label: "DUPE", look } }, { facts, photos, now: NOW });
    assert.equal(p.refused, "copy_claim", look);
  }
  const neg = dealsPost({ ...pick, match: { label: "DUPE", look: "תיק לא מתקמט" } }, { facts, photos, now: NOW });
  assert.ok(!/(^|\s)(לא|אין|ללא)(\s|$)/.test(neg.caption || ""));
});

test("the size tip only when the store's own title says the sizes run small", () => {
  const a = dealsPost(pick, { facts, photos, now: NOW });
  assert.ok(!a.caption.includes("מידה אחת מעל"));
  const b = dealsPost(pick, { facts: { ...facts, title: `${facts.title} runs small, please choose one size up` }, photos, now: NOW });
  assert.ok(b.caption.includes("ממליצה לקחת מידה אחת מעל (לפי החנות)"));
});

test("refused without a price, a link, a clean photo or the store's proof", () => {
  assert.equal(dealsPost(pick, { facts: { ...facts, price: null }, photos, now: NOW }).refused, "no_store_price");
  assert.equal(dealsPost({ ...pick, link: "" }, { facts, photos, now: NOW }).refused, "no_link");
  assert.equal(dealsPost(pick, { facts, photos: [], now: NOW }).refused, "photo_unchecked");
  assert.equal(dealsPost(pick, { facts: { ...facts, sat: null, orders: 20 }, photos, now: NOW }).refused, "store_proof_missing");
});

test("the proof says what the store measured, low satisfaction never shown", () => {
  assert.equal(proofLine({ sat: "low", orders: 50 }, { now: NOW }), null);
  assert.match(proofLine({ sat: "95+", orders: 300 }, { now: NOW }), /^⭐ מעל 95% שביעות רצון מהקונים · 300 הזמנות בחודש האחרון/);
});

test("up to 6 clean photos from the runner's map, fresh only, the card's photo first", () => {
  const map = { 1: { url: "https://ae01.alicdn.com/kf/a.jpg", urls: ["https://ae01.alicdn.com/kf/a.jpg", "https://ae01.alicdn.com/kf/b.jpg"], at: "2026-12-06T10:00:00Z" }, 2: { url: "https://ae01.alicdn.com/kf/z.jpg", at: "2026-11-01T10:00:00Z" } };
  assert.deepEqual(cleanPhotosOf(map, 1, { now: NOW }), ["https://ae01.alicdn.com/kf/a.jpg", "https://ae01.alicdn.com/kf/b.jpg"]);
  assert.deepEqual(cleanPhotosOf(map, 2, { now: NOW }), []);
  const many = { 3: { url: "https://x.alicdn.com/0.jpg", urls: Array.from({ length: 9 }, (_, i) => `https://x.alicdn.com/${i}.jpg`), at: "2026-12-07T10:00:00Z" } };
  assert.equal(cleanPhotosOf(many, 3, { now: NOW }).length, 6);
});
