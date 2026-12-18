import test from 'node:test';
import assert from 'node:assert/strict';
import {recoveryFeedback} from '../scripts/catalog/evidence-recovery-feedback.mjs';
const row={id:'100001',actionDay:'2026-12-10',outcomeDay:'2026-12-11',action:'MONITOR',outcome:'UNKNOWN'};
test('unknown remains separate from rejected',()=>{const r=recoveryFeedback([row],'2026-12-18');assert.equal(r.actions[0].unknown,1);assert.equal(r.actions[0].rejected,0);assert.equal(r.causalityProven,false)});
test('future and same-day outcomes excluded',()=>assert.equal(recoveryFeedback([row,{...row,outcomeDay:row.actionDay}],'2026-12-11').actions.length,0));
test('duplicate action rejected',()=>assert.throws(()=>recoveryFeedback([row,row],'2026-12-18')));
