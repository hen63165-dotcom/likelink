// Private Studio evidence from the existing shared click and sale records.
// No network of its own, no guessed sales, no ratios from unpaired events.
import { evidenceDay } from "../growth/dailyTrendEvidence.js";
import { readDailyCampaign } from "./dailyCampaign.js";

const DAY=86_400_000;
export const emptyRecordedRead = () => ({ source:"unavailable", rows:null, readAt:null, snapshotAt:null });

// The provider uses this in place of its existing two reads. Do not turn a
// missing/failed/malformed read into a successful empty array.
export async function readRecordedRows(storage,key,{localRuntime=false,snapshotAt=()=>null,clock=Date.now}={}) {
  try {
    const result=await storage.get(key,true);
    if (!result || typeof result.value !== "string") return emptyRecordedRead();
    const rows=JSON.parse(result.value);
    if (!Array.isArray(rows)) return emptyRecordedRead();
    return {source:result.snapshot ? "snapshot" : localRuntime ? "local" : "shared",
      rows,readAt:clock(),snapshotAt:result.snapshot ? snapshotAt() : null};
  } catch { return emptyRecordedRead(); }
}

export function readFromCopy(doc,key,now=Date.now()) {
  const rows=doc?.keys?.[key];
  return Array.isArray(rows) ? {source:"snapshot",rows,readAt:now,snapshotAt:doc.takenAt ?? null} : emptyRecordedRead();
}

const nonempty = v => typeof v === "string" && v.trim().length>0;
const timestamp = v => typeof v === "number" && Number.isSafeInteger(v) && v>=0 ? v : null;
function timeframe(read,now) {
  if (!Array.isArray(read?.rows) || !["snapshot","shared"].includes(read.source)) return null;
  const end=read.source==="snapshot" ? Date.parse(read.snapshotAt || "") : timestamp(read.readAt);
  if (!Number.isFinite(end) || end>now || end===null) return null;
  return {from:end-30*DAY,through:end};
}

function eventType(e) {
  if (e.type==="view" || e.type==="product_view") return "views";
  if (e.type == null || e.type==="click" || e.type==="outbound_click") return "exits";
  return null;
}
const counts=()=>({views:0,exits:0});
function bump(row,kind) { row[kind]++; }

// Never resolve a conflicting owner by choosing the last record.
function ownedIds(products,owner) {
  const ids=new Map();
  for (const p of Array.isArray(products)?products:[]) {
    if (!nonempty(p?.id)) continue;
    if (ids.has(p.id)) ids.set(p.id,null);
    else ids.set(p.id,p.marketerId);
  }
  return new Set([...ids].filter(([,v])=>v===owner).map(([id])=>id));
}

function uniqueRows(rows,project) {
  const seen=new Map(), signatures=new Map(), bad=new Set();
  for (const e of rows) {
    if (!nonempty(e?.id)) continue;
    const value=project(e);
    const sig=JSON.stringify(value);
    if (seen.has(e.id) && signatures.get(e.id)!==sig) bad.add(e.id);
    else if (!seen.has(e.id)) { seen.set(e.id,value); signatures.set(e.id,sig); }
  }
  for (const id of bad) seen.delete(id);
  return {rows:[...seen.values()].filter(Boolean),conflictingIds:bad.size};
}

export function commercialEvidence({marketerId,products,clicksRead,salesRead,now=Date.now()}={}) {
  const ids=nonempty(marketerId)?ownedIds(products,marketerId):new Set();
  const trafficWindow=timeframe(clicksRead,now);
  const salesWindow=timeframe(salesRead,now);
  const traffic={source:clicksRead?.source || "unavailable",window:trafficWindow,totals:null,
    taggedDaily:null,channels:[],topProducts:[],conflictingIds:null,unmatchedOwnerEvents:null,countsAreEvents:true,possiblePartialLog:true};
  const sales={source:salesRead?.source || "unavailable",window:salesWindow,studioRecords:null,
    kind:"studio_reported_records",confirmedAffiliateOrders:null,settledAffiliateCommission:null};
  const belongs=e=>nonempty(marketerId) && e?.marketerId===marketerId && ids.has(e.productId);
  const inside=(e,w)=>timestamp(e.ts)!==null && e.ts>=w.from && e.ts<=w.through;
  if (nonempty(marketerId) && trafficWindow) {
    const result=uniqueRows(clicksRead.rows,e=>{
      if (e?.marketerId!==marketerId || !inside(e,trafficWindow)) return null;
      const kind=eventType(e);
      if (!kind) return null;
      const campaign=readDailyCampaign(e);
      // A dated piece of content cannot have been viewed before its own date.
      const tagged=campaign && campaign.day<=evidenceDay(e.ts) ? campaign : null;
      return {productId:e.productId,ts:e.ts,kind,campaign:tagged,matched:belongs(e)};
    });
    const total=counts(), daily=counts(), byProduct=new Map(), byChannel=new Map();
    traffic.unmatchedOwnerEvents=0;
    for (const e of result.rows) {
      if (!e.matched) { traffic.unmatchedOwnerEvents++; continue; }
      bump(total,e.kind);
      if (!byProduct.has(e.productId)) byProduct.set(e.productId,{productId:e.productId,...counts()});
      bump(byProduct.get(e.productId),e.kind);
      if (!e.campaign) continue;
      bump(daily,e.kind);
      const {network,asset}=e.campaign;
      if (!byChannel.has(network)) byChannel.set(network,{network,...counts(),sameProduct:counts(),otherProduct:counts(),originUnknown:counts()});
      const channel=byChannel.get(network);
      const relation=!asset || !ids.has(asset) ? "originUnknown" : asset===e.productId ? "sameProduct" : "otherProduct";
      bump(channel,e.kind);
      bump(channel[relation],e.kind);
    }
    traffic.totals=total; traffic.taggedDaily=daily; traffic.conflictingIds=result.conflictingIds;
    traffic.channels=[...byChannel.values()].sort((a,b)=>a.network.localeCompare(b.network));
    traffic.topProducts=[...byProduct.values()].sort((a,b)=>b.exits-a.exits || b.views-a.views || a.productId.localeCompare(b.productId)).slice(0,5);
  }
  if (nonempty(marketerId) && salesWindow) {
    // The owner can log a sale in the existing Studio. A signed self-report is
    // still not an AliExpress order or a settled commission. Never total money
    // from rows whose currency/settlement are not guaranteed by that source.
    sales.studioRecords=uniqueRows(salesRead.rows,e=>belongs(e)&&inside(e,salesWindow) ?
      {productId:e.productId,ts:e.ts,saleAmount:e.saleAmount,commissionAmount:e.commissionAmount} : null).rows.length;
  }
  return {traffic,sales,delivery:"NOT_VERIFIED",commercialAdvantage:"NOT_PROVEN"};
}
