import {allocateEvidence} from './evidence-allocation.mjs';
import {chooseReserve} from './evidence-allocation-learning.mjs';
import {compareAllocations} from './evidence-allocation-evaluation.mjs';
// Baseline must be the actual existing planner output, not a reconstructed proxy.
export function shadowAllocation({fresh,existing,baseline,records=[],cutoff,budget=24,outcomes}){
 const learning=chooseReserve(records,cutoff);
 const reserve=learning.reserve??6;
 const plan=allocateEvidence(fresh,existing,{budget,reserve});
 const comparison=outcomes===undefined?null:compareAllocations(baseline,plan.planned.map(p=>p.id),outcomes,budget);
 return {experimental:true,cutoff,reserve,policy:learning.reserve===null?'FIXED_EXPERIMENT':'LEARNED_EXPERIMENT',learning,plan,comparison,productionAuthorized:false,superiorityProven:false};
}
