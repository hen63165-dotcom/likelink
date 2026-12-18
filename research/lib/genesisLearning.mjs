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
 return {experimental:true,cutoff,matureDays:seen.size,totals,scores,selected,superiorityProven:false};
}
