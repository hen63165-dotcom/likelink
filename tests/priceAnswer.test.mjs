// The product page's price answer (src/lib/growth/priceAnswer.js): only what the radar's record holds, positive words.
import test from "node:test";
import assert from "node:assert/strict";
import { priceAnswer } from "../src/lib/growth/priceAnswer.js";

const base = { id: "ae-1005006103815000", price: 20, priceSource: "aliexpress_api", priceCheckedAt: "2026-12-09" };

test("no AliExpress item → no answer", () => {
  assert.equal(priceAnswer({ id: "p-x", price: 10 }), null);
});

test("every AliExpress product gets the watch and the full check for its own item page", () => {
  const a = priceAnswer(base);
  assert.equal(a.tone, "tracking");
  assert.equal(a.watchTo, `/watch?u=${encodeURIComponent("https://www.aliexpress.com/item/1005006103815000.html")}`);
  assert.ok(a.checkTo.startsWith("/magic?u="));
});

test("a trusted deal says the recorded numbers", () => {
  const a = priceAnswer({ ...base, priceTruth: { state: "LOWER", now: 20, usual: 25, since: "2026-11-20", held: 3 } });
  assert.equal(a.tone, "good");
  assert.match(a.line, /20%/);
  assert.match(a.line, /20\.11/);
});

test("above the usual price → wait; at it → usual; in between → the plain tracking line", () => {
  assert.equal(priceAnswer({ ...base, price: 30, priceTruth: { state: "HIGHER", now: 30, usual: 25, since: "2026-11-20" } }).tone, "wait");
  assert.equal(priceAnswer({ ...base, price: 25, priceTruth: { state: "SAME", now: 25, usual: 25, since: "2026-11-20" } }).tone, "usual");
  assert.equal(priceAnswer({ ...base, price: 22, priceTruth: { state: "DROPPED", now: 22, usual: 25, since: "2026-11-20" } }).tone, "tracking");
});

test("the Hebrew words say what IS (no לא / אין / ללא)", () => {
  for (const t of [undefined, { state: "HIGHER", now: 30, usual: 25, since: "2026-11-20" }, { state: "SAME", now: 25, usual: 25, since: "2026-11-20" }]) {
    const a = priceAnswer({ ...base, priceTruth: t });
    assert.doesNotMatch(`${a.head} ${a.line}`, /(^|\s)(לא|אין|ללא)(\s|$)/);
  }
});
