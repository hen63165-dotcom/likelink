import test from 'node:test';
import assert from 'node:assert/strict';
import {opportunityExperiment} from '../research/lib/genesisOpportunity.mjs';
import {archiveFeedback} from '../research/lib/genesisArchiveAdapter.mjs';
import {failureMemory} from '../research/lib/genesisFailureMemory.mjs';
const cutoff='2026-12-08',target='2026-12-15';
const archive=Object.fromEntries(Array.from({length:8},(_,i)=>['2026-12-'+String(i+1).padStart(2,'0'),{o:{a:10+i,b:20+i}}]));
const experiment=opportunityExperiment(archive,cutoff);
const receipts={[cutoff]:{sha:experiment.sha,sheetSha:experiment.body.sheet.sha}};
test('archive feedback produces mature learning records without changing archive',()=>{
 const data={...archive,[target]:{o:{a:40}}};const before=JSON.stringify(data);
 const result=archiveFeedback(data,[experiment],receipts,{observedThrough:target});
 assert.equal(result.grades.length,1);assert.ok(result.failureRecords.some(r=>r.outcome==='HIT'));assert.ok(result.failureRecords.some(r=>r.outcome==='UNKNOWN'));
 assert.ok(failureMemory(result.failureRecords,'2026-12-16').strategies.length>0);assert.equal(JSON.stringify(data),before);
});
test('archive feedback waits for target',()=>assert.deepEqual(archiveFeedback(archive,[experiment],receipts,{observedThrough:cutoff}).pending,[cutoff]));
test('archive feedback rejects missing and altered receipts',()=>{
 assert.throws(()=>archiveFeedback(archive,[experiment],{},{observedThrough:target}));
 assert.throws(()=>archiveFeedback(archive,[experiment],{[cutoff]:{...receipts[cutoff],sheetSha:'bad'}},{observedThrough:target}));
});
test('archive feedback rejects duplicate experiments',()=>assert.throws(()=>archiveFeedback(archive,[experiment,experiment],receipts,{observedThrough:target})));
