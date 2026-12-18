// Separate diagnostic; does not change EXP-009 or establish prospective superiority.
const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function evaluationLead(evals,{from,to}){
 if(!Array.isArray(evals)||!validDay(from)||!validDay(to)||from>to)throw new TypeError('invalid evaluation window');
 const seen=new Set(),first={genesis:new Map(),radar:new Map()},hits=new Set();
 for(const e of [...evals].sort((a,b)=>String(a?.d).localeCompare(String(b?.d)))){
 if(!validDay(e?.d))throw new TypeError('invalid morning');
 if(e.d<from||e.d>to)continue;
 if(seen.has(e.d))throw new Error('duplicate morning');seen.add(e.d);
 for(const side of ['genesis','radar']){
 const ids=e.lists?.[side],win=e.grades?.[side]?.hitIds;
 if(!Array.isArray(ids)||!Array.isArray(win)||win.some(id=>!ids.includes(id)))throw new Error('invalid evidence');
 for(const id of ids)if(!first[side].has(id))first[side].set(id,e.d);
 for(const id of win)hits.add(id);
 }
 }
 const diffs=[];let onlyGenesis=0,onlyRadar=0;
 for(const id of hits){const a=first.genesis.get(id),b=first.radar.get(id);if(a&&b)diffs.push((Date.parse(b)-Date.parse(a))/86400000);else if(a)onlyGenesis++;else if(b)onlyRadar++;}
 diffs.sort((a,b)=>a-b);const n=diffs.length;
 return {experimental:true,from,to,mornings:seen.size,both:n,onlyGenesis,onlyRadar,genesisEarlier:diffs.filter(x=>x>0).length,radarEarlier:diffs.filter(x=>x<0).length,same:diffs.filter(x=>x===0).length,medianDays:n?(diffs[Math.floor((n-1)/2)]+diffs[Math.floor(n/2)])/2:null,superiorityProven:false};
}
