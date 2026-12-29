import test from "node:test";
import assert from "node:assert/strict";
import {kitOf,waPost} from "../src/lib/growth/whatsappKit.js";
const now=Date.UTC(2026,11,29);
function product(id,title,kind) {
  return {id:"ae-"+id, title,kind,createdAt:now,status:"approved",importSource:"aliexpress-deals",
    image:"https://ae01.alicdn.com/"+id+".jpg",affiliateUrl:"https://s.click.aliexpress.com/e/"+id};
}
test("a style kit prioritises variety, keeps photos separate and never invents sizing or discounts",()=>{
  const scarf=product(3,"צעיף מרובע לנשים","clothing");
  const products=[product(1,"שעון חכם","watches"),product(2,"שעון יד","watches"),scarf];
  const {posts}=kitOf({products,now});
  assert.deepEqual(posts.map(p=>p.id),["ae-3","ae-1","ae-2"]);
  assert.deepEqual(posts[0].images,[scarf.image]);
  assert.match(posts[0].text,/ידית של תיק/);
  assert.doesNotMatch(posts[0].text,/מידה מעל|הנחה|מקורי|₪/);
  assert.match(posts[0].text,/לרכישה 👇\nhttps:/);
});
test("a future price check cannot be used as proof",()=>{
  const item=product(4,"מגפוני שרוכים","shoes");
  assert.doesNotMatch(waPost({...item,price:49,priceSource:"aliexpress_api",priceCheckedAt:new Date(now+86400000).toISOString()},{now}).text,/₪/);
});
