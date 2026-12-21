import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { seal } from "../memory/lib/vault.js";
import { run } from "../scripts/research/genesis-challenge.mjs";
import { pairDecision, pairedFeedback, pairedPlans, pairedSummary } from "../research/lib/genesisPairedCoverage.mjs";
import { replayMeasurementCoverage } from "../research/lib/genesisReplay.mjs";
import { rowsFromMemory } from "../research/lib/genesisMemory.mjs";
import { productDNA } from "../research/lib/genesisDNA.mjs";
import { compareDecisionInformation } from "../research/lib/genesisHunter.mjs";
import { hunterFeedback } from "../research/lib/genesisHunterFeedback.mjs";

const day = n => new Date(Date.UTC(2026, 10, n)).toISOString().slice(0, 10);
const cutoff = day(20);
const base = { cutoff, budget: 8, exploration: ["a", "b"], exploitation: ["c","d","e","f","g","h"] };
const info = { ...base, exploitation: ["i","j","k","c","d","e"] };
const profiles = Array.from("abcdefghijk", id => ({ id, orders: 11, lastObserved: id === "g" ? day(19) : cutoff }));
const win = { pairs: 1, gained: 1, lost: 0 }, loss = { pairs: 1, gained: 0, lost: 1 };
const history = Array.from({length:14}, (_,i) => ({target:day(i+6), stale:win, current:loss}));

test("paired allocation preserves exploration, daily capacity and common picks, with separate learning for stale and current", () => {
  const before = structuredClone({base,info,profiles,history});
  const p = pairedPlans(base, info, profiles, history);
  assert.deepEqual(p.decisions, {stale:"USE", current:"WAIT"});
  assert.deepEqual(p.learned.exploitation, ["c","d","e","f","i","h"]);
  assert.deepEqual(p.fixed.exploitation, ["c","d","e","f","i","j"]);
  assert.deepEqual(p.learned.exploration, base.exploration);
  assert.equal(p.pairs.length, 2);
  assert.deepEqual({base,info,profiles,history}, before);
  const observed = new Set(["a","b","i","h"]);
  const h = pairedFeedback(day(21), p, observed);
  const r = pairedSummary([{cutoff, target:day(21), baseline:3, information:3, slots:8}], [h]);
  assert.equal(r.fixedVsBaseline.net, 0);
  assert.equal(r.learnedVsFixed.net, 1);
  assert.equal(r.learnedVsBaseline.net, r.gained-r.lost);
  assert.equal(r.learnedVsBaseline.observed, 4);
  assert.throws(() => pairedFeedback(day(22), p, observed), /day/);
  assert.throws(() => pairedSummary([{target:day(21),baseline:2,slots:8}], [h]), /impossible/);
});

test("both prior weeks must agree, losses pause swaps, and same-day/future evidence cannot vote", () => {
  assert.equal(pairDecision(history.slice(-7), cutoff, "stale"), "WAIT");
  const reversal = history.map((r,i) => i >= 11 ? {...r,stale:loss} : r);
  assert.equal(pairDecision(reversal, cutoff, "stale"), "PAUSE");
  const future = [20,21,22].map(i=>({target:day(i),stale:loss,current:win}));
  assert.deepEqual(pairedPlans(base,info,profiles,[...history,...future].reverse()), pairedPlans(base,info,profiles,history));
  assert.deepEqual(pairedPlans(base,info,profiles,reversal).learned.exploitation,base.exploitation);
  assert.throws(()=>pairDecision([...history,history[0]],cutoff,"stale"),/duplicate/);
});

test("no replacement on incomplete evidence, zero orders or shared picks; malformed plans fail closed", () => {
  assert.equal(pairedPlans(base,base,profiles,history).pairs.length,0);
  assert.equal(pairedPlans(base,info,profiles.map(p=>({...p,orders:0})),history).pairs.length,0);
  for(const bad of [{budget:25},{cutoff:day(21)},{exploration:["a","a"]},{exploration:["b","a"]},{exploitation:["a"]}])
    assert.throws(()=>pairedPlans(base,{...info,...bad},profiles,history));
  assert.throws(()=>pairedPlans(base,info,profiles.slice(1),history),/missing/);
});

function memory(n=31) {
  return Object.fromEntries(Array.from({length:n}, (_,i) => [day(i+1), {o:Object.fromEntries(
    Array.from({length:80},(_,j)=>[String(700000000000+j),20+(i*3+j)%80])
      .filter((_,j)=>j%4===0 || (i+j)%3===0 || (i+j)%7===0)
  )}]));
}

test("indexed feedback matches full snapshots, including sparse, zero and invalid readings", async () => {
  const data=memory();
  delete data[day(9)];
  data[day(10)].o["700000000000"]=0;
  data[day(13)].o["700000000004"]=-1;
  const rows=rowsFromMemory(data), opts={budget:12,seed:"held",includeInformation:true};
  const r=await replayMeasurementCoverage(data,opts);
  const plain=await replayMeasurementCoverage(data,{...opts,includeInformation:false});
  assert.deepEqual(plain.records,r.records.map(({information,...rest})=>rest));
  for(const {cutoff,target,information} of r.records){
    const p=compareDecisionInformation(productDNA(rows,cutoff),{...opts,cutoff});
    const groups=hunterFeedback(p.challenger,rows,target).groups;
    assert.equal(information,groups.exploration.observed+groups.exploitation.observed);
  }
  assert.ok(r.paired.proposed>0);
  assert.equal(r.paired.baseline+r.paired.gained-r.paired.lost,r.paired.learnedVsBaseline.observed);
  assert.equal(r.paired.productionDecision,null);
  assert.equal(r.paired.superiorityProven,false);
  assert.equal(r.paired.callsMade,0);
});

test("read-only command loads encrypted synthetic months, returns counts only and makes no provider request", async () => {
  const workDir=mkdtempSync(join(tmpdir(),"paired-archive-"));
  try {
    const env={MEMORY_KEY:"test-fixture-only",GENESIS_COVERAGE_REPLAY:"1",GENESIS_ADAPTIVE_REPLAY:"1"};
    const logs=[], data=memory(27);
    const exec=args=>{
      if(args[0]==="api") return JSON.stringify({assets:[{name:"2026-11.enc"}]});
      assert.deepEqual(args.slice(0,3),["release","download","product-memory"]);
      writeFileSync(join(workDir,"2026-11.enc"),seal({days:data},env.MEMORY_KEY));
    };
    const args={workDir,repo:"fixture/project",env,exec,log:l=>logs.push(l),fetchImpl:()=>assert.fail("provider call")};
    await assert.rejects(run({...args,write:true}),/read-only/);
    const r=await run(args);
    const prefix="GENESIS PAIRED SLOT REPLAY ";
    const result=JSON.parse(logs.find(l=>l.startsWith(prefix)).slice(prefix.length));
    assert.deepEqual(result,r.coverage.paired);
    assert.equal(result.windows,24);
    assert.equal(result.slots,24*24);
    assert.doesNotMatch(logs.join("\n"),/7000000000|fixture-only|missingIds|exploitation/);
  } finally {
    rmSync(workDir,{recursive:true,force:true});
  }
});

test("seven-day audit never substitutes late data, counts each missing condition and cannot steer the learner", async () => {
  const { weekAudit } = await import("../research/lib/genesisPairedCoverage.mjs");
  const audit=weekAudit();
  const plans={baseline:base,information:base,fixed:base,learned:base};
  const data={ [cutoff]:{o:{a:10,b:10,c:10,d:10,e:10,f:0,g:10,h:10}},
    [day(27)]:{o:{a:20,b:19,c:0,d:-1,e:11,f:100,g:22}},
    [day(28)]:{o:{h:45}} };
  audit.grade(plans,data,day(28));
  assert.deepEqual(audit.arms.learned,{slots:8,pending:0,absentDay:0,noBase:1,missing:2,readable:5,doubled:2});
  audit.grade(plans,{[cutoff]:data[cutoff]},day(28));
  audit.grade(plans,{[cutoff]:data[cutoff]},day(26));
  assert.equal(audit.arms.fixed.pending,8);
  assert.equal(audit.arms.fixed.absentDay,8);
  const original=memory(25), extended=memory(31);
  // No new complete 4-day windows: only the seven-day audit can see the late day.
  const options={includeInformation:true};
  const a=await replayMeasurementCoverage(original,options);
  const b=await replayMeasurementCoverage({...original,[day(31)]:extended[day(31)]},options);
  assert.deepEqual(a.records,b.records);
  assert.deepEqual(a.paired,b.paired);
  assert.ok(b.weekAudit.learned.pending<a.weekAudit.learned.pending);
  for(const arm of Object.values(b.weekAudit)){
    assert.equal(arm.slots,b.paired.slots);
    assert.equal(arm.slots,arm.pending+arm.absentDay+arm.noBase+arm.missing+arm.readable);
  }
});

test("an unreadable first selection is retained even when a repeated pick doubles later", async () => {
  const { weekAudit } = await import("../research/lib/genesisPairedCoverage.mjs");
  const audit = weekAudit();
  const plan = (n, id) => ({ cutoff: day(n), budget: 1, exploration: [], exploitation: [id] });
  const arms = n => ({
    baseline: plan(n, "first"), information: plan(n, n === 1 ? "other" : "first"),
    fixed: plan(n, "first"), learned: plan(n, "first")
  });
  const days = {
    [day(1)]: {o:{first:10, other:5}}, [day(2)]: {o:{first:10, other:0}},
    [day(3)]: {o:{first:12}}, [day(8)]: {o:{other:11}}, [day(9)]: {o:{first:21}}
  };
  audit.grade(arms(1), days, day(9));
  audit.grade(arms(2), days, day(9));
  assert.equal(audit.arms.baseline.doubled, 1);
  assert.deepEqual(audit.first.baseline, {
    slots: 1, pending: 0, absentDay: 0, noBase: 0, missing: 1, readable: 0,
    doubled: 0, repeats: 1, nextDayObserved: 1
  });
  assert.equal(audit.first.information.doubled, 2, "each plan has its own first observations");
  assert.equal(audit.first.information.nextDayObserved, 2, "an actual zero is a reading");
  assert.throws(() => audit.grade(arms(1), days, day(9)), /date order/);
});

test("first-selection counts reconcile without publishing item IDs or reclassifying earlier misses", async () => {
  const data = memory(31);
  const out = await replayMeasurementCoverage(data, { includeInformation: true });
  for (const [name, stats] of Object.entries(out.firstSelections)) {
    assert.equal(stats.slots + stats.repeats, out.weekAudit[name].slots);
    assert.equal(stats.slots, stats.noBase + stats.missing + stats.absentDay + stats.pending + stats.readable);
    assert.ok(stats.repeats > 0 && stats.nextDayObserved <= stats.slots);
    assert.ok(stats.doubled <= stats.readable && stats.readable <= out.weekAudit[name].readable);
  }
  assert.doesNotMatch(JSON.stringify(out.firstSelections), /7000000000/);
  assert.deepEqual(out.firstSelections,
    (await replayMeasurementCoverage(Object.fromEntries(Object.entries(data).reverse()), { includeInformation: true })).firstSelections);
});
