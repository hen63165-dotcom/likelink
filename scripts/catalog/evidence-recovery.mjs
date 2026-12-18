import {dailyShelfReceipts} from './daily-trend-evidence.mjs';
import {dailyPricePool,screenOK} from './daily-price-pool.mjs';
import {photosOf} from './logo-check.mjs';
import {evidenceDay} from '../../src/lib/growth/dailyTrendEvidence.js';
import {STORE_GATE} from '../../src/lib/growth/storeGate.js';
import {DUPE_LANE} from '../../src/lib/growth/dupeLane.js';
// Diagnostic only: existing receipt function remains sole authority.
export function diagnoseReceipts(candidates,picks,{now=Date.now()}={}){
 if(!Array.isArray(candidates?.picks)||!Array.isArray(picks))return {status:'INVALID_ARTIFACT',items:[]};
 const stamp=Date.parse(candidates.at||'');
 if(!Number.isFinite(stamp)||stamp>now||!evidenceDay(now)||evidenceDay(stamp)!==evidenceDay(now))return {status:'INVALID_RECEIPT_DAY',items:[]};
 const receipts=dailyShelfReceipts(candidates,picks,{now}),compare=dailyPricePool(candidates.picks);
 const counts=new Map();for(const p of picks){const id=String(p?.id);counts.set(id,(counts.get(id)||0)+1);}
 const items=picks.map(p=>{
 const reasons=[];
 // Integration (18.12): a malformed pick has no id at all, never the string "undefined".
 if(!p||typeof p!=='object'||!/^\d{6,20}$/.test(String(p.id??'')))return {id:null,status:'REJECTED',reasons:['INVALID_PICK']};
 const id=String(p.id);
 if(counts.get(id)>1)reasons.push('DUPLICATE_ID');
 if(!compare(p))reasons.push('PRICE_BENCHMARK_UNAVAILABLE');
 if(!screenOK(p))reasons.push('SCREEN_GATE');
 if(p.orders>=STORE_GATE.massOrders||!Number.isFinite(p.rise)||p.rise<STORE_GATE.risingWeek)reasons.push('DEMAND_GATE');
 if(p.lane==='dupe'&&(p.orders<DUPE_LANE.minOrders||p.rise<DUPE_LANE.minWeekPct))reasons.push('DUPE_GATE');
 const images=photosOf(p);
 if(!images.length)reasons.push('NO_SCREENED_IMAGES');
 if(!candidates.picks.some(c=>String(c?.id)===id&&c.look===p.look&&c.price===p.price&&c.currency===p.currency&&c.orders===p.orders&&c.positive===p.positive&&JSON.stringify(photosOf(c))===JSON.stringify(images)))reasons.push('CANDIDATE_MISMATCH');
 return {id,status:receipts.has(id)?'VERIFIED':'REJECTED',reasons:receipts.has(id)?[]:reasons.length?reasons:['UNEXPLAINED_REJECTION']};
 });
 return {status:'DIAGNOSTIC_ONLY',items};
}
