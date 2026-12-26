import test from 'node:test';
import assert from 'node:assert/strict';
import {discover} from '../research/lib/openDiscovery.mjs';
import {traceShelf} from '../scripts/catalog/observationTrace.mjs';
const c=[{id:1,title:'Winter Bag',affiliateUrl:'private'}];
const day='2026-12-01';
const trace=traceShelf([],c,c,new Map(),[],day);
test('new hosts accepted, repetitions ignored and no lead inferred',()=>{
 const e={url:'https://new.example/item',aliases:['winter-bag']};
 const x=discover([e,e,{...e,url:'https://another.example/x'}],trace);
 assert.equal(x.length,2);assert.deepEqual(x[0].candidates,['1']);assert.equal(x[0].lead,null);
 assert.throws(()=>discover([{...e,url:'https://www.likelink.ai'}],trace));
});
test('preserve internal selection, no affiliate data, reset on rename',()=>{
 const x=traceShelf(trace,c,[],new Map([['1',{reason:'screen_tomorrow'}]]),[],'2026-12-02');
 assert.equal(x[0].firstSelected,day);assert.equal(x[0].lastDecision,'screen_tomorrow');
 assert.ok(!JSON.stringify(x).includes('private'));
 assert.equal(traceShelf(x,[{id:1,title:'Other'}],[],new Map(),[],'2026-12-03')[0].firstSelected,null);
 assert.deepEqual(traceShelf(x,[],[],new Map(),[],'2027-04-01'),[]);
});
