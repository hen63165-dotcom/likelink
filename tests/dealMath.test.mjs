import test from "node:test";
import assert from "node:assert/strict";
import { estimate } from "../public/deal-math.js";

test("missing and malformed costs are not silently priced at zero",()=>{
  for (const amount of ["", " ", "-2","2.111","1e2","Infinity","1,500"]) {
    assert.notEqual(estimate(["30","10",amount,"5","2"]).state,"ready");
  }
  assert.equal(estimate(["0","1","0","0","0"]).state,"invalid");
});

test("unit economics preserve cents, pre-ad losses and zero margin",()=>{
  assert.deepEqual(estimate(["100","60","5.10","4,90","10"]),{state:"ready",beforeAds:30,breakEven:80,remaining:20});
  assert.equal(estimate(["10","10","1","2","0"]).beforeAds,-3);
  assert.equal(estimate(["0.30","0.10","0.20","0","0"]).remaining,0);
});

import { readFileSync } from "node:fs";
test("deal page provides every required control, exactly once",()=>{
  const js=readFileSync("public/deal-check.js","utf8");
  const html=readFileSync("public/deal-check.html","utf8");
  for(const [,id] of js.matchAll(/\$\("([\w-]+)"\)/g)){
    assert.equal(html.split(`id="${id}"`).length,2,id);
  }
});

test("explicit refunds, percentage fees, stress and zero income",()=>{
  const values = ["100","40","5","1","10","4","10"];
  assert.deepEqual(estimate(values),{state:"ready",remaining:30,beforeAds:40,breakEven:66.67,stressed:24});
  for (const fee of ["100","99.999","-1","1e2","", "NaN"]) {
    assert.notEqual(estimate([...values.slice(0,6),fee]).state,"ready");
  }
  assert.equal(estimate([...values.slice(0,5),"","0"]).state,"incomplete");
  assert.equal(estimate(["0","0","0","0","12","0","0"]).remaining,-12);
  assert.equal(estimate(["0.01","0","0","0","0","0","0,01"]).remaining,0);
});

test("break-even is the first cent covering the fee and all costs",()=>{
  for (const cost of ["0.01","1","123.45","999999999.99"]) {
    for (const fee of ["0","0.01","3.5","50","99.99"]) {
      const fields = ["1",cost,cost,cost,cost,cost,fee];
      const cents = BigInt(Math.round(estimate(fields).breakEven*100));
      const needed = BigInt(Math.round(Number(cost)*100))*5n*10000n;
      const factor = 10000n-BigInt(Math.round(Number(fee)*100));
      assert.ok(cents*factor>=needed && (cents-1n)*factor<needed);
    }
  }
});
