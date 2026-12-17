// 💳 The radar's predictions are sold only after the public record proves an edge (the owner, 17.12: "כן תבני את זה
// ותמזגי"). Until then the free plan lists what already works for everyone, the structured data offers only Free,
// and the account page says when the paid predictions open, in what-IS wording.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOME_PLANS, homeJsonLd } from "../src/lib/v2Home.js";

test("the structured data offers only what is open to everyone today", () => {
  const app = homeJsonLd()["@graph"].find((n) => n["@type"] === "SoftwareApplication");
  assert.deepEqual(app.offers.map((o) => [o.name, o.price]), [["Free", "0"]]);
});

test("the free plan names the tools that work today, in what-IS words", () => {
  const free = HOME_PLANS.free.gets.join(" ");
  for (const w of ["בדיקת מוצר", "מבצע אמיתי", "מעקב מחיר", "המעטפות החתומות"]) assert.match(free, new RegExp(w));
  assert.doesNotMatch(free, /(^|\s)(לא|אין|ללא)(\s|$)/);
  const html = readFileSync("public/v2-account.html", "utf8"), js = readFileSync("public/v2-account.js", "utf8");
  for (const src of [html, js]) assert.match(src, /תחזיות הרדאר נמכרות רק אחרי שהרקורד הציבורי שלו מוכיח יתרון/);
  assert.match(html, /מעקב מחיר עם התראה לטלפון/);
});
