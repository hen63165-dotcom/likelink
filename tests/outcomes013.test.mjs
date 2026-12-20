import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compare} from '../scripts/research/outcomes013.mjs';
import {raceSheetText} from '../radar-v3/lib/race.js';
const hash=x=>createHash('sha256').update(x).digest('hex');
const d='2026-12-21',t='2026-12-28';
const days={[d]:{o:{123456:10}},[t]:{o:{234567:30}},'2026-12-29':{o:{123456:24}}};
const leader={[d]:{d,picks:{7:{leader:['234567']}},base:{234567:15}}};
const body={date:d,outcomeDate:t,exp013:{version:1,candidate:[{id:'123456',orders:10}],control:[{id:'234567',orders:15}]}};
const sha=hash(JSON.stringify(body)),book={[d]:{sheet:{body,sha},sha}};
const archive=orders=>{
  const s={d:t,picks:[{id:'123456',base:orders,side:'rank'}]};
  return {...s,sha:hash(raceSheetText(s))};
};
test('direct V1 comparison uses only exact dates, retains missing outcomes',()=>{
  const a=compare(days,leader,[],book);
  assert.equal(a.candidate.lateOnly,1);
  assert.equal(a.candidate.missing,1);
  assert.equal(a.liveLeader.hits,1);
  assert.equal(a.candidate.hits,0);
  assert.equal(compare(days,{},[],book).missingSheet,1);
  assert.equal(compare({[d]:days[d]},leader,[],book).pending,1);
});
test('archive backfill excludes conflicts, late values, invalid fingerprints and trials',()=>{
  const s=archive(20);
  const a=compare(days,leader,[s],book);
  assert.equal(a.candidate.recovered,1);
  assert.equal(a.candidate.hits,1);
  assert.equal(days[t].o[123456],undefined);
  for(const ar of [[s,archive(19)],[{...s,trial:true}],[{...s,sha:'bad'}]]){
    assert.equal(compare(days,leader,ar,book).candidate.recovered,0);
  }
  assert.throws(()=>compare(days,leader,[],{[d]:{...book[d],sha:'bad'}}));
});

test('expired missing date is separate from pending, recover only independently dated records',()=>{
  const gap={...days};delete gap[t];
  const a=compare(gap,leader,[],book);
  assert.equal(a.pending,0);
  assert.equal(a.coverage.missingDay,1);
  assert.equal(a.coverage.primaryPossibleByCount,false);
  assert.deepEqual(a.coverage.candidateRange,[0,1]);
  assert.equal(a.candidate.lateOnly,1);
  const b=compare(gap,leader,[archive(20)],book);
  assert.equal(b.candidate.recovered,1);
  assert.deepEqual(b.coverage.candidateRange,[1,1]);
  assert.deepEqual(b.coverage.leaderRange,[0,1]);
});

test('disputed primary observation is excluded only from supplemental scoring',()=>{
  const observed={...days,[t]:{o:{...days[t].o,123456:20}}};
  const a=compare(observed,leader,[archive(19)],book);
  assert.equal(a.conflicts,1);
  assert.equal(a.candidate.exact,0);
  assert.equal(a.candidate.hits,0);
  assert.equal(a.candidate.missing,1);
  assert.deepEqual(a.coverage.candidateRange,[0,1]);
  assert.equal(observed[t].o[123456],20);
  const b=compare(observed,leader,[archive(20)],book);
  assert.equal(b.candidate.hits,1);
  assert.equal(b.conflicts,0);
});

test('coverage diagnostics distinguish short selections from missing outcome dates',()=>{
  const gap={...days};delete gap[t];
  const a=compare(gap,leader,[],book);
  assert.equal(a.coverage.shortSheets,1);
  assert.equal(a.coverage.missingDay,1);
  assert.equal(a.coverage.observedCoverageBlockers,2);
  assert.equal(a.coverage.primaryCoverageCurrentlyBlocked,true);
  const pending=compare({[d]:days[d]},leader,[],book);
  assert.equal(pending.coverage.missingDay,0);
  assert.equal(pending.coverage.observedCoverageBlockers,1);
  assert.equal(pending.pending,1);
  const empty=compare(days,leader,[],{});
  assert.equal(empty.coverage.observedCoverageBlockers,0);
  assert.equal(empty.coverage.primaryCoverageCurrentlyBlocked,false);
});
