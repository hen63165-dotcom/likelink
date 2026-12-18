import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dailyCampaignLink,readDailyCampaign,DAILY_NETWORKS} from "../src/lib/v2/dailyCampaign.js";
import {commercialEvidence,readRecordedRows,readFromCopy} from "../src/lib/v2/commercialAnalytics.js";
import {landingAttribution} from "../src/lib/attribution.js";
import {applyStoreWritePolicy} from "../api/_utils/storeWritePolicy.mjs";

const now=Date.parse("2026-12-18T10:00:00Z"), day="2026-12-18", dayMs=86_400_000;
const owner="owner";
const products=[{id:"a",marketerId:owner},{id:"b",marketerId:owner},{id:"foreign",marketerId:"other"}];
const report=(clicks=[],sales=[],extra={})=>commercialEvidence({marketerId:owner,products,now,
  clicksRead:{source:"shared",rows:clicks,readAt:now},salesRead:{source:"shared",rows:sales,readAt:now},...extra});
const event=(id,type,fields={})=>({id,type,marketerId:owner,productId:"a",ts:now-10,...fields});
const tag={src:"telegram",med:"social",camp:"daily_edit_20261218",cnt:"p_a"};

test("every daily share and catalog link is attributed to its exact product, day and channel",()=>{
  for (const network of [...DAILY_NETWORKS,"daily_catalog"]) {
    const url=new URL(dailyCampaignLink("a",owner,day,network));
    assert.equal(url.origin,"https://likelink.ai");
    assert.equal(url.pathname,"/p/a");
    assert.equal(url.searchParams.get("ref"),owner);
    assert.equal(url.searchParams.get("utm_content"),"p_a");
    assert.deepEqual(readDailyCampaign({src:url.searchParams.get("utm_source"),med:url.searchParams.get("utm_medium"),
      camp:url.searchParams.get("utm_campaign"),cnt:url.searchParams.get("utm_content")}),{network,day,asset:"a"});
  }
  assert.throws(()=>dailyCampaignLink("a",owner,"2026-02-30","telegram"));
  assert.throws(()=>dailyCampaignLink("a",owner,day,"unknown"));
  assert.equal(new URL(dailyCampaignLink("x".repeat(59),owner,day,"telegram")).searchParams.has("utm_content"),false);
});

test("real URL attribution traverses the existing browser and append policy without another request",()=>{
  const url=new URL(dailyCampaignLink("a",owner,day,"telegram"));
  const keys=new Map(), backups=Object.fromEntries(["window","sessionStorage","localStorage","document"].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  try {
    for (const [k,value] of Object.entries({window:{location:url},sessionStorage:{getItem:k=>keys.get(k)||null,setItem:(k,v)=>keys.set(k,v)},
      localStorage:{getItem:()=>null},document:{referrer:""}})) Object.defineProperty(globalThis,k,{value,configurable:true});
    const attr=landingAttribution();
    assert.deepEqual(attr,tag);
    const written=applyStoreWritePolicy("marketplace:clicks",[],[event("1","view",attr),event("2",undefined,{...attr,ip:"private",ua:"private"})],{now});
    assert.ok(written.ok);
    assert.equal(written.value.length,2);
    assert.equal(written.value[0].cnt,"p_a");
    assert.ok(!("ip" in written.value[1]));
    const r=report(written.value);
    assert.deepEqual(r.traffic.totals,{views:1,exits:1});
    assert.deepEqual(r.traffic.channels[0].sameProduct,{views:1,exits:1});
    assert.equal(r.sales.confirmedAffiliateOrders,null);
    assert.equal(r.sales.settledAffiliateCommission,null);
  } finally {
    for (const [key,descriptor] of Object.entries(backups)) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor); else delete globalThis[key];
    }
  }
});

test("events, duplicate IDs, other creators, incompatible tags and self-reported sales remain separated",()=>{
  const a=event("1","view",tag);
  const r=report([a,a,event("2","click",tag),event("3","outbound_click",{...tag,productId:"b"}),
    event("4","view",{...tag,cnt:null}),event("5","lead_capture",tag),
    event("6","view",{...tag,marketerId:"other"}),event("7","view",{...tag,productId:"foreign"}),
    event("8","click",{...tag,ts:now+1}),event("9","click",{...tag,ts:now-31*dayMs}),
    event("10","click",{...tag,camp:"daily_edit_20261219"}),event("11","view",{...tag,med:"wrong"}),
    event("conflict","view",tag),event("conflict","click",tag),event(null,"click",tag)],
    [{id:"s1",productId:"a",marketerId:owner,ts:now-100,commissionAmount:100},
     {id:"s1",productId:"a",marketerId:owner,ts:now-100,commissionAmount:100},
     {id:"s2",productId:"foreign",marketerId:"other",ts:now-200,commissionAmount:500}]);
  assert.deepEqual(r.traffic.totals,{views:3,exits:3});
  assert.deepEqual(r.traffic.taggedDaily,{views:2,exits:2});
  assert.deepEqual(r.traffic.channels[0],{network:"telegram",views:2,exits:2,sameProduct:{views:1,exits:1},otherProduct:{views:0,exits:1},originUnknown:{views:1,exits:0}});
  assert.equal(r.traffic.conflictingIds,1);
  assert.equal(r.traffic.unmatchedOwnerEvents,1);
  assert.equal(r.sales.studioRecords,1);
  assert.equal(r.sales.confirmedAffiliateOrders,null);
  assert.equal(r.sales.settledAffiliateCommission,null);
  assert.equal(r.delivery,"NOT_VERIFIED");
  assert.equal(r.commercialAdvantage,"NOT_PROVEN");
  assert.ok(!("conversionRate" in r));
});

test("failed or local reads never display a made-up zero, an actual empty shared log does",async()=>{
  for (const result of [null,{value:"null"},{value:"oops"},{value:"{}"}]) {
    const rr=await readRecordedRows({get:async()=>result},"marketplace:clicks");
    assert.equal(rr.source,"unavailable");
    assert.equal(report([],[],{clicksRead:rr,salesRead:rr}).traffic.totals,null);
  }
  assert.equal((await readRecordedRows({get:async()=>{throw Error("offline")}},"marketplace:clicks")).source,"unavailable");
  const storage={get:async(key,shared)=>{assert.equal(key,"marketplace:clicks");assert.equal(shared,true);return {value:"[]"};}};
  const read=await readRecordedRows(storage,"marketplace:clicks",{clock:()=>now});
  assert.deepEqual(report([],[],{clicksRead:read}).traffic.totals,{views:0,exits:0});
  const local=await readRecordedRows(storage,"marketplace:clicks",{clock:()=>now,localRuntime:true});
  assert.equal(report([],[],{clicksRead:local}).traffic.totals,null);
});

test("a saved copy reports only the historical window ending at its own timestamp",()=>{
  const snapshotAt="2026-10-09T10:37:09Z",end=Date.parse(snapshotAt);
  const doc={takenAt:snapshotAt,keys:{"marketplace:clicks":[event("1","view",{ts:end-1000}),event("2","click",{ts:now})]}};
  const r=report([],[],{clicksRead:readFromCopy(doc,"marketplace:clicks",now),salesRead:readFromCopy(doc,"marketplace:sales",now)});
  assert.deepEqual(r.traffic.window,{from:end-30*dayMs,through:end});
  assert.deepEqual(r.traffic.totals,{views:1,exits:0});
  assert.equal(r.sales.studioRecords,null);
  assert.equal(report([],[],{clicksRead:{source:"snapshot",rows:[],snapshotAt:null}}).traffic.totals,null);
  assert.equal(report([event("1","view")],[],{products:[...products,{id:"a",marketerId:"other"}]}).traffic.totals.views,0);
});

test("the actual Studio performance route uses only the existing sourced reads, no extra reads or local analytics",()=>{
  const read=f=>readFileSync(new URL("../"+f,import.meta.url),"utf8");
  const context=read("src/context/MarketplaceContext.jsx");
  assert.match(context,/readRecordedRows\(storage,K\.clicks,readOptions\)/);
  assert.match(context,/readRecordedRows\(storage,K\.sales,readOptions\)/);
  assert.doesNotMatch(context,/getJSON\(K\.(clicks|sales),\s*true,\s*\[\]\)/);
  assert.match(context,/setAnalyticsRead\(\{clicks:clickRead,sales:saleRead\}\)/);
  const studio=read("src/components/studio/StudioShell.jsx");
  assert.match(studio,/<AnalyticsDashboard marketerId=\{marketer.id\} products=\{products \|\| \[\]\} analyticsRead=\{analyticsRead\}/);
  const view=read("src/components/sell/AnalyticsDashboard.jsx");
  assert.match(view,/commercialEvidence\(/);
  assert.doesNotMatch(view,/\b(?:getCreatorAnalytics|localStorage|fetch|conversionRate)\b/);
});
