import {productDNA} from './genesisDNA.mjs';
import {rowsFromMemory} from './genesisMemory.mjs';
// Prices must already be verified as comparable NIS observations by caller.
export function commercialDNA(byDay,cutoff,{comparablePrices=false}={}){
 const profiles=productDNA(rowsFromMemory(byDay),cutoff);
 const dates=Object.keys(byDay).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d&&d<=cutoff).sort();
 const prices=new Map();
 if(comparablePrices) for(const day of dates){
  const p=byDay[day]?.p;
  if(!p||typeof p!=='object'||Array.isArray(p)) continue;
  for(const [id,v] of Object.entries(p)){
   if(typeof v!=='number'||!Number.isFinite(v)||v<=0) continue;
   if(!prices.has(id)) prices.set(id,new Map());
   prices.get(id).set(day,v);
  }
 }
 const prior=new Date(Date.parse(cutoff)-7*86400000).toISOString().slice(0,10);
 return profiles.map(d=>{
  const p=prices.get(d.id), current=p?.get(cutoff)??null, previous=p?.get(prior)??null;
  const priceGrowth7=current===null||previous===null?null:current/previous-1;
  const jointSignal=priceGrowth7===null||d.growth7===null?'UNKNOWN':d.growth7>0&&priceGrowth7<0?'DEMAND_UP_PRICE_DOWN':d.growth7>0&&priceGrowth7>=0?'DEMAND_UP_PRICE_NOT_DOWN':'OTHER';
  return {...d,priceNIS:current,priceGrowth7,priceObservations:p?.size??0,jointSignal,causalityProven:false};
 });
}
