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

// Retrospective archive coverage only. The selector never receives the target day.
export async function replayMeasurementCoverage(byDay, { budget = 24, seed = "coverage-replay", includeInformation = false } = {}) {
  const { rowsFromMemory } = await import("./genesisMemory.mjs");
  const { productDNA } = await import("./genesisDNA.mjs");
  const { planMeasurements, compareMeasurementPlans, compareDecisionInformation } = await import("./genesisHunter.mjs");
  const { hunterFeedback } = await import("./genesisHunterFeedback.mjs");
  const { pairedPlans, pairedFeedback, pairedSummary, weekAudit } = await import("./genesisPairedCoverage.mjs");
  const rows = rowsFromMemory(byDay), dates = Object.keys(byDay).sort();
  const profilesByDay = new Map(), byId = new Map();
  for (const row of rows) {
    if (!byId.has(row.id)) byId.set(row.id, []);
    byId.get(row.id).push(row);
  }
  // Preserve the exact snapshot/duplicate rules in hunterFeedback. Only rows
  // for IDs actually in the plan can affect its observed or missing counts.
  const ids = plan => [...plan.exploration, ...plan.exploitation];
  const feedbackFor = (plan, day) => hunterFeedback(plan, ids(plan).flatMap(id => byId.get(id) || []), day);
  const observedIds = (plan, day) => {
    const missing = new Set(feedbackFor(plan, day).missingIds);
    return ids(plan).filter(id => !missing.has(id));
  };
  const profiles = d => {
    if (!profilesByDay.has(d)) profilesByDay.set(d, productDNA(rows, d));
    return profilesByDay.get(d);
  };
  const shift = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
  const available = new Set(dates), records = [], history = [], audit = weekAudit();
  for (const cutoff of dates) {
    const previous = shift(cutoff, -2), feedbackDay = shift(cutoff, -1), target = shift(cutoff, 1);
    if (![previous, feedbackDay, target].every(d => available.has(d))) continue;
    for (const d of profilesByDay.keys()) if (d < previous) profilesByDay.delete(d);
    const prior = planMeasurements(profiles(previous), { cutoff: previous, budget, seed });
    const options = { cutoff, budget, seed };
    const current = profiles(cutoff);
    const { baseline, challenger } = compareMeasurementPlans(current, options, feedbackFor(prior, feedbackDay));
    const info = includeInformation ? compareDecisionInformation(current, options).challenger : null;
    const paired = info ? pairedPlans(baseline, info, current, history) : null;

    // Grade only after both choices are fixed. The shared exploration cancels
    // in paired counts, and every substitute belongs to the original union.
    const before = observedIds(baseline, target);
    const record = { cutoff, target, baseline: before.length, challenger: observedIds(challenger, target).length, slots: ids(baseline).length };
    if (info) {
      const after = observedIds(info, target);
      record.information = after.length;
      history.push(pairedFeedback(target, paired, new Set([...before, ...after])));
      audit.grade({baseline, information: info, fixed: paired.fixed, learned: paired.learned}, byDay, dates.at(-1));
    }
    records.push(record);
  }
  return {
    experimental: true, retrospective: true, metric: "ARCHIVED_OBSERVATION_COVERAGE_ONLY",
    records, callsMade: 0, superiorityProven: false,
    ...(includeInformation ? { paired: pairedSummary(records, history), weekAudit: audit.arms, firstSelections: audit.first } : {})
  };
}

// Archive-only policy review. Never authorize live measurements.
export function reviewCoveragePolicies(records,cutoff){
 const validDay=d=>typeof d==='string'&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(!Array.isArray(records)||!validDay(cutoff))throw new TypeError('invalid policy review');
 const names=['baseline','challenger','information'],totals={baseline:0,challenger:0,information:0},seen=new Set();
 let slots=0;
 for(const r of records){
  if(!r||!validDay(r.cutoff)||!validDay(r.target)||r.target>=cutoff||r.target!==new Date(Date.parse(r.cutoff)+86400000).toISOString().slice(0,10)||!Number.isSafeInteger(r.slots)||r.slots<1||r.slots>24||!names.every(n=>Number.isSafeInteger(r[n])&&r[n]>=0&&r[n]<=r.slots))continue;
  if(seen.has(r.cutoff))throw new Error('duplicate coverage window');
  seen.add(r.cutoff);slots+=r.slots;
  for(const n of names)totals[n]+=r[n];
 }
 const rates=Object.fromEntries(names.map(n=>[n,slots?totals[n]/slots:null]));
 const ranked=[...names].sort((a,b)=>(rates[b]??0)-(rates[a]??0));
 const shadowSelection=seen.size>=20&&rates[ranked[0]]-rates[ranked[1]]>=0.05?ranked[0]:null;
 return {experimental:true,metric:'ARCHIVED_OBSERVATION_COVERAGE_ONLY',cutoff,windows:seen.size,slots,totals,rates,shadowSelection,productionDecision:null,callsMade:0,superiorityProven:false};
}

// Walk-forward archive diagnostic: policy selection uses strictly matured windows.
export function replayAdaptiveCoverage(records){
 if(!Array.isArray(records))throw new TypeError('invalid records');
 const names=['baseline','challenger','information'];
 const ordered=validatedCoverageRows(records).sort((a,b)=>a.cutoff.localeCompare(b.cutoff));
 if(new Set(ordered.map(r=>r.cutoff)).size!==ordered.length)throw new Error('duplicate coverage window');
 const decisions=[],matureTotals={baseline:0,challenger:0,information:0};
 let baseline=0,adaptive=0,slots=0,abstentions=0,matureSlots=0,nextMature=0;
 for(const r of ordered){
  while(nextMature<ordered.length&&ordered[nextMature].target<r.cutoff){
   const prior=ordered[nextMature++];
   matureSlots+=prior.slots;
   for(const n of names)matureTotals[n]+=prior[n];
  }
  const rates=Object.fromEntries(names.map(n=>[n,matureSlots?matureTotals[n]/matureSlots:null]));
  const ranked=[...names].sort((a,b)=>(rates[b]??0)-(rates[a]??0));
  const selected=nextMature>=20&&rates[ranked[0]]-rates[ranked[1]]>=0.05?ranked[0]:null;
  const applied=selected??'baseline';
  if(selected===null)abstentions++;
  decisions.push({cutoff:r.cutoff,target:r.target,selected,applied,baseline:r.baseline,adaptive:r[applied],slots:r.slots});
  baseline+=r.baseline;adaptive+=r[applied];slots+=r.slots;
 }
 return {experimental:true,retrospective:true,metric:'ARCHIVED_OBSERVATION_COVERAGE_ONLY',decisions,baseline,adaptive,slots,abstentions,delta:slots?(adaptive-baseline)/slots:null,productionDecision:null,callsMade:0,superiorityProven:false};
}

// Shadow comparison only. Recent evidence must mature before it can influence selection.
export function replayDualMemoryCoverage(records){
 const lifetime=replayAdaptiveCoverage(records);
 const byCutoff=validCoverageRows(records);
 const ordered=lifetime.decisions.map(d=>byCutoff.get(d.cutoff));
 const names=['baseline','challenger','information'], totals={baseline:0,challenger:0,information:0};
 const decisions=[];let adaptive=0,left=0,right=0,slots=0;
 for(const [i,r] of ordered.entries()){
  const boundary=new Date(Date.parse(r.cutoff)-28*86400000).toISOString().slice(0,10);
  while(right<ordered.length&&ordered[right].target<r.cutoff){const p=ordered[right++];slots+=p.slots;for(const n of names)totals[n]+=p[n];}
  while(left<right&&ordered[left].target<boundary){const p=ordered[left++];slots-=p.slots;for(const n of names)totals[n]-=p[n];}
  const ranked=[...names].sort((a,b)=>totals[b]-totals[a]);
  const recent=right-left>=20&&slots&&totals[ranked[0]]/slots-totals[ranked[1]]/slots>=0.05?ranked[0]:null;
  const historical=lifetime.decisions[i].selected;
  const selected=right-left>=20?recent:historical;
  const applied=selected??'baseline';adaptive+=r[applied];
  decisions.push({cutoff:r.cutoff,selected,applied,historical,recent,adaptive:r[applied]});
 }
 return {experimental:true,metric:'ARCHIVED_OBSERVATION_COVERAGE_ONLY',decisions,adaptive,baseline:lifetime.baseline,lifetime:lifetime.adaptive,slots:lifetime.slots,productionDecision:null,callsMade:0,superiorityProven:false};
}

 // Research-only paired guard: both mature lifetime and recent evidence must favor a challenger.
function validatedCoverageRows(records){
 return records.filter(r=>r&&typeof r.cutoff==='string'&&Number.isFinite(Date.parse(r.cutoff))&&new Date(r.cutoff).toISOString().slice(0,10)===r.cutoff&&r.target===new Date(Date.parse(r.cutoff)+86400000).toISOString().slice(0,10)&&Number.isSafeInteger(r.slots)&&r.slots>=1&&r.slots<=24&&['baseline','challenger','information'].every(n=>Number.isSafeInteger(r[n])&&r[n]>=0&&r[n]<=r.slots)).slice();
}
function validCoverageRows(records){return new Map(validatedCoverageRows(records).map(r=>[r.cutoff,r]));}

export function replayChampionGuard(records){
 const reference=replayAdaptiveCoverage(records);
 const valid=validCoverageRows(records);
 const ordered=reference.decisions.map(d=>valid.get(d.cutoff));
 let adaptive=0,next=0;const decisions=[];
 const lifetime={slots:0,challenger:0,information:0},rolling={slots:0,challenger:0,information:0};
 const accumulate=(tot,p,sign)=>{tot.slots+=sign*p.slots;for(const n of ['challenger','information'])tot[n]+=sign*(p[n]-p.baseline);};
 for(const r of ordered){
  while(next<ordered.length&&ordered[next].target<r.cutoff){
   const p=ordered[next];accumulate(lifetime,p,1);accumulate(rolling,p,1);
   if(next>=20)accumulate(rolling,ordered[next-20],-1);
   next++;
  }
  const margin=(tot,n)=>tot[n]/Math.max(1,tot.slots);
  const candidates=['challenger','information'].filter(n=>next>=20&&margin(lifetime,n)>=0.05&&margin(rolling,n)>=0.05).sort((a,b)=>margin(rolling,b)-margin(rolling,a));
  const applied=candidates[0]??'baseline';adaptive+=r[applied];decisions.push({cutoff:r.cutoff,applied});
 }
 return {experimental:true,metric:'ARCHIVED_OBSERVATION_COVERAGE_ONLY',adaptive,baseline:reference.baseline,slots:reference.slots,decisions,callsMade:0,productionDecision:null,superiorityProven:false};
}

 // Experimental fast veto, evaluated alongside the unchanged champion guard.
export function replayFastGuard(records){
 return fastGuardFromChampion(records,replayChampionGuard(records));
}
function fastGuardFromChampion(records,guard){
 const byDay=validCoverageRows(records);
 const ordered=guard.decisions.map(d=>byDay.get(d.cutoff));
 let adaptive=0,vetoes=0,next=0;const decisions=[];
 for(let i=0;i<ordered.length;i++){
  const r=ordered[i],candidate=guard.decisions[i].applied;
  while(next<i&&ordered[next].target<r.cutoff)next++;
  const recent=ordered.slice(Math.max(0,next-3),next);
  const veto=candidate!=='baseline'&&recent.length===3&&recent.every(p=>p[candidate]<p.baseline)&&recent.reduce((s,p)=>s+p.baseline-p[candidate],0)>=0.15*recent.reduce((s,p)=>s+p.slots,0);
  const applied=veto?'baseline':candidate;
  if(veto)vetoes++;
  adaptive+=r[applied];decisions.push({cutoff:r.cutoff,applied,veto});
 }
 return {experimental:true,metric:guard.metric,adaptive,baseline:guard.baseline,champion:guard.adaptive,slots:guard.slots,vetoes,decisions,callsMade:0,productionDecision:null,superiorityProven:false};
}

 // Paired diagnostics, not a significance test or a live coverage claim.
export function coverageRiskDiagnostics(records){
 const guard=replayChampionGuard(records),fast=fastGuardFromChampion(records,guard);
 const map=validCoverageRows(records);
 const policies=['challenger','information','champion','fast'];
 const stats=Object.fromEntries(policies.map(n=>[n,{wins:0,ties:0,losses:0,net:0,worstDay:0,maxDrawdown:0,peak:0}]));
 for(let i=0;i<fast.decisions.length;i++){
  const r=map.get(fast.decisions[i].cutoff);
  const scores={challenger:r.challenger,information:r.information,champion:r[guard.decisions[i].applied],fast:r[fast.decisions[i].applied]};
  for(const n of policies){
   const s=stats[n],d=scores[n]-r.baseline;
   s[d>0?'wins':d<0?'losses':'ties']++;
   s.net+=d;s.worstDay=Math.min(s.worstDay,d);s.peak=Math.max(s.peak,s.net);s.maxDrawdown=Math.max(s.maxDrawdown,s.peak-s.net);
  }
 }
 return {experimental:true,metric:fast.metric,windows:fast.decisions.length,stats,callsMade:0,productionDecision:null,superiorityProven:false};
}
