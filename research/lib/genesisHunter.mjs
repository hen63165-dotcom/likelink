import {createHash} from 'node:crypto';
// Planning only: no store calls, scheduling changes, or quota modifications.
export function planMeasurements(profiles,{cutoff,budget,seed}={}){
 if(!Array.isArray(profiles)||!Number.isSafeInteger(budget)||budget<0||budget>24||typeof seed!=='string'||!seed||typeof cutoff!=='string'||!Number.isFinite(Date.parse(cutoff))||new Date(cutoff).toISOString().slice(0,10)!==cutoff) throw new TypeError('invalid plan');
 const seen=new Set(), candidates=[];
 for(const p of profiles){
  if(!p||typeof p.id!=='string'||!p.id||typeof p.lastObserved!=='string'||p.lastObserved>cutoff||!Number.isFinite(p.recentCoverage)||p.recentCoverage<0||p.recentCoverage>1) continue;
  if(seen.has(p.id)) throw new Error('duplicate candidate');
  seen.add(p.id);
  const growth=Number.isFinite(p.growth7)?Math.max(0,Math.log1p(Math.max(0,p.growth7))):0;
  const uncertainty=1-p.recentCoverage;
  candidates.push({id:p.id,priority:growth+uncertainty,random:createHash('sha256').update(JSON.stringify([seed,cutoff,p.id])).digest('hex')});
 }
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 const exploration=[...candidates].sort((a,b)=>cmp(a.random,b.random)||cmp(a.id,b.id)).slice(0,Math.ceil(budget/4));
 const reserved=new Set(exploration.map(p=>p.id));
 const exploitation=candidates.filter(p=>!reserved.has(p.id)).sort((a,b)=>b.priority-a.priority||cmp(a.id,b.id)).slice(0,budget-exploration.length);
 return {experimental:true,cutoff,budget,exploration:exploration.map(p=>p.id),exploitation:exploitation.map(p=>p.id),callsMade:0,superiorityProven:false};
}
