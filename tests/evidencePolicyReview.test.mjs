import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewPolicy} from '../scripts/catalog/evidence-policy-review.mjs';
const rows=Array.from({length:20},(_,i)=>({day:'2026-11-'+String(i+1).padStart(2,'0'),deltaLower:1,deltaUpper:2}));
test('requires mature evidence before review',()=>{assert.equal(reviewPolicy(rows.slice(0,19),'2026-12-18').recommendation,'RESEARCH');assert.equal(reviewPolicy(rows,'2026-12-18').recommendation,'RECOMMEND_INDEPENDENT_REVIEW')});
test('negative upper bound recommends rollback only for active policy',()=>{const bad=rows.map(r=>({...r,deltaLower:-2,deltaUpper:-1}));assert.equal(reviewPolicy(bad,'2026-12-18',{active:true}).recommendation,'RECOMMEND_ROLLBACK');assert.equal(reviewPolicy(bad,'2026-12-18').recommendation,'RESEARCH')});
test('unknown improvement cannot authorize production',()=>{const r=reviewPolicy(rows.map(r=>({...r,deltaLower:0})),'2026-12-18',{active:true});assert.equal(r.recommendation,'REVIEW_REQUIRED');assert.equal(r.productionAuthorized,false)});
test('future days excluded and duplicates rejected',()=>{assert.equal(reviewPolicy(rows,'2026-11-20').days,19);assert.throws(()=>reviewPolicy([...rows,rows[0]],'2026-12-18'))});
