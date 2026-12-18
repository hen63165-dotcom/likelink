import {createHash} from 'node:crypto';
// Design only: no actions are executed. Independent pre-outcome retention is required.
export function designRecoveryTrial(pairs,seed){
 if(!Array.isArray(pairs)||typeof seed!=='string'||!seed)throw new TypeError('invalid trial');
 const seen=new Set();
 return pairs.map(pair=>{
 if(!Array.isArray(pair)||pair.length!==2||pair.some(id=>typeof id!=='string'||!id||seen.has(id))||pair[0]===pair[1])throw new Error('invalid or repeated pair');
 const ids=[...pair].sort();ids.forEach(id=>seen.add(id));
 const bit=createHash('sha256').update(JSON.stringify([seed,ids])).digest()[0]&1;
 return {treatment:ids[bit],control:ids[1-bit]};
 });
}
export function gradeRecoveryTrial(assignments,outcomes){
 if(!Array.isArray(assignments)||!(outcomes instanceof Map))throw new TypeError('invalid trial');
 const seen=new Set();let lower=0,upper=0,complete=0;
 const bounds=id=>outcomes.get(id)==='VERIFIED'?[1,1]:outcomes.get(id)==='REJECTED'?[0,0]:[0,1];
 for(const p of assignments){
 if(!p||typeof p.treatment!=='string'||typeof p.control!=='string'||p.treatment===p.control||seen.has(p.treatment)||seen.has(p.control))throw new Error('invalid assignment');
 seen.add(p.treatment);seen.add(p.control);
 const a=bounds(p.treatment),b=bounds(p.control);lower+=a[0]-b[1];upper+=a[1]-b[0];if(a[0]===a[1]&&b[0]===b[1])complete++;
 }
 return {experimental:true,pairs:assignments.length,complete,deltaLower:lower,deltaUpper:upper,causalityProven:false};
}
