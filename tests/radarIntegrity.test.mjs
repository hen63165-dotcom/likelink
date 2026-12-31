import test from "node:test";
import assert from "node:assert/strict";
import {createHash,webcrypto} from "node:crypto";
function sample(){
  const text="race|2026-12-11|v2\nradar|123456|100|early";
  const sha256=createHash("sha256").update(text).digest("hex");
  const row={side:"radar",item:"123456",base:100,early:true,store:{
    3:{grade:"HIT",orders:115,read:"2026-12-14"},7:{grade:"MISS",orders:150,read:"2026-12-18"},14:{grade:"OPEN"}
  }};
  return {kind:"likelink-early-receipts/1",rule:{revealDays:7,storeLines:{3:10,7:100,14:50}},generatedAt:"2026-12-18",
    sheets:[{d:"2026-12-11",opened:true,opens:"2026-12-18",sha256,text,picks:1,rows:[row]}]};
}
import {readFileSync} from "node:fs";
import {buildRecords,recordsCsv} from "../public/radar-records.mjs";
import {loadVerifiedRadar,verifySnapshot} from "../public/radar-integrity.mjs";
if(!globalThis.crypto)globalThis.crypto=webcrypto;

async function files(){
  const book=sample(),json=await buildRecords(book);
  return {book,json,csv:recordsCsv(json),now:new Date("2026-12-19")};
}
test("strict report keeps pending outcomes and empty comparisons explicit",async()=>{
  const f=await files();
  const {receipt:r}=await verifySnapshot({...f,csv:f.csv.replaceAll("\r\n","\n")});
  assert.equal(r.history,null);
  assert.equal(r.records,3);
  assert.equal(r.horizons[0].all[0].HIT,1);
  assert.equal(r.horizons[1].all[0].MISS,1);
  assert.equal(r.horizons[2].all[0].OPEN,1);
  assert.equal(r.horizons[2].all[0].measured,0);
  assert.equal(r.horizons[0].radar_minus_rank_pp,null);
});
test("reject inconsistent public exports, incomplete sheets and wrong dates",async()=>{
  const f=await files();
  await assert.rejects(verifySnapshot({...f,csv:f.csv.replace("HIT","MISS")}),/csv_mismatch/);
  await assert.rejects(verifySnapshot({...f,json:{...f.json,records:[]}}),/json_mismatch/);
  for(const day of ["2026-12-17","2026-12-20"])
    await assert.rejects(verifySnapshot({...f,now:new Date(day)}),/outside_date_window/);
  f.book.sheets[0].sha256="a".repeat(64);
  await assert.rejects(verifySnapshot(f),/incomplete_source/);
});
test("prior seals must match even before disclosure",async()=>{
  const f=await files(), previous=sample();
  previous.generatedAt="2026-12-17";
  previous.sheets[0].opened=false;
  assert.equal((await verifySnapshot({...f,previous})).receipt.history.overlap,1);
  previous.sheets[0].sha256="a".repeat(64);
  await assert.rejects(verifySnapshot({...f,previous}),/history_review/);
});
test("catalog and browser agree, no fallback on transport failure",async()=>{
  const catalog=JSON.parse(readFileSync("public/radar-dataset.json","utf8"));
  const html=readFileSync("public/radar-data.html","utf8");
  const ids=Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  assert.deepEqual(catalog,JSON.parse(html.split('<script type="application/ld+json">')[1].split("</script>")[0]));
  const f=await files(), urls=[catalog.isBasedOn,...catalog.distribution.map(d=>d.contentUrl)];
  const fetcher=async(url,options)=>{
    assert.equal(options.credentials,"omit");
    assert.ok(urls.includes(url));
    return new Response([JSON.stringify(f.book),JSON.stringify(f.json),f.csv][urls.indexOf(url)]);
  };
  assert.equal((await loadVerifiedRadar({fetcher,now:f.now})).receipt.records,3);
  await assert.rejects(loadVerifiedRadar({fetcher:(url,opt)=>url===urls[2]?new Response("",{status:503}):fetcher(url,opt),now:f.now}),/csv_unavailable/);
});
