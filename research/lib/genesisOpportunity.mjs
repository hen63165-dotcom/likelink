import {commercialDNA} from './genesisCommercialDNA.mjs';
import {rowsFromMemory} from './genesisMemory.mjs';
import {prepareSheet} from './genesisProtocol.mjs';
import {chooseStrategy} from './genesisLearning.mjs';
import {createHash} from 'node:crypto';
// Research only. Grades and comparable price status require independent caller verification.
export function opportunityExperiment(byDay,cutoff,{grades=[],comparablePrices=false}={}){
 const sheet=prepareSheet(rowsFromMemory(byDay),cutoff);
 const learning=chooseStrategy(grades,cutoff);
 const profiles=commercialDNA(byDay,cutoff,{comparablePrices});
 const eligible=profiles.filter(p=>p.orders!==null&&p.growth3!==null&&p.growth7!==null&&p.recentCoverage>=5/7&&p.consistentGrowth);
 const score=p=>Math.min(Math.log1p(p.growth3),Math.log1p(p.growth7))*p.recentCoverage;
 const candidates=eligible.sort((a,b)=>score(b)-score(a)||(a.id<b.id?-1:a.id>b.id?1:0)).slice(0,20).map(p=>({...p,score:score(p)}));
 const adaptivePicks=learning.selected===null?null:[...sheet.body.prediction[learning.selected]];
 const body={version:'opportunity-experiment-2',cutoff,sheet,learning,adaptivePicks,candidates,experimental:true,superiorityProven:false,productionDecision:null};
 return {body,sha:createHash('sha256').update(JSON.stringify(body)).digest('hex')};
}
