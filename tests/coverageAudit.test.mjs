import test from 'node:test';
import assert from 'node:assert/strict';
import {coverageAudit,separateWatch} from '../research/lib/resilientRise.mjs';
function data(){
 return {
 '2026-12-01':{o:{a:1,b:2,c:3,d:4,z:0}},
 '2026-12-02':{o:{a:10,b:10,c:10,d:10,z:10,new:15}},
 '2026-12-09':{o:{d:12,z:21,new:30}}
 };
}
test('zero reading is evidence, absent reading is not',()=>{
 const x=coverageAudit(data());
 assert.equal(x.distinctWinners,2);
 assert.equal(x.missed.firstReading,1);
 assert.equal(x.missed.onlyZero,1);
 assert.equal(x.counterfactual.rescued,1);
 assert.equal(x.fast.slots,x.counterfactual.challenger.slots);
 assert.equal(x.counterfactual.minNet,1);assert.equal(x.counterfactual.maxNet,1);
 assert.equal(x.fast.missing,3);
});
test('unobserved replacements and losses both bound the comparison',()=>{
 const d=data();d['2026-12-09'].o={};
 const x=coverageAudit(d);
 assert.equal(x.counterfactual.minNet,-1);assert.equal(x.counterfactual.maxNet,1);
 assert.equal(x.distinctWinners,0);
 assert.equal(x.counterfactual.uncertainDays,1);
 d['2026-12-09'].o={d:20,z:12};
 const y=coverageAudit(d);
 assert.equal(y.counterfactual.displaced,1);assert.equal(y.counterfactual.maxNet,-1);
});
test('no new decision from future data and no names in output',()=>{
 const d=data();delete d['2026-12-09'];
 const x=coverageAudit(d);
 assert.equal(x.dueMissing,0);
 assert.equal(x.current.counterfactualReplacements,1);
 assert.equal(x.pairedDays,0);
 assert.equal(JSON.stringify(x).includes('"id"'),false);
});
test('multiple winning mornings count once per listing',()=>{
 const d=data();d['2026-12-03']={o:{z:12}};d['2026-12-10']={o:{z:24}};
 const x=coverageAudit(d);
 assert.equal(x.distinctWinners,2);
 assert.equal(Object.values(x.missed).reduce((a,b)=>a+b,0),2);
});

test('first observation is not a zero; compare displaced outcomes with identical slots',()=>{
 const x=data();
 x['2026-12-02'].o['1005011111111']=15;
 x['2026-12-09'].o['1005011111111']=30;
 const r=coverageAudit(x,true);
 assert.equal(r.counterfactual.rescued,1);
 assert.equal(r.fast.slots,r.counterfactual.challenger.slots);
 assert.equal(r.counterfactual.minNet,1);
 x['2026-12-01'].o['1005011111111']=0;
 assert.equal(coverageAudit(x,true).counterfactual.changed,0);
});

test('watch list cannot replace, reorder or duplicate any existing choice',()=>{
 const main=Array.from({length:20},(_,i)=>({id:String(i)}));
 const pool=[...main,{id:'a'},{id:'a'},...Array.from({length:8},(_,i)=>({id:'b'+i}))];
 const lanes=separateWatch(main,pool);
 assert.deepEqual(lanes.primary,main);
 assert.deepEqual(lanes.watch.map(r=>r.id),['a','b0','b1','b2','b3']);
 assert.equal(coverageAudit(data()).watch.hits,1);
});
