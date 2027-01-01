// Local processing for approved consumers. No upload, storage or analytics.
// Keep the prior archive independently. A digest is not a third-party timestamp.
import {buildRecords} from "./radar-records.mjs";
import {compactBook} from "./radar-history.mjs";
import {loadVerifiedRadar,verifySnapshot} from "./radar-integrity.mjs";

const version="likelink-changes/1";
async function fingerprint(data){
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  const hash=await crypto.subtle.digest("SHA-256",bytes);
  return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,"0")).join("");
}

async function changes({data,receipt,archive},previous){
  if(!receipt.history) throw Error("previous_required");
  const old=await buildRecords(previous);
  if(!old.checked_sheets || !old.records.length) throw Error("empty_baseline");
  const dates=new Set(archive.sheets.map(s=>s.d));
  for(let t=Date.parse(previous.generatedAt)+86400000;t<=Date.parse(data.as_of);t+=86400000){
    if(!dates.has(new Date(t).toISOString().slice(0,10))) throw Error("missing_day");
  }
  const priorDates=new Set(previous.sheets.map(s=>s.d));
  const before=new Map(old.records.map(r=>[r.id,r]));
  const added=[],resolved=[],matched=new Set(),firstSeen=new Set();
  for(const row of data.records){
    const prior=before.get(row.id);
    if(!prior){
      added.push(row);
      // compareBooks already checked the prior sheet fingerprint.
      (priorDates.has(row.selected_on)?matched:firstSeen).add(row.selected_on);
    }else{
      if(prior.status==="OPEN" && row.status!=="OPEN") resolved.push(row);
      before.delete(row.id);
    }
  }
  const {records,...header}=data;
  const delta={version,from:old.as_of,header,
    base_sha256:await fingerprint(old),target_sha256:await fingerprint(data),
    matched_prior_seals:[...matched],first_seen_dates:[...firstSeen],
    added,resolved,expired:[...before.keys()],
    usage:receipt.usage,scope:receipt.scope};
  // Refuse delivery unless the outgoing batch actually rebuilds the verified target.
  await applyChanges(old,delta);
  return {delta,archive,receipt};
}

// Offline verification with a caller-retained source and both published exports.
export async function compareExports({previous,...files}){
  const prior=compactBook(previous);
  return changes(await verifySnapshot({...files,previous:prior,includeArchive:true}),prior);
}

// Initial sync returns full data and archive. Later syncs return changes and archive.
// All three current files are fetched and verified locally on every sync.
export async function syncRadar({previous,fetcher,now}={}){
  const prior=previous===undefined?undefined:compactBook(previous);
  const verified=await loadVerifiedRadar({fetcher,now,previous:prior,includeArchive:true});
  return prior?changes(verified,prior):verified;
}

// Only apply a locally verified delta. A downloaded digest alone cannot prove origin.
export async function applyChanges(base,delta){
  if(delta.version!==version || delta.from!==base.as_of || delta.header.as_of<=base.as_of ||
     await fingerprint(base)!==delta.base_sha256) throw Error("wrong_baseline");
  const rows=new Map(base.records.map(r=>[r.id,r]));
  const touched=new Set();
  for(const id of delta.expired){
    const row=rows.get(id);
    if(!row || !(Date.parse(delta.header.as_of)-Date.parse(row.selected_on)>60*86400000))
      throw Error("unexpected_expiry");
    rows.delete(id);
    touched.add(id);
  }
  for(const r of delta.added){
    if(touched.has(r.id) || rows.has(r.id)) throw Error("duplicate_record");
    rows.set(r.id,r);
    touched.add(r.id);
  }
  for(const r of delta.resolved){
    if(touched.has(r.id) || rows.get(r.id)?.status!=="OPEN" || !["HIT","MISS","UNREAD"].includes(r.status)) throw Error("unexpected_change");
    rows.set(r.id,r);
  }
  const next={...delta.header,records:[...rows.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)};
  if(await fingerprint(next)!==delta.target_sha256) throw Error("target_mismatch");
  return next;
}

// Include every radar pick from the latest OPENED sheet, even on a quiet day.
// "First" is scoped to this export, never to the market or public release time.
export function latestReview({data,archive}){
  const sheet=archive.sheets.filter(s=>s.opened).map(s=>s.d).sort().at(-1);
  const opened=archive.sheets.find(s=>s.d===sheet)?.opens;
  if(!opened || archive.generatedAt!==data.as_of) throw Error("wrong_archive");
  const picks=data.records.filter(r=>r.selected_on===sheet && r.method==="radar" && r.horizon_days===3);
  return {sheet,opened,items:picks.map(p=>{
    const rows=data.records.filter(r=>r.listing_id===p.listing_id);
    const first=m=>rows.filter(r=>r.method===m).map(r=>r.selected_on).sort()[0]??null;
    const radar=first("radar"),rank=first("rank");
    const outcomes=rows.filter(r=>r.method==="radar" && r.selected_on===sheet)
      .sort((a,b)=>a.horizon_days-b.horizon_days)
      .map(({horizon_days,target_pct,status,observed_on,orders})=>({horizon_days,target_pct,status,observed_on,orders}));
    return {listing_id:p.listing_id,base_orders:p.base_orders,first_radar:radar,first_rank:rank,
      lead_days:rank===null?null:(Date.parse(rank)-Date.parse(radar))/86400000,outcomes};
  })};
}
