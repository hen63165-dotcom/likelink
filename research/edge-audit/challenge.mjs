// Unregistered offline candidate. Input data and independent witness must be obtained separately.
import {readFileSync} from 'node:fs'
import {createPublicKey,verify} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {hash,add,compare,read} from './audit.mjs'
const markets=['GB','IL','JP','US'], rivals=['short','pace7','volume','outside']
const n=20,top=20
const engine=hash(readFileSync(new URL('./audit.mjs',import.meta.url),'utf8')+readFileSync(new URL(import.meta.url),'utf8'))
export const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':
  v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v)
export const digest=v=>hash(canonical(v))
const keys=(x,expected)=>assert.deepEqual(Object.keys(x).sort(),[...expected].sort(),'unexpected or missing keys')
const idOK=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,96}$/.test(x)
const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e12
const midnight=d=>Date.parse(d+'T00:00:00Z')
export function design(p){
  keys(p,['start','external','provider','universe','receiptKey'])
  add(p.start,0)
  for(const k of ['provider','external','universe']) assert(typeof p[k]==='string'&&p[k].trim().length>=4)
  assert.equal(createPublicKey(p.receiptKey).asymmetricKeyType,'ed25519')
  return {engine,plan:p,markets:[...markets],rivals:[...rivals],weeks:n,top,alpha:0.05,
    event:'country-paid-rolling-30d-orders-double-on-d+7',gap:'strictly above 5 percentage points',minCoverage:0.9}
}
function witness(key,record,kind,sha,lo,hi,now){
  const {at,sig}=record
  const t=Date.parse(at)
  assert(new Date(t).toISOString()===at&&lo<=t&&t<hi&&t<=now,'receipt timing')
  assert(verify(null,Buffer.from(canonical({kind,sha,at})),key,Buffer.from(sig,'base64')),'independent signature required')
}
export function score(history){
  assert(Array.isArray(history)&&history.length===8&&history.every(v=>v===null||count(v)))
  const base=history[7]
  assert(base>=10&&history[0]>0,'common pool requires prior week and minimum volume')
  const rates=[]
  let short
  for(let k=1;k<=7;k++){
    const old=history[7-k]
    if(!(old>0))continue
    short??=(base/old)**(7/k)
    rates.push(Math.log((base+10)/(old+10))*7/(k+2))
  }
  rates.sort((a,b)=>a-b)
  // Lower median dampens a one-day bounce. Penalise sparse evidence. Experimental only.
  return {base,short,pace7:base/history[0],volume:base,stable:rates[Math.floor((rates.length-1)/2)]*rates.length/7}
}
export function select({pool,outside}){
  const list=Object.entries(pool).map(([id,h])=>{assert(idOK(id));return {id,...score(h)}})
  assert(list.length>=top&&Array.isArray(outside)&&outside.length===top&&new Set(outside).size===top)
  const byId=new Map(list.map(r=>[r.id,r]))
  const take=rows=>rows.map(({id,base})=>({id,base}))
  const out={outside:take(outside.map(id=>{assert(byId.has(id),'outside list must use common pool');return byId.get(id)}))}
  for(const key of ['stable','short','pace7','volume']){
    out[key]=take([...list].sort((a,b)=>b[key]-a[key]||b.base-a.base||(a.id<b.id?-1:1)).slice(0,top))
  }
  return out
}
export function commit(p,week,inputs){
  assert(Number.isInteger(week)&&week>=0&&week<n)
  const plan=digest(design(p)),day=add(p.start,week*7)
  keys(inputs,markets)
  const lists={}
  for(const market of markets){
    const x=inputs[market]
    keys(x,['pool','outside','country','day','metric'])
    assert(x.day===day&&x.country===market&&x.metric==='local-paid-30d','market or day')
    lists[market]=select(x)
  }
  assert.equal(new Set(markets.map(m=>digest(inputs[m].pool))).size,markets.length,'duplicate market input')
  return {plan,day,poolDigest:digest(inputs),lists}
}
export function tail(w,total=n,q=.5){
  let sum=0,c=1
  for(let i=0;i<=total;i++){
    if(i>=w)sum+=c*q**i*(1-q)**(total-i)
    c=c*(total-i)/(i+1)
  }
  return sum
}
export function assess({plan:p,registration,blocks},trustedPlan,now=Date.now()){
  const token=digest(design(p))
  assert.equal(token,trustedPlan,'pin the registered protocol separately')
  const start=midnight(p.start),key=p.receiptKey
  witness(key,registration,'registration',token,0,start,now)
  assert(Array.isArray(blocks)&&blocks.length<=n)
  const stats={},used=new Set()
  let complete=0
  for(const [i,{inputs,pre,result,post}] of blocks.entries()){
    const sheet=commit(p,i,inputs), seal=digest(sheet), t=midnight(sheet.day)
    witness(key,pre,'predictions',seal,t,t+900000,now)
    const due=add(sheet.day,7)
    for(const m of markets){
      for(const id of Object.keys(inputs[m].pool))assert(!used.has(m+'|'+id),'previously selected listing')
      for(const list of Object.values(sheet.lists[m]))for(const {id} of list)used.add(m+'|'+id)
    }
    if(!result){assert(!post);continue}
    witness(key,post,'outcomes',digest({seal,result}),midnight(due)+900000,midnight(add(due,1)),now)
    keys(result,markets)
    assert.equal(new Set(markets.map(m=>digest(result[m].orders))).size,markets.length,'duplicate market outcomes')
    for(const m of markets){
      const {country,day,orders,metric}=result[m]
      assert(country===m&&day===due&&metric==='local-paid-30d','outcome market, metric or date')
      const picks=sheet.lists[m]
      const expected=new Set(Object.values(picks).flat().map(x=>x.id))
      keys(orders,expected)
      assert(Object.values(orders).every(v=>v===null||count(v)),'explicit null for missing')
      for(const r of rivals){
        const pair=compare(picks.stable,picks[r],orders)
        const a=stats[m+'/'+r]??={wins:0,lower:0,upper:0,minRead:top}
        a.minRead=Math.min(a.minRead,...pair.arms.map(x=>x.read))
        if(pair.lowerHits>1)a.wins++
        a.lower+=pair.lowerHits
        a.upper+=pair.upperHits
      }
    }
    complete++
  }
  const hold={claimAllowed:false,complete,needed:n}
  if(complete<n)return {...hold,state:'INCOMPLETE'}
  for(const a of Object.values(stats)){
    a.adjustedP=Math.min(1,markets.length*rivals.length*tail(a.wins))
    a.lowerGapPP=100*a.lower/(n*top)
    a.upperGapPP=100*a.upper/(n*top)
    a.pass=a.adjustedP<=.05&&a.lowerGapPP>5&&a.minRead>=18
  }
  return {...hold,state:Object.values(stats).every(v=>v.pass)?'REQUIRES_EXTERNAL_REVIEW':'NOT_PROVEN',stats}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [cmd,file,pin]=process.argv.slice(2)
  if(cmd==='plan')console.log(digest(design(read(file))))
  else if(cmd==='seal'){const {plan,week,inputs}=read(file);console.log(digest(commit(plan,week,inputs)))}
  else if(cmd==='check')console.log(JSON.stringify(assess(read(file),pin),null,2))
  else if(cmd==='calibrate')console.log(JSON.stringify(Array.from({length:5},(_,i)=>({wins:i+16,adjustedP:Math.min(1,16*tail(i+16)),powerAt80pctPerComparison:tail(i+16,20,.8)})),null,2))
  else throw Error('plan | seal | check | calibrate')
}
