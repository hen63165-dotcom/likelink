// Exploratory policy; never authorizes production. Outcomes must be independently verified by caller.
export function selectPreSignal(records,cutoff){
 const valid=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(!valid(cutoff)||!Array.isArray(records))throw new Error('invalid input');
 const seen=new Set(),rows=[];
 for(const r of records){
 if(!valid(r?.day)||!valid(r?.outcomeDay)||r.outcomeDay>=cutoff||Date.parse(r.outcomeDay)-Date.parse(r.day)!==7*86400000)continue;
 if(seen.has(r.day))throw new Error('duplicate morning');seen.add(r.day);
 const sides=['radar','preSignal','peerSignal'];
 if(!sides.every(s=>{const x=r[s];return x&&['picks','graded','hits'].every(k=>Number.isSafeInteger(x[k]))&&x.hits>=0&&x.hits<=x.graded&&x.graded<=x.picks&&x.picks===20}))continue;
 rows.push(r);
 }
 const independent=[];for(const r of rows.sort((a,b)=>a.day.localeCompare(b.day)))if(!independent.length||Date.parse(r.day)-Date.parse(independent.at(-1).day)>=7*86400000)independent.push(r);
 const scores=['preSignal','peerSignal'].map(side=>({side,lowerGain:independent.reduce((n,r)=>n+r[side].hits-(r.radar.hits+r.radar.picks-r.radar.graded),0)})).sort((a,b)=>b.lowerGain-a.lowerGain);
 const selected=independent.length>=20&&scores[0].lowerGain>=independent.length? scores[0].side:null;
 return {selected,blocks:independent.length,scores,experimental:true,productionAuthorized:false,superiorityProven:false};
}
