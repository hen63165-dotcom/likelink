// Offline only. Caller must supply independently verified, comparable daily experiments.
const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function chooseReserve(records,cutoff){
 if(!Array.isArray(records)||!validDay(cutoff))throw new TypeError('invalid input');
 const seen=new Set(),groups=new Map();
 for(const r of records){
  if(!r||!validDay(r.day)||r.day>=cutoff||!Number.isInteger(r.reserve)||r.reserve<0||r.reserve>12||!Number.isInteger(r.deltaLower)||!Number.isInteger(r.deltaUpper)||r.deltaLower< -24||r.deltaUpper>24||r.deltaLower>r.deltaUpper)continue;
  const key=r.day+'|'+r.reserve;if(seen.has(key))throw new Error('duplicate experiment');seen.add(key);
  const g=groups.get(r.reserve)||{reserve:r.reserve,days:0,lower:0,upper:0};g.days++;g.lower+=r.deltaLower;g.upper+=r.deltaUpper;groups.set(r.reserve,g);
 }
 const evidence=[...groups.values()].sort((a,b)=>a.reserve-b.reserve);
 const eligible=evidence.filter(g=>g.days>=20&&g.lower/g.days>=1).sort((a,b)=>b.lower/b.days-a.lower/a.days||a.reserve-b.reserve);
 return {experimental:true,reserve:eligible[0]?.reserve??null,evidence,superiorityProven:false};
}
