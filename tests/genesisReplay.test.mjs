import test from 'node:test';
import assert from 'node:assert/strict';
import {replay} from '../research/lib/genesisReplay.mjs';
const rows=[{id:'a',day:'2026-12-10',orders:10},{id:'a',day:'2026-12-11',orders:20},{id:'a',day:'2026-12-18',orders:30},{id:'b',day:'2026-12-10',orders:100},{id:'b',day:'2026-12-11',orders:110}];
const plan={cutoffs:['2026-12-11'],horizon:7};
test('replay preserves unknown outcomes in denominator',()=>{const r=replay(rows,plan);assert.equal(r.totals.genesis.total,2);assert.equal(r.totals.genesis.unknown,1);assert.equal(r.totals.genesis.precisionLowerBound,.5);assert.equal(r.superiorityProven,false)});
test('future observations do not affect picks',()=>assert.deepEqual(replay(rows,plan).records[0].prediction,replay(rows.filter(r=>r.day<'2026-12-18'),plan).records[0].prediction));
test('duplicate evaluation dates rejected',()=>assert.throws(()=>replay(rows,{cutoffs:['2026-12-11','2026-12-11']})));
