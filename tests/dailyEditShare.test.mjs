import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { buildDailyEditShare, usableDailyEditShare } from "../src/lib/v2/dailyEditShare.js";
import { dailyEditBlock, writeDailyDrop } from "../scripts/marketing/daily-drop.mjs";
import { evidenceDay } from "../src/lib/growth/dailyTrendEvidence.js";

const now = Date.parse("2026-12-18T10:00:00Z"); // Friday noon in Israel
const owner = {id:"owner",slug:"alyostyle"};
const image = "https://ae-pic-a1.aliexpress-media.com/kf/real.jpg";
const item = {id:"ae-1005001234567",aliexpressId:"1005001234567",title:"תיק יד ארוג לנשים",kind:"bags",category:"Fashion",status:"approved",marketerId:"owner",affiliateUrl:"https://s.click.aliexpress.com/e/_own",image,price:20,currency:"ILS",priceSource:"aliexpress_api",priceCheckedAt:new Date(now-60000).toISOString(),createdAt:now-60000,importSource:"aliexpress-trend-board",dailyTrendEvidence:{source:"trend_shelf",itemId:"1005001234567",day:evidenceDay(now),satisfactionFloor:95,rising:true,orders30d:600,weeklyRisePct:25,photoScreened:true,screenedImages:[image],compared:3,medianILS:30,readPriceILS:20}};
const doc = (products = [item],marketers = [owner]) => ({keys:{"marketplace:products":products,"marketplace:marketers":marketers}});

test("one verified item prepares bilingual posts to the attributed site and never claims a send", () => {
  const kit = buildDailyEditShare(doc(),[item],{now});
  assert.equal(kit.status,"PREPARED");
  assert.equal(kit.delivery,"NOT_SENT");
  assert.equal(kit.picks.length,1);
  assert.equal(kit.validUntil,"2026-12-18T13:00:00.000Z");
  for (const [network,p] of Object.entries(kit.picks[0].posts)) {
    assert.equal(p.status,"PREPARED_NOT_SENT");
    assert.match(p.he,/^#פרסומת/);
    assert.match(p.en,/^#ad/);
    assert.match(p.he,/33% מתחת לחציון/);
    assert.match(p.he,/600 הזמנות ב־30 יום/);
    assert.match(p.en,/estimated weekly growth \+25.0%/);
    const url = new URL(p.url);
    assert.equal(url.origin,"https://likelink.ai");
    assert.equal(url.pathname,"/p/"+item.id);
    assert.equal(url.searchParams.get("utm_source"),network);
    assert.equal(url.searchParams.get("ref"),"owner");
    assert.ok(!p.he.includes(item.affiliateUrl));
    assert.ok(!p.en.includes(item.affiliateUrl));
  }
  assert.ok(usableDailyEditShare(kit,now));
  assert.ok(!usableDailyEditShare(kit,now-1));
  assert.ok(!usableDailyEditShare(kit,Date.parse(kit.validUntil)));
  assert.ok(!usableDailyEditShare(kit,now+3*86400000));
  const html = dailyEditBlock(kit);
  assert.match(html,/לא נשלחו/);
  assert.match(html,/data-verified-until/);
  assert.match(html,/WhatsApp · English/);
});

test("unread, ambiguous, stale or changed catalog data never creates marketable copy", () => {
  const opts = {now};
  for (const [data,live,status] of [
    [null,[item],"EVIDENCE_UNAVAILABLE"],
    [doc([item],[]),[item],"OWNER_UNVERIFIED"],
    [doc([item],[owner,{id:"x",slug:"alyostyle"}]),[item],"OWNER_UNVERIFIED"],
    [doc([{...item,dailyTrendEvidence:null}]),[item],"NO_VERIFIED_PICKS"],
    [doc(),[{...item,price:1}],"NO_VERIFIED_PICKS"],
    [doc(),[{...item,affiliateUrl:"https://s.click.aliexpress.com/e/_other"}],"NO_VERIFIED_PICKS"],
    [doc(),[{...item,image:"https://ae-pic-a1.aliexpress-media.com/kf/not-checked.jpg"}],"NO_VERIFIED_PICKS"]
  ]) {
    const kit = buildDailyEditShare(data,live,opts);
    assert.equal(kit.status,status);
    assert.equal(kit.picks.length,0);
    assert.equal(kit.delivery,"NOT_SENT");
    assert.doesNotMatch(dailyEditBlock(kit),/<textarea/);
  }
  const quiet = buildDailyEditShare(doc(),[item],{now:Date.parse("2026-12-18T13:00:00Z")});
  assert.equal(quiet.status,"QUIET_HOURS");
  assert.deepEqual(quiet.picks,[]);
});

test("existing drop builds an explicit verified artifact even without reels or network access", async () => {
  const dist = mkdtempSync(join(tmpdir(),"ll-edit-drop-"));
  try {
    const absent = await writeDailyDrop({dist,now,fetchImpl:async()=>{throw Error("network prohibited")}});
    assert.equal(absent.dailyEdit,"EVIDENCE_UNAVAILABLE");
    assert.equal(JSON.parse(readFileSync(join(dist,"drop","verified.json"),"utf8")).delivery,"NOT_SENT");
    mkdirSync(join(dist,"snapshot"));
    const actual = readFileSync(new URL("../public/snapshot/kv.json",import.meta.url),"utf8");
    writeFileSync(join(dist,"snapshot","kv.json"),actual);
    const result = await writeDailyDrop({dist,now,fetchImpl:async()=>{throw Error("network prohibited")}});
    const verified = JSON.parse(readFileSync(join(dist,"drop","verified.json"),"utf8"));
    assert.equal(result.dailyEdit,verified.status);
    assert.equal(verified.delivery,"NOT_SENT");
  } finally {rmSync(dist,{recursive:true,force:true})}
});
