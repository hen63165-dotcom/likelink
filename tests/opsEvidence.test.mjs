import test from "node:test";
import assert from "node:assert/strict";
import { runDoctor, ROUTES, KIND, checkSnapshot } from "../scripts/ops/doctor.mjs";
import { SITE_ORIGIN, SIGNIN_ORIGIN } from "../src/lib/siteHosts.js";
import { priceState } from "../src/lib/skills/catalogRules.js";
import verify from "../scripts/verify-cloud.cjs";

test("only the exact migration target is fetched and its shell is required", async () => {
  for (const mode of ["good","wrong","missing","loop"]) {
    let follows=0;
    const fetchImpl = async (url,opts) => {
      if (ROUTES.some(p=>SIGNIN_ORIGIN+p===url)) {
        const target=mode==="wrong" ? "https://elsewhere.invalid/" : SITE_ORIGIN+url.slice(SIGNIN_ORIGIN.length);
        return new Response(null,{status:308,headers:{Location:target}});
      }
      if (url.startsWith(SITE_ORIGIN+"/")) {
        follows++;
        assert.equal(opts.redirect,"manual");
        assert.deepEqual(opts.headers,{});
        return new Response(mode==="missing" ? "error" : '<div id="root"></div>',{status:mode==="loop"?308:200});
      }
      return new Response("",{status:404});
    };
    const rows=(await runDoctor({origin:SIGNIN_ORIGIN,fetchImpl,git:null})).filter(x=>x.area==="routes");
    assert.equal(rows.length,ROUTES.length);
    assert.equal(follows,mode==="wrong"?0:ROUTES.length);
    assert.ok(rows.every(r=>r.kind===(mode==="good"?KIND.OK:KIND.APP_DEFECT)));
  }
});

test("a sourced price can be stale even when its age rounds to 48h",()=>{
  const now=Date.parse("2026-12-27T12:00:00Z"),limit=48*3600000;
  const row=age=>({priceSource:"aliexpress_api",price:5,priceCheckedAt:new Date(now-age).toISOString()});
  assert.equal(priceState(row(limit),now).state,"FRESH");
  for(const p of [row(-1),row(limit+1),{...row(0),price:Infinity},{...row(0),priceSource:"constructor"}])
    assert.notEqual(priceState(p,now).state,"FRESH");
  const rows=checkSnapshot({takenAt:row(-1).priceCheckedAt,keys:{"marketplace:products":[row(limit),row(limit+1)]}},now);
  assert.equal(rows.find(x=>x.name==="current prices").detail,"1/2 within 48h");
  assert.notEqual(rows.find(x=>x.name==="catalog copy fresh").kind,KIND.OK);
});

test("daily report exposes only a known failure class and never resends",()=>{
  for (const reason of ["no_api_key","resend_error_429","private@example.org"]) {
    const messages=[];
    const pass={ok:true};
    const log=x=>messages.push(x);
    verify("daily",{ok:true,cron:"daily",ran:[],payoutRun:pass,growthCycle:pass,siteCycle:pass,cloudCycle:pass,
      autonomousJobs:[],ownerReport:{ok:false,reason,detail:"secret"}},{error:log,warning:log,info:log,setFailed:log});
    assert.equal(messages.length,2);
    assert.equal(messages[0],"ownerReport incomplete: "+(reason.includes("@")?"delivery_failed":reason));
  }
});

test("only explicit editorial holds are exempt, a failed publish still fails the job", () => {
  for (const [row, failed] of [[{ok:false,held:"no_dupe"},false],[{ok:false},true],
    [{ok:false,held:"store_check_failed"},true],[{ok:false,held:"too_soon",error:"provider"},true]]) {
    let red=false;
    verify("light",{ok:true,cron:"light",due:{ok:true,ran:[row]},autonomousJobs:[]},
      {info(){},warning(){},error(){},setFailed(){red=true;}});
    assert.equal(red,failed);
  }
});
