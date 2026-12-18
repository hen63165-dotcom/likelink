// Exploratory ranking only. Rolling 30-day order changes are not daily sales.
const median=a=>{const s=[...a].sort((x,y)=>x-y);return (s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2};
const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function preSignal(byDay,cutoff,{limit=20}={}){
 if(!validDay(cutoff)||!Number.isInteger(limit)||limit<1||limit>20)throw new Error('invalid configuration');
 const days=Array.from({length:15},(_,i)=>new Date(Date.parse(cutoff)-(14-i)*86400000).toISOString().slice(0,10));
 const current=byDay[cutoff]?.o||{}, candidates=[];
 for(const [id,base] of Object.entries(current)){
 if(!/^\d{6,20}$/.test(id)||!Number.isSafeInteger(base)||base<10)continue;
 const values=days.map(d=>byDay[d]?.o?.[id]);
 if(values.some(v=>!Number.isSafeInteger(v)||v<0))continue;
 const changes=values.slice(1).map((v,i)=>Math.log1p(v)-Math.log1p(values[i]));
 const past=changes.slice(0,11), recent=changes.slice(11);
 const normal=median(past), noise=median(past.map(v=>Math.abs(v-normal)));
 const pace=median(recent), acceleration=pace-normal;
 if(pace<=0||acceleration<=0||recent.filter(v=>v>0).length<2)continue;
 const score=acceleration/Math.max(0.02,noise*1.4826);
 candidates.push({id,base,score,pace,acceleration,noise});
 }
 candidates.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
 return {cutoff,eligible:candidates.length,candidates,picks:candidates.slice(0,limit),experimental:true,superiorityProven:false,storeCalls:0};
}
