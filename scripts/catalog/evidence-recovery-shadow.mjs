import {diagnoseReceipts} from './evidence-recovery.mjs';
import {recoveryPlan} from './evidence-recovery-plan.mjs';
import {shadowAllocation} from './evidence-allocation-shadow.mjs';
// Only independently pre-gated candidates may enter the allocation experiment.
export function recoveryShadow({candidates,picks,now,allocation}){
 const diagnostic=diagnoseReceipts(candidates,picks,{now});
 const recovery=recoveryPlan(diagnostic);
 if(diagnostic.status!=='DIAGNOSTIC_ONLY')return {experimental:true,status:'BLOCKED',diagnostic,recovery,allocation:null,callsMade:0};
 // Integration (18.12): only an item whose own data needs review or investigation is held out of the allocation.
 // A demand-only rejection (MONITOR) stays eligible on a later day, a verified item needs no recovery read, and an
 // invalid input names no product.
 const blocked=new Set(recovery.items.filter(i=>i.id!==null&&(i.action==='REVIEW_EXISTING_DATA'||i.action==='INVESTIGATE')).map(i=>i.id));
 const filter=rows=>rows.filter(r=>!blocked.has(r.id));
 const experiment=shadowAllocation({...allocation,fresh:filter(allocation.fresh),existing:filter(allocation.existing)});
 return {experimental:true,status:'SHADOW_ONLY',diagnostic,recovery,allocation:experiment,callsMade:0,productionAuthorized:false,superiorityProven:false};
}
