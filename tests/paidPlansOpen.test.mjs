// 💳 The paid plans are open (the owner, 25.12.2026: "תפתח לי את התשלומים באתר עכשיו"; from 17.12 to 25.12 they were
// closed by Claude's proposal). The page says the state it reads from the server, never that sales wait for a proof,
// and it says before the purchase that the predictions are still in a public test.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOME_PLANS, homeJsonLd } from "../src/lib/v2Home.js";

const html = readFileSync("public/v2-account.html", "utf8");
const js = readFileSync("public/v2-account.js", "utf8");

test("the structured data names the plans that can be bought, at the plans' own prices", () => {
  const app = homeJsonLd()["@graph"].find((n) => n["@type"] === "SoftwareApplication");
  assert.deepEqual(app.offers.map((o) => Number(o.price)), [0, HOME_PLANS.pro.m, HOME_PLANS.pro.y, HOME_PLANS.biz.m, HOME_PLANS.biz.y]);
});

test("the free plan names the tools that work today, in what-IS words", () => {
  const free = HOME_PLANS.free.gets.join(" ");
  for (const w of ["בדיקת מוצר", "מבצע אמיתי", "מעקב מחיר", "המעטפות החתומות"]) assert.match(free, new RegExp(w));
  assert.doesNotMatch(free, /(^|\s)(לא|אין|ללא)(\s|$)/);
  assert.match(html, /מעקב מחיר עם התראה לטלפון/);
});

test("the page follows the server's switch and tells the truth before the purchase", () => {
  for (const src of [html, js]) assert.doesNotMatch(src, /נמכרות רק אחרי/);
  assert.match(js, /open = r\.status === 200 && r\.data\?\.on === true/);
  assert.match(js, /התשלום פתוח, דרך PayPal ובשקלים/);
  assert.match(html, /data-honest>התחזיות של הרדאר נמצאות עדיין במבחן פומבי\. הרקורד המלא, כולל ההחטאות/);
});

test("a payment left in the middle is released at once, never one PayPal already runs", () => {
  assert.match(js, /back === "cancel"[\s\S]{0,700}status === "PENDING"[\s\S]{0,120}!me\.subscriptions\.some\(\(s\) => s\.status === "ACTIVE"\)[\s\S]{0,80}\/billing\/cancel/);
});
