// Read-only cross-check. All files come from the same publisher.
// For continuity pass a separately retained /early.json or compactBook export.
import { compactBook, compareBooks, commonDays, gapBounds } from "./radar-history.mjs";
import { buildRecords, recordsCsv, freshness } from "./radar-records.mjs";

const root="https://hen63165-dotcom.github.io/likelink/radar/";
const urls=Object.freeze({book:"https://likelink.ai/early.json",json:root+"radar-records.json",csv:root+"radar-records.csv"});

export async function verifySnapshot({book,json,csv,previous,includeArchive=false,now=new Date()}) {
  const current=compactBook(book);
  if(freshness(current.generatedAt,now)!=="recent") throw Error("outside_date_window");
  const data=await buildRecords(current);
  if(!data.checked_sheets || data.withheld_sheets || !data.records.length) throw Error("incomplete_source");
  // Require the published field and record order. Return rebuilt data only.
  if(JSON.stringify(json)!==JSON.stringify(data)) throw Error("json_mismatch");
  if(typeof csv!=="string" || csv.replace(/\r\n/g,"\n")!==recordsCsv(data).replace(/\r\n/g,"\n")) throw Error("csv_mismatch");
  let history=null;
  if(previous!==undefined){
    const diff=await compareBooks(previous,current);
    const overlap=diff.sheets.filter(s=>s.state!=="expired").length;
    if(diff.review || !overlap || diff.from===diff.to) throw Error("history_review");
    history={from:diff.from,overlap,unchanged:diff.unchanged,resolved:diff.resolved};
  }
  const horizons=[3,7,14].map(days=>{
    const comparison=commonDays(data,days);
    const all=["radar","rank","chance"].map(method=>{
      const rows=data.records.filter(r=>r.method===method && r.horizon_days===days);
      const totals={HIT:0,MISS:0,OPEN:0,UNREAD:0};
      for(const r of rows) totals[r.status]++;
      return {method,picks:rows.length,distinct:new Set(rows.map(r=>r.listing_id)).size,
        measured:totals.HIT+totals.MISS,...totals};
    });
    return {days,all,common_days:comparison,radar_minus_rank_pp:gapBounds(comparison)};
  });
  const receipt={version:"likelink-consistency/1",as_of:data.as_of,metric:data.metric,
    scope:"Internal consistency only. No independent timestamp, sales or profit verification.",
    files:urls,schema:data.schema,usage:"https://likelink.ai/radar-data#rights",
    checked_sheets:data.checked_sheets,sealed_dates:current.sheets.filter(s=>!s.opened).map(s=>s.d),
    records:data.records.length,history,horizons};
  return includeArchive ? {data,receipt,archive:current} : {data,receipt};
}

export async function loadVerifiedRadar({fetcher=globalThis.fetch,previous,includeArchive=false,now}={}) {
  const signal=AbortSignal.timeout(12000);
  const files=await Promise.all(Object.entries(urls).map(async ([key,url])=>{
    const res=await fetcher(url,{signal,credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store"});
    if(!res.ok) throw Error(key+"_unavailable");
    return [key,await (key==="csv"?res.text():res.json())];
  }));
  return verifySnapshot({...Object.fromEntries(files),previous,includeArchive,now});
}
