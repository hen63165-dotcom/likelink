// Independent observation. No changes to any ranking or existing trial.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { stateKeys, sealStrong, openAny } from '../catalog/radar-state.mjs'
import { factsAt, dayNum, dayStr, signP } from '../../radar-v3/lib/missLab.js'
import { latestDay } from '../../radar-v3/lib/missDuel.js'

const start=dayNum('2026-12-29')
const inside=n=>n>=start && n<start+60
const requireValid=ok=>{if(!ok)throw Error('Invalid steady observation')}
const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e12
function readings(series,lo,hi){
  const map=new Map()
  for(const r of series??[]){
    const n=dayNum(r?.[0])
    if(!(n>=lo&&n<=hi)) continue
    requireValid(dayStr(n)===r[0]&&count(r[1])&&(!map.has(n)||map.get(n)===r[1]))
    map.set(n,r[1])
  }
  return map
}
export function pick(items,day){
  const n=dayNum(day), pool=[], qualified=[]
  requireValid(inside(n)&&dayStr(n)===day)
  for(const [id,series] of Object.entries(items)){
    const map=readings(series,n-9,n)
    const facts=factsAt([...map].sort((a,b)=>a[0]-b[0]),n)
    if(!facts)continue
    requireValid(/^\d{6,20}$/.test(id))
    const x={id,c:facts.c,pace:facts.pace}
    pool.push(x)
    const levels=Array.from({length:5},(_,i)=>map.get(n-4+i))
    if(levels.some(v=>!v)||x.pace<=0)continue
    const gains=levels.slice(1).map((v,i)=>v-levels[i])
    if(gains.at(-1)<=0||gains.filter(g=>g>0).length<3)continue
    const sustained=(x.c-levels[0]-Math.max(...gains))/3
    const daily=Math.min(sustained,x.c*x.pace/7,(x.c-levels[1])/3)
    x.score=Math.min(daily*3/Math.ceil(x.c/10),daily*7/Math.ceil(x.c/4))
    if(x.score>=1)qualified.push(x)
  }
  requireValid(pool.length>=60)
  const weekly=(a,b)=>b.pace-a.pace||a.id.localeCompare(b.id)
  const take=(rows,k)=>rows.slice(0,k).map(x=>[x.id,x.c])
  const trial=take(qualified.sort((a,b)=>b.score-a.score||weekly(a,b)),3)
  return {version:'steady-v1',day,trial,rank:take(pool.sort(weekly),trial.length)}
}
export function commitment(plan){
  return createHash('sha256').update(JSON.stringify(plan)).digest('hex')
}
export function grade(plan,items,day,h){
  const due=dayNum(plan.day)+h
  requireValid(plan.version==='steady-v1'&&inside(dayNum(plan.day))&&[3,7].includes(h)&&dayNum(day)===due+1)
  const slots=plan.trial.length
  requireValid(slots<=3&&slots===plan.rank.length)
  function tally(list){
    let hits=0,missing=0
    requireValid(new Set(list.map(x=>x[0])).size===slots)
    for(const [id,base] of list){
      requireValid(/^\d{6,20}$/.test(id)&&count(base)&&base>=10)
      const map=readings(items[id],due,due+1)
      const value=map.get(due)??map.get(due+1)
      if(value===undefined) missing++
      else if(value*100>=base*(h===3?110:125))hits++
    }
    return {hits,missing}
  }
  return {day:plan.day,hash:commitment(plan),h,slots,trial:tally(plan.trial),rank:tally(plan.rank)}
}
export function observe(items,day,read){
  const n=dayNum(day)
  requireValid(latestDay(items)===day&&n>=start&&n<start+68)
  const plan=inside(n)?pick(items,day):null
  const grades=[]
  for(const h of [3,7]){
    const d=dayStr(n-h-1)
    if(!inside(dayNum(d))) continue
    const prior=read(d)
    if(!prior){grades.push({h,day:d,unavailable:true});continue}
    requireValid(prior.day===d&&prior.plan?.day===d&&prior.hash===commitment(prior.plan))
    grades.push(grade(prior.plan,items,day,h))
  }
  return {day,plan,hash:plan?commitment(plan):null,grades}
}
export function run(dir,day,items,keys){
  requireValid(day===new Date().toISOString().slice(0,10))
  const file=d=>join(dir,'steady-v1-'+d+'.enc')
  const decode=buf=>JSON.parse(openAny(buf,keys).files['steady.json'])
  const record=observe(items,day,d=>{
    try{return decode(readFileSync(file(d)))}catch(e){if(e.code==='ENOENT')return null;throw e}
  })
  const raw=JSON.stringify(record)
  const enc=sealStrong({'steady.json':raw},keys[0].key)
  requireValid(JSON.stringify(decode(enc))===raw)
  writeFileSync(file(day),enc,{flag:'wx'})
  return {day,hash:record.hash,slots:record.plan?.trial.length??null,grades:record.grades}
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
  try{
    const result=run(process.argv[2],process.argv[3],JSON.parse(readFileSync('hunter-in/items.json','utf8')),stateKeys())
    console.log('steady-v1',JSON.stringify(result))
  }catch{console.error('Steady observation unavailable');process.exitCode=1}
}
// Verify only published receipts after the last grade. Require all 68 dates.
export function summarize(records){
  const byDay=new Map(records.map(x=>[x.day,x]))
  requireValid(records.length===68&&byDay.size===68)
  const totals=[3,7].map(h=>({h,slots:0,hits:0,rank:0,missing:0,rankMissing:0,quiet:0,wins:0,losses:0}))
  for(let i=0;i<68;i++){
    const r=byDay.get(dayStr(start+i))
    requireValid(r&&Array.isArray(r.grades))
    if(i<60)requireValid(count(r.slots)&&r.slots<=3&&/^[a-f0-9]{64}$/.test(r.hash))
    else requireValid(r.slots===null&&r.hash===null)
    const due=totals.filter(t=>inside(start+i-t.h-1))
    requireValid(r.grades.length===due.length)
    for(const t of due){
      const lock=byDay.get(dayStr(start+i-t.h-1))
      const g=r.grades.find(x=>x.h===t.h)
      requireValid(g&&!g.unavailable&&g.day===lock.day&&g.hash===lock.hash&&g.slots===lock.slots)
      for(const x of [g.trial,g.rank])requireValid(count(x.hits)&&count(x.missing)&&x.hits+x.missing<=g.slots)
      t.slots+=g.slots
      t.quiet+=Number(!g.slots)
      t.hits+=g.trial.hits
      t.rank+=g.rank.hits
      t.missing+=g.trial.missing
      t.rankMissing+=g.rank.missing
      t.wins+=Number(g.trial.hits>g.rank.hits)
      t.losses+=Number(g.trial.hits<g.rank.hits)
    }
  }
  for(const t of totals){
    t.p=signP(t.wins,t.losses)
    t.passes=t.slots>=100&&100*t.hits>=99*t.slots&&t.hits>t.rank+t.rankMissing&&t.wins>t.losses&&t.p!==null&&t.p<=0.05
  }
  return {totals,passes:totals.every(t=>t.passes)}
}
