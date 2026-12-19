// Shadow planning only. Inputs must already pass existing pre-market gates.
export function allocateEvidence(fresh=[],existing=[],{budget=24,reserve=6}={}){
 if(!Array.isArray(fresh)||!Array.isArray(existing)||!Number.isSafeInteger(budget)||budget<0||budget>24||!Number.isSafeInteger(reserve)||reserve<0||reserve>24)throw new TypeError('invalid budget');
 const seen=new Set();
 const clean=rows=>rows.filter(c=>c&&typeof c.id==='string'&&/^\d{6,20}$/.test(c.id)&&typeof c.look==='string'&&c.look.trim()&&Number.isFinite(c.rise)&&Number.isFinite(c.listings)&&c.listings>=0&&c.listings<=2000&&c.benchmarkEligible===true).sort((a,b)=>b.rise-a.rise||(a.id<b.id?-1:a.id>b.id?1:0));
 const f=clean(fresh),e=clean(existing),out=[];
 const take=(rows,n,lane)=>{let count=0;for(const c of rows){if(count>=n||out.length>=budget)break;if(seen.has(c.id))continue;seen.add(c.id);out.push({id:c.id,lane});count++;}};
 take(e,Math.min(reserve,Math.floor(budget/2)),'existing');
 take(f,budget-out.length,'fresh');
 take(e,budget-out.length,'existing');
 return {experimental:true,budget,planned:out,callsMade:0,improvementProven:false};
}
