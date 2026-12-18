import {createHash} from 'node:crypto';
import {preSignal} from './genesisPreSignal.mjs';
import {peerSignal} from './genesisPreSignalPeers.mjs';
import {forwardLists} from './genesisChallenge.mjs';
import {morning} from './winnerStudy.js';
import {gradeList} from './genesisChallenge.mjs';
import {rowsFromMemory} from './genesisMemory.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function sealPreSignal(byDay,day,{sourceCommit,protocolSha}={}){
 if(!/^[a-f0-9]{40}$/.test(sourceCommit||'')||!/^[a-f0-9]{64}$/.test(protocolSha||''))throw new Error('missing provenance');
 if(Object.keys(byDay).some(d=>d>day))throw new Error('future archive supplied');
 const f=forwardLists(byDay,rowsFromMemory(byDay),day);if(!f)return null;
 const lists={radar:f.lists.radar,preSignal:preSignal(byDay,day).picks.map(p=>p.id).filter(id=>Object.hasOwn(f.base,id)),peerSignal:peerSignal(byDay,day).picks.map(p=>p.id).filter(id=>Object.hasOwn(f.base,id))};
 const baseline=Object.fromEntries([...new Set(Object.values(lists).flat())].sort().map(id=>[id,f.base[id]]));
 const body={version:1,day,outcomeDay:f.outcomeDay,sourceCommit,protocolSha,lists,baseline};
 return {body,sha:hash(body),independentTimestampVerified:false};
}
export function gradePreSignal(sheet,byDay,expectedSha){
 if(!expectedSha||hash(sheet.body)!==expectedSha||sheet.sha!==expectedSha)throw new Error('commitment mismatch');
 const b=sheet.body;
 if(!byDay[b.outcomeDay]?.o) return {status:'PENDING_OUTCOME',superiorityProven:false};
 const frozen={...byDay,[b.day]:{...byDay[b.day],o:b.baseline}};
 const m=morning(frozen,b.day);
 if(!m||m.T!==b.outcomeDay)throw new Error('outcome mismatch');
 const results=Object.fromEntries(Object.entries(b.lists).map(([side,ids])=>{const g=gradeList(m,ids);return [side,{...g,unknown:g.picks-g.graded}]}));
 return {day:b.day,outcomeDay:b.outcomeDay,results,independentTimestampVerified:false,superiorityProven:false};
}
