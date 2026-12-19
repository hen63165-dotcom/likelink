// Order-volume peers, not category peers: category metadata is not assumed.
import {preSignal} from './genesisPreSignal.mjs';
const median=a=>{const s=[...a].sort((x,y)=>x-y);return (s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2};
export function peerSignal(byDay,cutoff,{limit=20}={}){
 if(!Number.isInteger(limit)||limit<1||limit>20)throw new Error('invalid limit');
 const raw=preSignal(byDay,cutoff,{limit:20});
 const groups=new Map(),days=Array.from({length:4},(_,i)=>new Date(Date.parse(cutoff)-(3-i)*86400000).toISOString().slice(0,10));
 for(const [id,base] of Object.entries(byDay[days[0]]?.o||{})){
 if(!/^\d{6,20}$/.test(id)||!Number.isSafeInteger(base)||base<10)continue;
 const v=days.map(d=>byDay[d]?.o?.[id]);if(v.some(x=>!Number.isSafeInteger(x)||x<0))continue;
 const band=Math.floor(Math.log10(base)),pace=(Math.log1p(v[3])-Math.log1p(v[0]))/3;
 if(!groups.has(band))groups.set(band,[]);groups.get(band).push({id,pace});
 }
 const picks=[];
 for(const p of raw.candidates){
 const base=byDay[days[0]]?.o?.[p.id];const peers=(groups.get(Math.floor(Math.log10(base)))||[]).filter(x=>x.id!==p.id);
 if(peers.length<20)continue;
 const ownPace=(Math.log1p(p.base)-Math.log1p(base))/3;
 const relative=ownPace-median(peers.map(x=>x.pace));if(relative<=0)continue;
 picks.push({...p,relative,peerCount:peers.length,peerScore:p.score*relative});
 }
 picks.sort((a,b)=>b.peerScore-a.peerScore||a.id.localeCompare(b.id));
 return {cutoff,candidates:picks,picks:picks.slice(0,limit),peerType:'ORDER_VOLUME_BAND',experimental:true,superiorityProven:false,storeCalls:0};
}
