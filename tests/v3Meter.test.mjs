// The hunter's request meter (radar-v3/lib/meter.js; register H-06 / H-02). What must hold: it is passive — the
// very same call goes out and the very same answer comes back, even when the meter itself breaks; the same
// question is recognised although the store signs every send anew; the log holds hosts and counts, never a
// question's words; and the run still sees globalThis.fetch itself, so its polite pauses stay as they were.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createMeter, meterLines, requestKey } from "../radar-v3/lib/meter.js";

test("the same question is one key whatever the store's signature and clock; another question is another key", () => {
  const a = requestKey("https://api-sg.aliexpress.com/sync", { method: "POST", body: "method=x&keywords=butter+squishy&timestamp=1&sign=AAA" });
  const b = requestKey("https://api-sg.aliexpress.com/sync", { method: "POST", body: "method=x&keywords=butter+squishy&timestamp=2&sign=BBB" });
  const c = requestKey("https://api-sg.aliexpress.com/sync", { method: "POST", body: "method=x&keywords=mushroom+lamp&timestamp=2&sign=BBB" });
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(requestKey("https://h.example/complete/search?q=a&hl=en"), requestKey("https://h.example/complete/search?q=a&hl=en"));
  assert.notEqual(requestKey("https://h.example/complete/search?q=a&hl=en"), requestKey("https://h.example/complete/search?q=a&hl=he"));
  assert.notEqual(requestKey("https://h.example/x"), requestKey("https://h.example/x", { method: "POST" }));
  assert.equal(requestKey("https://h.example/x", { body: new URLSearchParams({ q: "a", sign: "1" }) }), requestKey("https://h.example/x", { body: new URLSearchParams({ q: "a", sign: "2" }) }));
});

test("passive: the same arguments go out, the same answer comes back, and a broken meter stops nothing", async () => {
  const seen = [];
  const inner = async (input, init) => { seen.push([input, init]); return { status: 200, tag: seen.length }; };
  let t = 0;
  const meter = createMeter({ now: () => t });
  const f = meter.wrap(inner);
  const init = { headers: { accept: "*/*" } };
  const r1 = await f("https://h.example/s?q=a", init);
  t = 30_000; await f("https://h.example/s?q=a", init);
  t = 61_000; await f("https://h.example/s?q=b");
  await f("https://other.example/robots.txt");
  assert.deepEqual(r1, { status: 200, tag: 1 });
  assert.equal(seen[0][0], "https://h.example/s?q=a");
  assert.equal(seen[0][1], init, "the caller's own init object, untouched");
  const [h, o] = meter.summary();
  assert.deepEqual([h.host, h.asked, h.distinct, h.repeated, h.peakPerMinute, h.activeMinutes], ["h.example", 3, 2, 1, 2, 2]);
  assert.deepEqual([o.host, o.asked, o.repeated], ["other.example", 1, 0]);
  // A rejection passes through as it is; an input the meter cannot read is still sent.
  const failing = createMeter().wrap(async () => { throw new Error("network"); });
  await assert.rejects(() => failing("https://h.example/x"), /network/);
  const odd = createMeter({ now: () => { throw new Error("clock broke"); } }).wrap(async () => "sent");
  assert.equal(await odd({ weird: true }), "sent");
});

test("the lines hold hosts and counts only, never a question's words", async () => {
  const meter = createMeter({ now: () => 0 });
  const f = meter.wrap(async () => ({}));
  await f("https://suggest.example/complete/search?q=secret+product+name&hl=en");
  await f("https://suggest.example/complete/search?q=secret+product+name&hl=en");
  const lines = meterLines(meter.summary());
  assert.equal(lines[0], "request meter: 2 request(s) to 1 host(s) · 1 asked again inside the run (50%)");
  assert.match(lines[1], /^request meter · suggest\.example: asked 2 · distinct 1 · repeated 1 · busiest minute 2 · active 1 min over 0 min$/);
  assert.doesNotMatch(lines.join("\n"), /secret|product|name|\?q=/);
  assert.deepEqual(meterLines([]), ["request meter: nothing was asked"]);
});

test("wired at the run's own entry only: the run still receives globalThis.fetch itself, and the lines print even after a failure", () => {
  const src = readFileSync("scripts/radar-v3/run.mjs", "utf8");
  assert.match(src, /globalThis\.fetch = meter\.wrap\(globalThis\.fetch\);\n  let res;\n  try \{ res = await run\(\{ dir, out \}\); \} finally \{/);
  // Nothing inside run() or its helpers is handed a wrapper: the politeness checks compare with globalThis.fetch.
  assert.doesNotMatch(src, /fetchImpl: meter\./);
  const lib = readFileSync("radar-v3/lib/meter.js", "utf8");
  assert.doesNotMatch(lib, /import /, "the meter imports nothing");
});
