import {judge} from './genesisShadow.mjs';
import {indexedRank} from './genesisIndex.mjs';
// Historical exploratory replay, never prospective proof.
export function replay(rows,{cutoffs,horizon=7,limit=24,growth=0.2}={}) {
  if(!Array.isArray(cutoffs)||!cutoffs.length||new Set(cutoffs).size!==cutoffs.length||!Number.isInteger(horizon)||horizon<1||horizon>30) throw new TypeError('invalid replay plan');
  const totals=Object.fromEntries(['genesis','popularity','momentum'].map(k=>[k,{hits:0,misses:0,unknown:0,total:0}]));
  const records=[];
  const byDay=new Map();
  for(const row of rows){if(!row||typeof row.day!=='string') continue; if(!byDay.has(row.day)) byDay.set(row.day,[]); byDay.get(row.day).push(row);}
  for(const prediction of indexedRank(rows,cutoffs,limit)){
    const {cutoff}=prediction;
    const outcomeDay=new Date(Date.parse(cutoff)+horizon*86400000).toISOString().slice(0,10);
    const result=judge(prediction,[...(byDay.get(cutoff)??[]),...(byDay.get(outcomeDay)??[])],outcomeDay,growth);
    records.push({prediction,outcomeDay,results:result.results});
    for(const [name,r] of Object.entries(result.results)) for(const k of ['hits','misses','unknown','total']) totals[name][k]+=r[k];
  }
  for(const t of Object.values(totals)){
    t.coverage=t.total?(t.hits+t.misses)/t.total:null;
    t.precisionLowerBound=t.total?t.hits/t.total:null;
  }
  return {experimental:true,retrospective:true,superiorityProven:false,plan:{horizon,limit,growth,cutoffs:[...cutoffs].sort()},totals,records};
}
