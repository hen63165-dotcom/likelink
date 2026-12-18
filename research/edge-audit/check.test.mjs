import {generateKeyPairSync,sign} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {canonical,digest,design,commit,assess,tail,score} from './challenge.mjs'
import {snapshot,read,add,sheetHash,inspect,compare} from './audit.mjs'
const logs=read(new URL('evidence/logs.json',import.meta.url))
const verified=snapshot(logs)
test('actual log extraction exactly reproduces report',()=>assert.deepEqual(verified,read(new URL('evidence/report.json',import.meta.url))))
test('retrospective LEADS is not forward evidence',()=>{assert.equal(verified.forward.count,0);assert.equal(verified.claim,'HOLD');assert.deepEqual(verified.retrospective.ifFullLists.extremeGapPP,[-5.75,29.75])})
test('receipt gap',()=>assert.throws(()=>snapshot(logs.slice(1))))
test('receipt conflict',()=>{const copy=structuredClone(logs);copy[1].lines=copy[1].lines.map(x=>x.includes('edge read back')?x.slice(0,-1)+'0':x);assert.throws(()=>snapshot(copy))})
test('missing data cancel for shared listing',()=>{const x=[{id:'a',base:10}];assert.deepEqual(compare(x,x,{}).lowerHits,0)})
test('unknown compared to real zero',()=>{let v=compare([{id:'a',base:10}],[{id:'b',base:10}],{a:0});assert.equal(v.arms[0].read,1);assert.equal(v.arms[1].read,0);assert.equal(v.lowerHits,-1)})
const d='2026-12-18', due=add(d,7), list=Array.from({length:20},(_,i)=>({id:'id'+i,base:20}))
const s={d,lists:{short:list,rank:list,random:list}};s.sha=sheetHash(s)
const pins={[d]:{time:d+'T09:00:00Z',sha:s.sha}}
test('postponed observation does not backfill',()=>assert.equal(inspect({[d]:s},pins,{[add(d,8)]:{o:{id0:55}}},add(d,8))[0].arms[0].read,0))
test('maturity',()=>assert.equal(inspect({[d]:s},pins,{},d)[0].state,'PENDING'))
test('shared observed hit counts once per side',()=>{const a=inspect({[d]:s},pins,{[due]:{o:Object.fromEntries(list.map(p=>[p.id,40]))}},due)[0];assert.equal(a.state,'COUNTABLE');assert.equal(a.lowerHits,0);assert.equal(a.arms[0].hits,20)})
test('tampered short order',()=>{let z=structuredClone(s);z.lists.short=[...list].reverse();assert.throws(()=>inspect({[d]:z},pins,{},d))})
test('realistic daily spike no longer automatically wins',()=>{
  const dip=score([50,50,50,50,50,50,1,50]), climb=score([10,11,12,14,20,24,27,30])
  assert(dip.short>climb.short&&dip.stable<climb.stable)
})
test('future input forbidden',()=>assert.throws(()=>score(Array(9).fill(10))))
test('exact pass boundary for 16 comparisons',()=>assert(tail(16)*16>.05&&tail(17)*16<=.05))
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const plan={start:'2027-03-01',provider:'synthetic provider',external:'synthetic comparator',universe:'test-only-universe',receiptKey:publicKey.export({type:'spki',format:'pem'})}
const token=digest(design(plan))
function receipt(kind,sha,day){
  const at=day+(kind==='outcomes'?'T01:00:00.000Z':'T00:01:00.000Z')
  return {at,sig:sign(null,Buffer.from(canonical({kind,sha,at})),privateKey).toString('base64')}
}
function block(i,win=true){
  const day=add(plan.start,i*7),end=add(day,7),inputs={},result={}
  for(const m of design(plan).markets){
    const pool={},orders={},outside=[]
    for(let j=0;j<40;j++){
      const id=m+'_'+i+'_'+j
      pool[id]=j<20?[10,10,10,10,10,10,29,30]:[1,250,250,250,250,250,40,250]
      if(j>=20)outside.push(id)
      orders[id]=j<20&&win?60:10
    }
    inputs[m]={country:m,day,metric:'local-paid-30d',pool,outside}
    result[m]={country:m,day:end,metric:'local-paid-30d',orders}
  }
  const seal=digest(commit(plan,i,inputs))
  return {inputs,result,pre:receipt('predictions',seal,day),post:receipt('outcomes',digest({seal,result}),end)}
}
const experiment={plan,registration:receipt('registration',token,'2027-02-25'),blocks:Array.from({length:20},(_,i)=>block(i))}
const check=(x,t=token)=>assess(x,t,Date.parse('2028-01-01'))
test('synthetic positive stays private',()=>{const a=check(experiment);assert.equal(Object.keys(a.stats).length,16);assert.equal(a.state,'REQUIRES_EXTERNAL_REVIEW');assert.equal(a.claimAllowed,false)})
test('balanced failure',()=>{const a=structuredClone(experiment);for(let i=0;i<4;i++)a.blocks[i]=block(i,false);assert.equal(check(a).state,'NOT_PROVEN')})
test('fixed horizon',()=>assert.equal(check({...experiment,blocks:experiment.blocks.slice(0,19)}).state,'INCOMPLETE'))
test('alternate trust root',()=>assert.throws(()=>check(experiment,'wrong')))
test('future receipt',()=>assert.throws(()=>assess(experiment,token,Date.parse('2027-03-02'))))
for(const [label,mutate] of [
  ['late prediction',b=>b.pre.at='2027-03-02T00:01:00.000Z'],
  ['changed forecast',b=>b.inputs.GB.pool.GB_0_0[0]++],
  ['changed outcome',b=>b.result.GB.orders.GB_0_0++],
  ['outside list duplicated',b=>b.inputs.JP.outside.fill('JP_0_0')],
  ['market missing',b=>delete b.inputs.US],
  ['foreign metric',b=>b.inputs.IL.metric='world-orders'],
  ['other country',b=>b.inputs.US.country='GB'],
  ['wrong key',b=>b.post.sig=b.pre.sig]
])test(label,()=>{const x=structuredClone(experiment);mutate(x.blocks[0]);assert.throws(()=>check(x))})
test('cannot select best weeks',()=>assert.throws(()=>check({...experiment,blocks:experiment.blocks.slice(1)})))
function resign(b){
  const seal=digest(commit(plan,0,b.inputs))
  b.post=receipt('outcomes',digest({seal,result:b.result}),add(plan.start,7))
}
test('even signed low coverage cannot pass',()=>{
  const x=structuredClone(experiment),b=x.blocks[0]
  for(let i=0;i<3;i++)b.result.IL.orders['IL_0_'+i]=null
  resign(b)
  assert.equal(check(x).state,'NOT_PROVEN')
})
test('even signed wrong target cannot pass',()=>{
  const x=structuredClone(experiment),b=x.blocks[0]
  b.result.GB.day=add(plan.start,8)
  resign(b)
  assert.throws(()=>check(x))
})
test('even signed omission of a single bad result is blocked',()=>{
  const x=structuredClone(experiment),b=x.blocks[0]
  delete b.result.GB.orders.GB_0_30
  resign(b)
  assert.throws(()=>check(x))
})
test('valid signature on delayed seal is blocked',()=>{
  const x=structuredClone(experiment),b=x.blocks[0]
  b.pre=receipt('predictions',digest(commit(plan,0,b.inputs)),add(plan.start,1))
  assert.throws(()=>check(x))
})
