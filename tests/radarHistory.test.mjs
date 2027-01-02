import test from "node:test";
import assert from "node:assert/strict";
import {createHash,webcrypto} from "node:crypto";
import {compactBook,compareBooks,commonDays} from "../public/radar-history.mjs";
if(!globalThis.crypto)globalThis.crypto=webcrypto;
function sample(){
  const text="race|2026-12-11|v2\nradar|123456|100|early";
  const sha256=createHash("sha256").update(text).digest("hex");
  const row={side:"radar",item:"123456",base:100,early:true,store:{
    3:{grade:"HIT",orders:115,read:"2026-12-14"},7:{grade:"MISS",orders:150,read:"2026-12-18"},14:{grade:"OPEN"}
  }};
  return {kind:"likelink-early-receipts/1",rule:{revealDays:7,storeLines:{3:10,7:100,14:50}},generatedAt:"2026-12-18",
    sheets:[{d:"2026-12-11",opened:true,opens:"2026-12-18",sha256,text,picks:1,rows:[row]}]};
}
test("an earlier public seal can be matched without reading any closed picks",async()=>{
  const b=sample();
  b.generatedAt="2026-12-15";
  b.sheets[0].opened=false;
  Object.defineProperty(b.sheets[0],"rows",{get(){throw Error("private");}});
  const saved=compactBook(b);
  assert.equal(saved.sheets[0].text,undefined);
  const a=await compareBooks(saved,sample());
  assert.equal(a.sheets[0].state,"revealed");
  assert.equal(a.review,false);
  saved.sheets[0].sha256="0".repeat(64);
  const diff=await compareBooks(saved,sample());
  assert.equal(diff.review,true);
  assert.equal(diff.sheets[0].state,"different");
});
test("a changed count on the same side of the threshold still needs review",async()=>{
  const now=sample();
  now.sheets[0].rows[0].store[3].orders++;
  const r=await compareBooks(sample(),now);
  assert.equal(r.changes[0].after.orders,116);
  assert.equal(r.unchanged,1);
  assert.equal(r.review,true);
});
test("first follow-up is not a revision and does not hide prior misses",async()=>{
  const now=sample();
  now.generatedAt="2026-12-25";
  now.sheets[0].rows[0].store[14]={grade:"MISS",read:now.generatedAt,orders:149};
  const r=await compareBooks(sample(),now);
  assert.equal(r.review,false);
  assert.equal(r.resolved,1);
  assert.equal(r.unchanged,2);
  await assert.rejects(compareBooks(now,sample()),/reversed_dates/);
});
test("same-day recheck cannot claim a new reveal; inconsistent files rejected",async()=>{
  const b=sample();
  assert.equal((await compareBooks(b,b)).sheets[0].state,"same");
  b.sheets[0].text+=" ";
  await assert.rejects(compareBooks(b,sample()),/incomplete_checks/);
  assert.throws(()=>compactBook({sheets:[]}));
});
test("missing sheets need review inside retention and expire outside it",async()=>{
  const b=sample();
  b.sheets=[{opened:false,d:"2026-12-17",opens:"2026-12-24",sha256:"b".repeat(64)}];
  assert.equal((await compareBooks(sample(),b)).review,true);
  b.generatedAt="2027-03-01";
  b.sheets[0].d=b.generatedAt;
  b.sheets[0].opens="2027-03-08";
  const report=await compareBooks(sample(),b);
  assert.equal(report.sheets[0].state,"expired");
  assert.equal(report.review,false);
});
test("common mornings ignore partial days and preserve the first miss",()=>{
  const rows=[];
  for(const day of ["12","11","13","14"])for(const method of ["radar","rank","chance"]){
    if(day==="14"&&method==="rank")continue;
    rows.push({method,selected_on:"2026-12-"+day,horizon_days:3,listing_id:"a",
      status:day==="13"&&method==="chance"?"OPEN":day==="11"?"UNREAD":"HIT"});
  }
  const r=commonDays({records:rows},3);
  assert.equal(r.excluded,2);
  assert.equal(r.complete.length,2);
  assert.deepEqual(r.results[0],{method:"radar",hits:1,picks:2,missing:1,distinct:1,firstHits:0});
});

import {readFileSync} from "node:fs";
import {gapBounds} from "../public/radar-history.mjs";
import {buildCoverage,buildRecords} from "../public/radar-records.mjs";
const archived=()=>JSON.parse(readFileSync(new URL("../public/radar-replay.json",import.meta.url)));
test("December archive verifies seven real openings and prior final readings",async()=>{
  const {before,after}=archived();
  const report=await compareBooks(before,after);
  assert.equal(report.review,false);
  assert.equal(report.sheets.filter(s=>s.state==="revealed").length,7);
  assert.deepEqual([report.unchanged,report.resolved,report.pending],[72,34,2]);
  after.sheets.find(s=>s.opened).text+="x";
  await assert.rejects(compareBooks(before,after));
});
test("experimental coverage counts unique listings and cannot change the benchmark",async()=>{
  const {after}=archived();
  const c=await buildCoverage(after);
  assert.deepEqual([c.records.length,c.listings,c.additional_listings],[612,106,15]);
  assert.equal(c.commercial_license_included,false);
  const core=await buildRecords(after);
  assert.equal(core.records.length,384);
  const row=after.sheets.flatMap(s=>s.rows||[]).find(r=>r.side==="gated");
  row.base++;
  await assert.rejects(buildCoverage(after));
  assert.deepEqual(await buildRecords(after),core);
});
test("missing observations bound the hit gap in both directions",()=>{
  assert.equal(gapBounds({results:[]}),null);
  assert.deepEqual(gapBounds({results:[{method:"rank",hits:2,picks:4,missing:1},
    {method:"radar",hits:1,picks:4,missing:2}]}),{low:-50,high:25});
});

test("offline witness retains every day and reports conflicting evidence even if a match exists",async()=>{
  const {witness}=await import("../public/radar-witness.mjs");
  const b=sample(), sha256=b.sheets[0].sha256;
  const job={run:"123",job:"456",start:"2026-12-11T01:00:00Z",end:"2026-12-11T02:00:00Z",
    seals:[{day:"2026-12-11",at:"2026-12-11T01:30:00.1234567Z",sha256}]};
  const check=()=>witness(b,[job],"2026-12-10","2026-12-11");
  assert.deepEqual((await check()).totals,{missing_sheet:1,revealed_match:1});
  job.seals.push({...job.seals[0],sha256:"a".repeat(64)});
  assert.equal((await check()).totals.conflict,1);
  job.seals[1].at="2026-12-12T01:30:00Z";
  await assert.rejects(check,/invalid_seal/);
  job.seals=[];
  assert.equal((await check()).totals.missing_log,1);
  b.sheets[0].text+="x";
  await assert.rejects(check,/invalid_archive/);
});
