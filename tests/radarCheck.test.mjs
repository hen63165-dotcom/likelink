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

import {positions, selective} from "../public/radar-check/measure.js";
test("threshold excludes unconfirmed momentum, sparse history and unavailable scores",()=>{
  const good={id:"7",score:.5,confirmed:true,mornings:3};
  const list=[good,{...good,score:null},{...good,mornings:2},{...good,confirmed:false},{...good,score:.49}];
  assert.deepEqual(positions(list,.5),[0]);
  assert.deepEqual(positions(list,"adaptive"),[]);
  assert.deepEqual(positions(list,"adaptive",.5),[0]);
  assert.throws(()=>positions(list,0));
});
test("count matching, first appearances, withheld hits and silence use different denominators",()=>{
  const rec={date:"2026-11-01",training:800,k:3,baseline:[0,1,0],research:[0,1,1],
    signals:[.6,.3,.1].map((score,i)=>({score,id:String(i),confirmed:true,mornings:3}))};
  const rows=[rec,{...rec,date:"2026-11-02",research:[1,0,1]}];
  const result=selective(rows,.5);
  assert.deepEqual([result.n,result.hits,result.rank,result.avoided,result.missed],[2,1,0,1,3]);
  assert.deepEqual([result.unique,result.firstHits,result.quiet],[1,0,0]);
  const none=selective(rows,.7);
  assert.equal(none.accuracy,null);
  assert.equal(none.quiet,2);
  assert.equal(none.wins,0);
});
test("adaptive threshold excludes today and future labels, even when the pool is reordered",()=>{
  const d=sample();
  for(let i=9;i<=14;i++) for(const x of d.cases.slice(0,100)){
    const y=[...x];y[1]="2026-11-"+String(i).padStart(2,"0");d.cases.push(y);
  }
  d.at="2026-11-20";
  const before=replay(d,3);
  assert.equal(before[11].cutoff,null);
  assert.ok(before[12].cutoff>0);
  for(const x of d.cases)if(x[1]>="2026-11-10"){x[8]=1-x[8]; x[7]=x[8]?115:100;}
  const after=replay({...d,cases:d.cases.reverse()},3);
  assert.deepEqual(after.map(x=>x.signals),before.map(x=>x.signals));
  assert.deepEqual(after.map(x=>x.cutoff),before.map(x=>x.cutoff));
});
