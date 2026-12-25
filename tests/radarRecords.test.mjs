import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { buildRecords, recordsCsv, freshness } from "../public/radar-records.mjs";

const hash=s=>createHash("sha256").update(s).digest("hex");
function fixture(){
  const item="1005013616706197";
  const text="race|2026-12-11|v2\nradar|"+item+"|100|early";
  const rows=[{side:"radar",base:100,early:true,item,name:"=untrusted",store:{
    3:{grade:"HIT",orders:110,read:"2026-12-14"},
    7:{grade:"MISS",orders:199,read:"2026-12-18"},
    14:{grade:"OPEN"}
  }}];
  return {kind:"likelink-early-receipts/1",rule:{revealDays:7,storeLines:{3:10,7:100,14:50}},generatedAt:"2026-12-18",sheets:[
    {opened:true,d:"2026-12-11",opens:"2026-12-18",sha256:hash(text),text,rows,picks:1},
    {opened:false,d:"2026-12-17",get rows(){throw Error("private");}}
  ]};
}
test("CSV and JSON expose only allowed fields from opened sheets, retain exact boundary grades",async()=>{
  const a=await buildRecords(fixture(),hash);
  assert.equal(a.checked_sheets,1);
  assert.equal(a.records.length,3);
  assert.equal(a.records.find(r=>r.horizon_days===3).status,"HIT");
  assert.equal(a.records.find(r=>r.horizon_days===14).orders,null);
  assert.equal(a.records.find(r=>r.horizon_days===7).status,"MISS");
  assert.equal(recordsCsv(a).trim().split("\r\n").length,4);
  assert.doesNotMatch(JSON.stringify(a)+recordsCsv(a),/untrusted/);
});
test("a single inconsistent row withholds the complete sheet",async()=>{
  for(const change of [
    s=>s.sha256="0".repeat(64),s=>s.rows[0].base=99,s=>s.rows[0].early=false,
    s=>s.rows[0].store[3].grade="MISS",s=>s.rows[0].store[3].read="2026-12-12",
    s=>s.rows[0].store[7].read="2026-12-19",s=>s.rows[0].store[14].orders=1,
    s=>s.opens="2026-12-20",s=>s.rows[0].item="123456",s=>s.rows.pop()
  ]){
    const b=fixture();change(b.sheets[0]);const d=await buildRecords(b,hash);
    assert.equal(d.withheld_sheets,1);
    assert.deepEqual(d.records,[]);
  }
});
test("grade updates keep the record ID and missing never becomes a miss",async()=>{
  const b=fixture(), before=await buildRecords(b,hash);
  b.generatedAt="2026-12-29";
  b.sheets[0].rows[0].store[14].grade="UNREAD";
  const after=await buildRecords(b,hash);
  assert.deepEqual(before.records.map(r=>r.id),after.records.map(r=>r.id));
  assert.equal(after.records.find(r=>r.horizon_days===14).status,"UNREAD");
  b.sheets.push(b.sheets[0]);
  await assert.rejects(buildRecords(b,hash));
});
test("stale or future snapshots are distinguished",()=>{
  const now=new Date("2026-12-25T15:00:00Z");
  for(const [date,state] of [["2026-12-24","recent"],["2026-12-23","stale"],["2026-12-26","future"],["?","unknown"]])
    assert.equal(freshness(date,now),state);
});
test("published samples and discovery link to the actual Pages exports",()=>{
  for(const suffix of ["csv","json"]){
    const path="/radar-records."+suffix;
    const dst="https://hen63165-dotcom.github.io/likelink/radar"+path;
    assert.ok(readFileSync("public/_redirects","utf8").includes(path+"  "+dst));
    assert.ok(readFileSync("public/radar-data.html","utf8").includes(dst));
    assert.ok(readFileSync("public/llms.txt","utf8").includes(dst));
    if(suffix==="json") assert.ok(readFileSync("public/radar-data.js","utf8").includes(dst));
  }
});
