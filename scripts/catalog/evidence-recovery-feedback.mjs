const day=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
// Caller must independently verify receipts and action execution. Association is not causation.
export function recoveryFeedback(records,cutoff){
 if(!Array.isArray(records)||!day(cutoff))throw new TypeError('invalid input');
 const seen=new Set(),groups=new Map();
 for(const r of records){
  if(!r||typeof r.id!=='string'||!r.id||!day(r.actionDay)||!day(r.outcomeDay)||r.actionDay>=r.outcomeDay||r.outcomeDay>=cutoff||!['REVIEW_EXISTING_DATA','MONITOR','INVESTIGATE'].includes(r.action)||!['VERIFIED','REJECTED','UNKNOWN'].includes(r.outcome))continue;
  const key=JSON.stringify([r.id,r.actionDay]);if(seen.has(key))throw new Error('duplicate action');seen.add(key);
  const g=groups.get(r.action)||{action:r.action,verified:0,rejected:0,unknown:0};g[{VERIFIED:'verified',REJECTED:'rejected',UNKNOWN:'unknown'}[r.outcome]]++;groups.set(r.action,g);
 }
 return {experimental:true,cutoff,actions:[...groups.values()].sort((a,b)=>a.action.localeCompare(b.action)),causalityProven:false,superiorityProven:false};
}
