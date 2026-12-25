import test from "node:test";
import assert from "node:assert/strict";
import { checkout, timingProof } from "../src/lib/growth/dealTiming.js";
import { marketSignals, shelfTiming } from "../scripts/catalog/deal-timing.mjs";
import { dailyShelfReceipts } from "../scripts/catalog/daily-trend-evidence.mjs";
import { attestDailyTrend, checkedDailyTrend } from "../src/lib/growth/dailyTrendEvidence.js";
import { followDeals } from "../scripts/catalog/deal-followup.mjs";
import { choose } from "../scripts/catalog/shelf-pick.mjs";
const day="2026-12-25", now=Date.parse(day+"T08:00Z"), id="1005007805573693";
function sample(){
  const c={id:"scarf",measured:day,items:[id],stage:"STEADY",today:{listings:1550},
    gap:{state:"GAP"},worldGap:{state:"SPREADING",d:day,measured:21,searched:3,where:["us","ca","gb"]}};
  const board={at:day+"T06:30Z",concepts:[c]};
  const local={d:day,il:0,yt:0,trend:false,world:5};
  const get=()=>marketSignals(board,{scarf:[local]},now).get(id);
  const p={id,look:"scarf",price:80,currency:"ILS",orders:550,positive:98,screen:{clean:true},rise:12,
    image:"https://example.org/item.jpg",market:{state:"OPEN",similar:223},listings:600,timingSignal:get()};
  return {board,local,c,get,p};
}
test("requires fresh matching ID, foreign signals and two actual quiet readings",()=>{
  assert.equal(sample().get().countries,3);
  for(const change of [
    x=>x.board.teaser=true,x=>x.board.concepts.push(x.c),x=>x.local.il=null,x=>x.local.yt=1,
    x=>x.local.trend=true,x=>x.local.d="2026-12-24",x=>x.c.worldGap.where[0]="il",
    x=>x.c.worldGap.where[1]="us",x=>x.c.gap.arrivedOn="2026-11-30",
    x=>x.c.items=[],x=>x.c.stage="COOLING",x=>x.c.worldGap.d="2026-12-20",
    x=>x.c.worldGap.measured=11,x=>x.c.today.listings=2001,x=>x.c.supply={state:"OVERSUPPLIED"}
  ]){const x=sample();change(x);assert.equal(x.get(),undefined);}
});
test("a crowded or unmeasured market cannot become an early deal",()=>{
  const {p}=sample();
  assert.equal(shelfTiming(p,day).state,"signal");
  assert.equal(shelfTiming({...p,id:"123456"},day),null);
  assert.equal(shelfTiming(p,"2026-12-26"),null);
  p.market.state="UNREAD";
  assert.equal(shelfTiming(p,day),null);
  p.market={state:"SATURATED",similar:2980};
  assert.equal(shelfTiming(p,day).state,"crowded");
  assert.equal(timingProof({...p.timingSignal,state:"signal",similar:2980},id,day),null);
});
test("screening, owner receipt price and photo gates stay mandatory",()=>{
  const {p}=sample();
  const doc={at:day+"T07:00Z",picks:[p,{...p,id:"123456",price:100},{...p,id:"123457",price:110}]};
  const receipt=()=>dailyShelfReceipts(doc,[p],{now}).get(id);
  const data={id,price:80,currency:"ILS",positive:96,image:p.image,detailImages:[p.image],now};
  const proof=attestDailyTrend(receipt(),data);
  assert.equal(proof.timing.countries,3);
  assert.equal(attestDailyTrend(receipt(),{...data,price:91}),null);
  const product={...data,priceSource:"aliexpress_api",priceCheckedAt:day+"T07:30Z",dailyTrendEvidence:proof};
  assert.ok(checkedDailyTrend(product,now));
  assert.equal(checkedDailyTrend(product,now+86400000),null);
  p.screen.clean=false;
  assert.equal(receipt(),undefined);
  assert.equal(choose([p],{withText:new Set([id]),timed:()=>1}).length,0);
});
test("delivery, exact break even, comma and unknown costs",()=>{
  assert.deepEqual(checkout("80","100",""),{breakEvenExtra:2000,total:null,difference:null});
  assert.equal(checkout(80,100,"20,01").difference,-1);
  assert.equal(checkout(80,100,"20").difference,0);
  assert.equal(checkout(80,100,"0").difference,2000);
  for(const x of ["-2","1e5","0.001","abc"]) assert.equal(checkout(80,100,x).total,null);
});
test("first sheet wins, exact-day grades persist, skipped dates become missing",()=>{
  const records=[{itemId:id,orders30d:500,weeklyRisePct:15,timing:{state:"signal"}},
    {itemId:"123456",orders30d:500,weeklyRisePct:20}];
  const a=followDeals({},day,records,[]);
  const b=followDeals(a.days,day,[],[]);
  assert.deepEqual(a,b);
  const c=followDeals(b.days,"2026-12-28",[],[{id,orders:550}]);
  assert.equal(c.report.totals[3].signal,1);
  assert.equal(c.report.totals[3].rankingMissing,1);
  const d=followDeals(c.days,"2027-01-23",[],[{id,orders:100}]);
  assert.equal(d.report.totals[3].signal,1);
  for(const h of [7,14,28])assert.equal(d.report.totals[h].signalMissing,1);
  a.days[day].signal[0][1]++;
  assert.throws(()=>followDeals(a.days,"2026-12-28",[],[]));
});
