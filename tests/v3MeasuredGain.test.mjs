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
