// Count-only monitor. 28 Dec is a dated extract of the first public run.
export const archive={day:"2026-12-28",run:"52239796612",today:null,final:null,
  duels:[[13,12].map(hits=>({mornings:1,hits,of:17,unread:3,rankHits:9,rankOf:17,rankUnread:3,won:1,lost:0,tied:0})),
         [0,0].map(()=>({mornings:0,hits:0,of:0,unread:0,rankHits:0,rankOf:0,rankUnread:0,won:0,lost:0,tied:0}))]};
const requireValid=ok=>{if(!ok)throw Error("Invalid public duel totals");};
const count=n=>Number.isSafeInteger(n)&&n>=0;
const date=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&new Date(d+"T00:00:00Z").toISOString().slice(0,10)===d;
const exact=(obj,fields)=>requireValid(obj&&Object.keys(obj).sort().join()===fields.split(" ").sort().join());
export function compare(v){
  const fields="mornings hits of unread rankHits rankOf rankUnread won lost tied";
  exact(v,fields);
  requireValid(Object.values(v).every(count) && v.mornings<=120 && v.won+v.lost+v.tied===v.mornings &&
    v.hits<=v.of && v.rankHits<=v.rankOf && v.of+v.unread===20*v.mornings && v.rankOf+v.rankUnread===20*v.mornings);
  const delta=v.hits-v.rankHits;
  return {low:delta-v.rankUnread,high:delta+v.unread,
    relative:v.of&&v.rankHits?100*(v.hits*v.rankOf/(v.rankHits*v.of)-1):null,
    maxRelative:v.of&&v.rankHits?100*(v.rankOf-v.rankHits)/v.rankHits:null,
    needed:v.rankHits&&v.of?Math.ceil(199*v.rankHits*v.of/(100*v.rankOf)):null};
}

export function monitor(input){
  requireValid(Array.isArray(input)&&input.length>0&&input.length<=35);
  const records=[...input].sort((a,b)=>a.day.localeCompare(b.day));
  const plans=new Map(),seen=new Set();
  const tally={selected:0,graded:0,quiet:0,slots:0,hits:0,baseline:0,unread:0,otherUnread:0,shared:0};
  for(const row of records){
    exact(row,"day run today final duels");
    requireValid(date(row.day)&&row.day>="2026-12-28"&&row.day<="2027-01-31"&&!seen.has(row.day)&&/^\d{1,16}$/.test(row.run));
    seen.add(row.day);
    requireValid(Array.isArray(row.duels)&&row.duels.length===2);
    for(const pair of row.duels){
      requireValid(Array.isArray(pair)&&pair.length===2);
      pair.forEach(compare);
    }
    const {today:t,final:f}=row;
    if(t!==null){
      exact(t,"day n hash");
      requireValid(row.day>="2026-12-29"&&row.day<="2027-01-27"&&t.day===row.day&&count(t.n)&&t.n<=5&&/^[a-f0-9]{64}$/.test(t.hash));
      plans.set(t.day,t);
      tally.selected++;
      if(!t.n)tally.quiet++;
    }
    if(f===null)continue;
    exact(f,"day n hash trial simple sharedMissing");
    const plan=plans.get(f.day);
    requireValid(plan && plan.hash===f.hash && plan.n===f.n && Date.parse(row.day)-Date.parse(f.day)===4*86400000);
    for(const part of [f.trial,f.simple]){
      exact(part,"hits unread");
      requireValid(count(part.hits)&&count(part.unread)&&part.hits+part.unread<=f.n);
    }
    requireValid(count(f.sharedMissing)&&f.sharedMissing<=Math.min(f.trial.unread,f.simple.unread));
    tally.graded++;
    tally.slots+=f.n;
    tally.hits+=f.trial.hits;
    tally.baseline+=f.simple.hits;
    tally.unread+=f.trial.unread;
    tally.otherUnread+=f.simple.unread;
    tally.shared+=f.sharedMissing;
  }
  const delta=tally.hits-tally.baseline;
  return {latest:records.at(-1),...tally,low:delta-tally.otherUnread+tally.shared,high:delta+tally.unread-tally.shared};
}

export function validateSummary(data){
  const fields="selected graded quiet slots hits baseline unread otherUnread shared";
  exact(data,"latest low high "+fields);
  const {latest,selected,graded,quiet,slots,hits,baseline,unread,otherUnread,shared,low,high}=data;
  exact(latest,"day run duels");
  requireValid(typeof latest.run==="string"&&typeof latest.day==="string");
  monitor([{...latest,today:null,final:null}]);
  requireValid(fields.split(" ").every(k=>count(data[k])) && selected<=30 && graded<=selected && quiet<=selected &&
    slots<=graded*5 && hits+unread<=slots && baseline+otherUnread<=slots &&
    shared<=Math.min(unread,otherUnread) && low===hits-baseline-otherUnread+shared && high===hits-baseline+unread-shared);
  return data;
}
