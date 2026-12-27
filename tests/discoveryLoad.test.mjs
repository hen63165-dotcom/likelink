import test from 'node:test';
import assert from 'node:assert/strict';
import { runSweep, KEYS } from '../src/lib/discovery/orchestrator.js';

function fixture(n, reject = () => false) {
  const products = Array.from({length:n}, (_, i) => ({
    id:'p'+i, marketerId:'m', title:'Sample '+i, status:'approved', price:10,
    affiliateUrl:'https://example.org/shop/'+i
  }));
  const rows = new Map([
    ['marketplace:products',[...products,{...products[0],id:'orphan',marketerId:'none'}]],
    ['marketplace:marketers',[{id:'m'}]]
  ]);
  let reads=0,writes=0;
  const stats={readPeak:0,writePeak:0,productReads:0};
  const kvGet=async (k,fallback)=>{
    stats.readPeak=Math.max(stats.readPeak,++reads);
    if (k==='marketplace:products') stats.productReads++;
    await Promise.resolve();
    reads--;
    return rows.get(k) ?? fallback;
  };
  const kvSet=async(k,v)=>{
    stats.writePeak=Math.max(stats.writePeak,++writes);
    await Promise.resolve();
    writes--;
    if(reject(k)) throw new Error('timeout');
    rows.set(k,v);
  };
  return {rows,stats,run:()=>runSweep({kvGet,kvSet,now:1798281900000})};
}
test('343 products use bounded concurrency, one catalog read and idempotent writes',async()=>{
  const f=fixture(343);
  const first=await f.run();
  assert.equal(first.ok,true);
  assert.equal(first.assetsWritten,343);
  assert.equal(first.snapshotsWritten,343);
  assert.equal(f.stats.productReads,1);
  assert.ok(f.stats.readPeak<=24 && f.stats.writePeak<=4);
  assert.equal(f.rows.has(KEYS.assets('orphan')),false);
  const next=await f.run();
  assert.equal(next.assetsUpToDate,343);
  assert.equal(next.snapshotsWritten,0);
  assert.equal(next.ok,true);
});
test('snapshot and summary failures cannot report a clean sweep',async()=>{
  for(const key of [KEYS.passport('p0'),KEYS.sweep,KEYS.assets('p0')]){
    const result=await fixture(3,k=>k===key).run();
    assert.equal(result.ok,false);
    assert.deepEqual(Object.values(result.failureCounts),[1]);
    assert.ok(result.snapshotsWritten>=2);
  }
});
