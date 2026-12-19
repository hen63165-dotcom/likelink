// Inputs must be independently verified, preregistered daily comparisons.
const day=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function reviewPolicy(records,cutoff,{active=false}={}){
 if(!Array.isArray(records)||!day(cutoff)||typeof active!=='boolean')throw new TypeError('invalid review');
 const seen=new Set(),valid=[];
 for(const r of records){
 if(!r||!day(r.day)||r.day>=cutoff||!Number.isInteger(r.deltaLower)||!Number.isInteger(r.deltaUpper)||r.deltaLower< -24||r.deltaUpper>24||r.deltaLower>r.deltaUpper)continue;
 if(seen.has(r.day))throw new Error('duplicate day');seen.add(r.day);valid.push(r);
 }
 valid.sort((a,b)=>a.day.localeCompare(b.day));
 const recent=valid.slice(-20),lower=recent.reduce((s,r)=>s+r.deltaLower,0),upper=recent.reduce((s,r)=>s+r.deltaUpper,0);
 const recommendation=recent.length<20?(active?'REVIEW_REQUIRED':'RESEARCH'):active&&upper<0?'RECOMMEND_ROLLBACK':lower>=20?'RECOMMEND_INDEPENDENT_REVIEW':active?'REVIEW_REQUIRED':'RESEARCH';
 return {experimental:true,recommendation,days:recent.length,lower,upper,productionAuthorized:false,superiorityProven:false};
}
