// Integration of PR 474 (GENESIS) and 475 (evidence allocation): real call paths on synthetic memory only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { challenge, forwardLists } from "../research/lib/genesisChallenge.mjs";
import { rowsFromMemory } from "../research/lib/genesisMemory.mjs";
import { sealForwardEvidence, strategies } from "../research/lib/genesisForwardEvidence.mjs";
import { gradeEntry, forwardVerdict, verifyEntry } from "../research/lib/genesisForwardGrade.mjs";
import { sensitivity } from "../research/lib/genesisSensitivity.mjs";
import { evaluationLead } from "../research/lib/genesisEvaluationLead.mjs";
import { otsProof, toBase64 } from "../src/lib/growth/radarSeal.js";

const day = (i) => new Date(Date.UTC(2026, 10, 1) + i * 86400000).toISOString().slice(0, 10);
function memory(days = 40, items = 50) {
  const byDay = {};
  for (let i = 0; i < days; i++) {
    const o = {}, p = {};
    for (let k = 0; k < items; k++) { const id = String(1005000000 + k); o[id] = Math.round(12 * (1 + (k % 9) * 0.05) ** i * (1 + ((i * k) % 5) / 40)); p[id] = 20 + (k % 4) - (i % 2); }
    byDay[day(i)] = { o, p };
  }
  return byDay;
}
const commit = (byDay, d, sha40 = "c".repeat(40)) => {
  const rows = rowsFromMemory(Object.fromEntries(Object.entries(byDay).filter(([x]) => x <= d)));
  const past = Object.fromEntries(Object.entries(byDay).filter(([x]) => x <= d));
  const r = challenge(past);
  const F = forwardLists(past, rows, d, r.matured);
  const sheet = sealForwardEvidence({ date: d, outcomeDate: F.outcomeDay, lists: F.lists, baseline: F.base, sourceCommit: sha40, protocolSha: "d".repeat(64) });
  return { F, entry: { sheet, sha: sheet.sha, ots: [] } };
};

test("forward lists use the look back's own definitions: a past morning's forward lists equal its look-back lists", () => {
  const byDay = memory(40, 40);
  const d = day(30);
  const past = Object.fromEntries(Object.entries(byDay).filter(([x]) => x <= d));
  const r = challenge(byDay);
  const back = r.evals.find((e) => e.d === d);
  const F = forwardLists(past, rowsFromMemory(past), d, r.matured);
  for (const s of ["genesis", "radar", "popularity", "momentum", "random", "dna"]) assert.deepEqual(F.lists[s], back.lists[s], s);
  assert.equal(F.outcomeDay, day(37));
});

// Changed 18.12 with a reason: EXP-011 adds the ninth strategy `next`, which abstains until EXP-011 names a contender.
test("all nine strategies are committed with the source commit, protocol, ids, bases and both dates; abstentions explicit", () => {
  const byDay = memory(40, 40);
  const { entry } = commit(byDay, day(32));
  const b = entry.sheet.body;
  assert.deepEqual(b.selections.map((s) => s.strategy), [...strategies]);
  assert.equal(b.date, day(32)); assert.equal(b.outcomeDate, day(39));
  for (const s of b.selections) if (s.status === "ABSTAIN") assert.ok(["adaptive", "veto", "next"].includes(s.strategy)); else for (const p of s.picks) assert.ok(p.orders >= 10);
});

test("forward lists refuse a morning whose outcome is already in the memory (no look-ahead)", () => {
  const byDay = memory(40, 40);
  assert.throws(() => forwardLists(byDay, rowsFromMemory(byDay), day(20)));
});

test("matured commitments are graded from the outcome day only; pending before it; tampering and a foreign timestamp refused", () => {
  const byDay = memory(40, 40);
  const past = Object.fromEntries(Object.entries(byDay).filter(([x]) => x <= day(32)));
  const { entry } = commit(byDay, day(32));
  assert.equal(gradeEntry(entry, past).status, "PENDING");
  const g = gradeEntry(entry, byDay);
  assert.equal(g.status, "GRADED");
  for (const [s, x] of Object.entries(g.sides)) if (x.status === "GRADED") assert.equal(x.hits + x.misses + x.unread, x.picks, s);
  const bad = structuredClone(entry); bad.sheet.body.selections[0].picks[0].orders += 1;
  assert.throws(() => verifyEntry(bad));
  const foreign = { ...entry, ots: [toBase64(otsProof("e".repeat(64), new Uint8Array([0, 0])))] };
  assert.throws(() => verifyEntry(foreign), /another digest/);
  const own = { ...entry, ots: [toBase64(otsProof(entry.sha, new Uint8Array([0, 0])))] };
  assert.equal(verifyEntry(own).timestamped, true);
});

test("the forward verdict stays PENDING_PROSPECTIVE_EVIDENCE before 20 counted mornings", () => {
  const byDay = memory(40, 40);
  const book = { [day(31)]: commit(byDay, day(31)).entry, [day(32)]: commit(byDay, day(32)).entry };
  const v = forwardVerdict(book, byDay);
  assert.equal(v.verdict, "PENDING_PROSPECTIVE_EVIDENCE");
  assert.equal(v.sealed, 2);
});

test("sensitivity and the evaluation-only lead run on the challenge's real call path", () => {
  const r = challenge(memory(40, 40));
  const s = sensitivity(r.evals, { from: r.evaluation.from, to: r.evaluation.to });
  assert.ok(s.spaced.mornings.every((d, i, a) => i === 0 || (Date.parse(d) - Date.parse(a[i - 1])) / 86400000 >= 7));
  assert.ok(["ROBUST", "NOT_ROBUST"].includes(s.verdict));
  const lead = evaluationLead(r.evals, { from: r.evaluation.from, to: r.evaluation.to });
  assert.equal(lead.superiorityProven, false);
});

test("EXP-010 pins its protocol block, and EXP-009's stays as registered", () => {
  const block = (f) => { const s = readFileSync(new URL(f, import.meta.url), "utf8"); return createHash("sha256").update(s.slice(0, s.indexOf("import {"))).digest("hex"); };
  assert.equal(block("../research/lib/genesisSensitivity.mjs"), JSON.parse(readFileSync(new URL("../research/experiments/EXP-010.json", import.meta.url), "utf8")).protocol_sha256);
  assert.equal(block("../research/lib/genesisChallenge.mjs"), "03692480d8c980743cdb939afe301368137b521e1b745083858d0bc8c0a74ad7");
});

test("475: a malformed pick names no product; only review/investigate items are held out of the allocation", async () => {
  const { diagnoseReceipts } = await import("../scripts/catalog/evidence-recovery.mjs");
  const { recoveryPlan } = await import("../scripts/catalog/evidence-recovery-plan.mjs");
  const now = Date.now();
  const d = diagnoseReceipts({ at: new Date(now).toISOString(), picks: [] }, [null, 5, { id: "abc" }], { now });
  assert.ok(d.items.every((x) => x.id === null && x.reasons[0] === "INVALID_PICK"));
  assert.ok(recoveryPlan(d).items.every((x) => x.action === "INVALID_INPUT"));
  const plan = recoveryPlan({ status: "DIAGNOSTIC_ONLY", items: [{ id: "1000001", status: "REJECTED", reasons: ["DEMAND_GATE"] }, { id: "1000002", status: "REJECTED", reasons: ["NO_SCREENED_IMAGES"] }, { id: "1000003", status: "VERIFIED", reasons: [] }] });
  assert.deepEqual(plan.items.map((x) => x.action), ["MONITOR", "REVIEW_EXISTING_DATA", "NO_ACTION"]);
  const src = (await import("node:fs")).readFileSync(new URL("../scripts/catalog/evidence-recovery-shadow.mjs", import.meta.url), "utf8");
  assert.match(src, /action==='REVIEW_EXISTING_DATA'\|\|i\.action==='INVESTIGATE'/);
});

test("475 on the shelf's files: unread files are named, an empty day is diagnosed, nothing is called", async () => {
  const { diagnoseFiles } = await import("../scripts/catalog/evidence-diagnose.mjs");
  const now = Date.now();
  assert.equal(diagnoseFiles("a", "b", { read: () => { throw new Error("x"); } }).status, "CANDIDATES_UNREAD");
  const files = { c: JSON.stringify({ at: new Date(now).toISOString(), picks: [] }), p: "[]" };
  const r = diagnoseFiles("c", "p", { now, read: (k) => files[k] });
  assert.deepEqual([r.status, r.picks, r.verified, r.callsMade], ["DIAGNOSTIC_ONLY", 0, 0, 0]);
  const wf = (await import("node:fs")).readFileSync(new URL("../.github/workflows/trend-shelf.yml", import.meta.url), "utf8");
  assert.match(wf, /evidence-diagnose\.mjs[^\n]*\n/);
  assert.match(wf, /PR 475, shadow, read only[^\n]*\n[^\n]*\n\s+continue-on-error: true/);
});

test("verified experiment feedback feeds existing failure memory and learning without future leakage", async () => {
 const { opportunityExperiment } = await import("../research/lib/genesisOpportunity.mjs");
 const { experimentFeedback } = await import("../research/lib/genesisFeedback.mjs");
 const byDay=memory(40,40), cutoff=day(30), target=day(37);
 const past=Object.fromEntries(Object.entries(byDay).filter(([d])=>d<=cutoff));
 const e=opportunityExperiment(past,cutoff);
 const options={expectedSha:e.sha,expectedSheetSha:e.body.sheet.sha};
 const rows=rowsFromMemory(byDay);
 assert.equal(experimentFeedback(e,rows,{...options,observedThrough:day(36)}).status,"PENDING");
 const feedback=experimentFeedback(e,rows,{...options,observedThrough:target});
 assert.equal(feedback.status,"EXPERIMENTAL");
 const next=opportunityExperiment(byDay,day(38),feedback);
 assert.equal(next.body.learning.matureDays,1);
 assert.equal(next.body.learning.selected,null);
 assert.ok(next.body.memory.strategies.length>0);
 assert.equal(next.body.productionDecision,null);
});

test("historical missingness challenger preserves budget, exploration and input profiles", async()=>{
 const {compareMeasurementPlans,planMeasurements}=await import("../research/lib/genesisHunter.mjs");
 const {hunterFeedback}=await import("../research/lib/genesisHunterFeedback.mjs");
 const profiles=Array.from({length:12},(_,i)=>({id:String(i+1),lastObserved:day(1),recentCoverage:1,growth7:0}));
 const options={cutoff:day(3),budget:4,seed:"integration"};
 const baseline=planMeasurements(profiles,options);
 const id=profiles.map(p=>p.id).find(id=>!baseline.exploration.includes(id)&&!baseline.exploitation.includes(id));
 const feedback=hunterFeedback({cutoff:day(1),budget:1,exploration:[],exploitation:[id]},[],day(2));
 const original=structuredClone(profiles);
 const result=compareMeasurementPlans(profiles,options,feedback);
 assert.deepEqual(result.baseline,baseline);
 assert.deepEqual(result.challenger.exploration,baseline.exploration);
 assert.ok(result.challenger.exploitation.includes(id));
 assert.equal(result.challenger.exploitation.length,baseline.exploitation.length);
 assert.equal(result.callsMade,0);
 assert.deepEqual(profiles,original);
 assert.throws(()=>compareMeasurementPlans(profiles,options,{...feedback,measurementDay:options.cutoff}));
});

test("failure hypotheses separate missing evidence from observed errors and exclude future outcomes",async()=>{
 const {failureHypotheses}=await import("../research/lib/genesisFailureMemory.mjs");
 const records=["HIT","MISS","UNKNOWN"].map((outcome,i)=>({strategy:"genesis",id:String(i),outcomeDay:"2026-12-10",outcome}));
 records.push({strategy:"genesis",id:"future",outcomeDay:"2026-12-12",outcome:"MISS"});
 const r=failureHypotheses(records,"2026-12-12");
 assert.equal(r.hypotheses[0].observations,3);
 assert.equal(r.hypotheses[0].missingShare,1/3);
 assert.equal(r.hypotheses[0].observedMissShare,1/2);
 assert.equal(r.hypotheses[0].causalConclusion,null);
 assert.equal(r.causesEstablished,false);
 assert.equal(r.callsMade,0);
});

test("missing evidence triggers only a bounded shadow measurement comparison",async()=>{
 const {investigateMeasurementPriority}=await import("../research/lib/genesisOpportunity.mjs");
 const profiles=Array.from({length:12},(_,i)=>({id:String(i+1),lastObserved:day(1),recentCoverage:1,growth7:0}));
 const options={cutoff:day(3),budget:4,seed:"diagnosis"};
 const feedback={experimental:true,measurementDay:day(2),missingIds:["12"]};
 const failureRecords=[{strategy:"genesis",id:"12",outcomeDay:day(2),outcome:"UNKNOWN"}];
 const r=await investigateMeasurementPriority(profiles,options,{feedback,failureRecords});
 assert.ok(r.comparison);
 assert.deepEqual(r.baseline,r.comparison.baseline);
 assert.equal(r.comparison.challenger.exploration.length+r.comparison.challenger.exploitation.length,4);
 assert.equal(r.callsMade,0);
 assert.equal(r.productionDecision,null);
 const clean=await investigateMeasurementPriority(profiles,options,{feedback,failureRecords:[{...failureRecords[0],outcome:"MISS"}]});
 assert.equal(clean.comparison,null);
});

test("robust shadow abstains when unknown competitor outcomes erase the apparent lead",async()=>{
 const {learningInvestigation}=await import("../research/lib/genesisOpportunity.mjs");
 const result=(hits,unknown)=>({hits,unknown,misses:20-hits-unknown,total:20});
 const grades=Array.from({length:20},(_,i)=>({status:"EXPERIMENTAL",outcomeDay:day(i),results:{genesis:result(12,0),popularity:result(10,4),momentum:result(8,0)}}));
 const uncertain=learningInvestigation(grades,[],day(21));
 assert.equal(uncertain.learning.selected,"genesis");
 assert.equal(uncertain.robustShadowSelection,null);
 assert.equal(uncertain.robustShadowAbstention,true);
 const resolved=learningInvestigation(grades.map(g=>({...g,results:{...g.results,popularity:result(10,0)}})),[],day(21));
 assert.equal(resolved.robustShadowSelection,"genesis");
 assert.equal(resolved.robustShadowAbstention,false);
 assert.equal(resolved.productionDecision,null);
 assert.equal(resolved.superiorityProven,false);
 assert.equal(resolved.callsMade,0);
});

test("regime diagnostic detects reversal, abstains on uncertainty and ignores future grades",async()=>{
 const {strategyRegime}=await import("../research/lib/genesisLearning.mjs");
 const result=(hits,unknown=0)=>({hits,unknown,misses:20-hits-unknown,total:20});
 const grades=Array.from({length:56},(_,i)=>({status:"EXPERIMENTAL",outcomeDay:day(i),results:{genesis:result(i<28?16:8),popularity:result(i<28?8:16),momentum:result(6)}}));
 const reversed=strategyRegime(grades,day(56));
 assert.equal(reversed.status,"STRATEGY_REVERSAL");
 assert.equal(reversed.shadowSelection,null);
 const stable=grades.map(g=>({...g,results:{genesis:result(16),popularity:result(8),momentum:result(6)}}));
 assert.equal(strategyRegime(stable,day(56)).shadowSelection,"genesis");
 assert.equal(strategyRegime(stable.slice(0,10),day(56)).status,"INSUFFICIENT_EVIDENCE");
 assert.deepEqual(strategyRegime([...grades,{...grades[0],outcomeDay:day(57)}],day(56)),reversed);
 assert.equal(reversed.callsMade,0);
 assert.equal(reversed.productionDecision,null);
});

test("sequential pulse detects abrupt deterioration without treating unknown outcomes as misses",async()=>{
 const {strategyPulse,strategyRegime}=await import("../research/lib/genesisLearning.mjs");
 const result=(hits,unknown=0)=>({hits,unknown,misses:20-hits-unknown,total:20});
 const stable=Array.from({length:56},(_,i)=>({status:"EXPERIMENTAL",outcomeDay:day(i),results:{genesis:result(16),popularity:result(8),momentum:result(6)}}));
 const changed=stable.map((g,i)=>i>=54?{...g,results:{...g.results,genesis:result(2)}}:g);
 const uncertain=stable.map((g,i)=>i>=54?{...g,results:{...g.results,genesis:result(2,14)}}:g);
 assert.equal(strategyPulse(stable,day(56)).state.genesis.alarm,false);
 assert.equal(strategyPulse(changed,day(55)).state.genesis.alarm,true);
 assert.equal(strategyRegime(changed,day(55)).shadowSelection,"genesis");
 assert.equal(strategyPulse(uncertain,day(56)).state.genesis.alarm,false);
 assert.deepEqual(strategyPulse(changed,day(55)),strategyPulse(changed.slice(0,55),day(55)));
 const {learningInvestigation}=await import("../research/lib/genesisOpportunity.mjs");
 const investigation=learningInvestigation(changed,[],day(55));
 assert.equal(investigation.pulseVeto,true);
 assert.equal(investigation.regimeShadowSelection,null);
 assert.equal(investigation.productionDecision,null);
});

test("dual memory preserves valid windows and adapts without future evidence",async()=>{
 const {replayDualMemoryCoverage}=await import("../research/lib/genesisReplay.mjs");
 const rows=Array.from({length:120},(_,i)=>({cutoff:day(i),target:day(i+1),slots:20,baseline:10,challenger:i<60?18:2,information:i<60?2:18}));
 const result=replayDualMemoryCoverage(rows);
 assert.equal(result.adaptive,1744);
 assert.equal(result.lifetime,1128);
 assert.deepEqual(replayDualMemoryCoverage([...rows].reverse()),result);
 assert.deepEqual(replayDualMemoryCoverage([...rows,{...rows[12],target:"2099-01-01",challenger:0}]),result);
 assert.throws(()=>replayDualMemoryCoverage([...rows,{...rows[12],challenger:0}]),/duplicate coverage window/);
 assert.deepEqual(replayDualMemoryCoverage(rows.slice(0,80)).decisions,result.decisions.slice(0,80));
 assert.equal(result.callsMade,0);
 assert.equal(result.productionDecision,null);
 assert.equal(result.superiorityProven,false);
});

test("champion guard uses mature paired evidence and rejects losing challengers",async()=>{
 const {replayChampionGuard}=await import("../research/lib/genesisReplay.mjs");
 const rows=Array.from({length:80},(_,i)=>({cutoff:day(i),target:day(i+1),slots:20,baseline:10,challenger:4,information:18}));
 const result=replayChampionGuard(rows);
 assert.equal(result.adaptive,21*10+59*18);
 assert.equal(result.baseline,800);
 assert.equal(result.decisions[20].applied,"baseline");
 assert.equal(result.decisions[21].applied,"information");
 assert.deepEqual(result.decisions.slice(0,40),replayChampionGuard(rows.slice(0,40)).decisions);
 assert.deepEqual(result,replayChampionGuard([...rows].reverse()));
 assert.equal(replayChampionGuard(rows.map(r=>({...r,information:3}))).adaptive,800);
 assert.equal(result.productionDecision,null);
 assert.equal(result.callsMade,0);
 assert.equal(result.superiorityProven,false);
});

test("fast guard limits sustained losses without reacting to isolated losses",async()=>{
 const {replayFastGuard}=await import("../research/lib/genesisReplay.mjs");
 const rows=Array.from({length:100},(_,i)=>({cutoff:day(i),target:day(i+1),slots:20,baseline:10,challenger:4,information:i<50?18:2}));
 const result=replayFastGuard(rows);
 assert.equal(result.adaptive,1200);
 assert.equal(result.champion,1152);
 assert.equal(result.decisions.findIndex(d=>d.veto),54);
 assert.equal(result.vetoes,6);
 const isolated=replayFastGuard(rows.map((r,i)=>({...r,information:i===50?2:18})));
 assert.equal(isolated.vetoes,0);
 const alternating=replayFastGuard(rows.map((r,i)=>({...r,information:i<50||i%2===0?18:2})));
 assert.equal(alternating.vetoes,0);
 assert.deepEqual(result.decisions.slice(0,55),replayFastGuard(rows.slice(0,55)).decisions);
 assert.deepEqual(result,replayFastGuard([...rows].reverse()));
 assert.equal(result.productionDecision,null);
 assert.equal(result.callsMade,0);
});
