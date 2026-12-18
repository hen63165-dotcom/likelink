import test from 'node:test';
import assert from 'node:assert/strict';
import {peerSignal} from '../research/lib/genesisPreSignalPeers.mjs';
import {preSignal} from '../research/lib/genesisPreSignal.mjs';
const d='2026-12-15';
function fixture(n=30){return Object.fromEntries(Array.from({length:15},(_,i)=>['2026-12-'+String(i+1).padStart(2,'0'),{o:Object.fromEntries(Array.from({length:n},(_,j)=>[String(100000+j),i<12?100:100+(i-11)*(j+1)]))}]))}
test('all candidates retained for peer scoring',()=>{const r=preSignal(fixture(),d);assert.equal(r.candidates.length,30);assert.equal(r.picks.length,20)});
test('peer score compares same window and excludes self',()=>{const r=peerSignal(fixture(),d);assert.ok(r.picks.length>0);assert.equal(r.picks[0].peerCount,29);assert.ok(r.picks.every(p=>p.relative>0));assert.equal(r.storeCalls,0)});
test('insufficient peers abstain',()=>assert.equal(peerSignal(fixture(10),d).picks.length,0));
test('future observations do not alter peer score',()=>{const f=fixture(),r=peerSignal(f,d);f['2026-12-16']={o:{'100029':999999}};assert.deepEqual(peerSignal(f,d),r)});
