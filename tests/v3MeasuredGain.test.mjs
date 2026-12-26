import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { GAIN,advanceGain,gainReport } from "../radar-v3/lib/measuredGain.js";
import { duelText } from "../radar-v3/lib/missDuel.js";
import { dayNum,dayStr } from "../radar-v3/lib/missLab.js";

const date=i=>dayStr(dayNum(GAIN.start)+i);
const seal=s=>createHash("sha256").update(duelText(s,{rules:GAIN})).digest("hex");
const picks=start=>Array.from({length:20},(_,i)=>[String(100000+i+start),100]);
const sheet={d:date(0),pool:60,sides:{ranking:picks(0),measured:picks(10)}};
const items=Object.fromEntries(picks(0).concat(picks(10)).map(([id])=>[id,[[date(0),100]]]));
const run=(book,day,proposal=sheet,data=items,utc=day)=>advanceGain(book,sheet,proposal,data,date(day),date(utc),seal);
test("same baseline and bases, no backfill, retry immutable",()=>{
  assert.deepEqual(run(null,0,sheet,items,1).sheets,{});
  assert.throws(()=>run(null,0,{...sheet,pool:61}));
  assert.throws(()=>run(null,0,{...sheet,sides:{...sheet.sides,ranking:picks(2)}}));
  assert.throws(()=>run(null,0,sheet,{}));
  const book=run(null,0);
  assert.deepEqual(run(book,0,null),book);
  book.sheets[date(0)].sides.measured=picks(1);
  assert.throws(()=>run(book,4,null));
});
test("exact gain, day three before fallback, shared missing cancels and grades freeze",()=>{
  const book=run(null,0);
  const readings={"100020":[[date(3),110]],"100021":[[date(4),111]],"100000":[[date(3),109],[date(4),150]]};
  const waiting=run(book,3,null,readings);
  assert.equal(gainReport(waiting,date(3)).graded,0);
  const final=run(waiting,4,null,readings);
  const g=gainReport(final,date(4));
  assert.deepEqual([g.slots,g.measured,g.ranking,g.shared,g.modelMissing,g.rankMissing,g.low,g.high],[20,2,0,10,18,19,-7,10]);
  assert.deepEqual(run(final,5,null,{}),final);
  assert.equal(gainReport(final,date(31)).status,"incomplete");
});
test("require all dates, five points and positive differences for every offset",()=>{
  const sheets=Array.from({length:28},(_,i)=>({d:date(i),grade:{delta:1,measured:2,ranking:1,shared:0,modelMissing:0,rankMissing:0,low:1,high:1}}));
  assert.equal(gainReport({sheets},date(30)).status,"measuring");
  assert.equal(gainReport({sheets},date(31)).status,"replicate");
  sheets[0].grade.delta=-6;
  sheets[1].grade.delta=8;
  assert.equal(gainReport({sheets},date(31)).status,"no clear lead");
});

test("fixed ordered prefixes separate coverage, verified hits and repeats without identifiers",()=>{
  const start=run(null,0);
  assert.equal(gainReport(start,date(0)).positionAudit,null);
  const next={...sheet,d:date(1)};
  const counts=Object.fromEntries(Object.keys(items).map(id=>[id,[[date(1),100]]]));
  const b=advanceGain(start,next,next,counts,date(1),date(1),seal);
  const graded=run(b,5,null,{"100010":[[date(3),100],[date(4),110]],"100011":[[date(3),120]]});
  const report=gainReport(graded,date(5));
  const [one,five,all]=report.positionAudit;
  assert.deepEqual([one.k,five.k,all.k],[1,5,20]);
  assert.deepEqual([one.measured.firstHits,one.measured.hits,one.measured.distinct],[0,1,1]);
  assert.equal(one.ranking.observedHitPct,null);
  assert.equal(one.ranking.verifiedPct,0);
  assert.deepEqual([five.measured.hits,five.measured.misses,five.measured.missing],[2,1,7]);
  assert.deepEqual([five.measured.coveragePct,five.measured.verifiedPct,five.measured.observedHitPct],[30,20,66.67]);
  assert.equal(all.measured.hits,report.measured);
  assert.equal(all.ranking.hits,report.ranking);
  assert.equal(all.ranking.missing,report.rankMissing);
  assert.ok(!JSON.stringify(report).includes('100010'));
  graded.sheets[date(0)].grade.positions.measured="H".repeat(20);
  assert.equal(gainReport(graded,date(5)).positionAudit,null);
});
