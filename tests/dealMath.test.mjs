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
