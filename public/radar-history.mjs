// Compare two independently retained public /early.json files. Neither the
// timestamp nor the shop's reported counts can be authenticated by this check.
import { buildRecords } from "./radar-records.mjs";

const days=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
const valid=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

export function compactBook(book) {
  if (!valid(book?.generatedAt) || !Array.isArray(book.sheets) || !book.sheets.length ||
      book.sheets.length>100 || book.kind!=="likelink-early-receipts/1") throw Error("invalid_book");
  const sheets=book.sheets.map(s=>{
    if (!valid(s.d) || !valid(s.opens) || days(s.opens,s.d)!==7 ||
        s.opened!==(s.opens<=book.generatedAt) || typeof s.sha256!=="string" ||
        !/^[a-f0-9]{64}$/.test(s.sha256)) throw Error("invalid_seal");
    const seal={d:s.d,opens:s.opens,opened:s.opened,sha256:s.sha256};
    // A closed sheet is only its public commitment. Never retain its rows.
    return s.opened ? {...seal,picks:s.picks,text:s.text,rows:s.rows} : seal;
  });
  return {kind:book.kind,generatedAt:book.generatedAt,rule:book.rule,sheets};
}

export async function compareBooks(saved,latest) {
  const prior=compactBook(saved), current=compactBook(latest);
  if (prior.generatedAt>current.generatedAt) throw Error("reversed_dates");
  const [old,now]=await Promise.all([buildRecords(prior),buildRecords(current)]);
  if (old.withheld_sheets || now.withheld_sheets) throw Error("incomplete_checks");
  const byDay=new Map(current.sheets.map(s=>[s.d,s]));
  const byId=new Map(now.records.map(r=>[r.id,r]));
  const sheets=[], changes=[];
  let unchanged=0, resolved=0, pending=0;
  for(const s of prior.sheets){
    const next=byDay.get(s.d);
    const state=!next ? (days(current.generatedAt,s.d)>60?"expired":"missing") :
      s.sha256!==next.sha256 ? "different" :
      !next.opened ? "waiting" : s.opened ? "same" : "revealed";
    sheets.push({day:s.d,state});
  }
  const comparable=new Set(sheets.filter(s=>s.state==="same").map(s=>s.day));
  const reading=r=>({status:r.status,observed_on:r.observed_on,orders:r.orders});
  for(const r of old.records){
    if(!comparable.has(r.selected_on)) continue;
    const next=byId.get(r.id);
    if (!next) throw Error("missing_record");
    if(r.status==="OPEN"){
      if(next.status==="OPEN") pending++;
      else resolved++;
    } else if(r.status!==next.status || r.orders!==next.orders || r.observed_on!==next.observed_on){
      changes.push({id:r.id,before:reading(r),after:reading(next)});
    } else unchanged++;
  }
  const review=changes.length>0 || sheets.some(s=>["missing","different"].includes(s.state));
  return {from:old.as_of,to:now.as_of,review,sheets,unchanged,changes,resolved,pending};
}

// Descriptive comparison only. Use identical completed days, leave unread
// observations in the denominator, and count each listing's first pick once.
export function commonDays(data,horizon){
  const methods=["radar","rank","chance"], groups=new Map();
  for(const r of data.records){
    if(r.horizon_days!==horizon) continue;
    if(!groups.has(r.selected_on))groups.set(r.selected_on,[]);
    groups.get(r.selected_on).push(r);
  }
  const complete=[...groups.keys()].sort().filter(day=>{
    const rows=groups.get(day);
    return methods.every(m=>rows.some(r=>r.method===m)) && rows.every(r=>r.status!=="OPEN");
  });
  const all=complete.flatMap(d=>groups.get(d));
  const hits=rows=>rows.filter(r=>r.status==="HIT").length;
  const results=methods.map(method=>{
    const rows=all.filter(r=>r.method===method),first=new Map();
    for(const r of rows) if(!first.has(r.listing_id)) first.set(r.listing_id,r);
    return {method,picks:rows.length,hits:hits(rows),missing:rows.filter(r=>r.status==="UNREAD").length,
      distinct:first.size,firstHits:hits([...first.values()])};
  });
  return {horizon,complete,excluded:groups.size-complete.length,results};
}

// Extreme outcomes for missing observations, not a confidence interval.
export function gapBounds({results}) {
  const a=results.find(r=>r.method==="radar"), b=results.find(r=>r.method==="rank");
  if(!a?.picks || !b?.picks) return null;
  return {
    low:100*(a.hits/a.picks-(b.hits+b.missing)/b.picks),
    high:100*((a.hits+a.missing)/a.picks-b.hits/b.picks)
  };
}
