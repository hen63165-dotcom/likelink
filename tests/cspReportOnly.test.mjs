// 16.12: Safari printed "frame-ancestors is ignored when delivered in a report-only policy" on every page of
// the live crash probe (WebKit, iPhone). The directive left the report-only policy; the enforced policy keeps it,
// so framing stays refused exactly as before.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the report-only policy carries no frame-ancestors; the enforced one still refuses framing", () => {
  const v = JSON.parse(readFileSync("vercel.json", "utf8"));
  const all = v.headers.flatMap((h) => h.headers.map((x) => ({ src: h.source, ...x })));
  const ro = all.filter((x) => x.key === "Content-Security-Policy-Report-Only");
  assert.ok(ro.length >= 1);
  for (const x of ro) assert.doesNotMatch(x.value, /frame-ancestors/);
  const enforced = all.filter((x) => x.key === "Content-Security-Policy" && /frame-ancestors 'none'/.test(x.value));
  assert.ok(enforced.length >= 1, "an enforced frame-ancestors 'none' remains");
});
