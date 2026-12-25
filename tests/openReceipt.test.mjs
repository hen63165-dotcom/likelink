import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { openReceipt, checkedTime } from "../src/lib/growth/openReceipt.js";
import { receiptsHtml } from "../radar-v3/lib/receipts.js";

const id = "1005013616706197";
const sample = () => {
  const text = `race|2026-12-18|v2\nradar|${id}|88|early`;
  const sha256 = createHash("sha256").update(text).digest("hex");
  const rows = [{side:"radar",item:id,name:"<unsafe>",base:88,early:true,store:{
    3:{grade:"HIT",read:"2026-12-21",orders:118},
    7:{grade:"MISS",read:"2026-12-25",orders:150},
    14:{grade:"OPEN",read:"2027-01-01",orders:184},
  }}];
  return {kind:"likelink-early-receipts/1",generatedAt:"2026-12-25",sheets:[
    {opened:true,d:"2026-12-18",text,sha256,rows,picks:1,early:1},
  ]};
};

test("matches an exact selection, excludes future readings and unrelated products", async () => {
  const b=sample();
  assert.deepEqual(await openReceipt(b,id),{state:"matched",day:"2026-12-18",base:88,
    readings:[{h:3,day:"2026-12-21",orders:118},{h:7,day:"2026-12-25",orders:150}]});
  assert.equal((await openReceipt(b,"1005013616706198")).state,"absent");
  b.sheets[0].rows[0].side="rank";
  assert.equal((await openReceipt(b,id)).state,"absent");
});

test("never present a changed base, wrong fingerprint, closed or premature sheet as verified",async()=>{
  const b=sample(), s=b.sheets[0];
  s.rows[0].base=90;
  assert.equal((await openReceipt(b,id)).state,"mismatch");
  s.rows[0].base=88;
  s.text+=" ";
  assert.equal((await openReceipt(b,id)).state,"mismatch");
  s.text=s.text.trim();
  s.sha256="0".repeat(64);
  assert.equal((await openReceipt(b,id)).state,"mismatch");
  s.opened=false;
  assert.equal((await openReceipt(b,id)).state,"absent");
  s.opened=true;
  b.generatedAt="2026-12-24";
  assert.equal((await openReceipt(b,id)).state,"absent");
  assert.equal((await openReceipt({},id)).state,"unavailable");
});

test("one-click links preserve a plain listing and never embed arbitrary input",()=>{
  const b=sample();
  const html=receiptsHtml(b);
  assert.ok(html.includes('/magic?u='+encodeURIComponent('https://www.aliexpress.com/item/'+id+'.html')));
  assert.ok(html.includes('href="https://likelink.ai/early"'));
  assert.ok(html.includes('id="sheet-2026-12-18"'));
  assert.doesNotMatch(html,/<unsafe>|<script/);
  b.sheets[0].rows[0].item="bad?x=1";
  assert.doesNotMatch(receiptsHtml(b),/magic\?u=/);
});

test("timestamp requires an actual store check",()=>{
  assert.equal(checkedTime({checkedAt:"2026-12-25"}),"");
  assert.equal(checkedTime({priceSource:"aliexpress_api",checkedAt:"invalid"}),"");
  assert.ok(checkedTime({priceSource:"aliexpress_api",checkedAt:"2026-12-25T15:37:00Z"},"he-IL"));
});
