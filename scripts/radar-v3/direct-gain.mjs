// Independent audit. The original book is opened read-only. Each UTC day
// creates at most one new encrypted asset, never overwriting an earlier one.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { GAIN, advanceGain } from "../../radar-v3/lib/measuredGain.js";
import { dayNum, dayStr } from "../../radar-v3/lib/missLab.js";
import { duelText } from "../../radar-v3/lib/missDuel.js";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";

const date=(d,i)=>dayStr(dayNum(d)+i);
const digest=s=>createHash("sha256").update(duelText(s,{rules:GAIN})).digest("hex");
const file=d=>"direct-gain-"+d+".enc";
const utc=()=>new Date().toISOString().slice(0,10);
const ids=s=>new Set(GAIN.sides.flatMap(k=>s.sides[k].map(([id])=>id)));
const valid=n=>Number.isSafeInteger(n)&&n>=0;

export function parseBatch(response,batch){
  const r=response?.aliexpress_affiliate_productdetail_get_response?.resp_result;
  if(Number(r?.resp_code)!==200)return {};
  const raw=r.result?.products?.product;
  const out={},bad=new Set();
  for(const p of Array.isArray(raw)?raw:[raw]){
    const id=String(p?.product_id), v=p?.lastest_volume;
    if(!batch.includes(id))continue;
    const n=typeof v==="string" && /^\d+$/.test(v)?Number(v):v;
    if(!valid(n)||(id in out && out[id]!==n))bad.add(id);
    else out[id]=n;
  }
  for(const id of bad)delete out[id];
  return out;
}

async function request(batch){
  const env=aeEnv(process.env);
  if(!env.ALIEXPRESS_APP_KEY||!env.ALIEXPRESS_APP_SECRET)throw Error("store unavailable");
  const data=await aeCall("aliexpress.affiliate.productdetail.get",{
    product_ids:batch.join(","),target_currency:"ILS",target_language:"EN",
    country:"IL",tracking_id:env.ALIEXPRESS_TRACKING_ID
  },{env,retries:0,timeoutMs:10000});
  return parseBatch(data,batch);
}

// Day four uses day three's observations only for the same locked sheet.
// One batch order across both sides, including products shared across days.
export async function observe(book,history,today,read,clock=utc){
  advanceGain(book,null,null,{},today,today,digest);
  const needed=new Set(), hashes={};
  for(const age of [3,4]){
    const d=date(today,-age),s=book.sheets[d];
    if(!s)continue;
    hashes[d]=s.hash;
    const prior=age===4?history[date(today,-1)]:null;
    if(prior && prior.hashes[d]!==s.hash)throw Error("different sheet");
    for(const id of ids(s))if(!valid(prior?.counts[id]))needed.add(id);
  }
  const order=[...needed].sort((a,b)=>digestId(a).localeCompare(digestId(b)));
  function digestId(id){return createHash("sha256").update(today+"|"+id).digest("hex");}
  const counts={};
  let failures=0;
  for(let i=0;i<order.length;i+=20){
    if(clock()!==today)throw Error("day changed");
    const batch=order.slice(i,i+20);
    try{
      const answer=await read(batch);
      for(const id of batch)if(valid(answer[id]))counts[id]=answer[id];
    }catch{ failures++; }
  }
  if(clock()!==today)throw Error("day changed");
  return {today,hashes,counts,requested:order.length,failures};
}

export function report(book,history,today){
  const out={days:0,slots:0,ranking:0,measured:0,rankMissing:0,modelMissing:0,
    shared:0,low:0,high:0,wins:0,losses:0,ties:0,missingSheets:0,missingPasses:0};
  for(let i=0;i<GAIN.days;i++){
    const d=date(GAIN.start,i),due=date(d,3),end=date(d,4);
    if(end>today)break;
    const s=book.sheets[d];
    if(!s){out.missingSheets++;continue;}
    const a=history[due],b=history[end];
    for(const r of [a,b]){
      if(!r)out.missingPasses++;
      else if(r.hashes[d]!==s.hash)throw Error("different sheet");
    }
    const rank=new Set(s.sides.ranking.map(([id])=>id));
    const model=new Set(s.sides.measured.map(([id])=>id));
    let delta=0;
    out.days++;out.slots+=GAIN.k;
    for(const id of ids(s)){
      const n=a?.counts[id]??b?.counts[id];
      const shared=rank.has(id)&&model.has(id);
      if(shared)out.shared++;
      for(const side of GAIN.sides){
        const pair=s.sides[side].find(([key])=>key===id);
        if(!pair)continue;
        if(!valid(n)){
          out[side==="ranking"?"rankMissing":"modelMissing"]++;
          if(!shared){if(side==="ranking")out.low--;else out.high++;}
        }else if(BigInt(n)*10n>=BigInt(pair[1])*11n){
          out[side]++;
          delta+=side==="ranking"?-1:1;
        }
      }
    }
    out.low+=delta;out.high+=delta;
    out[delta===0?"ties":delta>0?"wins":"losses"]++;
  }
  return out;
}

async function main(dir){
  const today=utc();
  if(today<date(GAIN.start,3)||today>date(GAIN.start,GAIN.days+3))return;
  const keys=stateKeys();
  const load=(name,key)=>JSON.parse(openAny(readFileSync(join(dir,name)),keys).files[key]);
  const book=load("learnduel.enc","learnduel.json").measuredGain;
  if(!book?.sheets)throw Error("no trial");
  const history={};
  for(let d=date(GAIN.start,3);d<=today;d=date(d,1)){
    if(!existsSync(join(dir,file(d))))continue;
    const entry=load(file(d),"direct.json");
    if(entry.today!==d)throw Error("wrong day");
    history[d]=entry;
  }
  if(!history[today]){
    const entry=await observe(book,history,today,request);
    if(!Object.keys(entry.hashes).length)throw Error("no due selections");
    const text=JSON.stringify(entry);
    const buf=sealStrong({"direct.json":text},keys[0].key);
    if(openAny(buf,keys).files["direct.json"]!==text)throw Error("write check");
    writeFileSync(join(dir,file(today)),buf,{flag:"wx"});
    history[today]=entry;
  }
  const {requested,counts,failures}=history[today];
  console.log("direct-gain audit",today,JSON.stringify({requested,read:Object.keys(counts).length,failures,...report(book,history,today)}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  main(process.argv[2]).catch(()=>{console.error("direct-gain audit unavailable, check history and inputs");process.exitCode=1;});
}
