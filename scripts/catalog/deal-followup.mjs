// Observational check on shelf candidates, before catalog import. Outcomes are
// changes in the store's rolling count, never Israeli sales or predicted profit.
import { createHash } from "node:crypto";
const age=(d,b)=>(Date.parse(d)-Date.parse(b))/86400000;
const hash=({day,signal,ranking})=>createHash("sha256")
  .update(JSON.stringify(["shelf-timing-v1",day,signal,ranking])).digest("hex");

export function followDeals(previous={}, today, receipts, candidates) {
  const days={}, totals={};
  const observations=new Map();
  for(const p of candidates){
    const id=String(p.id);
    const n=Number.isSafeInteger(p.orders) && p.orders>=0 ? p.orders : null;
    observations.set(id,observations.has(id) && observations.get(id)!==n ? null : n);
  }
  const ranked=[...receipts.values()].sort((a,b)=>b.weeklyRisePct-a.weeklyRisePct || a.itemId.localeCompare(b.itemId));
  const pair=r=>[r.itemId,r.orders30d];
  const signal=ranked.filter(r=>r.timing?.state==="signal").map(pair);
  const sheet={day:today,signal,ranking:ranked.slice(0,signal.length).map(pair)};
  for(const [d,s] of Object.entries({...previous,[today]:previous[today]??{...sheet,hash:hash(sheet)}})){
    if(age(today,d)>90) continue;
    if(d!==s.day || age(today,d)<0 || s.hash!==hash(s)) throw Error("changed selection");
    const grades={...s.grades};
    for(const h of [3,7,14,28]){
      const n=age(today,d);
      if(n<h || !s.signal.length) continue;
      if(!grades[h]){
        const grade=list=>list.map(([id,base])=>{
          const count=observations.get(id);
          if(n!==h || count==null) return null;
          return {count,hit:BigInt(count)*10n>=BigInt(base)*11n};
        });
        grades[h]={signal:grade(s.signal),ranking:grade(s.ranking)};
      }
      const t=totals[h]??={slots:0,shared:0,signal:0,ranking:0,signalMissing:0,rankingMissing:0};
      t.slots+=s.signal.length;
      t.shared+=s.signal.filter(([id])=>s.ranking.some(([other])=>other===id)).length;
      for(const side of ["signal","ranking"]){
        t[side]+=grades[h][side].filter(r=>r?.hit).length;
        t[side+"Missing"]+=grades[h][side].filter(r=>r===null).length;
      }
    }
    days[d]={...s,grades};
  }
  return {days,report:{day:today,hash:days[today].hash,eligible:days[today].signal.length,totals}};
}
