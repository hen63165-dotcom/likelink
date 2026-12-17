import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { styleEdit } from "../src/lib/v2/styleEdit.js";
import { applyStoreWritePolicy } from "../api/_utils/storeWritePolicy.mjs";
import { attestDailyTrend, evidenceDay } from "../src/lib/growth/dailyTrendEvidence.js";
import { dailyShelfReceipts, readDailyShelfReceipts } from "../scripts/catalog/daily-trend-evidence.mjs";

const now = Date.parse("2026-12-17T12:00:00Z");
const day = 86_400_000;
const item = (id, title, kind, category, extra = {}) => ({
  id, title, displayTitle: title, kind, category, status: "approved",
  affiliateUrl: `https://s.click.aliexpress.com/e/_${id}`,
  image: `https://ae-pic-a1.aliexpress-media.com/kf/${id}.jpg`,
  price: 29.9, priceSource: "aliexpress_api", currency: "ILS",
  priceCheckedAt: new Date(now - 3600_000).toISOString(), createdAt: now - 3600_000, importSource: "aliexpress-trend-board",
  attention: { views: 0, clicks: 0 },
  dailyTrendEvidence: {source:"trend_shelf",itemId:id,day:evidenceDay(now),satisfactionFloor:95,rising:true,photoScreened:true,compared:3,medianILS:40,readPriceILS:29.9},
  ...extra,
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
  const misc = item("misc", "מברשת עיסוי", "makeup", "Beauty", { dailyTrendEvidence: null });
  const winter = item("winter", "מגפי שלג לנשים חורף קשמיר", "makeup", "Beauty");
  const combat = item("combat", "מגפונים עם רוכסן קדמי וסוליה עבה", "shoes", "Fashion");
  const selected = styleEdit([misc, winter, combat, brush("brush"), bag("bag"), ring("ring")], { now, max: 5 });
  assert.equal(selected.find(r => r.id === "winter").group, "fashion");
  assert.equal(selected.find(r => r.id === "combat").look, "combat-boots");
  assert.ok(!selected.some(r => r.id === "misc"));
});
test("only real daily shelf receipts and current prices below the compared median qualify", () => {
  const good = bag("good");
  const rejects = [
    bag("missing", { dailyTrendEvidence: null }),
    bag("site-attention", { dailyTrendEvidence: null, attention:{views:200,clicks:50} }),
    bag("too-high", { price: 37 }),
    bag("stale-day", {dailyTrendEvidence:{...good.dailyTrendEvidence,itemId:"stale-day",day:evidenceDay(now-day)}}),
    bag("bad-photo", {dailyTrendEvidence:{...good.dailyTrendEvidence,itemId:"bad-photo",photoScreened:false}}),
    bag("too-few", {dailyTrendEvidence:{...good.dailyTrendEvidence,itemId:"too-few",compared:2}}),
    bag("wrong-id", {dailyTrendEvidence:good.dailyTrendEvidence}),
    bag("no-rating", {dailyTrendEvidence:{...good.dailyTrendEvidence,itemId:"no-rating",satisfactionFloor:null}}),
  ];
  assert.deepEqual(styleEdit([...rejects, good], {now}).map(r=>r.id), ["good"]);
  assert.deepEqual(styleEdit([good], {now:now+day}), []);
  assert.equal(styleEdit([item("soap","מתקן סבון קצף עם חיישן","clothing","Fashion")],{now})[0].group,"home");
});
test("receipts come only from a real selected shelf candidate, screened image, quality and distinct price comparison", () => {
  const one = {id:"10050012345",look:"boots",price:20,positive:97,orders:400,rise:22,screen:{clean:true}};
  const two = {...one,id:"10050012346",price:30};
  const three = {...one,id:"10050012347",price:40};
  const raw = {at:new Date(now).toISOString(),picks:[one,two,three,three]};
  const receipts = dailyShelfReceipts(raw,[one],{now});
  const receipt = receipts.get(one.id);
  assert.equal(receipt.compared,3);
  assert.equal(receipt.medianILS,30);
  assert.equal(receipts.size,1);
  assert.ok(attestDailyTrend(receipt,{id:one.id,price:20,currency:"ILS",positive:98,now}));
  assert.equal(attestDailyTrend(receipt,{id:one.id,price:28,currency:"ILS",positive:98,now}),null);
  assert.equal(attestDailyTrend(receipt,{id:one.id,price:20,currency:"ILS",positive:94,now}),null);
  assert.equal(dailyShelfReceipts(raw,[{...one,screen:{clean:false}}],{now}).size,0);
  assert.equal(dailyShelfReceipts(raw,[three],{now}).size,0);
  assert.equal(dailyShelfReceipts({...raw,at:new Date(now-day).toISOString()},[one],{now}).size,0);
  assert.equal(readDailyShelfReceipts({GITHUB_WORKFLOW:"Other",GITHUB_REF:"refs/heads/main"},now).size,0);
});
test("browser writes cannot forge evidence or transfer a receipt to edited product facts", () => {
  const ctx = {ownedMarketerIds:new Set(["m"]),now};
  const checked = bag("good",{marketerId:"m"});
  const forge = bag("new",{marketerId:"m"});
  const added = applyStoreWritePolicy("marketplace:products", [], [forge], ctx);
  assert.equal(added.value[0].dailyTrendEvidence,undefined);
  const edited = applyStoreWritePolicy("marketplace:products", [checked], [{...checked,price:1}],ctx);
  assert.equal(edited.value[0].dailyTrendEvidence,undefined);
  const untouched = applyStoreWritePolicy("marketplace:products", [checked], [{...checked,description:"new description"}],ctx);
  assert.deepEqual(untouched.value[0].dailyTrendEvidence,checked.dailyTrendEvidence);
  const existing = {...checked,dailyTrendEvidence:undefined};
  const patched = applyStoreWritePolicy("marketplace:products",[existing],[checked],ctx);
  assert.equal(patched.value[0].dailyTrendEvidence,undefined);
});
test("the same graph is reused on home, shop and trends with actual product photos and no new requests", () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const view = file("src/components/discover/StyleEdit.jsx");
  assert.match(file("scripts/catalog/trend-finder.mjs"), /attestDailyTrend\(receipts\.get\(id\)/);
  assert.match(file("scripts/catalog/push-picks.mjs"), /item\.dailyTrendEvidence = receipts\.get/);
  assert.match(file("api/_utils/aliexpressAffiliate.mjs"), /attestDailyTrend\(w\.dailyTrendEvidence/);
  assert.doesNotMatch(view, /\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage)\b/);
  assert.match(view, /PriceLine product=\{row.product\}/);
  assert.match(view, /productPath\(row.id\)/);
  assert.match(view, /candidates=\{row.images\}/);
  assert.match(file("src/components/discover/radarHome.jsx"), /<StyleEdit graph=\{graph\} id="style-edit-home"/);
  assert.match(file("src/components/discover/pages.jsx"), /<RadarHome graph=\{graph\}/);
  assert.match(file("src/components/discover/pages.jsx"), /<StyleEdit graph=\{graph\} id="style-edit-shop"/);
  assert.match(file("src/components/discover/StoreFront.jsx"), /<StyleEdit graph=\{graph\} id="style-edit-trends"/);
});
