import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { styleEdit, editPhotoKey, visibleEditRows } from "../src/lib/v2/styleEdit.js";
import { snapshotProofProducts, snapshotDailyEditData, servedFromSnapshot, resetSnapshotForTests } from "../src/lib/catalogSnapshot.js";
import { attestDailyTrend, evidenceDay } from "../src/lib/growth/dailyTrendEvidence.js";
import { dailyShelfReceipts, readDailyShelfReceipts, readDailyShelfReceiptReport } from "../scripts/catalog/daily-trend-evidence.mjs";

const now = Date.parse("2026-12-17T12:00:00Z");
const day = 86_400_000;
const item = (id, title, kind, category, extra = {}) => ({
  id, title, displayTitle: title, kind, category, status: "approved", marketerId: "owner-alyostyle",
  affiliateUrl: `https://s.click.aliexpress.com/e/_${id}`,
  image: `https://ae-pic-a1.aliexpress-media.com/kf/${id}.jpg`,
  price: 29.9, priceSource: "aliexpress_api", currency: "ILS",
  priceCheckedAt: new Date(now - 3600_000).toISOString(), createdAt: now - 3600_000, importSource: "aliexpress-trend-board",
  attention: { views: 0, clicks: 0 },
  dailyTrendEvidence: {source:"trend_shelf",itemId:id,day:evidenceDay(now),satisfactionFloor:95,rising:true,orders30d:600,weeklyRisePct:25,photoScreened:true,compared:3,medianILS:40,readPriceILS:29.9,screenedImages:[extra.image || `https://ae-pic-a1.aliexpress-media.com/kf/${id}.jpg`, ...(extra.images || [])]},
  ...extra,
});
const choose = (products, options = {}) => styleEdit(products, {proofProducts:products,ownerId:"owner-alyostyle",...options});
const bag = (id, x) => item(id, "תיק יד ארוג לנשים", "bags", "Fashion", x);
const boots = (id, x) => item(id, "מגפי חורף זמש", "shoes", "Fashion", x);
const brush = (id, x) => item(id, "סט מברשות איפור", "makeup", "Beauty", x);
const ring = (id, x) => item(id, "טבעת זרקון", "rings", "Accessories", x);

test("the style edit chooses eligible catalog records across style groups, no duplicate ids or images", () => {
  const products = [bag("a"), boots("b"), brush("c"), ring("d"), bag("e"), bag("f", { image: bag("a").image }), item("g", "מעמד מתכת לטלפון", "gadgets", "Tech")];
  const chosen = choose(products, { now });
  assert.equal(chosen.length, 4);
  assert.equal(new Set(chosen.map((r) => r.group)).size, 4);
  assert.equal(new Set(chosen.map((r) => r.id)).size, 4);
  assert.equal(new Set(chosen.map((r) => r.images[0])).size, 4);
  assert.ok(chosen.every((r) => products.includes(r.product)));
  assert.ok(choose([products.at(-1)], { now }).some(r => r.id === "g"));
  assert.equal(choose(products, { now, max: 0 }).length, 0);
  assert.ok(choose(products, { now, max: 100 }).length <= 12);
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
  assert.deepEqual(choose([...branded, brush("safe")], { now }).map((r) => r.id), ["safe"]);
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
  assert.deepEqual(choose([...rejects, ring("valid")], { now }).map((r) => r.id), ["valid"]);
  assert.deepEqual(choose([], { now }), []);
});
test("featured looks take precedence over unrelated beauty items and correct a mismatched category", () => {
  const misc = item("misc", "מברשת עיסוי", "makeup", "Beauty", { dailyTrendEvidence: null });
  const winter = item("winter", "מגפי שלג לנשים חורף קשמיר", "makeup", "Beauty");
  const combat = item("combat", "מגפונים עם רוכסן קדמי וסוליה עבה", "shoes", "Fashion");
  const selected = choose([misc, winter, combat, brush("brush"), bag("bag"), ring("ring")], { now, max: 5 });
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
  assert.deepEqual(choose([...rejects, good], {now}).map(r=>r.id), ["good"]);
  assert.deepEqual(choose([good], {now:now+day}), []);
  assert.equal(choose([item("soap","מתקן סבון קצף עם חיישן","clothing","Fashion")],{now})[0].group,"home");
});
test("receipts come only from a real selected shelf candidate, screened image, quality and distinct price comparison", () => {
  const one = {id:"10050012345",look:"boots",price:20,currency:"ILS",positive:97,orders:400,rise:22,image:"https://ae-pic-a1.aliexpress-media.com/kf/trend.jpg",screen:{clean:true,marks:"checked"}};
  const two = {...one,id:"10050012346",price:30};
  const three = {...one,id:"10050012347",price:40};
  const raw = {at:new Date(now).toISOString(),picks:[one,two,three,three]};
  const receipts = dailyShelfReceipts(raw,[one],{now});
  const receipt = receipts.get(one.id);
  assert.equal(receipt.compared,3);
  assert.equal(receipt.medianILS,30);
  assert.equal(receipt.orders30d,400);
  assert.equal(receipt.weeklyRisePct,22);
  assert.equal(dailyShelfReceipts({...raw,picks:[one,two,three,{...two,price:31}]},[one],{now}).size,0);
  assert.equal(receipts.size,1);
  assert.ok(attestDailyTrend(receipt,{id:one.id,price:20,currency:"ILS",positive:98,image:one.image,detailImages:[one.image],now}));
  assert.equal(attestDailyTrend(receipt,{id:one.id,price:28,currency:"ILS",positive:98,image:one.image,detailImages:[one.image],now}),null);
  assert.equal(attestDailyTrend(receipt,{id:one.id,price:20,currency:"ILS",positive:94,image:one.image,detailImages:[one.image],now}),null);
  assert.equal(dailyShelfReceipts(raw,[{...one,screen:{clean:false}}],{now}).size,0);
  assert.equal(dailyShelfReceipts(raw,[three],{now}).size,0);
  assert.equal(dailyShelfReceipts({...raw,at:new Date(now-day).toISOString()},[one],{now}).size,0);
  assert.equal(readDailyShelfReceipts({GITHUB_WORKFLOW:"Other",GITHUB_REF:"refs/heads/main"},now).size,0);
});
test("a live browser-editable record cannot forge evidence, change the price or substitute the item’s link", () => {
  const trusted = bag("real");
  assert.equal(styleEdit([trusted], {now}).length,0);
  assert.equal(styleEdit([trusted],{now,proofProducts:[trusted],ownerId:"owner-alyostyle"}).length,1);
  assert.equal(styleEdit([{...trusted,price:1}],{now,proofProducts:[trusted],ownerId:"owner-alyostyle"}).length,0);
  assert.equal(styleEdit([{...trusted,affiliateUrl:"https://s.click.aliexpress.com/e/_different"}],{now,proofProducts:[trusted],ownerId:"owner-alyostyle"}).length,0);
});
test("the cached proof read does not mark the actual catalog as read-only", async () => {
  resetSnapshotForTests();
  try {
    const trusted = bag("real");
    const result = await snapshotProofProducts({fetchImpl:async()=>({ok:true,json:async()=>({keys:{"marketplace:products":[trusted,bag("unknown",{dailyTrendEvidence:null})]}})})});
    assert.deepEqual(result,[trusted]);
    assert.equal(servedFromSnapshot("marketplace:products"),false);
  } finally { resetSnapshotForTests(); }
});
test("the same graph is reused on home, shop and trends with actual product photos and no new requests", () => {
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const view = file("src/components/discover/StyleEdit.jsx");
  assert.match(file("scripts/catalog/trend-finder.mjs"), /attestDailyTrend\(receipts\.get\(id\)/);
  assert.match(view, /snapshotDailyEditData\(\)/);
  assert.doesNotMatch(view, /\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage)\b/);
  assert.match(view, /PriceLine product=\{row.product\}/);
  assert.match(view, /productPath\(row.id\)/);
  assert.match(view, /candidates=\{\[src\]\}/);
  assert.match(view, /visibleEditRows\(rows,failedPhotos\)/);
  assert.match(file("src/components/discover/radarHome.jsx"), /<StyleEdit graph=\{graph\} id="style-edit-home"/);
  assert.match(file("src/components/discover/pages.jsx"), /<RadarHome \/>/);
  assert.match(file("src/components/discover/pages.jsx"), /<StyleEdit graph=\{graph\} id="style-edit-shop"/);
  assert.match(file("src/components/discover/StoreFront.jsx"), /<StyleEdit graph=\{graph\} id="style-edit-trends"/);
});

test("daily edit rejects mismatched attribution, non-affiliate links and substituted gallery photos", () => {
  const trusted = bag("real", {images:["https://ae-pic-a1.aliexpress-media.com/kf/legit.jpg"]});
  const config = {now,proofProducts:[trusted],ownerId:"owner-alyostyle"};
  assert.equal(styleEdit([trusted],{...config,ownerId:null}).length,0);
  assert.equal(styleEdit([{...trusted,marketerId:"other"}],config).length,0);
  assert.equal(styleEdit([trusted],{...config,proofProducts:[{...trusted,marketerId:"other"}]}).length,0);
  const link = {...trusted,affiliateUrl:"https://example.com/affiliate"};
  assert.equal(styleEdit([link],{...config,proofProducts:[link]}).length,0);
  const substituted = "https://ae-pic-a1.aliexpress-media.com/kf/unrelated.jpg";
  const edited = {...trusted,images:[substituted,...trusted.images]};
  const selected = styleEdit([edited],config);
  assert.equal(selected.length,1);
  assert.ok(!selected[0].images.includes(substituted));
  assert.ok(selected[0].images.includes(trusted.image));
  assert.equal(styleEdit([{...trusted,image:substituted}],config).length,0);
});

test("daily proof distinguishes absent evidence copy, absent owner and real empty shelf; shares cached fetch", async () => {
  const trusted = bag("real");
  let calls = 0;
  const fetchImpl = async () => { calls++; return {ok:true,json:async()=>({keys:{"marketplace:products":[trusted],"marketplace:marketers":[{id:"owner-alyostyle",slug:"alyostyle"}]}})}; };
  resetSnapshotForTests();
  try {
    assert.deepEqual(await snapshotDailyEditData({fetchImpl}),{available:true,ownerId:"owner-alyostyle",products:[trusted]});
    assert.deepEqual(await snapshotProofProducts({fetchImpl}),[trusted]);
    assert.equal(calls,1);
    assert.equal(servedFromSnapshot("marketplace:products"),false);
  } finally { resetSnapshotForTests(); }
  for (const marketers of [[],[{id:"a",slug:"alyostyle"},{id:"b",slug:"alyostyle"}]]) {
    try {
      assert.deepEqual(await snapshotDailyEditData({fetchImpl:async()=>({ok:true,json:async()=>({keys:{"marketplace:products":[],"marketplace:marketers":marketers}})})}),{available:true,ownerId:null,products:[]});
    } finally { resetSnapshotForTests(); }
  }
  try {
    assert.deepEqual(await snapshotDailyEditData({fetchImpl:async()=>({ok:false})}),{available:false,ownerId:null,products:[]});
  } finally { resetSnapshotForTests(); }
});

test("receipt diagnostics distinguish missing artifacts, yesterday, empty and qualified choices", () => {
  const dir = mkdtempSync(join(tmpdir(), "ll-receipts-"));
  const env = {GITHUB_WORKFLOW:"Trend shelf",GITHUB_REF:"refs/heads/main",RUNNER_TEMP:dir,SHELF_OUT:join(dir,"picks.json")};
  const one = {id:"10050012345",look:"boots",price:20,currency:"ILS",positive:97,orders:400,rise:22,image:"https://ae-pic-a1.aliexpress-media.com/kf/trend.jpg",screen:{clean:true,marks:"checked"}};
  const raw = {at:new Date(now).toISOString(),picks:[one,{...one,id:"10050012346",price:30},{...one,id:"10050012347",price:40}]};
  const candidates = join(dir,"looks","candidates.json");
  try {
    assert.equal(readDailyShelfReceiptReport({...env,GITHUB_REF:"refs/heads/test"},now).status,"NOT_MAIN_SHELF");
    assert.equal(readDailyShelfReceiptReport(env,now).status,"CANDIDATES_UNREAD");
    mkdirSync(join(dir,"looks"));
    writeFileSync(candidates,JSON.stringify(raw));
    assert.equal(readDailyShelfReceiptReport(env,now).status,"PICKS_UNREAD");
    writeFileSync(env.SHELF_OUT,"[]");
    assert.equal(readDailyShelfReceiptReport(env,now).status,"NO_SELECTED");
    writeFileSync(env.SHELF_OUT,JSON.stringify([{...one,positive:94}]));
    assert.equal(readDailyShelfReceiptReport(env,now).status,"NONE_QUALIFIED");
    writeFileSync(env.SHELF_OUT,JSON.stringify([one]));
    const qualified = readDailyShelfReceiptReport(env,now);
    assert.equal(qualified.status,"ATTESTABLE");
    assert.equal(qualified.receipts.size,1);
    writeFileSync(candidates,JSON.stringify({...raw,at:new Date(now-day).toISOString()}));
    assert.equal(readDailyShelfReceiptReport(env,now).status,"CANDIDATES_NOT_TODAY");
    writeFileSync(candidates,"{}");
    assert.equal(readDailyShelfReceiptReport(env,now).status,"INVALID_ARTIFACT");
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
test("editorial timestamp is from the trusted receipt, never the mutable browser record", () => {
  const trusted = bag("real");
  const live = {...trusted,priceCheckedAt:new Date(now).toISOString()};
  const chosen = styleEdit([live],{now,proofProducts:[trusted],ownerId:"owner-alyostyle"});
  assert.equal(chosen[0].reason.priceCheckedAt,trusted.priceCheckedAt);
  assert.equal(styleEdit([live],{now,proofProducts:[{...trusted,priceCheckedAt:new Date(now-day).toISOString()}],ownerId:"owner-alyostyle"}).length,0);
});
test("the edit exposes honest empty states and shares the attributed site product rather than a foreign affiliate link", () => {
  const view = readFileSync(new URL("../src/components/discover/StyleEdit.jsx",import.meta.url),"utf8");
  const kit = readFileSync(new URL("../src/components/discover/kit.jsx",import.meta.url),"utf8");
  assert.match(view,/data-proof-status=\{status\}/);
  assert.match(view,/No verified pick for today yet/);
  assert.match(view,/<ShareButton path=\{to\}/);
  assert.match(view,/marketerId=\{row.product.marketerId\}/);
  assert.match(kit,/withAttribution\(publicUrl\(path\)/);
});

test("receipt binds the exact screened photos to the actual detail response and public row", () => {
  const image = "https://ae-pic-a1.aliexpress-media.com/kf/checked.jpg";
  const other = "https://ae-pic-a1.aliexpress-media.com/kf/unread.jpg";
  const gallery = "https://ae-pic-a1.aliexpress-media.com/kf/gallery.jpg";
  const one = {id:"10050012345",look:"boots",price:20,currency:"ILS",positive:97,orders:400,rise:22,image,images:[gallery],screen:{clean:true,marks:"checked"}};
  const raw = {at:new Date(now).toISOString(),picks:[one,{...one,id:"10050012346",price:30},{...one,id:"10050012347",price:40}]};
  const receipts = dailyShelfReceipts(raw,[one],{now});
  const args = {id:one.id,price:20,currency:"ILS",positive:97,image,detailImages:[image,other],now};
  const receipt = attestDailyTrend(receipts.get(one.id),args);
  assert.deepEqual(receipt.screenedImages,[image]);
  assert.equal(attestDailyTrend(receipts.get(one.id),{...args,image:other}),null);
  assert.equal(attestDailyTrend(receipts.get(one.id),{...args,detailImages:[]}),null);
  assert.equal(dailyShelfReceipts(raw,[{...one,image:other}],{now}).size,0);
  const good = bag(one.id,{image,images:[gallery,other],price:20,dailyTrendEvidence:receipt});
  assert.deepEqual(choose([good],{now})[0].images,[image]);
  assert.equal(choose([{...good,image:other}],{now}).length,0);
  assert.equal(choose([{...good,dailyTrendEvidence:{...receipt,screenedImages:undefined}}],{now}).length,0);
});

test("failed photos reflow the verified cards without a duplicate or a false empty result", () => {
  const p = bag("real", {images:["https://ae-pic-a1.aliexpress-media.com/kf/legit.jpg"]});
  const [row] = choose([p],{now});
  assert.equal(row.images.length,2);
  const failed = new Set([editPhotoKey(row,row.images[0])]);
  assert.deepEqual(visibleEditRows([row],failed)[0].images,[row.images[1]]);
  failed.add(editPhotoKey(row,row.images[1]));
  assert.deepEqual(visibleEditRows([row],failed),[]);
  const next = {...row, reason:{...row.reason,proof:{...row.reason.proof,day:"2026-12-18"}}};
  assert.equal(visibleEditRows([next],failed)[0].images.length,2);
  assert.equal(row.images.length,2,"display failures never edit the trusted record");
});
