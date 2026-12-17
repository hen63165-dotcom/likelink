import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { styleEdit } from "../src/lib/v2/styleEdit.js";

const now = Date.parse("2026-12-17T12:00:00Z");
const day = 86_400_000;
const item = (id, title, kind, category, extra = {}) => ({
  id, title, displayTitle: title, kind, category, status: "approved",
  affiliateUrl: `https://s.click.aliexpress.com/e/_${id}`,
  image: `https://ae-pic-a1.aliexpress-media.com/kf/${id}.jpg`,
  price: 29.9, priceSource: "aliexpress_api", currency: "ILS",
  priceCheckedAt: new Date(now - day).toISOString(), createdAt: now - 30 * day,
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
  assert.ok(!chosen.some((r) => r.id === "g"));
  assert.equal(styleEdit(products, { now, max: 0 }).length, 0);
  assert.ok(styleEdit(products, { now, max: 100 }).length <= 6);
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
test("reasons use actual records, never inferred viral or brand claims; a new actual arrival competes automatically", () => {
  const older = [bag("older"), brush("brush"), ring("ring")];
  const x = bag("new", { createdAt: now - day });
  const fresh = styleEdit([...older, x], { now });
  assert.ok(fresh.some((r) => r.id === "new" && r.reason.en === "Just landed"));
  assert.equal(styleEdit([bag("attention", { attention: { clicks: 1, views: 0 } })], { now })[0].reason.en, "Interest on LikeLink");
  const fakeSale = bag("fake-sale", { originalPrice: 99, deal: { discountPct: 80 } });
  assert.notEqual(styleEdit([fakeSale], { now })[0].reason.en, "Real deal");
  assert.equal(styleEdit([fakeSale], { now })[0].reason.en, "Style selection");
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
