// Offline evaluation. Outcomes must come from independently verified same-day receipts.
// Unmeasured counterfactuals remain unknown, never failures or successes.
export function compareAllocations(baseline, challenger, outcomes, budget=24){
 if(!Number.isSafeInteger(budget)||budget<0||budget>24||!(outcomes instanceof Map))throw new TypeError('invalid evaluation');
 const grade=ids=>{
  if(!Array.isArray(ids)||ids.length>budget||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'))throw new TypeError('invalid plan');
  let verified=0,rejected=0,unknown=0;
  for(const id of ids){const v=outcomes.get(id);if(v==='VERIFIED')verified++;else if(v==='REJECTED')rejected++;else unknown++;}
  return {verified,rejected,unknown,planned:ids.length,lower:verified,upper:verified+unknown};
 };
 const a=grade(baseline),b=grade(challenger);
 return {experimental:true,baseline:a,challenger:b,deltaLower:b.lower-a.upper,deltaUpper:b.upper-a.lower,superiorityProven:false};
}
