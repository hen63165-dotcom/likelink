import test from 'node:test'
import assert from 'node:assert/strict'
import {dayNum,dayStr} from '../radar-v3/lib/missLab.js'
import {pick,commitment,grade,observe,summarize} from '../scripts/radar-v3/steady.mjs'
const date=i=>dayStr(dayNum('2026-12-29')+i)
function sample(){
  const data={}
  for(let i=0;i<64;i++){
    const seq=i===0?[10,10,10,10,10,100]:i<=4?[50,60,70,80,90,100]:[20,20,20,20,20,20]
    data[String(100000+i)]=seq.map((v,j)=>[date([-7,-4,-3,-2,-1,0][j]),v])
  }
  return data
}
test('skip one jump, pair with weekly leader and ignore future rows',()=>{
  const data=sample(),p=pick(data,date(0))
  assert.equal(p.rank[0][0],'100000')
  assert.deepEqual(p.trial.map(x=>x[0]),['100001','100002','100003'])
  data['100001'].push([date(3),0])
  assert.deepEqual(pick(data,date(0)),p)
  assert.throws(()=>observe(data,date(0),()=>null))
})
test('no strong evidence means silence, not success',()=>{
  const data=sample()
  for(let i=1;i<=4;i++)delete data[100000+i]
  assert.equal(pick(data,date(0)).trial.length,0)
  delete data[100005]
  assert.throws(()=>pick(data,date(0)))
})
test('integer boundaries, zero preserved, missing and grace day',()=>{
  const p=pick(sample(),date(0))
  for(const h of [3,7]){
    const data={100001:[[date(h),0],[date(h+1),400]],100002:[[date(h+1),h===3?110:125]]}
    assert.deepEqual(grade(p,data,date(h+1),h).trial,{hits:1,missing:1})
    assert.throws(()=>grade(p,data,date(h),h))
  }
})
test('reject conflicting observations and changed prior',()=>{
  const data=sample()
  data[100001].push([date(0),0])
  assert.throws(()=>pick(data,date(0)))
  const p=pick(sample(),date(0))
  const items=Object.fromEntries(Object.entries(sample()).map(([id,a])=>[id,a.map(([d,v])=>[dayStr(dayNum(d)+4),v])]))
  assert.throws(()=>observe(items,date(4),()=>({day:p.day,plan:p,hash:'changed'})))
  assert.equal(observe(items,date(4),()=>null).grades[0].unavailable,true)
})
function receipts(k=3){
 const rows=[]
 for(let i=0;i<68;i++){
   const hash=i<60?commitment({day:date(i)}):null
   const grades=[3,7].filter(h=>i>=h+1&&i<h+61).map(h=>{
     const r=rows[i-h-1]
     return {day:r.day,h,hash:r.hash,slots:k,trial:{hits:k,missing:0},rank:{hits:0,missing:0}}
   })
   rows.push({day:date(i),hash,slots:i<60?k:null,grades})
 }
 return rows
}
test('require both horizons, full coverage, exact threshold and linked receipts',()=>{
 const rows=receipts()
 assert.equal(summarize(rows).passes,true)
 assert.equal(summarize(receipts(1)).passes,false)
 assert.throws(()=>summarize(rows.slice(1)))
 rows[4].grades[0].trial={hits:2,missing:1}
 assert.equal(summarize(rows).passes,true)
 rows[4].grades[0].trial={hits:1,missing:2}
 assert.equal(summarize(rows).passes,false)
 rows[5].grades[0].hash='changed'
 assert.throws(()=>summarize(rows))
})
test('no claimed lead when missing rival results could reverse it',()=>{
 const rows=receipts()
 for(const r of rows)for(const g of r.grades)g.rank.missing=3
 assert.equal(summarize(rows).passes,false)
})
