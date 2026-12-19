// Offline shadow research only. No network, writes, or production decisions.
const finite = x => typeof x === 'number' && Number.isFinite(x);
const day = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10)===x;
const validId = x => typeof x==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(x);
const cmp = (a,b) => a<b?-1:a>b?1:0;
export function snapshot(rows, cutoff) {
  if (!day(cutoff) || !Array.isArray(rows)) throw new TypeError('invalid snapshot');
  const map=new Map(), conflicts=new Set();
  for(const r of rows) {
    if(!r || !validId(r.id) || !day(r.day) || r.day>cutoff || !finite(r.orders) || r.orders<0 || !Number.isSafeInteger(r.orders)) continue;
    const k=r.id+'|'+r.day;
    if(map.has(k) && map.get(k).orders!==r.orders) conflicts.add(k);
    else map.set(k,{id:r.id,day:r.day,orders:r.orders});
  }
  for(const k of conflicts) map.delete(k);
  return [...map.values()].sort((a,b)=>cmp(a.day,b.day)||cmp(a.id,b.id));
}
export function shadowRank(rows, cutoff, limit=24) {
  if(!Number.isSafeInteger(limit)||limit<0||limit>24) throw new RangeError('shadow budget');
  const groups=new Map();
  for(const r of snapshot(rows,cutoff)) {
    if(!groups.has(r.id)) groups.set(r.id,[]);
    groups.get(r.id).push(r);
  }
  const candidates=[];
  for(const [id,rs] of groups) {
    const latest=rs.at(-1), prev=rs.at(-2);
    if(!prev || latest.day!==cutoff) continue;
    const elapsed=(Date.parse(latest.day)-Date.parse(prev.day))/86400000;
    if(elapsed<1||elapsed>7) continue;
    const momentum=(Math.log1p(latest.orders)-Math.log1p(prev.orders))/elapsed;
    candidates.push({id,orders:latest.orders,momentum,observations:rs.length,score:momentum*Math.min(1,rs.length/7)});
  }
  const rank=key=>[...candidates].sort((a,b)=>b[key]-a[key]||cmp(a.id,b.id)).slice(0,limit).map(x=>x.id);
  return {version:'genesis-shadow-v1',cutoff,experimental:true,candidateCount:candidates.length,genesis:rank('score'),popularity:rank('orders'),momentum:rank('momentum'),candidates};
}
export function judge(prediction, rows, outcomeDay, growth=0.2) {
  if(!prediction || !day(prediction.cutoff)||!day(outcomeDay)||outcomeDay<=prediction.cutoff||!finite(growth)||growth<=0) throw new TypeError('invalid evaluation');
  const before=new Map(snapshot(rows,prediction.cutoff).filter(r=>r.day===prediction.cutoff).map(r=>[r.id,r.orders]));
  const after=new Map(snapshot(rows,outcomeDay).filter(r=>r.day===outcomeDay).map(r=>[r.id,r.orders]));
  const results={};
  for(const name of ['genesis','popularity','momentum']) {
    const ids=prediction[name];
    if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.length>24) throw new TypeError('invalid picks');
    let hits=0,misses=0,unknown=0;
    for(const id of ids) {
      if(!before.has(id)||!after.has(id)||before.get(id)===0){unknown++;continue;}
      if(after.get(id)>=before.get(id)*(1+growth)) hits++;else misses++;
    }
    results[name]={hits,misses,unknown,total:ids.length,precisionLowerBound:ids.length?hits/ids.length:null};
  }
  return {experimental:true,outcomeDay,results,superiorityProven:false};
}
