import test from 'node:test';
import assert from 'node:assert/strict';
import {replay} from '../research/lib/genesisReplay.mjs';
const rows=[{id:'a',day:'2026-12-10',orders:10},{id:'a',day:'2026-12-11',orders:20},{id:'a',day:'2026-12-18',orders:30},{id:'b',day:'2026-12-10',orders:100},{id:'b',day:'2026-12-11',orders:110}];
const plan={cutoffs:['2026-12-11'],horizon:7};
test('replay preserves unknown outcomes in denominator',()=>{const r=replay(rows,plan);assert.equal(r.totals.genesis.total,2);assert.equal(r.totals.genesis.unknown,1);assert.equal(r.totals.genesis.precisionLowerBound,.5);assert.equal(r.superiorityProven,false)});
test('future observations do not affect picks',()=>assert.deepEqual(replay(rows,plan).records[0].prediction,replay(rows.filter(r=>r.day<'2026-12-18'),plan).records[0].prediction));
test('duplicate evaluation dates rejected',()=>assert.throws(()=>replay(rows,{cutoffs:['2026-12-11','2026-12-11']})));

test('measurement coverage replay uses only mature exact-date archive windows',async()=>{
 const {replayMeasurementCoverage}=await import('../research/lib/genesisReplay.mjs');
 const byDay=Object.fromEntries([10,11,12,13].map(d=>['2026-12-'+d,{o:{123456:20,234567:30},p:{}}]));
 const original=structuredClone(byDay);
 const r=await replayMeasurementCoverage(byDay,{budget:2});
 assert.deepEqual(r.records,[{cutoff:'2026-12-12',target:'2026-12-13',baseline:2,challenger:2,slots:2}]);
 assert.equal(r.callsMade,0);
 assert.equal(r.superiorityProven,false);
 assert.deepEqual(byDay,original);
 delete byDay['2026-12-11'];
 assert.deepEqual((await replayMeasurementCoverage(byDay,{budget:2})).records,[]);
});
