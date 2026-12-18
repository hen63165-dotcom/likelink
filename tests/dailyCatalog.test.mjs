import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { styleEdit, styleEditReport, editPhotoKey, visibleEditRows } from "../src/lib/v2/styleEdit.js";
import { buildDailyCatalog, currentDailyCatalog } from "../src/lib/v2/dailyCatalog.js";
import { snapshotDailyEditData, resetSnapshotForTests } from "../src/lib/catalogSnapshot.js";
import { evidenceDay } from "../src/lib/growth/dailyTrendEvidence.js";
import { writeDailyDrop } from "../scripts/marketing/daily-drop.mjs";
import { listedFromSnapshot } from "../scripts/prerender-products.mjs";

const now=Date.parse("2026-12-18T10:00:00Z"), owner={id:"owner",slug:"alyostyle"};
const product=(i,ext={})=>{
  const n=String(1005001234500+i), image=`https://ae-pic-a1.aliexpress-media.com/kf/${n}.jpg`;
  return {id:`ae-${n}`,aliexpressId:n,title:"תיק יד ארוג לנשים",kind:"bags",category:"Fashion",status:"approved",marketerId:owner.id,affiliateUrl:`https://s.click.aliexpress.com/e/_${i}`,image,
    price:20,currency:"ILS",priceSource:"aliexpress_api",priceCheckedAt:new Date(now-60000).toISOString(),createdAt:now-60000,importSource:"aliexpress-trend-board",
    dailyTrendEvidence:{source:"trend_shelf",itemId:n,day:evidenceDay(now),satisfactionFloor:95,rising:true,orders30d:600,weeklyRisePct:25,photoScreened:true,screenedImages:[image],compared:3,medianILS:30,readPriceILS:20},...ext};
};
const doc=(products,marketers=[owner])=>({keys:{"marketplace:products":products,"marketplace:marketers":marketers}});

test("the full catalog automatically includes more than the preview cap, in distinct groups, with exact evidence and owner site links",()=>{
  const rows=Array.from({length:19},(_,i)=>product(i));
  rows[1]=product(1,{title:"סט מברשות איפור",kind:"makeup",category:"Beauty"});
  rows[2]=product(2,{title:"מעמד מתכת לטלפון",kind:"gadgets",category:"Tech"});
  rows[3]=product(3,{title:"מגפי חורף זמש",kind:"shoes",category:"Fashion"});
  const cat=buildDailyCatalog(doc(rows),rows,{now});
  assert.equal(cat.verified,19);
  assert.equal(cat.approvedInCopy,19);
  assert.equal(cat.examined,19);
  assert.equal(cat.groups.reduce((n,g)=>n+g.count,0),19);
  assert.ok(cat.groups.length>=4);
  assert.equal(styleEdit(rows,{now,max:99,proofProducts:rows,ownerId:owner.id}).length,12);
  assert.equal(cat.status,"VERIFIED");
  assert.equal(cat.delivery,"NOT_SENT");
  assert.ok(currentDailyCatalog(cat,now));
  assert.ok(!currentDailyCatalog(cat,now-1));
  assert.ok(!currentDailyCatalog(cat,now+86400000));
  for (const r of cat.items) {
    const u=new URL(r.url);
    assert.equal(u.origin,"https://likelink.ai");
    assert.equal(u.pathname,"/p/"+r.id);
    assert.equal(u.searchParams.get("ref"),owner.id);
    assert.equal(r.priceBelowMedianPct,33);
    assert.ok(!("affiliateUrl" in r));
    assert.equal(r.source,"trend_shelf");
  }
});

test("one exact rejection per examined record; duplicate IDs and hidden reused links fail closed",()=>{
  const good=product(0), same=product(1), hidden=product(2,{affiliateUrl:same.affiliateUrl,dailyTrendEvidence:null});
  const wrong=product(3,{currency:"USD"}), missing=product(4,{dailyTrendEvidence:null});
  const stale=product(5,{dailyTrendEvidence:{...product(5).dailyTrendEvidence,day:"2026-12-17"}});
  const mismatch=product(6), duplicate=product(7);
  const live=[good,same,wrong,missing,stale,{...mismatch,price:1},duplicate];
  const proof=[good,same,hidden,wrong,missing,stale,mismatch,duplicate,{...duplicate}];
  const r=styleEditReport(live,{now,proofProducts:proof,ownerId:owner.id});
  assert.deepEqual(r.rows.map(x=>x.id),[good.id]);
  assert.deepEqual(r.rejected,{SHARED_AFFILIATE_LINK:1,PRICE_MISSING_STALE_OR_CURRENCY:1,NO_CURRENT_RECEIPT:2,RECEIPT_OR_RECORD_MISMATCH:1,AMBIGUOUS_ID:1});
  assert.equal(Object.values(r.rejected).reduce((n,c)=>n+c,0)+r.rows.length,r.examined);
  assert.equal(styleEditReport([good,good],{now,proofProducts:[good],ownerId:owner.id}).rows.length,0);
});

test("unavailable inputs, unverified owner and quiet shelf remain different; no proof is invented",()=>{
  assert.equal(buildDailyCatalog(null,[],{now}).status,"EVIDENCE_UNAVAILABLE");
  assert.equal(buildDailyCatalog(doc([],[]),[],{now}).status,"OWNER_UNVERIFIED");
  const p=product(0,{dailyTrendEvidence:null});
  const no=buildDailyCatalog(doc([p]),[p],{now});
  assert.equal(no.status,"NO_VERIFIED_PICKS");
  assert.equal(no.verified,0);
  assert.deepEqual(no.items,[]);
  assert.equal(no.rejected.NO_CURRENT_RECEIPT,1);
  assert.ok(!currentDailyCatalog(no,now));
});

test("the app receives hidden proof records for link conflicts, still just one static read",async()=>{
  resetSnapshotForTests();
  const a=product(0),b=product(1,{dailyTrendEvidence:null,affiliateUrl:a.affiliateUrl});
  let reads=0;
  try {
    const fetchImpl=async()=>{reads++;return {ok:true,json:async()=>doc([a,b])}};
    const data=await snapshotDailyEditData({fetchImpl});
    assert.equal(data.products.length,2);
    assert.equal(styleEditReport([a],{now,proofProducts:data.products,ownerId:data.ownerId}).rejected.SHARED_AFFILIATE_LINK,1);
    await snapshotDailyEditData({fetchImpl});
    assert.equal(reads,1);
  } finally {resetSnapshotForTests();}
});

test("the current real snapshot is audited and the existing drop emits the catalog without videos or a provider call",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"ll-catalog-"));
  try {
    const path=join(dir,"snapshot");
    mkdirSync(path);
    const snap=JSON.parse(readFileSync(new URL("../public/snapshot/kv.json",import.meta.url),"utf8"));
    writeFileSync(join(path,"kv.json"),JSON.stringify(snap));
    let calls=0;
    const result=await writeDailyDrop({dist:dir,now,fetchImpl:async()=>{calls++;throw Error("no network")}});
    assert.equal(calls,0);
    const json=JSON.parse(readFileSync(join(dir,"drop","daily-catalog.json"),"utf8"));
    const graph=listedFromSnapshot(snap).products.map(x=>x.product);
    assert.deepEqual(json,buildDailyCatalog(snap,graph,{now}));
    assert.equal(result.dailyCatalog.verified,json.verified);
    assert.equal(json.approvedInCopy,snap.keys["marketplace:products"].filter(p=>p.status==="approved").length);
    assert.equal(Object.values(json.rejected).reduce((n,c)=>n+c,0)+json.verified,json.examined);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("the full trends page uses the same proof rules and keyboard-operable category controls, without a new network path",()=>{
  const read=f=>readFileSync(new URL("../"+f,import.meta.url),"utf8");
  const view=read("src/components/discover/StyleEdit.jsx");
  assert.match(read("src/components/discover/StoreFront.jsx"),/id="style-edit-trends"[^>]*fullCatalog/);
  assert.match(view,/fullCatalog \? styleEditReport\(products,options\).rows/);
  assert.match(view,/aria-pressed=\{activeGroup===g.id\}/);
  assert.match(view,/pageRows.map/);
  assert.doesNotMatch(view,/\b(?:fetch|XMLHttpRequest|localStorage)\b/);
});

test("a failed lead photo never promotes a previously used lead into another card",()=>{
  const a=product(0), b=product(1);
  const rows=[{id:a.id,images:[a.image],reason:{proof:{day:evidenceDay(now)},priceCheckedAt:a.priceCheckedAt}},
    {id:b.id,images:[b.image,a.image,"https://ae-pic-a1.aliexpress-media.com/kf/alternate.jpg"],reason:{proof:{day:evidenceDay(now)},priceCheckedAt:b.priceCheckedAt}}];
  const visible=visibleEditRows(rows,new Set([editPhotoKey(rows[1],b.image)]));
  assert.equal(visible.length,2);
  assert.notEqual(visible[0].images[0],visible[1].images[0]);
  assert.equal(visible[1].images[0],rows[1].images[2]);
});

test("commercial checks are counted apart from demand, from the existing gate order only", async () => {
  const { commercialChecks, COMMERCIAL_GATES } = await import("../src/lib/v2/dailyCatalog.js");
  const r = commercialChecks({ examined: 149, rejected: { NO_CURRENT_RECEIPT: 132, PRICE_MISSING_STALE_OR_CURRENCY: 12, IDENTITY_OR_SHOWCASE: 5 } });
  assert.equal(r.passed, 132);
  assert.equal(r.failed, 17);
  assert.equal(r.demand, "NOT_ESTABLISHED");
  assert.ok(!COMMERCIAL_GATES.includes("NO_CURRENT_RECEIPT") && !COMMERCIAL_GATES.includes("RECEIPT_OR_RECORD_MISMATCH"), "the demand receipt is never a commercial check");
  assert.equal(commercialChecks(null), null);
});
