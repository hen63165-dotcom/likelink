import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { GAIN } from "../radar-v3/lib/measuredGain.js";
import { duelText } from "../radar-v3/lib/missDuel.js";
import { observe,parseBatch,report } from "../scripts/radar-v3/direct-gain.mjs";

const start="2026-12-26",third="2026-12-29",fourth="2026-12-30";
function book(){
  const list=i=>Array.from({length:20},(_,j)=>[String(100000+i+j),100]);
  const s={d:start,pool:100,sides:{ranking:list(0),measured:list(10)}};
  s.hash=createHash("sha256").update(duelText(s,{rules:GAIN})).digest("hex");
  return {version:GAIN.version,sheets:{[start]:s}};
}
test("direct readings include every distinct pick, retry only gaps, never replace a measured loss",async()=>{
  const b=book(),orig=JSON.stringify(b),history={},seen=[];
  history[third]=await observe(b,history,third,async ids=>{
    assert.ok(ids.length<=20);seen.push(...ids);
    return Object.fromEntries(ids.filter(id=>id!=="100001"&&id!=="100020").map(id=>[id,id==="100000"?0:110]));
  },()=>third);
  assert.equal(seen.length,30);assert.equal(new Set(seen).size,30);
  assert.equal(report(b,history,third).days,0);
  history[fourth]=await observe(b,history,fourth,async ids=>{
    assert.deepEqual(ids.sort(),["100001","100020"]);return {"100020":110,"100000":999};
  },()=>fourth);
  assert.deepEqual(report(b,history,fourth),{days:1,slots:20,ranking:18,measured:20,rankMissing:1,modelMissing:0,shared:10,low:1,high:2,wins:1,losses:0,ties:0,missingSheets:0,missingPasses:0});
  assert.equal(JSON.stringify(b),orig);
  assert.ok(!JSON.stringify(report(b,history,fourth)).includes("100020"));
});
test("unknown outcomes remain unknown, no false win on complete outage",async()=>{
  const b=book();
  const r=await observe(b,{},third,async()=>{throw Error();},()=>third);
  assert.equal(r.failures,2);
  const g=report(b,{[third]:r},fourth);
  assert.deepEqual([g.low,g.high,g.modelMissing,g.rankMissing,g.missingPasses],[-10,10,20,20,1]);
  assert.equal(report(b,{},"2027-01-26").missingSheets,27);
});
test("a changed selection or wrong date precludes reads",async()=>{
  const b=book(),fail=()=>assert.fail();
  await assert.rejects(observe(b,{},third,fail,()=>fourth),/day changed/);
  b.sheets[start].sides.ranking[0][1]=999;
  await assert.rejects(observe(b,{},third,fail,()=>third),/selection changed/);
});
test("zero is real, unrelated, conflicting and malformed data are excluded",()=>{
  const product=[0,10,"",null,10.4,"12","-1",true,90].map((lastest_volume,i)=>({lastest_volume,product_id:String(100000+i)}));
  product.push({product_id:"100001",lastest_volume:30});
  const result={resp_code:200,result:{products:{product}}};
  assert.deepEqual(parseBatch({aliexpress_affiliate_productdetail_get_response:{resp_result:result}},product.slice(0,8).map(p=>p.product_id)),{"100000":0,"100005":12});
});
