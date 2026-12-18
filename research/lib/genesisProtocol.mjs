import {createHash} from 'node:crypto';
import {shadowRank,judge} from './genesisShadow.mjs';
export const protocol=Object.freeze({version:'genesis-protocol-1',horizon:7,limit:20,growth:1,minMornings:20});
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function prepareSheet(rows,cutoff){
  const prediction=shadowRank(rows,cutoff,protocol.limit);
  const outcomeDay=new Date(Date.parse(cutoff)+protocol.horizon*86400000).toISOString().slice(0,10);
  const selected=new Set([...prediction.genesis,...prediction.popularity,...prediction.momentum]);
  const baseline=prediction.candidates.filter(c=>selected.has(c.id)).map(c=>({id:c.id,day:cutoff,orders:c.orders}));
  const body={protocol:{...protocol},prediction,outcomeDay,baseline};
  return {body,sha:hash(body)};
}
// A digest detects edits only against an independently retained original digest.
// It does not prove when the sheet was created.
export function gradeSheet(sheet,rows,{expectedSha,observedThrough}={}){
  if(!sheet?.body||typeof expectedSha!=='string'||sheet.sha!==expectedSha||hash(sheet.body)!==expectedSha) throw new Error('unverified sheet');
  if(JSON.stringify(sheet.body.protocol)!==JSON.stringify(protocol)) throw new Error('protocol mismatch');
  const {prediction,outcomeDay}=sheet.body;
  const target=new Date(Date.parse(prediction.cutoff)+protocol.horizon*86400000).toISOString().slice(0,10);
  if(target!==outcomeDay) throw new Error('target mismatch');
  if(typeof observedThrough!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(observedThrough)||!Number.isFinite(Date.parse(observedThrough))||new Date(observedThrough).toISOString().slice(0,10)!==observedThrough) throw new Error('invalid observation date');
  if(observedThrough<target) return {status:'PENDING'};
  if(!Array.isArray(sheet.body.baseline)) throw new Error('missing sealed baseline');
  const evaluationRows=[...sheet.body.baseline,...rows.filter(r=>r?.day===target)];
  return {status:'EXPERIMENTAL',...judge(prediction,evaluationRows,target,protocol.growth)};
}
