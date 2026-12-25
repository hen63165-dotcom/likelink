// Separate, prospective test. No access to future readings in the selector.
import { dayNum, dayStr, rowsOf } from "./missLab.js";

export const TRIAL = Object.freeze({version:"continuation-1", k:20, start:"2026-12-26",
  days:60, sides:Object.freeze(["ranking","learned3","continuation"])});

// Estimate progress toward the integer target over three days after
// removing the strongest daily gain. Keep declines, even after a spike.
export function strength(counts) {
  if(counts.length!==5 || !counts.every(x=>Number.isSafeInteger(x)&&x>=0)) return null;
  const steps=counts.slice(1).map((x,i)=>x-counts[i]);
  const sustained=counts[4]-counts[0]-Math.max(0,...steps);
  return sustained/Math.ceil(counts[4]/10);
}

// Only the two previously sealed top twenties and their five recent counts.
// No retuning during the trial. A shared choice or a data gap cannot trigger a swap.
const readings=(series,until)=>rowsOf((series??[]).filter(r=>Array.isArray(r) && r[0]<=until && r[1]!=null && String(r[1]).trim()!=="" && Number.isSafeInteger(Number(r[1]))));
export function choose(items,source) {
  const {d,pool,sides:{ranking,learned3}}=source;
  const n=dayNum(d), signals=new Map();
  if(!Number.isInteger(pool)||pool<60) throw Error("thin pool");
  for(const list of [ranking,learned3]){
    if(list.length!==20 || new Set(list.map(([id])=>id)).size!==20) throw Error("invalid list");
    for(const [id,base] of list){
      if(typeof id!=="string" || !/^\d{6,20}$/.test(id) || !Number.isSafeInteger(base) || base<10) throw Error("invalid pick");
      const counts=new Map(readings(items[id],d).slice(-5));
      if(counts.get(n)!==base) throw Error("base mismatch");
      signals.set(id,strength([4,3,2,1,0].map(i=>counts.get(n-i))));
    }
  }
  const ranks=new Set(ranking.map(([id])=>id)), learned=new Set(learned3.map(([id])=>id));
  const options=learned3.filter(([id])=>!ranks.has(id) && signals.get(id)>=1);
  const continuation=ranking.map(p=>p.slice());
  // Replace weaker-ranked stalls first, never more than a quarter of the list.
  let swaps=0;
  for(let i=19;i>=0 && options.length && swaps<5;i--){
    const id=ranking[i][0];
    if(!learned.has(id) && signals.get(id)!==null && signals.get(id)<=0){
      continuation[i]=options.shift().slice();
      swaps++;
    }
  }
  return {d,pool,sides:{ranking,learned3,continuation}};
}

const offset=d=>dayNum(d)-dayNum(TRIAL.start);
function grade(sheet,items){
  const due=dayNum(sheet.d)+3, outcomes=new Map();
  return Object.fromEntries(TRIAL.sides.map(side=>{
    let hits=0, unread=0;
    for(const [id,base] of sheet.sides[side]){
      if(!outcomes.has(id)){
        const rows=new Map(readings(items[id],dayStr(due+1)));
        outcomes.set(id,rows.get(due)??rows.get(due+1));
      }
      const v=outcomes.get(id);
      if(!Number.isSafeInteger(v)) unread++;
      else if(BigInt(v)*10n>=BigInt(base)*11n) hits++;
    }
    return [side,{hits,unread}];
  }));
}

// Never retroactively generate predictions. Only grade once the grace day has passed.
export function advance(previous,source,items,day,seal){
  if(dayStr(dayNum(day))!==day) throw Error("bad day");
  if(previous && previous.version!==TRIAL.version) throw Error("unknown version");
  const sheets={...previous?.sheets};
  for(const [d,s] of Object.entries(sheets)){
    if(s.d!==d || offset(d)<0 || offset(d)>=TRIAL.days || seal(s)!==s.hash) throw Error("changed selection");
    if(!s.grade && dayNum(day)-dayNum(d)>=4) sheets[d]={...s,grade:grade(s,items)};
  }
  if(offset(day)>=0 && offset(day)<TRIAL.days && source?.d===day && !sheets[day]){
    const s=choose(items,source);
    sheets[day]={...s,hash:seal(s)};
  }
  return {version:TRIAL.version,sheets};
}

// Equal denominators. Report a worst case in which every missing rival hit.
// Fixed every-fourth morning check limits overlap. It is not a significance test.
export function summary(book,day) {
  const rows=Object.values(book.sheets), done=rows.filter(s=>s.grade);
  const out={sealed:rows.length,graded:done.length,of:done.length*20,swaps:0};
  for(const side of TRIAL.sides){
    const total={hits:0,unread:0};
    for(const s of done){
      total.hits+=s.grade[side].hits;
      total.unread+=s.grade[side].unread;
    }
    out[side]=total;
  }
  for(const s of done) out.swaps+=s.sides.continuation.filter(([id],i)=>id!==s.sides.ranking[i][0]).length;
  for(const side of ["ranking","learned3"]){
    const ref=out[side];
    ref.won=ref.lost=ref.spacedDelta=0;
    for(const s of done){
      const diff=s.grade.continuation.hits-s.grade[side].hits;
      if(diff>0) ref.won++;
      if(diff<0) ref.lost++;
      if(offset(s.d)%4===0) ref.spacedDelta+=diff;
    }
    ref.lowerDelta=out.continuation.hits-ref.hits-ref.unread;
  }
  // Upper bound, never a prediction. Credit every pending swap and all
  // five possible replacements on each future morning as net wins.
  const remaining=Math.max(0,Math.min(TRIAL.days,TRIAL.days-offset(day)-(book.sheets[day]?1:0)));
  const pending=rows.filter(s=>!s.grade).reduce((n,s)=>n+s.sides.continuation
    .filter(([id],i)=>id!==s.sides.ranking[i][0]).length,0);
  out.pendingSwaps=pending;
  out.maxRankingDelta=out.ranking.lowerDelta+pending+5*remaining;
  out.status=offset(day)<TRIAL.days+3?"measuring":done.length===TRIAL.days?"complete":"incomplete";
  out.replicationCandidate=out.status!=="complete" ? null :
    out.ranking.lowerDelta>=60 && out.learned3.lowerDelta>0 &&
    [out.ranking,out.learned3].every(r=>r.won>r.lost && r.spacedDelta>0);
  return out;
}
