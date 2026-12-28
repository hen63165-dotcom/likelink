import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {archive,monitor,compare} from "../public/radar-check/forward.js";
import {pair,commit,grade,snapshot} from "../scripts/radar-v3/consensus.mjs";
import {checkMissHistory} from "../scripts/radar-v3/miss-duel.mjs";
import {MISS_DUEL,duelText} from "../radar-v3/lib/missDuel.js";
import {LEARN_DUEL} from "../radar-v3/lib/learnDuel.js";
const d="2026-12-29", finish="2027-01-02";
const list=(offset=0)=>Array.from({length:20},(_,i)=>[String(10000000+i+offset),10]);
function sheet(rules,offset=0,day=d){
  const sh={d:day,pool:300,sides:Object.fromEntries(rules.sides.map(k=>[k,list(k==="ranking"?0:offset)])),grades:{}};
  sh.hash=createHash("sha256").update(duelText(sh,{rules})).digest("hex");
  return sh;
}
const book=(r,i,day=d)=>({v:r.version,sheets:{[day]:sheet(r,i,day)}});
test("20 slots per side are accounted for, and relative growth cannot be confused with precision",()=>{
  const out=monitor([archive]);
  const [a,b]=out.latest.duels[0].map(compare);
  assert.deepEqual([a.low,a.high,b.low,b.high,a.needed],[1,7,0,6,18]);
  assert.equal(a.relative.toFixed(1),"44.4");
  assert.equal(a.maxRelative.toFixed(1),"88.9");
  assert.equal(compare({...archive.duels[0][0],rankHits:0}).maxRelative,null);
  const half=compare({...archive.duels[0][0],rankOf:20,rankUnread:0,rankHits:10});
  assert.equal(half.maxRelative,100);
  assert.equal(half.needed,17);
  assert.equal(compare(archive.duels[1][0]).relative,null);
  assert.throws(()=>monitor([{...archive,items:list()}]));
  assert.throws(()=>monitor([archive,archive]));
  assert.throws(()=>compare({...archive.duels[0][0],unread:0}));
});
test("a missing book or changed prior pick cannot replace the history",()=>{
  const a=book(MISS_DUEL,1);
  checkMissHistory(a,d);
  assert.throws(()=>checkMissHistory({},d));
  assert.throws(()=>checkMissHistory(a,"2026-12-28"));
  a.sheets[d].sides.ranking[0][1]++;
  assert.throws(()=>checkMissHistory(a,d));
});
test("no agreement means no selections, inconsistent controls are rejected",()=>{
  const a=sheet(MISS_DUEL), b=sheet(LEARN_DUEL,21);
  assert.equal(pair(a,b).picks.length,0);
  b.sides.ranking.reverse();
  assert.throws(()=>pair(a,b));
});
test("only a precommitted selection can score, with day three preferred, and shared unread cancelling",()=>{
  const a=sheet(MISS_DUEL,1), b=sheet(LEARN_DUEL,2);
  const plan=pair(a,b);
  assert.deepEqual(plan.picks,list(2).slice(0,5));
  const seal=commit(plan);
  const items={"10000002":[["2027-01-01",11],[finish,9]],"10000005":[[finish,12]]};
  assert.throws(()=>grade(plan,seal,items,"2027-01-01"));
  const f=grade(plan,seal,items,finish);
  assert.deepEqual(f.trial,{hits:2,unread:3});
  assert.deepEqual(f.simple,{hits:1,unread:4});
  assert.equal(f.sharedMissing,2);
  const first=snapshot(book(MISS_DUEL,1),book(LEARN_DUEL,2),{x:[[d,10]]},d,null,"123");
  assert.ok(!JSON.stringify(first).includes("10000002"));
  const next=(r,i)=>({v:r.version,sheets:{[d]:sheet(r,i),[finish]:sheet(r,i,finish)}});
  const final=snapshot(next(MISS_DUEL,1),next(LEARN_DUEL,2),items,finish,first,"124");
  const s=monitor([first,final]);
  assert.deepEqual([s.low,s.high,s.slots],[-1,2,5]);
  assert.throws(()=>monitor([final]));
  plan.picks.reverse();
  assert.throws(()=>grade(plan,seal,items,finish));
});

test("public summary allows totals only and rejects private fields",async()=>{
  const {validateSummary}=await import("../public/radar-check/forward.js");
  const {latest,...counts}=monitor([archive]);
  const {day,run,duels}=latest;
  const ok={latest:{day,run,duels},...counts};
  assert.equal(validateSummary(ok).graded,0);
  assert.throws(()=>validateSummary({...ok,latest}));
  assert.throws(()=>validateSummary({...ok,secret:"internal"}));
  assert.throws(()=>validateSummary({...ok,hits:1}));
  assert.throws(()=>validateSummary({...ok,latest:{day,run,duels,items:["private"]}}));
});
