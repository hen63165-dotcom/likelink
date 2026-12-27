import test from "node:test";
import assert from "node:assert/strict";
import { sendViaResend } from "../api/invoice/send.mjs";

test("report retries carry a stable key and HTTP 200 alone is not acceptance", async t => {
  const original = process.env.RESEND_API_KEY;
  t.after(()=>{ if (original === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = original; });
  process.env.RESEND_API_KEY = "mock";
  let receipt = {};
  t.mock.method(globalThis, "fetch", async (_,init)=>{
    assert.equal(init.headers["Idempotency-Key"],"owner-daily-2026-12-27");
    return Response.json(receipt);
  });
  const send = () => sendViaResend({to:"owner@example.org",idempotencyKey:"owner-daily-2026-12-27"});
  assert.equal((await send()).ok,false);
  receipt = {id:"provider-id"};
  assert.equal((await send()).id,"provider-id");
});
