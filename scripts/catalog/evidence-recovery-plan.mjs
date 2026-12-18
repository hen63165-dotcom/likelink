// Research only. No calls, writes, approvals or changes to existing gates.
export function recoveryPlan(report){
 if(!report||!Array.isArray(report.items))throw new TypeError('invalid report');
 const local=new Set(['PRICE_BENCHMARK_UNAVAILABLE','NO_SCREENED_IMAGES','CANDIDATE_MISMATCH','DUPLICATE_ID','SCREEN_GATE']);
 const demand=new Set(['DEMAND_GATE','DUPE_GATE']);
 const items=report.items.map(item=>{
  if(!item||!Array.isArray(item.reasons))throw new TypeError('invalid diagnostic');
  if(item.id===null)return {id:null,action:'INVALID_INPUT',reasons:[...item.reasons],providerCallAuthorized:false};
  if(typeof item.id!=='string')throw new TypeError('invalid diagnostic');
  let action='INVESTIGATE';
  if(item.status==='VERIFIED'&&item.reasons.length===0)action='NO_ACTION';
  else if(item.status==='REJECTED'&&item.reasons.length&&item.reasons.every(r=>local.has(r)))action='REVIEW_EXISTING_DATA';
  else if(item.status==='REJECTED'&&item.reasons.length&&item.reasons.every(r=>demand.has(r)))action='MONITOR';
  return {id:item.id,action,reasons:[...item.reasons],providerCallAuthorized:false};
 });
 return {experimental:true,sourceStatus:report.status,items,callsMade:0,superiorityProven:false};
}
