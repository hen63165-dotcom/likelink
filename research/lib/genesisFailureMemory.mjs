// Research only. Caller must verify provenance of all mature outcomes.
const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function failureMemory(records,cutoff){
 if(!Array.isArray(records)||!validDay(cutoff)) throw new TypeError('invalid input');
 const seen=new Set(), groups=new Map();
 for(const r of records){
  if(!r||!validDay(r.outcomeDay)||r.outcomeDay>=cutoff||typeof r.strategy!=='string'||!r.strategy||typeof r.id!=='string'||!r.id||!['HIT','MISS','UNKNOWN'].includes(r.outcome)) continue;
  const key=JSON.stringify([r.strategy,r.id,r.outcomeDay]);
  if(seen.has(key)) throw new Error('duplicate outcome');
  seen.add(key);
  const g=groups.get(r.strategy)??{hits:0,misses:0,unknown:0};
  g[{HIT:'hits',MISS:'misses',UNKNOWN:'unknown'}[r.outcome]]++;
  groups.set(r.strategy,g);
 }
 return {experimental:true,cutoff,strategies:[...groups].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([strategy,g])=>({strategy,...g,observations:g.hits+g.misses+g.unknown,causesEstablished:false})),superiorityProven:false};
}

 // Descriptive evidence only: missing measurements are not failed predictions.
export function failureHypotheses(records,cutoff){
 const memory=failureMemory(records,cutoff);
 return {experimental:true,cutoff,hypotheses:memory.strategies.map(s=>({
 strategy:s.strategy,observations:s.observations,
 missingShare:s.unknown/s.observations,
 observedMissShare:s.hits+s.misses?s.misses/(s.hits+s.misses):null,
 nextInvestigation:s.unknown>0?'MEASUREMENT_COVERAGE':'PREDICTION_ERROR_REVIEW',
 causalConclusion:null
 })),causesEstablished:false,callsMade:0,superiorityProven:false};
}
