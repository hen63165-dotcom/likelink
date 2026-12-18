import test from 'node:test';
import assert from 'node:assert/strict';
import {recoveryPlan} from '../scripts/catalog/evidence-recovery-plan.mjs';
const plan=(status,reasons)=>recoveryPlan({status:'DIAGNOSTIC_ONLY',items:[{id:'100001',status,reasons}]});
test('verified items need no action',()=>assert.equal(plan('VERIFIED',[]).items[0].action,'NO_ACTION'));
test('local issues routed to existing data',()=>assert.equal(plan('REJECTED',['CANDIDATE_MISMATCH']).items[0].action,'REVIEW_EXISTING_DATA'));
test('demand issues monitored',()=>assert.equal(plan('REJECTED',['DEMAND_GATE']).items[0].action,'MONITOR'));
test('mixed or unknown reasons require investigation',()=>{for(const reasons of [['DEMAND_GATE','SCREEN_GATE'],['UNEXPLAINED_REJECTION'],[]]){const r=plan('REJECTED',reasons);assert.equal(r.items[0].action,'INVESTIGATE');assert.equal(r.items[0].providerCallAuthorized,false);assert.equal(r.callsMade,0)}});
