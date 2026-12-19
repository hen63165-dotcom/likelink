import test from 'node:test';
import assert from 'node:assert/strict';
import {recoveryShadow} from '../scripts/catalog/evidence-recovery-shadow.mjs';
test('invalid artifacts cannot generate allocation',()=>{const r=recoveryShadow({candidates:null,picks:[]});assert.equal(r.status,'BLOCKED');assert.equal(r.allocation,null);assert.equal(r.callsMade,0)});
test('future artifacts cannot generate allocation',()=>{const r=recoveryShadow({candidates:{at:'2026-12-19T12:00:00Z',picks:[]},picks:[],now:Date.parse('2026-12-18T12:00:00Z')});assert.equal(r.status,'BLOCKED')});
test('empty valid artifact stays shadow only',()=>{const now=Date.parse('2026-12-18T12:00:00Z');const r=recoveryShadow({candidates:{at:new Date(now).toISOString(),picks:[]},picks:[],now,allocation:{fresh:[],existing:[],baseline:[],cutoff:'2026-12-18'}});assert.equal(r.status,'SHADOW_ONLY');assert.equal(r.productionAuthorized,false);assert.equal(r.allocation.plan.planned.length,0)});
