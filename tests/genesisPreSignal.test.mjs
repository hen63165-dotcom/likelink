import test from 'node:test';
import assert from 'node:assert/strict';
import {preSignal} from '../research/lib/genesisPreSignal.mjs';
const cutoff='2026-12-15';
const fixture=()=>Object.fromEntries(Array.from({length:15},(_,i)=>['2026-12-'+String(i+1).padStart(2,'0'),{o:{'123456':i<12?100:[110,130,160][i-12],'234567':100,'345678':i<12?100:[90,80,70][i-12]}}]));
test('persistent acceleration outranks flat and declining products',()=>{const r=preSignal(fixture(),cutoff);assert.deepEqual(r.picks.map(p=>p.id),['123456']);assert.equal(r.storeCalls,0);assert.equal(r.superiorityProven,false)});
test('missing history is not zero',()=>{const f=fixture();delete f['2026-12-04'].o['123456'];assert.equal(preSignal(f,cutoff).picks.length,0)});
test('future observations cannot change ranking',()=>{const f=fixture(),before=preSignal(f,cutoff);f['2026-12-16']={o:{'123456':0,'234567':999999}};assert.deepEqual(preSignal(f,cutoff),before)});
test('invalid dates and budgets fail closed',()=>{assert.throws(()=>preSignal(fixture(),'2026-02-30'));assert.throws(()=>preSignal(fixture(),cutoff,{limit:21}))});
