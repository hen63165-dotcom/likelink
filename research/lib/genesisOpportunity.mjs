import {commercialDNA} from './genesisCommercialDNA.mjs';
import {rowsFromMemory} from './genesisMemory.mjs';
import {prepareSheet} from './genesisProtocol.mjs';
import {failureMemory,failureHypotheses} from './genesisFailureMemory.mjs';
import {chooseStrategy,strategyRegime,strategyDriftBounds,strategyPulse} from './genesisLearning.mjs';
import {createHash} from 'node:crypto';
// Research only. Grades and comparable price status require independent caller verification.
export function opportunityExperiment(byDay,cutoff,{grades=[],failureRecords=[],comparablePrices=false}={}){
 const sheet=prepareSheet(rowsFromMemory(byDay),cutoff);
 const learning=chooseStrategy(grades,cutoff);
 const profiles=commercialDNA(byDay,cutoff,{comparablePrices});
 const eligible=profiles.filter(p=>p.orders!==null&&p.growth3!==null&&p.growth7!==null&&p.recentCoverage>=5/7&&p.consistentGrowth);
 const score=p=>Math.min(Math.log1p(p.growth3),Math.log1p(p.growth7))*p.recentCoverage;
 const candidates=eligible.sort((a,b)=>score(b)-score(a)||(a.id<b.id?-1:a.id>b.id?1:0)).slice(0,20).map(p=>({...p,score:score(p)}));
 const memory=failureMemory(failureRecords,cutoff);
 const selectedHistory=memory.strategies.find(s=>s.strategy===learning.selected);
 // Conservative experimental veto, not a proven improvement.
 const failureVeto=Boolean(selectedHistory&&selectedHistory.observations>=20&&(selectedHistory.misses+selectedHistory.unknown)/selectedHistory.observations>=0.8);
 const adaptivePicks=learning.selected===null||failureVeto?null:[...sheet.body.prediction[learning.selected]];
 const body={version:'opportunity-experiment-2',cutoff,sheet,learning,memory,failureVeto,adaptivePicks,candidates,experimental:true,superiorityProven:false,productionDecision:null};
 return {body,sha:createHash('sha256').update(JSON.stringify(body)).digest('hex')};
}

 // Grade the sealed opportunity and adaptive lists against the same future outcome.
 export function gradeOpportunity(experiment,rows,{expectedSha,observedThrough}={}){
 const body=experiment?.body;
 if(!body||typeof expectedSha!=='string'||experiment.sha!==expectedSha||createHash('sha256').update(JSON.stringify(body)).digest('hex')!==expectedSha) throw new Error('unverified experiment');
 if(body.version!=='opportunity-experiment-2') throw new Error('unsupported version');
 const target=body.sheet.body.outcomeDay;
 if(typeof observedThrough!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(observedThrough)||!Number.isFinite(Date.parse(observedThrough))||new Date(observedThrough).toISOString().slice(0,10)!==observedThrough) throw new Error('invalid observation date');
 if(observedThrough<target) return {status:'PENDING'};
 const base=new Map(body.sheet.body.baseline.map(r=>[r.id,r.orders]));
 for(const p of body.candidates) base.set(p.id,p.orders);
 const after=new Map(), conflicts=new Set();
 for(const r of rows) if(r?.day===target&&Number.isSafeInteger(r.orders)&&r.orders>=0){if(after.has(r.id)&&after.get(r.id)!==r.orders) conflicts.add(r.id);else after.set(r.id,r.orders);}
 const grade=ids=>{if(ids===null)return null;let hits=0,misses=0,unknown=0;for(const id of ids){const b=base.get(id);if(!b||!after.has(id)||conflicts.has(id))unknown++;else if(after.get(id)>=2*b)hits++;else misses++;}return {hits,misses,unknown,total:ids.length,precisionLowerBound:ids.length?hits/ids.length:null};};
 return {status:'EXPERIMENTAL',outcomeDay:target,adaptive:grade(body.adaptivePicks),opportunity:grade(body.candidates.map(p=>p.id)),superiorityProven:false};
 }

 // Unsealed supplemental diagnostic; never modifies the signed opportunity body.
export function learningInvestigation(grades,failureRecords,cutoff){
 const regime=strategyRegime(grades,cutoff);
 const learning=regime.lifetime;
 const drift=strategyDriftBounds(regime);
 const deteriorating=drift.some(d=>d.strategy===regime.shadowSelection&&d.status==='OBSERVED_DETERIORATION');
 const pulse=strategyPulse(grades,cutoff);
 const pulseVeto=Boolean(regime.shadowSelection&&pulse.state[regime.shadowSelection]?.alarm);
 const diagnosis=failureHypotheses(failureRecords,cutoff);
 return {experimental:true,learning,diagnosis,regime,
 drift,
 pulse,pulseVeto,
 regimeShadowSelection:deteriorating||pulseVeto?null:regime.shadowSelection,
 regimeDriftVeto:deteriorating,
 selectedDiagnosis:diagnosis.hypotheses.find(h=>h.strategy===learning.selected)??null,
 // Shadow challenger abstains unless the advantage survives all unknown outcomes.
 robustShadowSelection:learning.missingRobustSelection,
 robustShadowAbstention:learning.missingRobustSelection===null,
 robustShadowDiagnosis:diagnosis.hypotheses.find(h=>h.strategy===learning.missingRobustSelection)??null,
 productionDecision:null,callsMade:0,superiorityProven:false};
}

 // A diagnostic can request a shadow comparison, never authorize a provider call.
export async function investigateMeasurementPriority(profiles,options,{grades=[],failureRecords=[],feedback}={}){
 const investigation=learningInvestigation(grades,failureRecords,options.cutoff);
 const {planMeasurements,compareMeasurementPlans}=await import('./genesisHunter.mjs');
 const baseline=planMeasurements(profiles,options);
 const needsCoverage=investigation.diagnosis.hypotheses.some(h=>h.missingShare>0);
 const needsDriftReview=investigation.pulseVeto||investigation.regimeDriftVeto||investigation.regime.status==='STRATEGY_REVERSAL';
 const comparison=(needsCoverage||needsDriftReview)&&feedback?compareMeasurementPlans(profiles,options,feedback):null;
 return {experimental:true,investigation,baseline,comparison,reviewReasons:[...(needsCoverage?['MISSING_EVIDENCE']:[]),...(needsDriftReview?['STRATEGY_DRIFT']:[])],callsMade:0,productionDecision:null,superiorityProven:false};
}
