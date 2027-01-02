import test from 'node:test';
import assert from 'node:assert/strict';
import { select,replay } from '../research/lib/resilientRise.mjs';
const d='2026-12-04';
function fixture(){
 return {
 '2026-12-01':{o:{a:5,b:8,c:9},p:{a:10,b:20,c:10}},
 '2026-12-03':{o:{a:9,b:9,c:7},p:{a:10,b:20,c:10}},
 [d]:{o:{a:12,b:21,c:17},p:{a:11,b:10,c:10}},
 '2026-12-11':{o:{a:24,b:9,c:12}}
 };
}
test('two rises, no observed price cut, no required full week',()=>{
 const x=select(fixture(),d);
 assert.deepEqual(x.signal.map(r=>r.id),['a']);
 assert.equal(x.control[0].id,'c');
 assert.equal(x.signal[0].shortHistory,true);
});
test('unknown prices and invalid counts excluded',()=>{
 for(const v of [null,0,-1,NaN,'10',Infinity]){
 const days=fixture(); days[d].p.a=v;
 assert.equal(select(days,d).signal.length,0);
 }
 const days=fixture();days[d].o.a=-1;assert.equal(select(days,d).signal.length,0);
});
test('no hindsight or late proxy for missing day',()=>{
 const days=fixture();const before=select(days,d);
 days['2026-12-12']=days['2026-12-11'];delete days['2026-12-11'];
 assert.deepEqual(select(days,d),before);
 assert.equal(replay(days).signal.missing,1);
 assert.equal(replay(days).signal.doubled,0);
});
test('exact day 7, matched slots, aggregate only',()=>{
 const r=replay(fixture());
 assert.equal(r.signal.selected,r.control.selected);
 assert.equal(r.signal.doubled,1);assert.equal(r.control.doubled,0);
 assert.equal(r.signal.observed,1);assert.equal(r.overlap,0);
 assert.equal(JSON.stringify(r).includes('"id"'),false);
 assert.equal(replay({}).status,'NO_DATA');
});
