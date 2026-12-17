import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { styleEdit } from "../src/lib/v2/styleEdit.js";
import { buildPublicGraph } from "../src/lib/publicDiscovery.js";

const now = Date.parse("2026-12-17T12:00:00Z");
const day = 86_400_000;
const item = (id, title, kind, category, extra = {}) => ({
  id, title, displayTitle: title, kind, category, status: "approved",
  affiliateUrl: `https://s.click.aliexpress.com/e/_${id}`,
  image: `https://ae-pic-a1.aliexpress-media.com/kf/${id}.jpg`,
  price: 29.9, priceSource: "aliexpress_api", currency: "ILS",
  priceCheckedAt: new Date(now - day).toISOString(), createdAt: now - 3600_000, importSource: "aliexpress-trend-board",
  attention: { views: 0, clicks: 0 }, ...extra,
});
const bag = (id, x) => item(id, "תיק יד ארוג לנשים", "bags", "Fashion", x);
const boots = (id, x) => item(id, "מגפי חורף זמש", "shoes", "Fashion", x);
const brush = (id, x) => item(id, "סט מברשות איפור", "makeup", "Beauty", x);
const ring = (id, x) => item(id, "טבעת זרקון", "rings", "Accessories", x);

test("the style edit chooses eligible catalog records across style groups, no duplicate ids or images", () => {
  const products = [bag("a"), boots("b"), brush("c"), ring("d"), bag("e"), bag("f", { image: bag("a").image }), item("g", "מעמד מתכת לטלפון", "gadgets", "Tech")];
  const chosen = styleEdit(products, { now });
  assert.equal(chosen.length, 4);
  assert.equal(new Set(chosen.map((r) => r.group)).size, 4);
  assert.equal(new Set(chosen.map((r) => r.id)).size, 4);
  assert.equal(new Set(chosen.map((r) => r.images[0])).size, 4);
  assert.ok(chosen.every((r) => products.includes(r.product)));
  assert.ok(styleEdit([products.at(-1)], { now }).some(r => r.id === "g"));
  assert.equal(styleEdit(products, { now, max: 0 }).length, 0);
  assert.ok(styleEdit(products, { now, max: 100 }).length <= 12);
});
test("the brand/copy gate refuses named brands in original or displayed titles; it never presents a product as an original designer item", () => {
  const branded = [
    bag("a", { storeTitle: "Bottega Veneta woven bag" }),
    boots("b", { title: "מגפי UGG" }),
    brush("c", { brand: "Makeup by Mario" }),
    brush("d", { storeTitle: "Rare Beauty original palette" }),
    boots("e", { storeTitle: "Dr. Martens boots" }),
    bag("f", { description: "1:1 replica" }),
    item("g", "מעיל זארה עם לוגו מקורי", "clothing", "Fashion"),
    brush("h", { storeTitle: "Rhode lip balm" }),
  ];
  assert.deepEqual(styleEdit([...branded, brush("safe")], { now }).map((r) => r.id), ["safe"]);
});
test("no stale, fabricated, wrong-currency, unapproved, shared-link or stock-photo item is promoted", () => {
  const duplicate = bag("same");
  const rejects = [
    bag("stale", { priceCheckedAt: new Date(now - 8 * day).toISOString() }),
    bag("unknown", { priceSource: null }), bag("future", { priceCheckedAt: new Date(now + day).toISOString() }),
    bag("wrong", { currency: "USD" }), bag("no-price", { price: 0 }),
    bag("pending", { status: "pending" }), bag("no-link", { affiliateUrl: "" }),
    bag("stock", { image: "https://images.unsplash.com/photo-example" }),
    bag("wrong-image", { image: "https://invalid.example/unknown.jpg" }),
    duplicate, bag("same2", { affiliateUrl: duplicate.affiliateUrl }),
  ];
  assert.deepEqual(styleEdit([...rejects, ring("valid")], { now }).map((r) => r.id), ["valid"]);
  assert.deepEqual(styleEdit([], { now }), []);
});
test("featured looks take precedence over unrelated beauty items and correct a mismatched category", () => {
  const misc = item("misc", "מברשת עיסוי", "makeup", "Beauty", { createdAt: now - day });
  const winter = item("winter", "מגפי שלג לנשים חורף קשמיר", "makeup", "Beauty");
  const combat = item("combat", "מגפונים עם רוכסן קדמי וסוליה עבה", "shoes", "Fashion");
  const selected = styleEdit([misc, winter, combat, brush("brush"), bag("bag"), ring("ring")], { now, max: 5 });
  assert.equal(selected.find(r => r.id === "winter").group, "fashion");
  assert.equal(selected.find(r => r.id === "combat").look, "combat-boots");
  assert.ok(!selected.some(r => r.id === "misc"));
});
test("only today’s imports or actual measured daily interest qualify across categories", () => {
  const old = bag("older", { createdAt: now - day });
  const oldViewed = bag("attention", { createdAt: now - day, attention: { clicks: 100, views: 100 } });
  const newItem = bag("new");
  const manual = bag("manual", { importSource: "aliexpress-owner-link" });
  const fakeSale = bag("fake-sale", { createdAt: now - day, originalPrice: 99, deal: { discountPct: 80 } });
  assert.deepEqual(styleEdit([old, oldViewed, newItem, manual, fakeSale], {now}).map(r=>r.id), ["new"]);
  const today = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const dailyInterest = { day: today, byId: new Map([["attention",{views:2,clicks:1}],["older",{views:1,clicks:0}]]) };
  assert.equal(styleEdit([old, oldViewed], { now, dailyInterest })[0].reason.en, "Interest recorded on LikeLink today");
  assert.deepEqual(styleEdit([oldViewed], { now: now + day, dailyInterest }), []);
  assert.equal(styleEdit([newItem], {now})[0].reason.en, "Added from the trend board today");
  assert.equal(styleEdit([item("soap","מתקן סבון קצף עם חיישן","clothing","Fashion")],{now})[0].group,"home");

});
test("daily interest uses only the public product events from the local day, not future or yesterday", () => {
  const p = bag("real", {marketerId:"m",createdAt:now-day});
  const graph = buildPublicGraph({products:[p],marketers:[{id:"m",name:"Test"}],now,clicks:[
    {productId:p.id,type:"view",ts:now-3600000},
    {productId:p.id,type:"view",ts:now-7200000},
    {productId:p.id,type:"click",ts:now-10800000},
    {productId:p.id,type:"view",ts:now-day},
    {productId:p.id,type:"view",ts:now+1000},
    {productId:"unknown",type:"view",ts:now-1000},
  ]});
  assert.deepEqual(graph.dailyInterest.byId.get(p.id),{views:2,clicks:1});
  assert.equal(graph.dailyInterest.byId.has("unknown"),false);
  assert.equal(styleEdit(graph.products,{now,dailyInterest:graph.dailyInterest})[0].id,p.id);
});
test("the same graph is reused on home, shop and trends with actual product photos and no new requests", () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const view = file("src/components/discover/StyleEdit.jsx");
  assert.doesNotMatch(view, /\b(?:fetch|XMLHttpRequest|setInterval|localStorage|sessionStorage)\b/);
  assert.match(view, /PriceLine product=\{row.product\}/);
  assert.match(view, /productPath\(row.id\)/);
  assert.match(view, /candidates=\{row.images\}/);
  assert.match(file("src/components/discover/radarHome.jsx"), /<StyleEdit graph=\{graph\} id="style-edit-home"/);
  assert.match(file("src/components/discover/pages.jsx"), /<RadarHome graph=\{graph\}/);
  assert.match(file("src/components/discover/pages.jsx"), /<StyleEdit graph=\{graph\} id="style-edit-shop"/);
  assert.match(file("src/components/discover/StoreFront.jsx"), /<StyleEdit graph=\{graph\} id="style-edit-trends"/);
});
