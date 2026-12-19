import test from 'node:test';
import assert from 'node:assert/strict';
import {failureMemory} from '../research/lib/genesisFailureMemory.mjs';
const row=(id,outcome,outcomeDay='2026-12-10')=>({id,outcome,outcomeDay,strategy:'genesis'});
test('failure memory distinguishes missing evidence from misses',()=>{const r=failureMemory([row('a','MISS'),row('b','UNKNOWN'),row('c','HIT')],'2026-12-11');assert.deepEqual(r.strategies[0],{strategy:'genesis',hits:1,misses:1,unknown:1,observations:3,causesEstablished:false})});
test('failure memory rejects duplicate outcomes',()=>assert.throws(()=>failureMemory([row('a','MISS'),row('a','HIT')],'2026-12-11')));
test('failure memory excludes future and malformed dates',()=>assert.deepEqual(failureMemory([row('a','MISS','2026-12-11'),row('b','MISS','2026-02-30')],'2026-12-11').strategies,[]));
