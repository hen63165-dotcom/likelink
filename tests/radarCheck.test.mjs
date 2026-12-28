import {test} from "node:test";
import assert from "node:assert/strict";
import {replay,summary,sealed} from "../public/radar-check/measure.js";
const columns="horizon,day,item,orders,pacePerDay,modelChancePct,rankingChancePct,ordersAfter,grew,radarLowWeekPct,learnChancePct,confirmedPacePerDay".split(",");
function sample(){
  const cases=[];
  for(let i=1;i<=8;i++)for(let j=1;j<=100;j++){
    const hit=Number(j<=i);
    cases.push([3,"2026-11-0"+i,String(j),100,j/1000,0,0,hit?115:100,hit,0,0,j/1000]);
  }
  return {cases,columns,at:"2026-11-15"};
}
test("capacity is calculated per morning, even for a single choice",()=>{
  const r=replay(sample(),3);
  assert.equal(summary(r,20).possible,36);
  assert.equal(summary(r,20).slots,160);
  assert.equal(summary(r,1).possible,8);
  assert.equal(summary(r,5).possible,30);
  assert.equal(summary(r,20).baseline,0);
  assert.equal(r[4].training,0);
  assert.equal(r[5].training,100);
});
test("repeated listings, changed outcome flags and mismatched schemas fail closed",()=>{
  const a=sample();
  a.cases.push(a.cases[0]);
  assert.throws(()=>replay(a,3));
  a.cases.pop();
  a.cases[0][8]=0;
  assert.throws(()=>replay(a,3));
  assert.throws(()=>replay({...sample(),columns:[]},3));
  assert.throws(()=>sealed({versus:{horizons:[]}},7));
});
test("a later label cannot change earlier selections",()=>{
  const a=sample(),b=sample();
  b.cases.at(-1)[7]=155;
  b.cases.at(-1)[8]=1;
  assert.deepEqual(replay(a,3).slice(0,-1),replay(b,3).slice(0,-1));
});
