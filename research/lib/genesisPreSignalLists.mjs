import {preSignal} from './genesisPreSignal.mjs';
import {peerSignal} from './genesisPreSignalPeers.mjs';
export function preSignalLists(byDay,day){
 const raw=preSignal(byDay,day),peer=peerSignal(byDay,day);
 const days=Array.from({length:15},(_,i)=>new Date(Date.parse(day)-(14-i)*86400000).toISOString().slice(0,10));
 const pool=Object.entries(byDay[day]?.o||{}).filter(([id,b])=>/^\d{6,20}$/.test(id)&&Number.isSafeInteger(b)&&b>=10&&days.every(d=>Number.isSafeInteger(byDay[d]?.o?.[id])&&byDay[d].o[id]>=0)&&byDay[days[7]].o[id]>0);
 const eligible=new Set(pool.map(([id])=>id));
 const radar=pool.sort(([a,x],[b,y])=>y/byDay[days[7]].o[b]-x/byDay[days[7]].o[a]||y-x||a.localeCompare(b)).slice(0,20).map(([id])=>id);
 return {eligible:eligible.size,lists:{radar,preSignal:raw.candidates.filter(p=>eligible.has(p.id)).slice(0,20).map(p=>p.id),peerSignal:peer.candidates.filter(p=>eligible.has(p.id)).slice(0,20).map(p=>p.id)},baseline:Object.fromEntries(pool)};
}
