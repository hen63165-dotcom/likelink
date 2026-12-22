import assert from "node:assert/strict";
import test from "node:test";
import { earlyDigest, earlyReport, replayEarly, selectEarly } from "../research/lib/genesisEarlyWindow.mjs";
import { nextLists } from "../research/lib/genesisNext.mjs";

const d="2026-12-01", id="123456789", at=k=>new Date(Date.parse(d)+86400000*k).toISOString().slice(0,10);
const ids=Array.from({length:65},(_,i)=>String(+id+i));
function memory(){
  const days={};
  for(let i=-7;i<=8;i++){
    const o={},p={};
    for(const x of ids){o[x]=i===-3?20+(+x%9):20;p[x]=100;}
    days[at(i)]={o,p};
  }
  days[d].p[id]=75;
  return days;
}
test("price decline while orders are quiet. Data through D only",()=>{
  const days=memory();
  const guard=new Proxy(days,{get(t,k){if(k>d)throw Error("future");return t[k];}});
  const m=selectEarly(guard,d);
  assert.equal(m.lists.quietPrice[0].id,id);
  assert.equal(m.eligible,65);
  days[d].o[id]=23;
  assert.ok(!selectEarly(guard,d).lists.quietPrice.some(x=>x.id===id));
});
test("historical controls reproduce GENESIS NEXT, ties included",()=>{
  const days=memory(),m=selectEarly(days,d),prev=nextLists(days,d);
  for(const k of ["momentum3","radar"])assert.deepEqual(m.lists[k].map(r=>r.id),prev.lists[k]);
});
test("missing exact three day pace is distinct from missing history and zero",()=>{
  const days=memory();
  delete days[at(-3)].o[id];
  days[at(-2)].o[id]=11;
  days[at(-3)].o[ids[1]]=0;
  for(let k=1;k<=7;k++)delete days[at(-k)].o[ids[2]];
  days[at(7)].o[id]=days[at(7)].o[ids[1]]=days[at(7)].o[ids[2]]=40;
  const r=replayEarly(days,d,d);
  assert.equal(r.zero3Hits,1);
  assert.deepEqual(r.firstWin,{recent12:2,noPositiveWeek:1});
  assert.equal(r.arms.bridge.first.hits,2); // Both D-2 counts are valid, even the listing with zero at D-3.
  assert.equal(r.arms.momentum3.first.hits,0);
});
test("first selection stays unread even if selected and successful later",()=>{
  const days=memory();
  delete days[at(7)].o[id];
  days[at(1)].p[id]=50;
  days[at(8)].o[id]=40;
  const {first,slots}=replayEarly(days,d,at(1)).arms.quietPrice;
  assert.equal(first.unknown,1);assert.equal(first.hits,0);assert.equal(slots.hits,1);
  assert.deepEqual(first.bounds,[0,1/20]);
});
test("no matched price pool below 50, no invented losses, no unearned claims",()=>{
  const days=memory();
  days[d].p={};
  assert.equal(selectEarly(days,d).eligible,0);
  delete days[at(7)];
  const report=replayEarly(days,d,d);
  assert.equal(report.arms.momentum3.first.unknown,20);
  assert.equal(report.arms.quietPrice.first.bounds,null);
  assert.equal(report.superiorityProven,false);
});
test("digest pins selections and provenance. No public listing IDs",()=>{
  const days=memory(),src="a".repeat(40),protocol="b".repeat(64);
  const a=earlyDigest(days,d,src,protocol);
  days[at(7)].o[id]=2222;
  assert.deepEqual(a,earlyDigest(days,d,src,protocol,a.digest));
  assert.throws(()=>earlyDigest(days,d,"c".repeat(40),protocol,a.digest));
  days[d].o[id]=35;
  assert.throws(()=>earlyDigest(days,d,src,protocol,a.digest));
  days["2026-12-22"]=days[d];
  const logs=[];
  earlyReport(days,src,protocol,s=>logs.push(s));
  assert.ok(logs.some(s=>s.includes("digest")));
  assert.ok(!logs.join("").includes(id));
});
