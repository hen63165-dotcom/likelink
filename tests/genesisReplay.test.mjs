import test from 'node:test';
import assert from 'node:assert/strict';
import {replay} from '../research/lib/genesisReplay.mjs';
const rows=[{id:'a',day:'2026-12-10',orders:10},{id:'a',day:'2026-12-11',orders:20},{id:'a',day:'2026-12-18',orders:30},{id:'b',day:'2026-12-10',orders:100},{id:'b',day:'2026-12-11',orders:110}];
const plan={cutoffs:['2026-12-11'],horizon:7};
test('replay preserves unknown outcomes in denominator',()=>{const r=replay(rows,plan);assert.equal(r.totals.genesis.total,2);assert.equal(r.totals.genesis.unknown,1);assert.equal(r.totals.genesis.precisionLowerBound,.5);assert.equal(r.superiorityProven,false)});
test('future observations do not affect picks',()=>assert.deepEqual(replay(rows,plan).records[0].prediction,replay(rows.filter(r=>r.day<'2026-12-18'),plan).records[0].prediction));
test('duplicate evaluation dates rejected',()=>assert.throws(()=>replay(rows,{cutoffs:['2026-12-11','2026-12-11']})));

test('measurement coverage replay uses only mature exact-date archive windows',async()=>{
 const {replayMeasurementCoverage}=await import('../research/lib/genesisReplay.mjs');
 const byDay=Object.fromEntries([10,11,12,13].map(d=>['2026-12-'+d,{o:{123456:20,234567:30},p:{}}]));
 const original=structuredClone(byDay);
 const r=await replayMeasurementCoverage(byDay,{budget:2});
 assert.deepEqual(r.records,[{cutoff:'2026-12-12',target:'2026-12-13',baseline:2,challenger:2,slots:2}]);
 assert.equal(r.callsMade,0);
 assert.equal(r.superiorityProven,false);
 assert.deepEqual(byDay,original);
 delete byDay['2026-12-11'];
 assert.deepEqual((await replayMeasurementCoverage(byDay,{budget:2})).records,[]);
});

test('cached coverage replay equals uncached chronological reference',async()=>{
 const {replayMeasurementCoverage}=await import('../research/lib/genesisReplay.mjs');
 const {rowsFromMemory}=await import('../research/lib/genesisMemory.mjs');
 const {productDNA}=await import('../research/lib/genesisDNA.mjs');
 const {planMeasurements,compareMeasurementPlans}=await import('../research/lib/genesisHunter.mjs');
 const {hunterFeedback}=await import('../research/lib/genesisHunterFeedback.mjs');
 const date=n=>new Date(Date.UTC(2026,11,n)).toISOString().slice(0,10);
 const byDay=Object.fromEntries(Array.from({length:12},(_,i)=>[date(i+1),{o:Object.fromEntries(Array.from({length:18},(_,j)=>[String(123456+j),20+i+j]).filter((_,j)=>(i+j)%5!==0)),p:{}}]));
 const options={budget:8,seed:'equivalence'};
 const rows=rowsFromMemory(byDay),expected=[];
 for(let i=3;i<=11;i++){
  const cutoff=date(i),target=date(i+1),previous=date(i-2);
  const prior=planMeasurements(productDNA(rows,previous),{...options,cutoff:previous});
  const feedback=hunterFeedback(prior,rows,date(i-1));
  const plans=compareMeasurementPlans(productDNA(rows,cutoff),{...options,cutoff},feedback);
  const observed=p=>Object.values(hunterFeedback(p,rows,target).groups).reduce((a,g)=>a+g.observed,0);
  expected.push({cutoff,target,baseline:observed(plans.baseline),challenger:observed(plans.challenger),slots:plans.baseline.exploration.length+plans.baseline.exploitation.length});
 }
 const actual=await replayMeasurementCoverage(byDay,options);
 assert.deepEqual(actual.records,expected);
 const extended={...byDay,[date(13)]:{o:{123456:999999},p:{}}};
 assert.deepEqual((await replayMeasurementCoverage(extended,options)).records.slice(0,expected.length),expected);
});

test("incremental adaptive coverage equals chronological reference and excludes future outcomes",async()=>{
 const {replayAdaptiveCoverage,reviewCoveragePolicies}=await import("../research/lib/genesisReplay.mjs");
 const date=i=>new Date(Date.UTC(2026,8,1+i)).toISOString().slice(0,10);
 const records=Array.from({length:80},(_,i)=>({cutoff:date(i),target:date(i+1),slots:20,baseline:10,challenger:i<40?17:6,information:i<40?8:19})).filter((_,i)=>i%11!==0);
 const expected=records.map((r,i)=>{
  const selected=reviewCoveragePolicies(records.slice(0,i),r.cutoff).shadowSelection;
  const applied=selected??"baseline";
  return {cutoff:r.cutoff,target:r.target,selected,applied,baseline:r.baseline,adaptive:r[applied],slots:r.slots};
 });
 const actual=replayAdaptiveCoverage([...records].reverse());
 assert.deepEqual(actual.decisions,expected);
 assert.deepEqual(replayAdaptiveCoverage(records.slice(0,35)).decisions,expected.slice(0,35));
 assert.equal(actual.callsMade,0);
 assert.equal(actual.productionDecision,null);
 assert.throws(()=>replayAdaptiveCoverage([...records,records[0]]),/duplicate/);
});
