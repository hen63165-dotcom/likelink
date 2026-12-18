import test from 'node:test';
import assert from 'node:assert/strict';
import {sealAllocation,gradeAllocation} from '../scripts/catalog/evidence-allocation-seal.mjs';
const make=()=>sealAllocation({date:'2026-12-18',baseline:['a'],challenger:['b'],budget:1});
test('grades committed choices conservatively',()=>{const s=make();const r=gradeAllocation(s,{expectedSha:s.sha,outcomeDate:s.body.date,outcomes:new Map([['a','VERIFIED']])});assert.equal(r.challenger.unknown,1);assert.equal(r.superiorityProven,false)});
test('rejects changed choices',()=>{const s=make();s.body.challenger[0]='c';assert.throws(()=>gradeAllocation(s,{expectedSha:s.sha,outcomeDate:s.body.date,outcomes:new Map()}))});
test('requires independent expected digest and correct day',()=>{const s=make();assert.throws(()=>gradeAllocation(s,{outcomeDate:s.body.date,outcomes:new Map()}));assert.throws(()=>gradeAllocation(s,{expectedSha:s.sha,outcomeDate:'2026-12-19',outcomes:new Map()}))});
test('rejects invalid dates and budgets',()=>{assert.throws(()=>sealAllocation({date:'2026-02-30',baseline:[],challenger:[]}));assert.throws(()=>sealAllocation({date:'2026-12-18',baseline:['a','b'],challenger:[],budget:1}))});
