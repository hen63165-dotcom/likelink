// 🔒 The blind test's code stays as it is (the owner, 28.11, with ChatGPT's plan: "29.11–28.12: a real
// test of the radar, no change to the system and no beautifying of results"). The protocol sealed with
// every sheet (radarVersus.js VERSUS_PROTOCOL) says the code that makes and grades the picks stays as
// it is on 2026-11-29 for the 30 mornings, and any change is published with its date. This test holds
// that promise in CI: until the result day (2026-12-29) the three files must keep the bytes they had
// when the test began. A change that truly has to happen updates the hash here, in a commit whose
// message says so, and the change is published on the radar page with its date.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PROTOCOL_DAYS } from "../src/lib/growth/radarVersus.js";

const FROZEN = {
  "src/lib/growth/radarVersus.js": "48310ff3bf7747add8d5e4367be27af3d9c1904e418ff6872d3863ade61c5213",
  "src/lib/growth/radarBacktest.js": "9fcfbeeffe41b5b0d0299df14a63cf66c3113f9d65077bb0d23509524e0ba627",
  "src/lib/growth/radarModels.js": "b34190a55762c41b6ee2c5de7715f149ae5da00b0b8876f1c048a655f9961819",
};

test("the blind test's code keeps its bytes until the result day", () => {
  const today = new Date().toISOString().slice(0, 10);
  if (today >= PROTOCOL_DAYS.report) return;
  for (const [file, sha] of Object.entries(FROZEN)) {
    const now = createHash("sha256").update(readFileSync(new URL(`../${file}`, import.meta.url))).digest("hex");
    assert.equal(now, sha, `${file} changed during the blind test (${PROTOCOL_DAYS.from}–${PROTOCOL_DAYS.to}): the sealed protocol says it stays as it is`);
  }
});
