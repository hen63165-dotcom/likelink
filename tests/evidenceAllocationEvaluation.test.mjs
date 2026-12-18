import test from 'node:test';
import assert from 'node:assert/strict';
import {compareAllocations} from '../scripts/catalog/evidence-allocation-evaluation.mjs';
test('unmeasured alternatives remain unknown',()=>{const r=compareAllocations(['a'],['b'],new Map([['a','VERIFIED']]));assert.equal(r.challenger.unknown,1);assert.equal(r.deltaLower,-1);assert.equal(r.deltaUpper,0)});
test('known paired outcomes produce exact delta without claiming superiority',()=>{const r=compareAllocations(['a'],['b'],new Map([['a','REJECTED'],['b','VERIFIED']]));assert.equal(r.deltaLower,1);assert.equal(r.deltaUpper,1);assert.equal(r.superiorityProven,false)});
test('duplicate and excess plans rejected',()=>{assert.throws(()=>compareAllocations(['a','a'],[],new Map()));assert.throws(()=>compareAllocations(['a','b'],[],new Map(),1))});
