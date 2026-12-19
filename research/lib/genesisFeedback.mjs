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
 return {status:'EXPERIMENTAL',grades:[grade],failureRecords,opportunity:result,superiorityProven:false};
}
