import test from 'node:test';
import assert from 'node:assert/strict';
import {designRecoveryTrial,gradeRecoveryTrial} from '../scripts/catalog/evidence-recovery-trial.mjs';
test('assignment deterministic and pair order independent',()=>assert.deepEqual(designRecoveryTrial([['a','b']],'seed'),designRecoveryTrial([['b','a']],'seed')));
test('reject repeated participants',()=>assert.throws(()=>designRecoveryTrial([['a','b'],['a','c']],'seed')));
test('missing control remains uncertain',()=>{const r=gradeRecoveryTrial([{treatment:'a',control:'b'}],new Map([['a','VERIFIED']]));assert.equal(r.deltaLower,0);assert.equal(r.deltaUpper,1);assert.equal(r.complete,0)});
test('complete pair gives exact difference but no causal claim',()=>{const r=gradeRecoveryTrial([{treatment:'a',control:'b'}],new Map([['a','VERIFIED'],['b','REJECTED']]));assert.equal(r.deltaLower,1);assert.equal(r.deltaUpper,1);assert.equal(r.causalityProven,false)});
