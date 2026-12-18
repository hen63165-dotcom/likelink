import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dailyPricePool } from "../scripts/catalog/daily-price-pool.mjs";
import { readOrder, choose, chooseDupes, SHELF } from "../scripts/catalog/shelf-pick.mjs";
import { dailyShelfReceipts } from "../scripts/catalog/daily-trend-evidence.mjs";
import { addItems } from "../scripts/catalog/trend-finder.mjs";
import { dailyDiscount, checkedDailyTrend } from "../src/lib/growth/dailyTrendEvidence.js";
import { writeDailyDrop } from "../scripts/marketing/daily-drop.mjs";
import { snapshotDailyEditData, resetSnapshotForTests, snapshotGet, servedFromSnapshot } from "../src/lib/catalogSnapshot.js";

const now = Date.parse("2026-12-18T10:00:00Z");
const at = new Date(now).toISOString();
function row(i, price, rise) {
  const id = String(1005001234500+i);
  return { id, price, rise, orders: 600, positive: 97, look: "woven-bag", currency: "ILS",
    title: "Woven handbag", image: "https://ae-pic-a1.aliexpress-media.com/kf/" + id + ".jpg",
    screen: { clean: true, marks: "checked" } };
}
const [best, fast, other] = [row(1,20,30), row(2,30,60), row(3,40,15)];
const pool = [best, fast, other];
const compare = dailyPricePool(pool);
const receipts = (picks, rows = pool, time = now) => dailyShelfReceipts({ at, picks: rows }, picks, {now:time});

test("one contested slot favours a qualifying price, never weakens exclusions or adds slots", () => {
  assert.equal(choose(pool)[0], fast);
  assert.deepEqual(choose(pool,{compare}), [best]);
  assert.equal(readOrder(pool,{compare})[0], best);
  assert.equal(chooseDupes(pool.slice(0,2),{compare})[0].id,best.id);
  assert.deepEqual(choose(pool,{compare,withText:new Set([best.id])}),[fast]);
  assert.deepEqual(choose(pool,{compare,onSite:new Set([best.id])}),[fast]);
  assert.equal(readOrder(Array(32).fill(pool).flat(),{compare}).length,SHELF.marketReads);
  assert.equal(choose([best,{...best,look:"second-bag"}],{compare}).length,1);
});

test("a cheap listing needs three distinct, consistent high quality shekel prices", () => {
  assert.deepEqual(compare(best),{compared:3,medianILS:30});
  for (const changes of [{orders:299},{orders:null},{positive:94},{currency:"USD"},{currency:null},
    {price:"80"},{price:0},{price:Infinity},{price:30.055},{look:"boots"},{id:best.id}]) {
    assert.equal(receipts([best],[best,fast,{...other,...changes}]).size,0,JSON.stringify(changes));
  }
  assert.equal(receipts([best],[...pool,fast]).get(best.id).compared,3);
  assert.equal(receipts([best],[...pool,{...fast,price:100}]).size,0);
  assert.equal(receipts([best],[...pool,{...best,positive:100}]).size,0);
  assert.equal(receipts([best],[...pool,{...best,currency:"USD"}]).size,0);
  assert.equal(receipts([best],[{...best,currency:"USD"},...pool]).size,0);
});

test("wrong candidate facts, missing logo check, duplicate picks and future times cannot earn receipts", () => {
  for (const delta of [{orders:700},{positive:98},{rise:9.9},{lane:"dupe",rise:19},
    {screen:{clean:true,marks:"unavailable"}},{screen:{clean:true}},{image:other.image}]) {
    assert.equal(receipts([{...best,...delta}]).size,0,JSON.stringify(delta));
  }
  assert.equal(receipts([best,best]).size,0);
  assert.equal(receipts([best],pool,now-1).size,0);
  assert.equal(receipts([best],[{...best,currency:"USD"},fast,other]).size,0);
});

test("the price boundary is exact, including an even sample with a half-agora midpoint", () => {
  assert.equal(dailyDiscount(9.09,10.10),true);
  assert.equal(dailyDiscount(9.10,10.10),false);
  assert.equal(dailyDiscount(0.001,10),false);
  const a=row(1,9.09,25);
  assert.equal(dailyPricePool([a,row(2,10.09),row(3,10.1),other])(a),null);
});

test("daily proof recovers after a failed read and revalidates across midnight without replacing the fallback", async () => {
  resetSnapshotForTests();
  let calls=0;
  const fetchImpl = async (url,options) => {
    assert.match(url,/snapshot\/kv\.json$/);
    assert.equal(options.cache,"no-cache");
    if (++calls === 1) throw Error("offline");
    return {ok:true,json:async()=>({keys:{"marketplace:products":[{id:String(calls)}],"marketplace:marketers":[]}})};
  };
  const start=Date.parse("2026-12-18T21:57:00Z");
  const read = ms => snapshotDailyEditData({now:start+ms,fetchImpl});
  try {
    assert.equal((await read(0)).available,false);
    assert.equal((await read(59_999)).available,false);
    assert.equal(calls,1);
    const both = await Promise.all([read(60_000),read(60_000)]);
    assert.deepEqual(both.map(x=>x.products[0].id),["2","2"]);
    assert.equal((await read(179_999)).products[0].id,"2");
    assert.equal((await read(180_000)).products[0].id,"3");
    assert.equal((await read(1_980_000)).products[0].id,"4");
    assert.equal(calls,4);
    assert.equal(servedFromSnapshot("marketplace:products"),false);
    assert.equal(await snapshotGet("marketplace:products",{fetchImpl}),null);
  } finally { resetSnapshotForTests(); }
});

test("offline rehearsal from local shelf artifacts through real import, public graph and dated share kit", async () => {
  const dir=mkdtempSync(join(tmpdir(),"shelf-bridge-"));
  const put=(path,x)=>writeFileSync(path,JSON.stringify(x));
  const get=path=>JSON.parse(readFileSync(path,"utf8"));
  try {
    for (const part of ["snapshot","looks"]) mkdirSync(join(dir,part));
    const snapshot=join(dir,"snapshot","kv.json");
    const env={RUNNER_TEMP:dir,SHELF_OUT:join(dir,"picks.json"),GITHUB_REF:"refs/heads/main",
      GITHUB_WORKFLOW:"Trend shelf",ALIEXPRESS_APP_KEY:"mock",ALIEXPRESS_APP_SECRET:"mock",ALIEXPRESS_TRACKING_ID:"mock"};
    put(snapshot,{keys:{"marketplace:products":[],"marketplace:marketers":[{slug:"alyostyle",id:"owner",name:"Owner"}]}});
    put(join(dir,"looks","candidates.json"),{at,picks:pool});
    const selected=choose(pool,{compare});
    put(env.SHELF_OUT,selected);
    const detail={product_id:best.id,product_title:"תיק יד ארוג לנשים",evaluate_rate:"97%",lastest_volume:600,
      target_sale_price:"20",target_sale_price_currency:"ILS",product_main_image_url:best.image,
      first_level_category_name:"Bags",promotion_link:"https://s.click.aliexpress.com/e/_fixture"};
    let mocks=0;
    const fetchImpl=async()=>{
      mocks++;
      return Response.json({aliexpress_affiliate_productdetail_get_response:{resp_result:{resp_code:200,result:{products:{product:[detail]}}}}});
    };
    const result=await addItems(selected.map(c=>c.id),{env,snapshot,now,fetchImpl});
    assert.equal(mocks,1);
    assert.equal(result.dailyEvidence?.stamped,1,JSON.stringify(result));
    const product=get(snapshot).keys["marketplace:products"][0];
    assert.ok(checkedDailyTrend(product,now));
    assert.equal(checkedDailyTrend(product,now+86400000),null);
    const emit=async time=>{
      await writeDailyDrop({dist:dir,now:time,fetchImpl:async()=>assert.fail("unexpected provider")});
      return [get(join(dir,"drop","daily-catalog.json")),get(join(dir,"drop","verified.json"))];
    };
    const [catalog,kit]=await emit(now);
    assert.equal(catalog.verified,1,JSON.stringify(catalog.rejected));
    assert.equal(kit.delivery,"NOT_SENT");
    assert.equal(kit.status,"PREPARED");
    for (const net of ["telegram","whatsapp"]) {
      const post=kit.picks[0].posts[net];
      const u=new URL(post.url);
      assert.equal(u.searchParams.get("ref"),"owner");
      assert.equal(u.searchParams.get("utm_source"),net);
      assert.equal(u.pathname,"/p/"+product.id);
      assert.equal(post.status,"PREPARED_NOT_SENT");
      assert.ok(post.he.includes(post.url) && post.en.includes(post.url));
    }
    assert.equal((await emit(Date.parse("2026-12-18T13:00:00Z")))[1].status,"QUIET_HOURS");
    const [next,tomorrow]=await emit(now+86400000);
    assert.equal(next.verified,0);
    assert.equal(tomorrow.picks.length,0);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
