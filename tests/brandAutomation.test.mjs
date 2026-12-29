import test from "node:test";
import assert from "node:assert/strict";
import { styleTitle, sellerLabel } from "../src/lib/styleNames.js";
import { stylePosts, pressIdeas } from "../src/lib/growth/styleEditKit.js";
import { photoCurrent } from "../src/lib/growth/channelPhotoAge.js";
import { waPost } from "../src/lib/growth/whatsappKit.js";
import { editorialTitle } from "../src/lib/v2/editorial.js";
import { sendKit } from "../scripts/marketing/wa-telegram.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const now=Date.parse("2026-12-29T10:00Z");
const hour=3600000;
const iso=h=>new Date(now-h*hour).toISOString();
const p={title:"טייץ קרוסובר מתרחב במותן גבוהה",id:"ae-100500000000001",image:"https://ae01.alicdn.com/a.jpg",images:["https://ae01.alicdn.com/b.jpg"],status:"approved",priceSource:"aliexpress_api",price:42,priceCheckedAt:iso(12),affiliateUrl:"https://s.click.aliexpress.com/e/_abc"};
test("product names read naturally across cards and posts and preserve seller attribution",()=>{
  const w={...p,title:"שעון· נירוסטה",storeTitle:"PAGANI DESIGN שעון אוטומטי"};
  assert.equal(styleTitle(w),"שעון יד אוטומטי");
  assert.equal(sellerLabel(w),"Pagani Design");
  assert.equal(editorialTitle(w),waPost(w,{now}).text.split("\n")[0]);
  assert.equal(sellerLabel({...w,storeTitle:"PAGANI DESIGN inspired watch"}),"");
  assert.equal(sellerLabel({...w,storeTitle:"Alo Yoga style leggings"}),"");
  assert.equal(styleTitle({title:"שרשרת · נירוסטה · תליון · לב"}),"שרשרת עם תליון לב");
});
test("teaser day gets dated shop styles without inventing demand or publishing to Telegram",async()=>{
  const posts=stylePosts([p,p],[],now);
  assert.equal(posts.length,1);
  assert.equal(posts[0].why,"style");
  assert.equal(stylePosts([p],posts,now).length,0);
  for(const changes of [{priceCheckedAt:iso(49)},{priceCheckedAt:iso(-1)},{images:[]},{status:"hidden"},{storeTitle:"UGG boots"}])
    assert.equal(stylePosts([{...p,...changes}],[],now).length,0);
  let reads=0;
  const result=await sendKit(mkdtempSync(join(tmpdir(),"shop-")), {now,env:{},fetchImpl:async()=>{
    reads++;
    return {ok:true,json:async()=>({day:"20261229",posts:[{...posts[0],file:"a.jpg"}]})};
  }});
  assert.equal(result.state,"NOTHING_NEW");
  assert.equal(reads,1);
});
test("recent fashion press searches require multiple sources",()=>{
  const row={look:"red dress",outlets:2,d:"2026-12-28"};
  assert.deepEqual(pressIdeas({looks:[row,row,{...row,look:"suede bag",outlets:1},{...row,look:"midi dress",d:"2026-12-01"}]},now),[{name:"שמלה אדומה",date:row.d,outlets:2}]);
});
test("temporary photo failures expire before editorial refusals and clean galleries",()=>{
  assert.ok(photoCurrent({at:iso(1),reason:"photo_unread"},now));
  assert.ok(!photoCurrent({at:iso(3),reason:"photo_unread"},now));
  assert.ok(photoCurrent({at:iso(3),reason:"banner"},now));
  assert.ok(!photoCurrent({at:iso(25),reason:"banner"},now));
  assert.ok(photoCurrent({at:iso(25),url:p.image},now));
  assert.ok(!photoCurrent({at:iso(24*14),url:p.image},now));
});

import { observeSignals,recentSignals } from "../radar-dupe/lib/namedSignals.js";
import { fashionBrand } from "../src/lib/styleNames.js";
import { findCheck } from "../src/lib/growth/findOnAli.js";
test("a direct brand mention is allowed without accepting imitations or missing data",()=>{
  const listing={product_title:"adidas Samba sneakers",target_sale_price:"155",target_sale_price_currency:"ILS",lastest_volume:2000,evaluate_rate:"99%",promotion_link:p.affiliateUrl,product_main_image_url:p.image};
  assert.equal(fashionBrand(listing.product_title),"adidas");
  assert.equal(findCheck(listing),"");
  assert.equal(findCheck({...listing,product_title:"adidas replica sneakers"}),"brand_name");
  assert.equal(findCheck({...listing,promotion_link:""}),"no_own_link");
});
test("press detection needs specific details and a dated source, never backdates or doubles a mention",()=>{
  const row={text:"COS Studio flap bag",published:iso(5),url:"https://news.test/story"};
  const observe=(text,prev={},at=iso(0))=>observeSignals(prev,[{...row,text}],"news","https://news.test",at);
  assert.deepEqual(recentSignals(observe("COS black bag"),now),[]);
  assert.deepEqual(recentSignals(observe("COS handbag. Studio flap bag"),now),[]);
  assert.deepEqual(observe("white watch"),{});
  assert.equal(recentSignals(observe("Delulu Watch"),now)[0].brand,"Delulu Watch");
  const first=observe(row.text,{},iso(1));
  const [record]=recentSignals(observe(row.text,first),now);
  assert.equal(record.firstSeen,iso(1));
  assert.equal(record.sources.length,1);
  assert.equal(recentSignals(first,now+7*24*hour).length,0);
  assert.deepEqual(observeSignals({},[row],"other","https://other.test",iso(0)),{});
});
test("broader category mentions require different domains and remain separate from specific models",()=>{
  const read=(prev,host)=>observeSignals(prev,[{text:"Zara quilted jacket",url:"https://"+host+"/news",published:iso(4)}],host,"https://"+host,iso(0));
  const first=read({},"a.test");
  assert.deepEqual(recentSignals(first,now),[]);
  assert.deepEqual(recentSignals(read(first,"a.test"),now),[]);
  const [row]=recentSignals(read(first,"b.test"),now);
  assert.equal(row.level,"category");
  assert.equal(row.model,"");
});
test("specialist watch announcements need an explicit launch and a recent source",()=>{
  const st={text:"Introducing: The Example Horizon",headline:"Introducing: The Example Horizon",published:iso(2),url:"https://news.test/story"};
  assert.deepEqual(observeSignals({},[st],"other","https://news.test",iso(0)),{});
  const [signal]=recentSignals(observeSignals({},[st],"fratello","https://news.test",iso(0)),now);
  assert.equal(signal.brand,"Example Horizon");
  assert.equal(signal.level,"debut");
});
