import { readFileSync,writeFileSync } from "node:fs";
import { join } from "node:path";
import { seasonalPlan, pressPlan, shelfRows, risingRows } from "../../src/lib/growth/seasonalShelf.js";

// Precompute once per public refresh. A shopper opening the page spends no search quota.
export async function seasonalShelf(dist,{now=Date.now(),request=fetch}={}){
  const {queries}=seasonalPlan(now);
  const rows=[];
  let feed;
  try {feed=JSON.parse(readFileSync(join(dist,"radar/open-list.json"),"utf8"));} catch { /* optional */ }
  let press=[];
  try {press=pressPlan(JSON.parse(readFileSync(join(dist,"radar/dupe.json"),"utf8")),now);}catch { /* press is optional */ }
  const rising=risingRows(feed,now);
  const signal=AbortSignal.timeout(18000);
  await Promise.all([...new Set([...queries,...press.map(x=>x.query)])].map(async query=>{
    try{
      const res=await request("https://likelink.ai/api/store?mode=magic&compare=1&q="+encodeURIComponent(query),{signal});
      if(!res.ok)throw Error();
      const data=await res.json();
      if(!data?.ok)throw Error();
      const results=shelfRows(data.items,now+Math.min(18000,Math.max(0,Date.now()-now)),query);
      for(const {style,weekPct,...x} of results.slice(0,3)) rows.push({...x,query});
    }catch{console.warn("seasonal search unavailable",query)}
  }));
  writeFileSync(join(dist,"radar/seasonal.json"), JSON.stringify({at:new Date(now).toISOString(),press,rows}));
  console.log("seasonal shortlist",rows.length,"rising",rising.length);
}
