import {evaluationLead} from './genesisEvaluationLead.mjs';
import {failureMemory} from './genesisFailureMemory.mjs';
import {selectPreSignal} from './genesisPreSignalLearning.mjs';
import {peerSignal} from './genesisPreSignalPeers.mjs';
import {preSignal} from './genesisPreSignal.mjs';
import {firstSeen,morning,WS} from './winnerStudy.js';
import {gradeList} from './genesisChallenge.mjs';
export function preSignalReplay(byDay){
 const days=Object.keys(byDay).sort(),first=firstSeen(byDay),memStart=days[0];
 const seen={preSignal:new Set(),peerSignal:new Set(),radar:new Set()}, totals=Object.fromEntries(Object.keys(seen).map(s=>[s,{picks:0,graded:0,hits:0}]));
 let mornings=0;const evals=[],records=[],failures=[],veto={picks:0,graded:0,hits:0,abstained:0},adaptive={picks:0,graded:0,hits:0,abstained:0};
 for(const d of days.slice(14)){
 const target=new Date(Date.parse(d)+WS.h*86400000).toISOString().slice(0,10);
 if(!byDay[target])continue;
 const m=morning(byDay,d,{first,memStart});if(!m)continue;
 const pool=new Set(m.rows.map(r=>r.id));
 const lists={preSignal:preSignal(byDay,d).picks.map(p=>p.id).filter(id=>pool.has(id)),peerSignal:peerSignal(byDay,d).picks.map(p=>p.id).filter(id=>pool.has(id)),radar:m.lists.rank.map(r=>r.id)};
 mornings++;
 evals.push({d,lists,grades:Object.fromEntries(Object.entries(lists).map(([side,ids])=>[side,gradeList(m,ids)]))});
 const decision=selectPreSignal(records,d);
 if(decision.selected){const g=gradeList(m,lists[decision.selected]);for(const k of ['picks','graded','hits'])adaptive[k]+=g[k];}else adaptive.abstained++;
 const memory=failureMemory(failures,d);
 const history=memory.strategies.find(x=>x.strategy===decision.selected);
 if(decision.selected&&!(history&&history.observations>=20&&(history.misses+history.unknown)/history.observations>=0.8)){const g=gradeList(m,lists[decision.selected]);for(const k of ['picks','graded','hits'])veto[k]+=g[k];}else veto.abstained++;
 for(const [strategy,ids] of Object.entries(lists)){const g=gradeList(m,ids),hits=new Set(g.hitIds),graded=new Set(g.gradedIds);for(const id of ids)failures.push({strategy,id,outcomeDay:target,outcome:hits.has(id)?'HIT':graded.has(id)?'MISS':'UNKNOWN'});}
 records.push({day:d,outcomeDay:target,...Object.fromEntries(Object.entries(lists).map(([side,ids])=>[side,gradeList(m,ids)]))});
 for(const [side,ids] of Object.entries(lists)){
 const unique=ids.filter(id=>!seen[side].has(id));unique.forEach(id=>seen[side].add(id));
 const g=gradeList(m,unique);for(const k of ['picks','graded','hits'])totals[side][k]+=g[k];
 }
 }
 for(const t of Object.values(totals)){t.precision=t.graded?t.hits/t.graded:null;t.coverage=t.picks?t.graded/t.picks:null;t.unknown=t.picks-t.graded;t.lower=t.picks?t.hits/t.picks:null;t.upper=t.picks?(t.hits+t.unknown)/t.picks:null;}
 const lead=Object.fromEntries(['preSignal','peerSignal'].map(side=>[side,evals.length?evaluationLead(evals.map(e=>({d:e.d,lists:{genesis:e.lists[side],radar:e.lists.radar},grades:{genesis:e.grades[side],radar:e.grades.radar}})),{from:evals[0].d,to:evals.at(-1).d}):null]));
 return {mornings,totals,adaptive,veto,lead,experimental:true,retrospectiveExploration:true,superiorityProven:false,storeCalls:0};
}
