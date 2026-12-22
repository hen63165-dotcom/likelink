import {gradeSheet} from './genesisProtocol.mjs';
import {gradeOpportunity} from './genesisOpportunity.mjs';
import {snapshot} from './genesisShadow.mjs';
// Receipts must be independently retained by caller before outcomes exist.
export function experimentFeedback(experiment,rows,{expectedSha,expectedSheetSha,observedThrough}={}){
 const result=gradeOpportunity(experiment,rows,{expectedSha,observedThrough});
 if(result.status==='PENDING')return {status:'PENDING',grades:[],failureRecords:[]};
 const sheet=experiment.body.sheet;
 const grade=gradeSheet(sheet,rows,{expectedSha:expectedSheetSha,observedThrough});
 const target=grade.outcomeDay;
 const before=new Map(sheet.body.baseline.map(r=>[r.id,r.orders]));
 const after=new Map(snapshot(rows,target).filter(r=>r.day===target).map(r=>[r.id,r.orders]));
 const failureRecords=[];
 for(const strategy of ['genesis','popularity','momentum'])for(const id of sheet.body.prediction[strategy]){
  const b=before.get(id),a=after.get(id);
  failureRecords.push({strategy,id,outcomeDay:target,outcome:!b||a===undefined?'UNKNOWN':a>=2*b?'HIT':'MISS'});
 }

 // Research-only reconciliation: both learning inputs must describe identical outcomes.
 for(const strategy of ['genesis','popularity','momentum']){
  const records=failureRecords.filter(r=>r.strategy===strategy);
  const counts={hits:0,misses:0,unknown:0,total:records.length};
  for(const r of records)counts[{HIT:'hits',MISS:'misses',UNKNOWN:'unknown'}[r.outcome]]++;
  const expected=grade.results?.[strategy];
  if(!expected||Object.keys(counts).some(k=>counts[k]!==expected[k]))throw new Error('GENESIS feedback evidence mismatch: '+strategy);
 }
 return {status:'EXPERIMENTAL',grades:[grade],failureRecords,opportunity:result,superiorityProven:false};
}
