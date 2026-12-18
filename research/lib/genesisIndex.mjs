import {snapshot} from './genesisShadow.mjs';
// Equivalent ranking to shadowRank, using one chronological scan.
export function* indexedRank(rows,cutoffs,limit=24){
  if(!Array.isArray(cutoffs)||!cutoffs.length||new Set(cutoffs).size!==cutoffs.length||!Number.isSafeInteger(limit)||limit<0||limit>24) throw new TypeError('invalid plan');
  const dates=[...cutoffs].sort();
  for(const d of dates) if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d) throw new TypeError('invalid date');
  const clean=snapshot(rows,dates.at(-1)), state=new Map();
  let i=0;
  for(const cutoff of dates){
    const current=[];
    while(i<clean.length&&clean[i].day<=cutoff){
      const r=clean[i++], old=state.get(r.id);
      const count=(old?.count??0)+1;
      state.set(r.id,{latest:r,count});
      if(r.day!==cutoff||!old) continue;
      const elapsed=(Date.parse(r.day)-Date.parse(old.latest.day))/86400000;
      if(elapsed<1||elapsed>7) continue;
      const momentum=(Math.log1p(r.orders)-Math.log1p(old.latest.orders))/elapsed;
      current.push({id:r.id,orders:r.orders,momentum,observations:count,score:momentum*Math.min(1,count/7)});
    }
    const rank=key=>[...current].sort((a,b)=>b[key]-a[key]||(a.id<b.id?-1:a.id>b.id?1:0)).slice(0,limit).map(x=>x.id);
    yield {cutoff,genesis:rank('score'),popularity:rank('orders'),momentum:rank('momentum'),candidateCount:current.length,experimental:true};
  }
}
