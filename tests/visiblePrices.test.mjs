import test from "node:test";
import assert from "node:assert/strict";
import { visiblePrices } from "../src/components/discover/visiblePrices.js";
import { buildPublicGraph } from "../src/lib/publicDiscovery.js";
import { readFileSync } from "node:fs";

test("the store link survives expiry and an old price cannot support a deal",()=>{
  const now=Date.parse("2026-12-27T12:00:00Z");
  const p=Object.freeze({id:"1",affiliateUrl:"https://example.org",priceSource:"aliexpress_api",priceCheckedAt:"2026-12-25T12:00:00Z",price:100,originalPrice:200,priceTruth:{},deal:{discountPct:50}});
  const current=visiblePrices([p],now);
  assert.equal(current.nextChange,now+1);
  assert.equal(current.rows[0],p);
  for(const stamp of [p.priceCheckedAt,"2026-12-28","invalid",""]) {
    const r=visiblePrices([{...p,priceCheckedAt:stamp}],now+1);
    assert.equal(r.nextChange,Infinity);
    assert.equal(r.rows[0].affiliateUrl,p.affiliateUrl);
    for (const k of ["price","originalPrice","deal","priceTruth"]) assert.equal(r.rows[0][k],null);
  }
  assert.equal(p.price,100);
});
test("the same approved catalog remains discoverable when all readings age out",()=>{
  const keys=JSON.parse(readFileSync("public/snapshot/kv.json","utf8")).keys;
  const products=keys["marketplace:products"],marketers=keys["marketplace:marketers"];
  const now=Math.max(...products.map(p=>Date.parse(p.priceCheckedAt)||0))+172800001;
  const before=buildPublicGraph({products,marketers,now});
  const after=buildPublicGraph({products:visiblePrices(products,now).rows,marketers,now});
  assert.ok(before.byId.size>0);
  assert.deepEqual([...after.byId.keys()],[...before.byId.keys()]);
  for (const row of after.byId.values()) {
    assert.equal(row.affiliateUrl,before.byId.get(row.id).affiliateUrl);
    assert.ok(!row.price && !row.deal);
  }
});
