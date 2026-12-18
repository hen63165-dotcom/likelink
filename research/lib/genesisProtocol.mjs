import {createHash} from 'node:crypto';
import {shadowRank,judge} from './genesisShadow.mjs';
export const protocol=Object.freeze({version:'genesis-protocol-1',horizon:7,limit:20,growth:1,minMornings:20});
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function prepareSheet(rows,cutoff){
  const prediction=shadowRank(rows,cutoff,protocol.limit);
  const outcomeDay=new Date(Date.parse(cutoff)+protocol.horizon*86400000).toISOString().slice(0,10);
  const body={protocol:{...protocol},prediction,outcomeDay};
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
  if(typeof observedThrough!=='string'||observedThrough<target) return {status:'PENDING'};
  return {status:'EXPERIMENTAL',...judge(prediction,rows,target,protocol.growth)};
}
