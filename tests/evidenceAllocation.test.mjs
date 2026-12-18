import test from 'node:test';
import assert from 'node:assert/strict';
import {allocateEvidence} from '../scripts/catalog/evidence-allocation.mjs';
const rows=(start,n)=>Array.from({length:n},(_,i)=>({id:String(start+i),look:'look'+i,rise:i+10,listings:100,benchmarkEligible:true}));
test('allocation respects budget and reserves existing slots',()=>{const r=allocateEvidence(rows(100000,30),rows(200000,30));assert.equal(r.planned.length,24);assert.equal(r.planned.filter(p=>p.lane==='existing').length,6);assert.equal(r.callsMade,0)});
test('unused reserve returns to fresh candidates',()=>assert.equal(allocateEvidence(rows(100000,30),[]).planned.length,24));
test('rejects unknown market and missing benchmark',()=>{const a=rows(100000,3);a[0].listings=null;a[1].benchmarkEligible=false;assert.equal(allocateEvidence(a,[]).planned.length,1)});
test('duplicate IDs never consume two slots',()=>{const a=rows(100000,10);const r=allocateEvidence(a,a);assert.equal(new Set(r.planned.map(p=>p.id)).size,r.planned.length)});
test('invalid budgets fail closed',()=>assert.throws(()=>allocateEvidence([],[],{budget:25})));
