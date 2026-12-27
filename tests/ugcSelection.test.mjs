import test from "node:test";
import assert from "node:assert/strict";
import { oldestUgcProducts } from "../src/lib/cloud/ugcSelection.js";
import { noteKvReadFailed, noteKvReadOk } from "../src/lib/cloud/kvReadGuard.js";

test("read ceiling and stable selection on 343 products with tied timestamps", async () => {
  const rows = Array.from({length:343},(_,id)=>({id}));
  let active=0, peak=0, reads=0;
  const age = id => (id*31+2)%39;
  const selection = await oldestUgcProducts(rows, async key=>{
    const id=Number(key.split(":").pop());
    peak=Math.max(peak,++active);
    reads++;
    await new Promise(resolve=>setTimeout(resolve,id%4));
    active--;
    return [{createdAt:age(id)}];
  });
  assert.equal(reads,343);
  assert.equal(active,0);
  assert.equal(peak,6);
  assert.deepEqual(selection.batch.map(x=>x.product),rows.slice().sort((a,b)=>age(a.id)-age(b.id)).slice(0,3));
});
test("never act on a partial or corrupted ranking",async()=>{
  const items=[{id:0},{id:1}];
  for (const bad of [()=>{throw Error("unavailable")},()=>[{createdAt:"bad"}],()=>({})]) {
    const answer=await oldestUgcProducts(items,async k=>k.endsWith("1")?bad():[]);
    assert.equal(answer.ok,false);
    assert.deepEqual(answer.batch,[]);
  }
  noteKvReadFailed("ugc:assets:1");
  try { assert.equal((await oldestUgcProducts(items,async()=>[])).ok,false); }
  finally { noteKvReadOk("ugc:assets:1"); }
  assert.equal((await oldestUgcProducts(items,async()=>[])).batch.length,2);
  let now=0;
  const late=await oldestUgcProducts(items,async()=>{now=30001;return [];},()=>now);
  assert.deepEqual(late,{ok:false,reason:"scan_budget",batch:[]});
});
