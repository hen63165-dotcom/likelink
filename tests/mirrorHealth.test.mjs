// 🪞 The second home judged against the source (supabase/ops/mirror/health.js). The owner, 14.12, over an outside
// audit: ten files expected, eight arrived, two never started, zero failed copies, a fresh report — the control
// view must say the set is incomplete. A fresh report, a healthy copy job, a complete set and a proven restore are
// four answers; none stands in for another.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MIRROR_HEALTH, cleanRestoreStatus, fileState, mirrorHealth } from "../supabase/ops/mirror/health.js";
import { MIRROR, isListed } from "../supabase/ops/mirror/core.js";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const iso = (minAgo) => new Date(NOW - minAgo * 60_000).toISOString();
const D = (n) => `sha256:${String(n).padStart(64, "0")}`;
const A = (name, n, { copy = { ok: true, at: iso(600) }, call = null, updatedMin = 1800 } = {}) => ({ name, digest: D(n), size: 100 + n, updated: iso(updatedMin), copy, call });
const months = (k, o) => Array.from({ length: k }, (_, i) => A(`2026-${String(i + 1).padStart(2, "0")}.enc`, 10 + i, o));
const status = (mem, over = {}) => ({ v: 2, at: iso(10), askedAt: iso(25), failed24h: 0, drills: [], have: [],
  listings: [{ tag: "product-memory", state: "OK", assets: mem }, { tag: "radar", state: "OK", assets: [A("state.enc", 2)] }, { tag: "radar-v2", state: "OK", assets: [A("state-v2.enc", 3)] }, { tag: "radar-v3", state: "OK", assets: [A("hunter.enc", 4)] }], ...over });

test("the owner's case: 10 expected, 8 copied, 2 never started, 0 failed → fresh report, INCOMPLETE set, both files named", () => {
  const mem = [A("index.enc", 1), ...months(4), ...months(2, { copy: null }).map((a, i) => ({ ...a, name: `2026-1${i}.enc`, digest: D(50 + i) }))];
  const h = mirrorHealth({ status: status(mem), now: NOW });
  assert.deepEqual([h.report.state, h.source.state, h.copies.failedLast24h], ["FRESH", "READ", 0]);
  assert.deepEqual([h.completeness.state, h.completeness.expected, h.completeness.copied], ["INCOMPLETE", 10, 8]);
  assert.deepEqual(h.completeness.missing, [{ tag: "product-memory", name: "2026-10.enc", why: "NOT_STARTED" }, { tag: "product-memory", name: "2026-11.enc", why: "NOT_STARTED" }]);
  assert.equal(h.attention.filter((a) => a.startsWith("backups_missing")).length, 2);
});

test("each file's state: copied, on its way, in flight, sent and never finished, failed, never started", () => {
  const s = (a) => fileState(a, { now: NOW });
  assert.equal(s(A("x", 1)), "COPIED");
  assert.equal(s(A("x", 1, { copy: null, updatedMin: 60 })), "PENDING", "replaced an hour ago: listed this hour, copied the next");
  assert.equal(s(A("x", 1, { copy: null, updatedMin: 600 })), "NOT_STARTED");
  assert.equal(s(A("x", 1, { copy: null, call: { at: iso(3), n: 1 } })), "IN_FLIGHT");
  assert.equal(s(A("x", 1, { copy: null, call: { at: iso(50), n: 1 } })), "CALLED_NOT_FINISHED");
  assert.equal(s(A("x", 1, { copy: { ok: false, at: iso(40) }, call: { at: iso(41), n: 1 } })), "COPY_FAILED");
  assert.equal(s(A("x", 1, { copy: { ok: false, at: iso(130) }, call: { at: iso(4), n: 2 } })), "IN_FLIGHT", "a later call after a failure is a new try");
});

test("a listing that did not answer is UNKNOWN, never 'nothing to copy'; an empty list is never a success", () => {
  for (const state of ["NO_RESPONSE", "TIMED_OUT", "HTTP_ERROR", "BAD_BODY", "ERROR", "NOT_ASKED"]) {
    const st = status([A("index.enc", 1), ...months(1)]);
    st.listings[1] = { tag: "radar", state, status: state === "HTTP_ERROR" ? 403 : null, assets: [] };
    const h = mirrorHealth({ status: st, now: NOW });
    assert.deepEqual([h.source.state, h.completeness.state], ["PARTLY_UNREAD", "UNKNOWN"], state);
    assert.ok(h.attention.some((a) => a.startsWith("backups_source_unread")), state);
  }
  const gone = status([A("index.enc", 1), ...months(1)]); gone.listings.pop();
  assert.equal(mirrorHealth({ status: gone, now: NOW }).completeness.state, "UNKNOWN", "a release missing from the report was not asked");
  const empty = status([]); for (const l of empty.listings) l.assets = [];
  const e = mirrorHealth({ status: empty, now: NOW });
  assert.deepEqual([e.completeness.state, e.completeness.expected], ["EMPTY", 0]);
  assert.ok(e.attention.some((a) => a.startsWith("backups_empty")));
  // A release that answers without its own file (the radar's state gone from GitHub) is a source problem.
  const lost = status([A("index.enc", 1)]);
  const l = mirrorHealth({ status: lost, now: NOW });
  assert.deepEqual([l.source.state, l.completeness.state], ["INCOMPLETE_AT_SOURCE", "INCOMPLETE"]);
  assert.ok(l.attention.some((a) => /product-memory lacks <month>\.enc/.test(a)));
});

test("a stale report, a copy job that stopped asking, and failures are each their own answer", () => {
  const ok = [A("index.enc", 1), ...months(2)];
  assert.equal(mirrorHealth({ status: status(ok, { at: iso(300) }), now: NOW }).report.state, "STALE");
  const stopped = mirrorHealth({ status: status(ok, { askedAt: iso(400) }), now: NOW });
  assert.deepEqual([stopped.report.state, stopped.source.state, stopped.completeness.state], ["FRESH", "NOT_READ", "UNKNOWN"]);
  const failed = mirrorHealth({ status: status(ok, { failed24h: 2 }), now: NOW });
  assert.deepEqual([failed.copies.state, failed.completeness.state], ["FAILURES", "COMPLETE"], "a failure yesterday and a complete set today are both true");
  assert.equal(mirrorHealth({ now: NOW }).report.state, "NOT_REPORTED");
  assert.equal(mirrorHealth({ status: { at: iso(5), files: [], failed24h: 0 }, now: NOW }).report.state, "NOT_REPORTED", "the old summary shape is not read as a report");
});

test("no count is cut: 200 files are all judged and all listed", () => {
  const many = [A("index.enc", 1), ...Array.from({ length: 196 }, (_, i) => A(`20${String(30 + Math.floor(i / 12)).padStart(2, "0")}-${String((i % 12) + 1).padStart(2, "0")}.enc`, 1000 + i))];
  const h = mirrorHealth({ status: status(many, { have: many.map((a) => ({ tag: "product-memory", name: a.name, digest: a.digest, at: iso(60), size: 1 })) }), now: NOW });
  assert.deepEqual([h.completeness.expected, h.completeness.copied, h.completeness.files.length, h.copies.files.length], [200, 200, 200, 197]);
  assert.doesNotMatch(readFileSync(new URL("../supabase/ops/mirror/health.js", import.meta.url), "utf8"), /\.slice\(0, \d+\)\.map|slice\(0, 40\)/);
  assert.doesNotMatch(readFileSync(new URL("../src/lib/keys/apiV1.js", import.meta.url), "utf8"), /slice\(0, 40\)/);
});

test("a restore is proven only by the drill: all files equal the source and opened, fresh, and covering what is listed", () => {
  const mem = [A("index.enc", 1), ...months(1)];
  const st = status(mem);
  const all = st.listings.flatMap((l) => l.assets.map((a) => ({ tag: l.tag, name: a.name, digest: a.digest.slice(7), bytesEqualSource: true, opened: true, checked: true })));
  const r = (files, at = iso(60)) => mirrorHealth({ status: st, restore: { at, run: "1234567", files }, now: NOW }).restore.full;
  assert.equal(mirrorHealth({ status: st, now: NOW }).restore.full.state, "NOT_PROVEN");
  assert.equal(r(all).state, "PROVEN");
  assert.equal(r(all, iso(60 * 24 * 9)).state, "STALE");
  assert.equal(r(all.slice(1)).state, "PARTIAL");
  assert.equal(r(all.map((f, i) => (i ? f : { ...f, opened: false }))).state, "FAILED", "a file that did not open with its key fails the drill");
  assert.equal(r(all.map((f, i) => (i ? f : { ...f, bytesEqualSource: false }))).state, "FAILED");
  // A read-back of encrypted bytes is listed apart and never called a full restore.
  const rb = mirrorHealth({ status: { ...st, drills: [{ tag: "radar", name: "state.enc", digest: D(2), ok: true, at: iso(90) }] }, now: NOW });
  assert.deepEqual([rb.restore.readBack[0].currentDigest, rb.restore.full.state], [true, "NOT_PROVEN"]);
  assert.equal(cleanRestoreStatus({ files: [] }), null);
  assert.equal(cleanRestoreStatus({ files: [{ tag: "radar", name: "state.enc", digest: "g".repeat(12) }] }), null);
  assert.deepEqual(Object.keys(cleanRestoreStatus({ files: [{ tag: "radar", name: "state.enc", digest: "a".repeat(64), opened: true, secret: "x" }] }, { now: NOW }).files[0]), ["tag", "name", "digest", "bytesEqualSource", "opened", "checked"]);
});

test("the judge knows the same releases and required files as the copy job", () => {
  assert.deepEqual([...MIRROR_HEALTH.tags].sort(), [...MIRROR.tags].sort());
  for (const [tag, names] of Object.entries(MIRROR_HEALTH.required)) for (const n of names) assert.ok(isListed(tag, n), `${tag}/${n}`);
});

// 🚦 The lights (src/lib/keys/controlLights.js): one per area, grey when there is not enough to say, never a score.
import { controlLights, nextAt } from "../src/lib/keys/controlLights.js";
import { controlView } from "../src/lib/keys/apiV1.js";

test("with nothing reported every backup light is grey (never green), and each asks for its action", () => {
  const v = controlView({ now: NOW });
  const by = Object.fromEntries(v.lights.map((l) => [l.id, l]));
  for (const id of ["report", "backup", "sources", "completeness", "restore", "archive", "hunter"]) assert.equal(by[id].color, "grey", id);
  assert.equal(v.counts.green, 0);
  assert.ok(!("score" in v) && !("health" in v));
  assert.ok(by.report.action && by.restore.action);
});

test("a fresh, complete, restored set is green; a stale report turns its light red and every light that rests on it grey", () => {
  const mem = [A("index.enc", 1), ...months(1)];
  const st = status(mem);
  for (const l of st.listings) for (const a of l.assets) a.copy = { ...a.copy, parts: 1, stored: { objects: 2, bytes: a.size + 600, manifest: true } };
  const files = st.listings.flatMap((l) => l.assets.map((a) => ({ tag: l.tag, name: a.name, digest: a.digest.slice(7), bytesEqualSource: true, opened: true, checked: true })));
  const restore = { at: iso(60), run: "1234567", seconds: 41, point: iso(600), files };
  const good = Object.fromEntries(controlView({ mirror: st, restore, now: NOW }).lights.map((l) => [l.id, l.color]));
  assert.deepEqual([good.report, good.backup, good.sources, good.completeness, good.restore], ["green", "green", "green", "green", "green"]);
  const stale = Object.fromEntries(controlView({ mirror: { ...st, at: iso(600) }, restore, now: NOW }).lights.map((l) => [l.id, l.color]));
  assert.deepEqual([stale.report, stale.backup, stale.sources, stale.completeness], ["red", "grey", "grey", "grey"], "a report that stopped is not allowed to keep the others green");
  // A copy the bucket does not hold is red, whatever the log says.
  st.listings[1].assets[0].copy.stored = { objects: 0, bytes: 0, manifest: false };
  const lost = controlView({ mirror: st, restore, now: NOW });
  assert.equal(lost.lights.find((l) => l.id === "completeness").color, "red");
  assert.ok(lost.lights.find((l) => l.id === "completeness").evidence.some((e) => /COPY_LOST/.test(e)));
  // Every light carries evidence and the time it was measured.
  for (const l of controlLights(controlView({ mirror: status(mem), restore, now: NOW }), { now: NOW }).lights) assert.ok(l.evidence.length > 0, l.id);
});

test("the next expected runs are the copy job's :35 and the report's :50", () => {
  const t = Date.parse("2026-12-15T12:40:10Z");
  assert.deepEqual([nextAt(35, t), nextAt(50, t)], ["2026-12-15T13:35:00.000Z", "2026-12-15T12:50:00.000Z"]);
});
