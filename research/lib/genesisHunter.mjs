import {createHash} from 'node:crypto';
// Planning only: no store calls, scheduling changes, or quota modifications.
export function planMeasurements(profiles,{cutoff,budget,seed}={}){
 if(!Array.isArray(profiles)||!Number.isSafeInteger(budget)||budget<0||budget>24||typeof seed!=='string'||!seed||typeof cutoff!=='string'||!Number.isFinite(Date.parse(cutoff))||new Date(cutoff).toISOString().slice(0,10)!==cutoff) throw new TypeError('invalid plan');
 const seen=new Set(), candidates=[];
 for(const p of profiles){
  if(!p||typeof p.id!=='string'||!p.id||typeof p.lastObserved!=='string'||!Number.isFinite(Date.parse(p.lastObserved))||new Date(p.lastObserved).toISOString().slice(0,10)!==p.lastObserved||p.lastObserved>cutoff||!Number.isFinite(p.recentCoverage)||p.recentCoverage<0||p.recentCoverage>1) continue;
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

 // Separate shadow comparison; never changes the original plan or authorizes calls.
export function compareMeasurementPlans(profiles,options,feedback){
 const baseline=planMeasurements(profiles,options);
 if(!feedback||feedback.experimental!==true||!Array.isArray(feedback.missingIds)||typeof feedback.measurementDay!=='string'||!Number.isFinite(Date.parse(feedback.measurementDay))||new Date(feedback.measurementDay).toISOString().slice(0,10)!==feedback.measurementDay||feedback.measurementDay>=options.cutoff)throw new TypeError('invalid historical feedback');
 const missing=new Set(feedback.missingIds);
 const adjusted=profiles.map(p=>p&&missing.has(p.id)&&Number.isFinite(p.recentCoverage)&&p.recentCoverage>=0&&p.recentCoverage<=1?{...p,recentCoverage:0}:p);
 const challenger=planMeasurements(adjusted,options);
 return {experimental:true,baseline,challenger,callsMade:0,superiorityProven:false};
}

// Shadow-only heuristic: prioritize uncertainty near the doubling threshold.
// Not calibrated expected information gain; preserve baseline exploration and budget.
export function compareDecisionInformation(profiles,options){
 const baseline=planMeasurements(profiles,options);
 const reserved=new Set(baseline.exploration);
 const candidates=profiles.filter(p=>p&&typeof p.id==='string'&&p.id&&typeof p.lastObserved==='string'&&Number.isFinite(Date.parse(p.lastObserved))&&new Date(p.lastObserved).toISOString().slice(0,10)===p.lastObserved&&p.lastObserved<=options.cutoff&&Number.isFinite(p.recentCoverage)&&p.recentCoverage>=0&&p.recentCoverage<=1&&!reserved.has(p.id)&&Number.isFinite(p.growth7));
 const score=p=>(1-p.recentCoverage)/(1+Math.abs(p.growth7-1));
 candidates.sort((a,b)=>score(b)-score(a)||(a.id<b.id?-1:a.id>b.id?1:0));
 const chosen=candidates.slice(0,baseline.exploitation.length).map(p=>p.id);
 const ids=new Set(chosen);
 for(const id of baseline.exploitation)if(chosen.length<baseline.exploitation.length&&!ids.has(id)){chosen.push(id);ids.add(id);}
 return {experimental:true,metric:'UNCERTAINTY_THRESHOLD_HEURISTIC',baseline,challenger:{...baseline,exploitation:chosen},calibrated:false,callsMade:0,superiorityProven:false};
}
