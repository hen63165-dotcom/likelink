import test from "node:test";
import assert from "node:assert/strict";
import { catalogPresentationCategory } from "../src/lib/catalogCategory.js";
import { buildPublicGraph, categoryName } from "../src/lib/publicDiscovery.js";
import { dealCategory, toDealProduct } from "../src/lib/growth/deals.js";

test("explicit women's apparel is corrected; men, mixed, ambiguous or non apparel remain unchanged", () => {
  const wrong = {category:"Men",kind:"men",title:"גופייה בסגנון בוהו לנשים"};
  assert.deepEqual(catalogPresentationCategory(wrong),{category:"Fashion",kind:"clothing"});
  assert.deepEqual(catalogPresentationCategory({...wrong,title:"Women's boho tank top"}),{category:"Fashion",kind:"clothing"});
  for (const title of ["Men's tank top","גופייה לבנה","Women's and men's tank top","גופייה לנשים ולגברים","Unisex women's tank top","תיק לנשים"]) {
    assert.deepEqual(catalogPresentationCategory({...wrong,title}),{},title);
  }
  assert.deepEqual(catalogPresentationCategory({...wrong,storeTitle:"Men's tank top"}),{});
});
test("clearly facial massage, not makeup, is skincare; uncertain products remain unchanged", () => {
  const p = {category:"Beauty",kind:"makeup",title:"כלי לעיסוי פנים"};
  assert.deepEqual(catalogPresentationCategory(p),{kind:"skincare"});
  assert.deepEqual(catalogPresentationCategory({...p,title:"Facial massage brush"}),{kind:"skincare"});
  assert.deepEqual(catalogPresentationCategory({...p,title:"מברשת איפור לעיסוי פנים"}),{});
  assert.deepEqual(catalogPresentationCategory({...p,title:"מברשת עיסוי"}),{});
});
test("public graph corrects an existing item without changing source row, owner, price or link", () => {
  const row = {id:"ae-1005013761328539",marketerId:"owner",status:"approved",title:"גופייה בסגנון בוהו לנשים",category:"Men",kind:"men",price:30,currency:"ILS",affiliateUrl:"https://s.click.aliexpress.com/e/_test",image:"https://ae-pic-a1.aliexpress-media.com/kf/test.jpg"};
  const graph = buildPublicGraph({products:[row],marketers:[{id:"owner",slug:"alyostyle"}]});
  assert.equal(graph.products.length,1);
  const result = graph.products[0];
  assert.equal(result.category,"Fashion");
  assert.equal(result.kind,"clothing");
  for (const field of ["id","marketerId","price","currency","affiliateUrl","image","title"]) assert.equal(result[field],row[field]);
  assert.equal(row.category,"Men");
  assert.equal(row.kind,"men");
  assert.equal(categoryName("Men"),"גברים");
});
test("new imports keep the frozen importer intact; the public graph corrects presentation without changing merchant facts", () => {
  const src = {product_id:"1005013761328539",product_title:"Women's boho tank top",product_main_image_url:"https://ae-pic-a1.aliexpress-media.com/kf/test.jpg",target_sale_price:30,target_sale_price_currency:"ILS",promotion_link:"https://s.click.aliexpress.com/e/_test"};
  const p = toDealProduct(src,{category:dealCategory("mentanks"),marketerId:"owner",now:Date.parse("2026-12-17T12:00:00Z")});
  assert.ok(p);
  assert.equal(p.category,"Men"); // original importer stays frozen
  const graph = buildPublicGraph({products:[p],marketers:[{id:"owner",slug:"alyostyle"}]});
  assert.equal(graph.products.length,1);
  const visible = graph.products[0];
  assert.equal(visible.category,"Fashion");
  assert.equal(visible.kind,"clothing");
  for (const field of ["id","marketerId","price","currency","affiliateUrl","image","title"]) assert.equal(visible[field],p[field]);
  assert.equal(p.category,"Men");
  assert.equal(p.price,30);
  assert.equal(p.affiliateUrl,src.promotion_link);
  assert.equal(p.marketerId,"owner");
});
