import test from 'node:test';
import assert from 'node:assert/strict';
import {auditLead} from '../research/lib/publicLead.mjs';
const day=n=>'2026-12-0'+n+'T00:00:00Z';
const row=(source,n,sku='A',market='IL')=>({source,sku,market,from:day(n),to:day(n),
  proof:'https://example.org/'+source+'/'+sku,verified:true,exact:true});
const input={sources:['press','video'],publicPicks:[row('LikeLink',3)],
  external:[row('press',6),row('video',4)],complete:true};
const run=patch=>auditLead({...input,...patch});
test('earliest external observation wins and duplicates count once',()=>{
  assert.equal(run({}).rows[0].minHours,24);
  assert.equal(run({}).externalCount,1);
  assert.equal(run({external:[...input.external,row('press',1)]}).rows[0].result,'later');
});
test('missing picks and unmatched recommendations remain visible',()=>{
  const x=run({external:[...input.external,row('press',2,'B'),row('video',2,'A','UK')],
    publicPicks:[...input.publicPicks,row('LikeLink',2,'C')]});
  assert.equal(x.coverage,1/3);
  assert.equal(x.shareOfPicks,1/2);
  assert.deepEqual(x.rows.map(r=>r.result),['earlier','miss','miss','unconfirmed']);
});
test('uncertain dates and incomplete archives cannot score a win',()=>{
  assert.equal(run({external:[{...row('press',2),to:day(4)}]}).rows[0].result,'overlap');
  assert.equal(run({complete:false}).coverage,null);
  assert.equal(run({external:[]}).coverage,null);
});
test('reject ambiguous identity, invalid dates, or single source panel',()=>{
  for (const patch of [{exact:false},{verified:false},{from:'2026-02-30T00:00:00Z'},{to:day(1)}])
    assert.throws(()=>run({external:[{...row('press',2),...patch}]}));
  assert.throws(()=>run({sources:['press']}));
});
