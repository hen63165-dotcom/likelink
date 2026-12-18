import {createHash} from 'node:crypto';
import {compareAllocations} from './evidence-allocation-evaluation.mjs';
const day=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const hash=body=>createHash('sha256').update(JSON.stringify(body)).digest('hex');
export function sealAllocation({date,baseline,challenger,budget=24}){
 if(!day(date))throw new TypeError('invalid date');
 compareAllocations(baseline,challenger,new Map(),budget);
 const body={version:1,date,budget,baseline:[...baseline],challenger:[...challenger]};
 return {body,sha:hash(body)};
}
export function gradeAllocation(seal,{expectedSha,outcomeDate,outcomes}){
 if(!seal?.body||seal.body.version!==1||!day(outcomeDate)||outcomeDate!==seal.body.date||typeof expectedSha!=='string'||hash(seal.body)!==expectedSha||seal.sha!==expectedSha)throw new Error('invalid commitment');
 return compareAllocations(seal.body.baseline,seal.body.challenger,outcomes,seal.body.budget);
}
// A hash alone does not prove timing. Independent pre-outcome receipt retention is required.
