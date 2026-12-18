import {diagnoseReceipts} from './evidence-recovery.mjs';
import {recoveryPlan} from './evidence-recovery-plan.mjs';
import {shadowAllocation} from './evidence-allocation-shadow.mjs';
// Only independently pre-gated candidates may enter the allocation experiment.
export function recoveryShadow({candidates,picks,now,allocation}){
 const diagnostic=diagnoseReceipts(candidates,picks,{now});
 const recovery=recoveryPlan(diagnostic);
 if(diagnostic.status!=='DIAGNOSTIC_ONLY')return {experimental:true,status:'BLOCKED',diagnostic,recovery,allocation:null,callsMade:0};
 const blocked=new Set(recovery.items.map(i=>i.id));
 const filter=rows=>rows.filter(r=>!blocked.has(r.id));
 const experiment=shadowAllocation({...allocation,fresh:filter(allocation.fresh),existing:filter(allocation.existing)});
 return {experimental:true,status:'SHADOW_ONLY',diagnostic,recovery,allocation:experiment,callsMade:0,productionAuthorized:false,superiorityProven:false};
}
