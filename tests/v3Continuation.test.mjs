import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {TRIAL,advance,choose,strength,summary} from "../radar-v3/lib/continuation.js";
import {duelText} from "../radar-v3/lib/missDuel.js";
import {dayNum,dayStr} from "../radar-v3/lib/missLab.js";

const day=n=>dayStr(dayNum(TRIAL.start)+n);
const seal=s=>createHash("sha256").update(duelText(s,{rules:TRIAL})).digest("hex");
const id=i=>String(1000000+i);
function fixture(){
  const items={};
  const picks=from=>Array.from({length:20},(_,i)=>[id(from+i),100]);
  const source={d:day(0),pool:200,sides:{ranking:picks(0),learned3:picks(10)}};
  for(let i=0;i<30;i++){
    items[id(i)]=(i<20?[40,100,100,100,100]:[80,85,90,95,100]).map((c,j)=>[day(j-4),c]);
    items[id(i)].push([day(3),i>=20?110:109],[day(4),110]);
  }
  return {source,items};
}
test("a single surge, missing history and a decline cannot earn a replacement",()=>{
  assert.equal(strength([10,10,100,100,100]),0);
  assert.equal(strength([10,100,99,98,97])<0,true);
  assert.equal(strength([10,undefined,20,30,40]),null);
  assert.equal(strength([80,85,90,95,100]),1.5);
});
test("only five changes, no shared pick removed, no future observation or outcome used",()=>{
  const {source,items}=fixture();
  const copy=structuredClone(source);
  const result=choose(items,source);
  assert.deepEqual(source,copy);
  const ids=result.sides.continuation.map(([i])=>i);
  assert.equal(new Set(ids).size,20);
  assert.deepEqual(ids.slice(10),ids.slice(10).map((_,i)=>id(i+10)));
  assert.equal(ids.filter(i=>i>=id(20)).length,5);
  for(const series of Object.values(items)) series.splice(5);
  Object.defineProperty(source,"grades",{get(){throw Error("future");}});
  assert.equal(seal(choose(items,source)),seal(result));
  items[id(9)][1][1]=null;
  assert.ok(choose(items,source).sides.continuation.some(([i])=>i===id(9)));
  source.sides.learned3[0][1]++;
  assert.throws(()=>choose(items,source));
});
test("exact 10 percent counts, missing readings stay in the denominator, retries cannot rewrite",()=>{
  const {items,source}=fixture();
  items[id(20)][5][1]=null;
  delete items[id(29)][5];
  const b=advance(null,source,items,day(0),seal);
  items[id(1)].splice(5);
  assert.equal(summary(advance(b,null,items,day(3),seal),day(3)).graded,0);
  const done=advance(b,null,items,day(4),seal);
  const r=summary(done,day(4));
  assert.deepEqual([r.of,r.swaps,r.continuation.hits,r.ranking.hits,r.learned3.hits,r.ranking.lowerDelta],[20,5,5,0,10,4]);
  assert.equal(r.learned3.lost,1);
  assert.deepEqual(advance(done,null,{},day(5),seal),done);
  assert.equal(summary(done,day(63)).status,"incomplete");
  done.sheets[day(0)].sides.ranking[0][1]++;
  assert.throws(()=>advance(done,null,{},day(5),seal));
});
test("no retroactive selection, no extension and no silent benefit from missing results",()=>{
  const {items,source}=fixture();
  for(const n of [-1,1,60]) assert.equal(summary(advance(null,source,items,day(n),seal),day(n)).sealed,0);
  const b=advance(null,source,items,day(0),seal);
  const r=summary(advance(b,null,{},day(4),seal),day(4));
  assert.equal(r.continuation.unread,20);
  assert.equal(r.ranking.lowerDelta,-20);
});
test("fixed 60 mornings, no early conclusion or horizon extension, 15 spaced checks",()=>{
  let b;
  for(let i=0;i<64;i++){
    const {items,source}=fixture();
    source.d=day(i);
    for(const rows of Object.values(items)){
      for(const r of rows) r[0]=day(dayNum(r[0])-dayNum(day(0))+i);
    }
    b=advance(b,source,items,day(i),seal);
    if(i<63)assert.equal(summary(b,day(i)).status,"measuring");
  }
  const r=summary(b,day(63));
  assert.deepEqual([r.status,r.sealed,r.graded,r.of],["complete",60,60,1200]);
});
test("candidate gate waits for completion and fails on missing rival observations",()=>{
  const sheets={};
  for(let i=0;i<60;i++) sheets[day(i)]={d:day(i),sides:{ranking:[],continuation:[]},
    grade:{ranking:{hits:11,unread:0},learned3:{hits:10,unread:0},continuation:{hits:12,unread:0}}};
  assert.equal(summary({sheets},day(62)).replicationCandidate,null);
  assert.equal(summary({sheets},day(63)).replicationCandidate,true);
  sheets[day(0)].grade.ranking.unread=1;
  assert.equal(summary({sheets},day(63)).replicationCandidate,false);
});

import {checkHistory} from "../scripts/radar-v3/learn-duel.mjs";
import {LEARN_DUEL} from "../radar-v3/lib/learnDuel.js";
test("a missing download, invalid history or stale radar must not replace the sealed release",()=>{
  const {source}=fixture();
  source.sides.learned7=source.sides.learned3;
  source.hash=createHash("sha256").update(duelText(source,{rules:LEARN_DUEL})).digest("hex");
  const book={v:LEARN_DUEL.version,sheets:{[source.d]:source}};
  assert.doesNotThrow(()=>checkHistory(book,day(0)));
  for(const bad of [undefined,{}, {...book,sheets:{}},{...book,v:"unexpected"}])
    assert.throws(()=>checkHistory(bad,day(1)));
  assert.throws(()=>checkHistory(book,day(-1)));
  source.sides.ranking[0][1]++;
  assert.throws(()=>checkHistory(book,day(1)));
});
test("best possible gap counts actual pending swaps and never assumes a repeat day",()=>{
  const {source,items}=fixture();
  const b=advance(null,source,items,day(0),seal);
  assert.equal(summary(b,day(0)).maxRankingDelta,300);
  assert.equal(summary(b,day(59)).maxRankingDelta,10);
  const done=advance(b,null,{},day(4),seal);
  assert.equal(summary(done,day(63)).maxRankingDelta,-20);
});
