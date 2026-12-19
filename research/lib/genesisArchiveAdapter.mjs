import {rowsFromMemory} from './genesisMemory.mjs';
import {experimentFeedback} from './genesisFeedback.mjs';
// Integration boundary only. Archive and receipts must be verified by the existing
// infrastructure before calling. No archive writes, network calls or signing.
export function archiveFeedback(byDay,experiments,receipts,{observedThrough}={}){
 if(!Array.isArray(experiments)||!receipts||typeof receipts!=='object')throw new TypeError('invalid inputs');
 const rows=rowsFromMemory(byDay);
 const grades=[],failureRecords=[],pending=[],seen=new Set();
 for(const experiment of experiments){
  const cutoff=experiment?.body?.cutoff;
  if(typeof cutoff!=='string'||seen.has(cutoff))throw new Error('invalid or duplicate experiment');
  seen.add(cutoff);
  const receipt=Object.hasOwn(receipts,cutoff)?receipts[cutoff]:null;
  if(!receipt||typeof receipt.sha!=='string'||typeof receipt.sheetSha!=='string')throw new Error('missing independent receipt');
  const feedback=experimentFeedback(experiment,rows,{expectedSha:receipt.sha,expectedSheetSha:receipt.sheetSha,observedThrough});
  if(feedback.status==='PENDING')pending.push(cutoff);
  else {grades.push(...feedback.grades);failureRecords.push(...feedback.failureRecords);}
 }
 return {experimental:true,grades,failureRecords,pending,superiorityProven:false};
}
