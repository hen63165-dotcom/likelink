import test from 'node:test';
import assert from 'node:assert/strict';
import {strategies,sealForwardEvidence,verifyForwardEvidence} from '../research/lib/genesisForwardEvidence.mjs';
// outcomeDate became a required, committed field (integration, 18.12); the fixture carries it.
const fixture=()=>({date:'2026-12-18',outcomeDate:'2026-12-25',sourceCommit:'a'.repeat(40),protocolSha:'b'.repeat(64),lists:Object.fromEntries(strategies.map(s=>[s,['123456']])),baseline:{'123456':10}});
// Changed 18.12 with a reason: EXP-011 adds a ninth strategy, 'next', which may abstain like adaptive and veto.
test('all nine strategies committed with explicit abstention',()=>{const f=fixture();f.lists.adaptive=null;f.lists.next=null;const s=sealForwardEvidence(f);assert.equal(s.body.selections.length,9);assert.equal(s.body.selections[8].status,'ABSTAIN');assert.equal(s.body.selections[6].status,'ABSTAIN');assert.equal(verifyForwardEvidence(s,s.sha).independentTimestampVerified,false)});
test('missing strategy and invalid baseline rejected',()=>{const f=fixture();delete f.lists.dna;assert.throws(()=>sealForwardEvidence(f));const g=fixture();g.baseline['123456']=9;assert.throws(()=>sealForwardEvidence(g))});
test('tampered commitment rejected',()=>{const s=sealForwardEvidence(fixture());const sha=s.sha;s.body.selections[0].picks[0].orders=20;assert.throws(()=>verifyForwardEvidence(s,sha))});
test('duplicate picks and invalid provenance rejected',()=>{const f=fixture();f.lists.genesis=['123456','123456'];assert.throws(()=>sealForwardEvidence(f));assert.throws(()=>sealForwardEvidence({...fixture(),sourceCommit:'unknown'}))});
test('the outcome day is committed and must follow the prediction day',()=>{const s=sealForwardEvidence(fixture());assert.equal(s.body.outcomeDate,'2026-12-25');assert.throws(()=>sealForwardEvidence({...fixture(),outcomeDate:'2026-12-18'}));assert.throws(()=>sealForwardEvidence({...fixture(),outcomeDate:undefined}))});
