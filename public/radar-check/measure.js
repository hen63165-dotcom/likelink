// Independent descriptive replay. Never used by the sealed forecaster.
const day = s => Date.parse(s + "T00:00:00Z") / 86400000;
const validDay = s => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isInteger(day(s)) && new Date(day(s)*86400000).toISOString().slice(0,10) === s;
const check = ok => { if (!ok) throw Error("Invalid or inconsistent public evidence"); };
const simple = (a,b) => b.pace-a.pace || (a.id<b.id ? -1 : a.id>b.id ? 1 : 0);
const count = x => Number.isSafeInteger(x) && x>=0;
const total = rows => rows.reduce((n,x)=>n+x.hit,0);

// Research challenger. Estimate target crossings among similar prior listings,
// with a weekly-momentum prior. Only observations past the one-day grace period.
function estimate(x, history) {
  let weight=0, hits=0;
  for (const y of history) {
    const d = ((x.size-y.size)/1.25)**2 + ((x.speed-y.speed)/0.7)**2 + ((x.confirm-y.confirm)/0.7)**2;
    if (d>16) continue;
    const w=1/(1+d)**2;
    hits+=w*y.hit;
    weight+=w;
  }
  return (hits+5*Math.max(0,Math.min(1,x.speed/4)))/(weight+5);
}

export function replay(data,h) {
  check([3,7].includes(h) && validDay(data?.at) && Array.isArray(data.cases) &&
    data.columns?.slice(0,12).join() === "horizon,day,item,orders,pacePerDay,modelChancePct,rankingChancePct,ordersAfter,grew,radarLowWeekPct,learnChancePct,confirmedPacePerDay");
  const groups=new Map(), keys=new Set();
  for (const row of data.cases) {
    check(Array.isArray(row) && [3,7].includes(row[0]));
    if(row[0]!==h)continue;
    const [,date,id,n,pace,,,after,hit,,,confirmed]=row;
    check(validDay(date) && day(date)+h<=day(data.at) && typeof id==="string" && /^\d+$/.test(id) &&
      !keys.has(date+":"+id) && count(n) && n>=10 && count(after) &&
      Number.isFinite(pace) && Number.isFinite(confirmed) &&
      hit===Number(after>=n+1 && after>=n*(1+(h===3?10:25)/100)));
    keys.add(date+":"+id);
    if(!groups.has(date))groups.set(date,[]);
    groups.get(date).push({id,pace,hit,size:Math.log(n),speed:Math.asinh(25*pace),confirm:Math.asinh(25*confirmed)});
  }
  check(groups.size>0);
  const days=[...groups.keys()].sort(), history=[], records=[];
  let cursor=0;
  for (const date of days) {
    while(day(days[cursor])+h+1 < day(date)) history.push(...groups.get(days[cursor++]));
    const pool=groups.get(date).sort(simple), k=Math.min(20,Math.floor(pool.length/5));
    check(k>0);
    const model=history.length<500 ? pool : pool.map(x=>({...x,score:estimate(x,history)})).sort((a,b)=>b.score-a.score||simple(a,b));
    records.push({date,n:pool.length,k,available:total(pool),training:history.length,
      baseline:pool.slice(0,k).map(x=>x.hit), research:model.slice(0,k).map(x=>x.hit)});
  }
  return records;
}

export function summary(records,limit) {
  check([1,5,20].includes(limit) && records.length>0);
  const s={slots:0,possible:0,baseline:0,research:0,wins:0,losses:0,ties:0,days:records.length,rows:0};
  for(const r of records){
    const k=Math.min(r.k,limit), hits=arr=>arr.slice(0,k).reduce((a,b)=>a+b,0);
    const a=hits(r.baseline), b=hits(r.research);
    s.rows+=r.n; s.slots+=k; s.possible+=Math.min(k,r.available);
    s.baseline+=a; s.research+=b;
    s[b>a?"wins":b<a?"losses":"ties"]++;
  }
  return s;
}

export function sealed(board,h){
  const row=board?.versus?.horizons?.find(x=>x.h===h);
  const d=row?.leaderDuel;
  check(d && [d.wins,d.losses,d.ties].every(count) && d.wins+d.losses+d.ties<=row.days &&
    Number.isFinite(d.p) && d.p>=0 && d.p<=1);
  for (const part of [row.leader,row.rank]) check(count(part?.hits) && count(part?.of) && part.hits<=part.of);
  return {leader:row.leader,rank:row.rank,duel:d};
}
