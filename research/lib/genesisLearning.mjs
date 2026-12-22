const names=['genesis','popularity','momentum'];
// Caller must supply independently verified historical grades.
// No production decisions, automatic promotion, or network access.
export function chooseStrategy(grades,cutoff){
 if(!Array.isArray(grades)||typeof cutoff!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(cutoff)||!Number.isFinite(Date.parse(cutoff))||new Date(cutoff).toISOString().slice(0,10)!==cutoff) throw new TypeError('invalid learning input');
 const totals=Object.fromEntries(names.map(n=>[n,{hits:0,total:0,unknown:0}]));
 const seen=new Set();
 for(const g of grades){
  if(!g||g.status!=='EXPERIMENTAL'||typeof g.outcomeDay!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(g.outcomeDay)||!Number.isFinite(Date.parse(g.outcomeDay))||new Date(g.outcomeDay).toISOString().slice(0,10)!==g.outcomeDay||g.outcomeDay>=cutoff) continue;
  if(seen.has(g.outcomeDay)) throw new Error('duplicate outcome day');
  const rs=names.map(n=>g.results?.[n]);
  if(rs.some(r=>!r||!['hits','misses','unknown','total'].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0)||r.hits+r.misses+r.unknown!==r.total)||!rs.every(r=>r.total===rs[0].total&&r.total>=10)) continue;
  seen.add(g.outcomeDay);
  names.forEach((n,i)=>{for(const k of ['hits','total','unknown']) totals[n][k]+=rs[i][k]});
 }
 const scores=Object.fromEntries(names.map(n=>[n,totals[n].total?totals[n].hits/totals[n].total:null]));
 const eligible=seen.size>=20&&names.every(n=>totals[n].unknown/totals[n].total<=0.2);
 const ranked=[...names].sort((a,b)=>(scores[b]??0)-(scores[a]??0));
 const selected=eligible&&scores[ranked[0]]-scores[ranked[1]]>=0.05?ranked[0]:null;
 // Supplemental diagnostic only: preserve the existing experimental selection.
 const bounds=Object.fromEntries(names.map(n=>[n,totals[n].total?{lower:scores[n],upper:(totals[n].hits+totals[n].unknown)/totals[n].total}:null]));
 const conservativeMargin=selected===null?null:bounds[selected].lower-Math.max(...names.filter(n=>n!==selected).map(n=>bounds[n].upper));
 return {experimental:true,cutoff,matureDays:seen.size,totals,scores,selected,bounds,conservativeMargin,missingRobustSelection:conservativeMargin!==null&&conservativeMargin>=0.05?selected:null,superiorityProven:false};
}

// Research-only comparison of mature strategy performance in disjoint windows.
export function strategyRegime(grades,cutoff){
 const lifetime=chooseStrategy(grades,cutoff);
 const boundary=new Date(Date.parse(cutoff)-28*86400000).toISOString().slice(0,10);
 const recentGrades=[],earlierGrades=[];
 for(const g of grades){
  if(!g||typeof g.outcomeDay!=='string'||g.outcomeDay>=cutoff)continue;
  (g.outcomeDay>=boundary?recentGrades:earlierGrades).push(g);
 }
 const recent=chooseStrategy(recentGrades,cutoff);
 const earlier=chooseStrategy(earlierGrades,cutoff);
 const a=earlier.missingRobustSelection,b=recent.missingRobustSelection;
 const status=earlier.matureDays<20||recent.matureDays<20?'INSUFFICIENT_EVIDENCE':a&&b&&a!==b?'STRATEGY_REVERSAL':a&&a===b?'CONSISTENT_SELECTION':'UNCERTAIN_SELECTION';
 return {experimental:true,cutoff,boundary,status,lifetime,recent,earlier,shadowSelection:status==='CONSISTENT_SELECTION'?b:null,productionDecision:null,callsMade:0,superiorityProven:false};
}

// Descriptive change bounds from disjoint mature windows; unknowns remain uncertainty.
export function strategyDriftBounds(regime){
 if(!regime?.earlier?.bounds||!regime?.recent?.bounds)throw new TypeError('invalid regime');
 return names.map(strategy=>{
  const a=regime.earlier.bounds[strategy],b=regime.recent.bounds[strategy];
  if(!a||!b||regime.earlier.matureDays<20||regime.recent.matureDays<20)return {strategy,lower:null,upper:null,status:'INSUFFICIENT_EVIDENCE'};
  const lower=b.lower-a.upper,upper=b.upper-a.lower;
  return {strategy,lower,upper,status:lower>0?'OBSERVED_IMPROVEMENT':upper<0?'OBSERVED_DETERIORATION':'UNCERTAIN_CHANGE'};
 });
}

// Research-only sequential deterioration signal. Fixed exploratory thresholds,
// not calibrated probabilities. Unknown outcomes cannot create a robust alarm.
export function strategyPulse(grades,cutoff){
 const validated=chooseStrategy(grades,cutoff);
 const ordered=grades.filter(g=>g?.status==='EXPERIMENTAL'&&typeof g.outcomeDay==='string'&&g.outcomeDay<cutoff&&Number.isFinite(Date.parse(g.outcomeDay))&&new Date(g.outcomeDay).toISOString().slice(0,10)===g.outcomeDay).sort((a,b)=>a.outcomeDay.localeCompare(b.outcomeDay));
 const state=Object.fromEntries(names.map(n=>[n,{days:0,meanLower:0,sum:0,alarm:false}]));
 for(const g of ordered){
  const rs=names.map(n=>g.results?.[n]);
  if(rs.some(r=>!r||!['hits','misses','unknown','total'].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0)||r.hits+r.misses+r.unknown!==r.total)||!rs.every(r=>r.total===rs[0].total&&r.total>=10))continue;
  names.forEach((n,i)=>{
   const s=state[n],r=rs[i],lower=r.hits/r.total,upper=(r.hits+r.unknown)/r.total;
   if(s.days>=20){s.sum=Math.max(0,s.sum+s.meanLower-upper-0.05);s.alarm=s.sum>=0.5;}
   s.days++;s.meanLower+=(lower-s.meanLower)/s.days;
  });
 }
 return {experimental:true,cutoff,matureDays:validated.matureDays,state,calibrated:false,productionDecision:null,callsMade:0,superiorityProven:false};
}
