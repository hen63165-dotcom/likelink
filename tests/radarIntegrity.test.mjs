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

import {applyChanges,compareExports,syncRadar} from "../public/radar-sync.mjs";

async function updateFixture(){
  const previous=sample(),book=sample();
  book.generatedAt="2026-12-19";
  book.sheets.push({d:book.generatedAt,opens:"2026-12-26",opened:false,sha256:"a".repeat(64)});
  const json=await buildRecords(book);
  return {previous,book,json,csv:recordsCsv(json),now:new Date("2026-12-19")};
}
test("client rebuilds an exact snapshot and refuses stale base or altered target",async()=>{
  const f=await updateFixture(),base=await buildRecords(f.previous);
  const {delta}=await compareExports(f);
  assert.deepEqual(await applyChanges(base,delta),f.json);
  await assert.rejects(applyChanges(f.json,delta),/wrong_baseline/);
  await assert.rejects(applyChanges(base,{...delta,expired:[base.records[0].id]}),/unexpected_expiry/);
  await assert.rejects(applyChanges(base,{...delta,resolved:[base.records[0]]}),/unexpected_change/);
});
test("a changed final reading or a missing day stops sync",async()=>{
  const f=await updateFixture();
  f.previous.sheets[0].rows[0].store[3].orders++;
  await assert.rejects(compareExports(f),/history_review/);
  const g=await updateFixture();
  g.book.sheets.pop();
  await assert.rejects(compareExports(g),/missing_day/);
});
test("first sync is read-only and returns a reusable checkpoint",async()=>{
  const f=await updateFixture();
  const fetcher=async(url,opts)=>{
    assert.equal(opts.body,undefined);
    return new Response(url.endsWith("csv")?f.csv:JSON.stringify(url.endsWith("early.json")?f.book:f.json));
  };
  const initial=await syncRadar({fetcher,now:f.now});
  assert.deepEqual(initial.data,f.json);
  assert.equal(initial.archive.generatedAt,f.book.generatedAt);
  await assert.rejects(syncRadar({fetcher,now:f.now,previous:initial.archive}),/history_review/);
});

import {publishSnapshot} from "../public/radar-consumer.mjs";
import {mkdtemp,readFile,rm,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";

test("scheduled importer never replaces existing output or publishes from a damaged baseline",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"radar-sync-"));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const saved=join(folder,"day1"),target=join(folder,"day2");
  const f=await updateFixture();
  const feed=async book=>{
    const json=await buildRecords(book);
    return {now:f.now,fetcher:async url=>new Response(url.endsWith("csv")?recordsCsv(json):
      JSON.stringify(url.endsWith("early.json")?book:json))};
  };
  await publishSnapshot(saved,null,await feed(f.previous));
  const prior=JSON.parse(await readFile(saved,"utf8"));
  await publishSnapshot(target,saved,await feed(f.book));
  const contents=await readFile(target,"utf8");
  assert.deepEqual(JSON.parse(contents).data,f.json);
  await assert.rejects(publishSnapshot(target,saved,await feed(f.book)),{code:"EEXIST"});
  assert.equal(await readFile(target,"utf8"),contents);
  prior.data.records.pop();
  await writeFile(saved,JSON.stringify(prior));
  await assert.rejects(publishSnapshot(target+"bad",saved,await feed(f.book)),/wrong_baseline/);
  assert.deepEqual((await readdir(folder)).sort(),["day1","day2"]);
});
test("newly revealed rows distinguished from first-seen rows, duplicate delivery rejected",async()=>{
  const f=await updateFixture();
  const second=structuredClone(f.book.sheets[0]);
  second.d="2026-12-12";
  second.opens="2026-12-19";
  second.text=second.text.replace("12-11","12-12");
  second.sha256=createHash("sha256").update(second.text).digest("hex");
  second.rows[0].store[3].read="2026-12-15";
  second.rows[0].store[7].read="2026-12-19";
  f.book.sheets.push(second);
  f.json=await buildRecords(f.book);
  f.csv=recordsCsv(f.json);
  const first=await compareExports(f);
  assert.deepEqual(first.delta.first_seen_dates,[second.d]);
  f.previous.sheets.push({d:second.d,opens:second.opens,sha256:second.sha256,opened:false});
  const {delta}=await compareExports(f);
  assert.deepEqual(delta.matched_prior_seals,[second.d]);
  const old=await buildRecords(f.previous);
  await assert.rejects(applyChanges(old,{...delta,added:[]}),/target_mismatch/);
  await assert.rejects(applyChanges(old,{...delta,added:[...delta.added,delta.added[0]]}),/duplicate_record/);
});

import {latestReview} from "../public/radar-sync.mjs";
test("no rival observation is not a win and a quiet sheet never backfills older picks",async()=>{
  const f=await files();
  const args={data:f.json,archive:f.book};
  const card=latestReview(args).items[0];
  assert.equal(card.lead_days,null);
  assert.deepEqual(card.outcomes.map(r=>r.status),["HIT","MISS","OPEN"]);
  f.json.records.push({...f.json.records[0],method:"rank",selected_on:"2026-12-10"});
  assert.equal(latestReview(args).items[0].lead_days,-1);
  f.book.sheets.push({opened:true,d:"2026-12-12",opens:"2026-12-19"});
  assert.equal(latestReview(args).items.length,0);
});
