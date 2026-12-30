import test from "node:test";
import assert from "node:assert/strict";
import {shelfRows,seasonalPlan,risingRows} from "../src/lib/growth/seasonalShelf.js";
import {seasonalShelf} from "../scripts/marketing/seasonal-shelf.mjs";
import {mkdtempSync,mkdirSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
const at="2026-12-30T06:00:00Z", now=Date.parse(at);
const item={id:"1005001234567",storeTitle:"מגפוני קרסול",price:75,currency:"ILS",orders:50,rating:95,checkedAt:at,buy:"https://s.click.aliexpress.com/e/_abcd",image:"https://ae01.alicdn.com/item.jpg"};
test("only recent, affordable, well rated AliExpress listings with real signals",()=>{
  assert.equal(shelfRows([item,item],now).length,1);
  for(const change of [{rating:94.99},{orders:49},{rating:101},{price:180.1},{price:0},{currency:"USD"},{image:"https://notalicdn.com/a"},{buy:"https://example.org"}])
    assert.equal(shelfRows([{...item,...change}],now).length,0);
  assert.equal(shelfRows([item],now+36*3600000).length,0);
  assert.equal(shelfRows([item],now-1).length,0);
  assert.equal(shelfRows([item],now)[0].reviews,null);
});
test("spare parts, pet clothes and mismatched shapes stay out",()=>{
  for(const storeTitle of ["מדבקת תיקון לסניקרס","מעיל עם כובע לכלבים","מגפוני קרסול לבובה","סוגר שרשרת לב","כיסוי למצלמת אבטחה"])
    assert.equal(shelfRows([{...item,storeTitle}],now).length,0);
  assert.equal(shelfRows([item],now,"hooded coat").length,0);
  assert.equal(shelfRows([{...item,storeTitle:"תיק כתף חדש"}],now,"flap shoulder bag").length,0);
});
test("actual weekly growth comes only from the dated open list",()=>{
  const feed={d:at.slice(0,10),at,open:[{...item,rate:97,link:item.buy,title:item.storeTitle,weekPct:14}]};
  assert.equal(risingRows(feed,now)[0].weekPct,14);
  assert.equal(risingRows(feed,now+37*3600000).length,0);
  feed.open[0].weekPct=0;
  assert.equal(risingRows(feed,now).length,0);
});
test("rotation uses the local season and keeps working when a supplier request fails",async()=>{
  assert.equal(seasonalPlan(now).season,0);
  assert.equal(seasonalPlan(Date.parse("2027-06-01")).season,2);
  assert.notDeepEqual(seasonalPlan(now).queries,seasonalPlan(now+86400000).queries);
  const dir=mkdtempSync(join(tmpdir(),"shelf-"));
  mkdirSync(join(dir,"radar"));
  await seasonalShelf(dir,{now,request:async url=>{
    if(!url.includes("hooded"))throw Error();
    return {ok:true,json:async()=>({ok:true,items:[{...item,weekPct:90,storeTitle:"מעיל עם כובע"}]})};
  }});
  const {rows}=JSON.parse(readFileSync(join(dir,"radar/seasonal.json")));
  assert.equal(rows.length,1);
  assert.equal(rows[0].weekPct,undefined);
});
import {pressPlan} from "../src/lib/growth/seasonalShelf.js";
test("recent style coverage requires two sources and a supported query",()=>{
  const row={look:"suede bag",d:"2026-12-28",outlets:2};
  assert.deepEqual(pressPlan({looks:[row,row,{...row,look:"red dress",outlets:1},{...row,look:"midi dress",d:"2026-12-01"},{...row,look:"secret"}]},now),[{query:"suede bag",d:row.d,outlets:2}]);
  assert.deepEqual(shelfRows([{...item,storeTitle:"נעלי סניקרס נמוכות לריצה"}],now,"black canvas sneakers women"),[]);
});
