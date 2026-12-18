import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { buildDailyEditShare, usableDailyEditShare } from "../src/lib/v2/dailyEditShare.js";
import { dailyEditBlock, writeDailyDrop, verifiedSharePage } from "../scripts/marketing/daily-drop.mjs";
import { Script } from "node:vm";
import { kitPage } from "../scripts/marketing/whatsapp-kit.mjs";
import { evidenceDay } from "../src/lib/growth/dailyTrendEvidence.js";

// Extract the single plain inline script from our own generated fixture only.
function inlineScript(html) {
  const matches = [...html.matchAll(/<script\s*>([\s\S]*?)<\/script\s*>/gi)];
  assert.equal(matches.length, 1, "expected one inline script in the share page");
  return matches[0][1];
}

test("share fixture accepts mixed-case tags and rejects ambiguous scripts", () => {
  assert.equal(inlineScript("<SCRIPT>main()</sCrIpT>"), "main()");
  assert.throws(() => inlineScript("<script>a()</script><SCRIPT>b()</SCRIPT>"));
  assert.throws(() => inlineScript("<script src='external.js'></script>"));
});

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
    if(network==="x"){
      assert.ok([...p.he].length<=280 && [...p.en].length<=280);
      assert.match(p.he,/₪20.00/);assert.match(p.en,/ILS 20.00/);
    }else{
      assert.match(p.he,/600 הזמנות ב־30 יום/);
      assert.match(p.en,/estimated weekly growth \+25.0%/);
    }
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
    assert.match(readFileSync(join(dist,"drop","verified.html"),"utf8"),/עותק הראיות אינו זמין/);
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

test("standalone verified sharing covers every channel and the WhatsApp kit links only to a built page", () => {
  const kit=buildDailyEditShare(doc(),[item],{now});
  const html=verifiedSharePage(kit);
  for(const label of ["Telegram","WhatsApp","Facebook","Instagram","Pinterest","Google Business","X","Threads","TikTok","YouTube"]) {
    assert.ok(html.includes(label+" · עברית"));
    assert.ok(html.includes(label+" · English"));
  }
  assert.equal((html.match(/class="verified-copy" disabled/g)||[]).length,20);
  assert.equal((html.match(/class="verified-open"/g)||[]).length,4);
  assert.match(html,/data-verified-from=/);
  assert.match(html,/data-verified-until=/);
  assert.doesNotThrow(()=>new Script(inlineScript(html)));
  assert.match(kitPage({day:"20261218",posts:[]},{verifiedPage:true}),/\.\.\/drop\/verified\.html/);
  assert.doesNotMatch(kitPage({day:"20261218",posts:[]}),/verified\.html/);
});

test("the built share controls report real copy success and reject expired clicks", async () => {
  const kit=buildDailyEditShare(doc(),[item],{now}), html=verifiedSharePage(kit);
  const js=inlineScript(html);
  let time=now, reject=false, copyCalls=0, opened=[];
  const status={textContent:""}, copyStatus={textContent:""}, text={value:kit.picks[0].posts.whatsapp.he, select(){}};
  const field={querySelector(sel){return sel==="textarea"?text:copyStatus}};
  const handlers={};
  const button=(name,extra={})=>({ ...extra, disabled:true, addEventListener(ev,fn){handlers[name]=fn}, closest(){return field}});
  const copy=button("copy"), share=button("share",{dataset:{shareUrl:"https://wa.me/?text=test"}});
  const root={dataset:{verifiedFrom:kit.generatedAt,verifiedUntil:kit.validUntil},querySelector(){return status},querySelectorAll(sel){
    return sel===".verified-copy"?[copy]:sel===".verified-open"?[share]:sel===".verified-gallery img"?[]:[copy,share,text];
  }};
  const context={Date:class extends Date{static now(){return time}},document:{querySelector(){return root},addEventListener(){},execCommand(){return false}},
    navigator:{clipboard:{async writeText(){copyCalls++;if(reject)throw Error("denied")}}},location:{assign(u){opened.push(u)}},setInterval(){}};
  new Script(js).runInNewContext(context);
  assert.equal(copy.disabled,false);
  await handlers.copy();assert.equal(copyCalls,1);assert.match(copyStatus.textContent,/הועתק/);
  reject=true;await handlers.copy();assert.match(copyStatus.textContent,/לא אושרה/);
  handlers.share();assert.equal(opened.length,1);
  time=Date.parse(kit.validUntil);await handlers.copy();handlers.share();
  assert.equal(copyCalls,2);assert.equal(opened.length,1);assert.equal(copy.disabled,true);assert.equal(share.disabled,true);
});

test("the built share gallery reflows after photo errors, promotes the surviving alt, and hides empty galleries",()=>{
  const kit=buildDailyEditShare(doc(),[item],{now}),html=verifiedSharePage(kit);
  const js=inlineScript(html);
  const remaining=[];
  const gallery={dataset:{count:"3"},querySelectorAll(){return remaining}};
  const photo=(alt,broken=false)=>({alt,complete:broken,naturalWidth:broken?0:300,closest(){return remaining.includes(this)?gallery:null},addEventListener(_event,fn){this.fail=fn},remove(){remaining.splice(remaining.indexOf(this),1)}});
  const first=photo("תמונה אמיתית",true),second=photo(""),third=photo("");
  remaining.push(first,second,third);
  const status={textContent:""};
  const root={dataset:{verifiedFrom:kit.generatedAt,verifiedUntil:kit.validUntil},querySelector(){return status},querySelectorAll(sel){return sel===".verified-gallery img"?[...remaining]:[]}};
  new Script(js).runInNewContext({Date:class extends Date{static now(){return now}},document:{querySelector(){return root},addEventListener(){}},setInterval(){}});
  assert.equal(gallery.dataset.count,"2");assert.equal(second.alt,"תמונה אמיתית");
  second.fail();assert.equal(gallery.dataset.count,"1");assert.equal(third.alt,"תמונה אמיתית");
  third.fail();assert.equal(gallery.dataset.count,"0");assert.equal(remaining.length,0);
  assert.match(html,/\.verified-gallery\[data-count="0"\]\{display:none\}/);
});
