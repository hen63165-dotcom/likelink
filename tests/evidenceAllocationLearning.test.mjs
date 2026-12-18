import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseReserve} from '../scripts/catalog/evidence-allocation-learning.mjs';
const rows=Array.from({length:20},(_,i)=>({day:'2026-11-'+String(i+1).padStart(2,'0'),reserve:6,deltaLower:1,deltaUpper:2}));
test('requires twenty mature days',()=>{assert.equal(chooseReserve(rows.slice(0,19),'2026-12-01').reserve,null);assert.equal(chooseReserve(rows,'2026-12-01').reserve,6)});
test('future observations excluded',()=>assert.equal(chooseReserve(rows,'2026-11-20').reserve,null));
test('uncertain improvement is insufficient',()=>assert.equal(chooseReserve(rows.map(r=>({...r,deltaLower:0})),'2026-12-01').reserve,null));
test('duplicate experiments rejected',()=>assert.throws(()=>chooseReserve([...rows,rows[0]],'2026-12-01')));
