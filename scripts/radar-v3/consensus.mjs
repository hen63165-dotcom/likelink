// Forward observation only. No access to any sender, no edits to either book.
// Pre-registered 30 UTC mornings. One final reading on D+4. Never backfill.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { dayNum, dayStr, rowsOf } from "../../radar-v3/lib/missLab.js";
import { duelVerdict, MISS_DUEL, latestDay } from "../../radar-v3/lib/missDuel.js";
import { LEARN_DUEL } from "../../radar-v3/lib/learnDuel.js";
import { checkHistory } from "./learn-duel.mjs";
import { checkMissHistory } from "./miss-duel.mjs";

const start="2026-12-29", end="2027-01-27";
const ok = condition => { if(!condition) throw Error("invalid forward evidence"); };
const inWindow = day => day>=start && day<=end;
const count = n => Number.isSafeInteger(n)&&n>=0;

// Require the identical baseline in both trials. Minimize worst placement,
// then summed placement, then listing ID. Limit to five and allow silence.
export function pair(a,b){
  ok(a?.d && a.d===b?.d && a.pool===b.pool &&
    JSON.stringify(a.sides.ranking)===JSON.stringify(b.sides.ranking));
  const left=a.sides.fadingOrJump, right=b.sides.learned3;
  const matches=[];
  for(const [i,[id,n]] of left.entries()){
    const j=right.findIndex(r=>r[0]===id);
    if(j<0)continue;
    ok(right[j][1]===n);
    matches.push({id,n,max:Math.max(i,j),sum:i+j});
  }
  matches.sort((a,b)=>a.max-b.max||a.sum-b.sum||(a.id<b.id?-1:1));
  const picks=matches.slice(0,5).map(x=>[x.id,x.n]);
  return {day:a.d,picks,control:a.sides.ranking.slice(0,picks.length)};
}

export function commit(plan){
  return {day:plan.day,n:plan.picks.length,hash:createHash("sha256").update(JSON.stringify(["agreement-1",plan.day,plan.picks,plan.control])).digest("hex")};
}

export function grade(plan,prior,items,day){
  const seal=commit(plan);
  ok(prior?.day===plan.day && prior.hash===seal.hash && prior.n===seal.n && dayNum(day)===dayNum(plan.day)+4);
  const due=dayNum(day)-1;
  const status=([id,base])=>{
    const rows=rowsOf((items[id]||[]).filter(r=>Number.isSafeInteger(r?.[1])));
    const after=rows.find(r=>r[0]===due)??rows.find(r=>r[0]===due+1);
    return after ? Number(10*after[1]>=11*base) : null;
  };
  const result=list=>{
    const labels=list.map(status);
    return {hits:labels.filter(x=>x===1).length,unread:labels.filter(x=>x===null).length};
  };
  const overlap=plan.picks.filter(x=>plan.control.some(y=>y[0]===x[0]));
  for(const [id,n] of overlap)ok(plan.control.find(x=>x[0]===id)[1]===n);
  return {...seal,trial:result(plan.picks),simple:result(plan.control),sharedMissing:result(overlap).unread};
}

function report(book,rules,h){
  const {mornings,hits,of,unread,rankHits,rankOf,rankUnread,won,lost,tied}=duelVerdict(book,h,{rules});
  ok([mornings,hits,of,unread,rankHits,rankOf,rankUnread,won,lost,tied].every(count));
  ok(hits<=of && rankHits<=rankOf && of+unread===20*mornings && rankOf+rankUnread===20*mornings && won+lost+tied===mornings);
  return {mornings,hits,of,unread,rankHits,rankOf,rankUnread,won,lost,tied};
}

export function snapshot(a,b,items,day,prior,run){
  ok(latestDay(items)===day && /^\d+$/.test(run));
  checkMissHistory(a,day);
  checkHistory(b,day);
  const select=d=>pair(a.sheets[d],b.sheets[d]);
  const due=dayStr(dayNum(day)-4);
  const today=inWindow(day)?commit(select(day)):null;
  const final=inWindow(due)&&prior?.today ? grade(select(due),prior.today,items,day) : null;
  return {day,run,today,final,duels:[3,7].map(h=>[report(a,MISS_DUEL,h),report(b,LEARN_DUEL,h)])};
}

if(import.meta.url===pathToFileURL(process.argv[1]||"").href){
  try{
    const day=new Date().toISOString().slice(0,10);
    const dir=process.argv[2], keys=stateKeys(process.env);
    const read=name=>JSON.parse(openAny(readFileSync(join("hunter-out",name+".enc")),keys).files[name+".json"]);
    const prev=join(dir,"duel-check-"+dayStr(dayNum(day)-4)+".enc");
    const prior=existsSync(prev)?JSON.parse(openAny(readFileSync(prev),keys).files["counts.json"]):null;
    const data=snapshot(read("missduel"),read("learnduel"),JSON.parse(readFileSync("hunter-in/items.json","utf8")),day,prior,process.env.GITHUB_RUN_ID);
    const raw=JSON.stringify(data);
    const encrypted=sealStrong({"counts.json":raw},keys[0].key);
    ok(openAny(encrypted,keys).files["counts.json"]===raw);
    writeFileSync(join(dir,"duel-check-"+day+".enc"),encrypted,{flag:"wx"});
    console.log("Forward evidence",day,data.today?.hash??"outside enrollment",data.final??"no paired grade");
  }catch{
    console.error("No forward evidence written. Check both histories and the dated receipt.");
    process.exitCode=1;
  }
}
