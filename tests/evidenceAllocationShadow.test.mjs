import test from 'node:test';
import assert from 'node:assert/strict';
import {shadowAllocation} from '../scripts/catalog/evidence-allocation-shadow.mjs';
const fresh=[{id:'100001',look:'a',rise:10,listings:100,benchmarkEligible:true}];
const existing=[{id:'200001',look:'b',rise:20,listings:100,benchmarkEligible:true}];
const args={fresh,existing,baseline:['100001'],cutoff:'2026-12-18',budget:2};
test('integrated plan stays offline',()=>{const r=shadowAllocation(args);assert.equal(r.plan.planned.length,2);assert.equal(r.plan.callsMade,0);assert.equal(r.productionAuthorized,false);assert.equal(r.comparison,null)});
test('integrated comparison preserves unknowns',()=>{const r=shadowAllocation({...args,outcomes:new Map([['100001','VERIFIED']])});assert.equal(r.comparison.challenger.unknown,1);assert.equal(r.superiorityProven,false)});
test('learned policy requires mature evidence',()=>{const records=Array.from({length:20},(_,i)=>({day:'2026-11-'+String(i+1).padStart(2,'0'),reserve:1,deltaLower:1,deltaUpper:2}));assert.equal(shadowAllocation({...args,records}).policy,'LEARNED_EXPERIMENT')});
