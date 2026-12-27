import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { productReads } from '../src/lib/cloud/productReads.js';
import { oldestUgcProducts } from '../src/lib/cloud/ugcSelection.js';
import { loadDiscoveryData, runSweep } from '../src/lib/discovery/orchestrator.js';

const items=Array.from({length:343},(_,i)=>({id:'p'+i,status:'approved',marketerId:'m',title:'Test '+i}));
function fake(override) {
  const stats={calls:0,active:0,peak:0};
  const fetchImpl=async (url,opts)=>{
    stats.calls++;
    stats.peak=Math.max(stats.peak,++stats.active);
    const q=new URL(url).searchParams;
    assert.equal(opts.headers.Prefer,'count=exact');
    assert.equal(q.get('select'),'key,value');
    const keys=q.get('key').slice(4,-1).split(',');
    assert.ok(keys.length<=24);
    const rows=keys.filter(k=>k.startsWith('ugc:assets:')).map(key=>({key,value:JSON.stringify([{createdAt:400-Number(key.split(':p')[1])}])})).reverse();
    await Promise.resolve();
    stats.active--;
    return override ? override(rows) : Response.json(rows,{headers:{'Content-Range':rows.length?'0-'+(rows.length-1)+'/'+rows.length:'*/0'}});
  };
  const get=async (key,fallback)=>key==='marketplace:products'?items:key==='marketplace:marketers'?[{id:'m'}]:fallback;
  get.productReads=keys=>productReads(keys,{url:'https://fake.invalid',headers:{apikey:'test'},single:get,fetchImpl});
  return {stats,get};
}
test('343 products: 43 discovery reads and 15 ranking reads, unchanged order even with reversed rows',async()=>{
  const {stats,get}=fake();
  const data=await loadDiscoveryData(get,{publicOnly:true});
  assert.equal(stats.calls,43);
  assert.equal(stats.peak,3);
  assert.equal(data.perProduct.size,343);
  assert.equal(data.perProduct.get('p8').ugc[0].createdAt,392);
  assert.equal(data.perProduct.get('p8').passport,null);
  const selected=await oldestUgcProducts(items,get);
  assert.deepEqual(selected.batch.map(x=>x.product.id),['p342','p341','p340']);
  assert.equal(stats.calls-43,15);
});
test('a partial, corrupt, duplicate, unexpected or failed reply prevents selection and writes',async()=>{
  for(const override of [
    rows=>Response.json(rows,{headers:{'Content-Range':'0-7/9'}}),
    rows=>Response.json([rows[0],rows[0]],{headers:{'Content-Range':'0-1/2'}}),
    rows=>Response.json([{key:rows[0].key,value:'bad'}],{headers:{'Content-Range':'0-0/1'}}),
    ()=>Response.json([{key:'unknown',value:'[]'}],{headers:{'Content-Range':'0-0/1'}}),
    ()=>Response.json([]),()=>new Response(null,{status:503})
  ]) {
    const {get}=fake(override);
    let writes=0;
    await assert.rejects(runSweep({kvGet:get,kvSet:async()=>{writes++}}),/incomplete/);
    assert.equal(writes,0);
    assert.equal((await oldestUgcProducts(items,get)).ok,false);
  }
});
test('the queue never sends for a creator whose reservation failed',async()=>{
  const src=readFileSync('api/autopilot.mjs','utf8').split('async function runDue(')[1].split('\n}')[0];
  const store={a:{enabled:true,nextRunAt:1},b:{enabled:true,nextRunAt:1}};
  let writes=0;
  const sent=[];
  const due=runInNewContext('(async function runDue('+src+'\n})',{
    SB_URL:'test',SB_KEY:'test',KV_KEY:'test',kvGet:async key=>key==='test'?store:[],
    kvSet:async()=>{if(!writes++)throw Error('failed')},quietNow:()=>false,stripRuntime:x=>x,
    nextSmartRun:()=>100,runOne:async(_,id)=>{sent.push(id);return {ok:true}},publishBrandPulse:async()=>{}
  });
  const result=await due('https://test.invalid');
  assert.deepEqual(sent,['b']);
  assert.equal(store.a.nextRunAt,1);
  assert.equal(result.ran[0].reason,'claim_unconfirmed');
});
