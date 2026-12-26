// Fixed window. No backfill, reranking, automatic promotion or public item lists.
import { dayNum, dayStr } from "./missLab.js";
export const GAIN=Object.freeze({version:"measured-gain-v1",start:"2026-12-26",days:28,
  sides:Object.freeze(["ranking","measured"]),k:20});
const offset=d=>dayNum(d)-dayNum(GAIN.start);
const inside=d=>offset(d)>=0 && offset(d)<GAIN.days && dayStr(dayNum(d))===d;
function count(items,id,d){
  const values=new Set((items[id]||[]).filter(r=>r?.[0]===d).map(r=>r[1]));
  if(!values.size)return null;
  const [v]=values;
  if(values.size!==1||!Number.isSafeInteger(v)||v<0)throw Error("invalid count");
  return v;
}
function validate(s,d){
  if(s?.d!==d||!inside(d)||!Number.isSafeInteger(s.pool)||s.pool<60)throw Error("bad sheet");
  for(const side of GAIN.sides){
    const rows=s.sides[side];
    if(rows.length!==GAIN.k||new Set(rows.map(([id])=>id)).size!==GAIN.k)throw Error("bad list");
    for(const [id,c] of rows)if(typeof id!=="string"||!/^\d{6,20}$/.test(id)||!Number.isSafeInteger(c)||c<10)throw Error("bad pick");
  }
}
// Preserve a compact outcome for each locked position. These annotations
// never enter the selector, the trial verdict or the selection digest.
const bands=[1,5,20];
function grade(s,items){
  const date=i=>dayStr(dayNum(s.d)+i);
  const rank=new Set(s.sides.ranking.map(([id])=>id));
  const model=new Set(s.sides.measured.map(([id])=>id));
  const g={shared:0,ranking:0,measured:0,rankMissing:0,modelMissing:0};
  const outcomes={ranking:[],measured:[]};
  for(const id of new Set([...rank,...model])){
    const after=count(items,id,date(3))??count(items,id,date(4));
    if(rank.has(id)&&model.has(id))g.shared++;
    for(const name of GAIN.sides){
      const pair=s.sides[name].find(([item])=>item===id);
      if(!pair)continue;
      const status=after===null?"?":BigInt(after)*10n>=BigInt(pair[1])*11n?"H":"M";
      outcomes[name][s.sides[name].indexOf(pair)]=status;
      if(status==="?")g[name==="ranking"?"rankMissing":"modelMissing"]++;
      else if(status==="H")g[name]++;
    }
  }
  const exclusiveMissing=(a,b)=>[...a].filter(id=>!b.has(id)&&count(items,id,date(3))===null&&count(items,id,date(4))===null).length;
  g.delta=g.measured-g.ranking;
  g.low=g.delta-exclusiveMissing(rank,model);
  g.high=g.delta+exclusiveMissing(model,rank);
  g.positions=Object.fromEntries(GAIN.sides.map(side=>[side,outcomes[side].join("")]));
  return g;
}
export function advanceGain(previous,source,proposal,items,day,utc,seal){
  if(previous && (previous.version!==GAIN.version||!previous.sheets))throw Error("bad version");
  if(day>utc||dayStr(dayNum(day))!==day)throw Error("bad date");
  const sheets={...previous?.sheets};
  for(const [d,s] of Object.entries(sheets)){
    validate(s,d);
    if(d>day||s.hash!==seal(s))throw Error("selection changed");
    if(!s.grade&&dayNum(day)-dayNum(d)>=4)sheets[d]={...s,grade:grade(s,items)};
  }
  if(day===utc&&inside(day)&&!sheets[day]&&proposal&&source){
    validate(proposal,day);
    if(source.d!==day||proposal.pool!==source.pool||
      JSON.stringify(source.sides.ranking)!==JSON.stringify(proposal.sides.ranking))throw Error("different baseline");
    const s={d:day,pool:source.pool,sides:{ranking:source.sides.ranking,measured:proposal.sides.measured}};
    for(const list of Object.values(s.sides))for(const [id,base] of list)
      if(count(items,id,day)!==base)throw Error("base mismatch");
    sheets[day]={...s,hash:seal(s)};
  }
  return {version:GAIN.version,sheets};
}
// Compare matched prefixes, even when the leading pick misses. Repeated
// listings count toward slots but are also reported once, on first inclusion.
export function positionAudit(graded){
  const days=[...graded].sort((a,b)=>a.d.localeCompare(b.d));
  if(!days.length)return null;
  for(const {grade:g} of days){
    for(const side of GAIN.sides){
      const codes=g.positions?.[side];
      const missing=side==="ranking"?g.rankMissing:g.modelMissing;
      if(typeof codes!=="string"||!/^[HM?]{20}$/.test(codes)||
        [...codes].filter(c=>c==="H").length!==g[side]||
        [...codes].filter(c=>c==="?").length!==missing)return null;
    }
  }
  return bands.map(k=>{
    const row={k,slots:days.length*k,days:days.length};
    for(const side of GAIN.sides){
      const first=new Map();
      let hits=0,missing=0;
      for(const s of days){
        const statuses=s.grade.positions[side];
        for(let i=0;i<k;i++){
          const id=s.sides[side][i][0],c=statuses[i];
          if(!first.has(id))first.set(id,c);
          if(c==="H")hits++;
          if(c==="?")missing++;
        }
      }
      const observed=row.slots-missing;
      const pct=(n,d)=>d?Math.round(10000*n/d)/100:null;
      row[side]={hits,misses:observed-hits,missing,coveragePct:pct(observed,row.slots),
        verifiedPct:pct(hits,row.slots),observedHitPct:pct(hits,observed),
        distinct:first.size,firstHits:[...first.values()].filter(c=>c==="H").length,
        firstMissing:[...first.values()].filter(c=>c==="?").length};
    }
    return row;
  });
}
export function gainReport(book,day){
  const rows=Object.values(book.sheets),done=rows.filter(s=>s.grade);
  const out={sealed:rows.length,graded:done.length,slots:done.length*GAIN.k,wins:0,losses:0,ties:0,spaced:[0,0,0,0]};
  for(const key of ["ranking","measured","delta","shared","modelMissing","rankMissing","low","high"])
    out[key]=done.reduce((n,s)=>n+s.grade[key],0);
  for(const s of done){
    const delta=s.grade.delta;
    out[delta>0?"wins":delta<0?"losses":"ties"]++;
    out.spaced[offset(s.d)%4]+=delta;
  }
  out.status=offset(day)<GAIN.days+3?"measuring":done.length!==GAIN.days?"incomplete":
    out.delta>=28 && out.wins>out.losses && out.spaced.every(x=>x>0)?"replicate":"no clear lead";
  out.positionAudit=positionAudit(done);
  return out;
}
