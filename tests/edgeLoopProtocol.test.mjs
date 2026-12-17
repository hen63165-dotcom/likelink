// The edge loop's forward sealed test, written before it starts (docs/radar/EDGE-LOOP-PROTOCOL.md, 17.12). The rules
// and the code they measure are pinned by SHA-256, so neither can change after results are seen. Nothing runs before
// 29.12 and the owner's yes; no frozen experiment is touched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { EDGE } from "../src/lib/radar/edgeLoop.js";

const PINNED = {
  "docs/radar/EDGE-LOOP-PROTOCOL.md": "0295fec93b9348dedc81f01e145b38d645ec5d1c9d5285a3b25d1333d0c3f20c",
  "src/lib/radar/edgeLoop.js": "518508c24bbd670d6089c1c13a269c633511c80be10ac63b1060cb2a7dae761e",
};

test("the protocol and the code it measures are exactly as written on 17.12", () => {
  for (const [file, sha] of Object.entries(PINNED)) {
    const now = createHash("sha256").update(readFileSync(new URL(`../${file}`, import.meta.url))).digest("hex");
    assert.equal(now, sha, `${file} changed after the protocol was written`);
  }
  assert.equal(EDGE.version, "edge-loop-2");
});

test("the protocol starts only after the freeze and names its bar", () => {
  const doc = readFileSync(new URL("../docs/radar/EDGE-LOOP-PROTOCOL.md", import.meta.url), "utf8");
  assert.match(doc, /רק אחרי 29\.12\.2026/);
  assert.match(doc, /p ≤ 0\.05/);
  assert.match(doc, /לפחות 20 בקרים/);
});
