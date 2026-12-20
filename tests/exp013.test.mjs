import test from "node:test";
import assert from "node:assert/strict";
import {attach013,report013} from "../research/lib/exp013.mjs";
import {sealForwardEvidence,verifyForwardEvidence,strategies} from "../research/lib/genesisForwardEvidence.mjs";
const d="2026-12-21", t="2026-12-28";
const original=sealForwardEvidence({date:d,outcomeDate:t,sourceCommit:"a".repeat(40),protocolSha:"b".repeat(64),
  lists:Object.fromEntries(strategies.map(s=>[s,["123456"]])),baseline:{"123456":20}});
const days={[d]:{o:{123456:20,234567:10,345678:30,456789:15}},
  "2026-12-14":{o:{123456:10}},"2026-12-20":{o:{456789:11}}};
const sheet=attach013(original,{},days);
const book={[d]:{sheet,sha:sheet.sha}};
test("EXP013 binds first eligible picks without changing existing selections",()=>{
  assert.deepEqual(sheet.body.exp013.candidate,[{id:"234567",orders:10}]);
  assert.deepEqual(sheet.body.selections,original.body.selections);
  verifyForwardEvidence(original,original.sha);
  verifyForwardEvidence(sheet,sheet.sha);
  const copy=structuredClone(sheet);
  copy.body.exp013.candidate[0].orders++;
  assert.throws(()=>verifyForwardEvidence(copy,sheet.sha));
  assert.equal(attach013(original,book,days),original);
  assert.deepEqual(attach013(original,{}, {...days,[t]:{o:{234567:99}}}),sheet);
});
test("EXP013 excludes late results and never counts missing control as a loss",()=>{
  assert.equal(report013(book,days).graded,0);
  const r=report013(book,{[t]:{o:{234567:20}},"2026-12-29":{o:{123456:100}}});
  assert.equal(r.candidate.hits,1);
  assert.equal(r.control.missing,1);
  assert.equal(r.won,0);
  assert.equal(r.verdict,"PENDING");
  assert.equal(report013({[d]:{sheet:original}},days).sealed,0);
});
test("EXP013 locks first selection and never reuses a radar listing",()=>{
  const tomorrow={body:{...original.body,date:"2026-12-22",outcomeDate:"2026-12-29"}};
  const next=attach013(tomorrow,book,{"2026-12-22":{o:{234567:10,999999:10}}});
  assert.equal(next.body.exp013.control.length,0);
  assert.equal(next.body.exp013.candidate.length,0);
});
test("EXP013 freezes the horizon and rejects insufficient evidence",()=>{
  const history={}, memory={};
  for(let i=0;i<21;i++){
    const date=new Date(Date.UTC(2027,0,1+i)).toISOString().slice(0,10);
    const outcomeDate=new Date(Date.UTC(2027,0,8+i)).toISOString().slice(0,10);
    history[date]={sheet:{body:{...sheet.body,date,outcomeDate,exp013:{version:1,candidate:[],control:[]}}}};
    memory[outcomeDate]={o:{}};
  }
  const r=report013(history,memory);
  assert.equal(r.sealed,20);
  assert.equal(r.verdict,"NOT_PROVEN");
  assert.equal(r.medianDays,null);
});
