import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluationLead} from '../research/lib/genesisEvaluationLead.mjs';
const row=(d,g,r,gh=[],rh=[])=>({d,lists:{genesis:g,radar:r},grades:{genesis:{hitIds:gh},radar:{hitIds:rh}}});
const window={from:'2026-12-02',to:'2026-12-05'};
test('development selections do not affect evaluation lead',()=>{const r=evaluationLead([row('2026-12-01',[],['a']),row('2026-12-02',['a'],[],['a']),row('2026-12-04',[],['a'])],window);assert.equal(r.medianDays,2);assert.equal(r.genesisEarlier,1);assert.equal(r.superiorityProven,false)});
test('exclusive hits are not counted as paired lead',()=>{const r=evaluationLead([row('2026-12-02',['a'],['b'],['a'],['b'])],window);assert.equal(r.both,0);assert.equal(r.onlyGenesis,1);assert.equal(r.onlyRadar,1);assert.equal(r.medianDays,null)});
test('rejects duplicate mornings and unselected hits',()=>{const r=row('2026-12-02',[],[]);assert.throws(()=>evaluationLead([r,r],window));assert.throws(()=>evaluationLead([row('2026-12-02',[],[],['a'])],window))});
