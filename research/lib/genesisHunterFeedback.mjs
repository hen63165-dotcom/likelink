import {snapshot} from './genesisShadow.mjs';
// Historical observation coverage is not proof of incremental information value.
export function hunterFeedback(plan,rows,measurementDay){
 if(!plan||!Array.isArray(plan.exploration)||!Array.isArray(plan.exploitation)||typeof measurementDay!=='string'||measurementDay<=plan.cutoff) throw new TypeError('invalid evaluation');
 const ids=[...plan.exploration,...plan.exploitation];
 if(new Set(ids).size!==ids.length||!Number.isSafeInteger(plan.budget)||plan.budget<0||plan.budget>24||ids.length>plan.budget) throw new Error('invalid allocation');
 const clean=snapshot(rows,measurementDay);
 const before=new Map(),after=new Map();
 for(const r of clean){if(r.day<=plan.cutoff) before.set(r.id,r.orders);if(r.day===measurementDay) after.set(r.id,r.orders);}
 const groups={},missingIds=[];
 for(const name of ['exploration','exploitation']){
  let observed=0,changed=0,missing=0,newBaseline=0;
  for(const id of plan[name]){
   if(!after.has(id)){missing++;missingIds.push(id);continue;}
   observed++;
   if(!before.has(id)) newBaseline++;
   else if(before.get(id)!==after.get(id)) changed++;
  }
  const total=plan[name].length;
  groups[name]={total,observed,changed,missing,newBaseline,coverage:total?observed/total:null};
 }
 return {experimental:true,measurementDay,groups,missingIds,incrementalValueProven:false,superiorityProven:false};
}
