// 🛟 The full restore drill (supabase/ops/restore/drill.mjs): from the second home, against the source, opened with
// the key. The network and the keys are stand-ins here; the real proof is the run on a runner.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drill, expectedFiles, judgeFile, memoryPromises } from "../supabase/ops/restore/drill.mjs";

const sha = (b) => createHash("sha256").update(b).digest("hex");
const bytes = { "radar/state.enc": Buffer.from("radar-state-bytes"), "radar-v2/state-v2.enc": Buffer.from("v2-bytes"), "radar-v3/hunter.enc": Buffer.from("hunter-bytes"), "product-memory/index.enc": Buffer.from("index-bytes"), "product-memory/2026-12.enc": Buffer.from("month-bytes") };
const asset = (k) => ({ name: k.split("/")[1], digest: `sha256:${sha(bytes[k])}`, size: bytes[k].length });
const world = ({ mirror = bytes, source = bytes, listing = bytes, noCopy = [] } = {}) => async (url, init = {}) => {
  const res = (body, status = 200) => ({ ok: status < 300, status, json: async () => body, arrayBuffer: async () => body });
  let m;
  if ((m = /api\.github\.com\/repos\/.+\/releases\/tags\/(.+)$/.exec(url))) return res({ assets: [...Object.keys(listing).filter((k) => k.startsWith(`${m[1]}/`)).map(asset), { name: "board-public.json", digest: "sha256:00", size: 1 }] });
  if (/functions\/v1\/ops-restore-read/.test(url)) {
    const b = JSON.parse(init.body); const k = `${b.tag}/${b.name}`;
    assert.equal(init.headers.authorization, "Bearer machine-secret-123", "the machine secret, never another");
    if (noCopy.includes(k)) return res({ ok: false, why: "no_copy" }, 404);
    const half = Math.ceil(mirror[k].length / 2), p = [mirror[k].subarray(0, half), mirror[k].subarray(half)];
    return res({ ok: true, parts: p.map((x, i) => ({ name: `part-0${i + 1}`, size: x.length, sha256: sha(x), url: `https://bucket.test/${k}/${i}` })) });
  }
  if ((m = /bucket\.test\/(.+)\/(\d)$/.exec(url))) { const half = Math.ceil(mirror[m[1]].length / 2); return res(m[2] === "0" ? mirror[m[1]].subarray(0, half) : mirror[m[1]].subarray(half)); }
  if ((m = /releases\/download\/(.+)$/.exec(url))) return res(source[m[1]]);
  throw new Error(`unexpected ${url}`);
};
const open = { state: () => ({ opened: true, checked: true, inside: { files: 3, unparsed: 0 } }), v2: () => ({ opened: true, checked: true }), memory: (buf) => (buf.equals(bytes["product-memory/index.enc"]) ? { shards: { "2026-12": {} }, files: { "2026-12": { sha256: sha(bytes["product-memory/2026-12.enc"]) } } } : { days: {} }) };
const env = { AUTOPILOT_SECRET: "machine-secret-123", OPS_MIRROR_URL: "https://x.test/functions/v1/ops-restore-read" };
const run = (o = {}, opener = open) => { const lines = []; return drill({ workDir: mkdtempSync(join(tmpdir(), "drill-")), env, fetchImpl: world(o), log: (l) => lines.push(l), open: opener }).then((r) => ({ ...r, lines })); };

test("every promised file comes from the second home, equals the source and opens with its key → proven", async () => {
  const r = await run();
  assert.equal(r.ok, true);
  assert.deepEqual(r.files.map((f) => `${f.tag}/${f.name}`), Object.keys(bytes).sort());
  assert.ok(r.files.every((f) => f.partsOk && f.bytesEqualSource && f.equalsListed && f.opened && f.checked));
  // Changed 14.12 (late): the drill's last line is now how long it took and the newest point it can restore to.
  assert.match(r.lines.at(-1), /took \d+ second\(s\) · newest point that can be restored/);
  assert.ok(Number.isSafeInteger(r.seconds));
  assert.match(r.lines.at(-2), /5 of 5 file\(s\) restored from the second home, equal to the source and opened with their keys → PROVEN for these versions/);
});

test("it fails when: a copy is absent, bytes differ, a part is damaged, a key does not open, the memory's index promises a month that is not there", async () => {
  assert.equal((await run({ noCopy: ["radar-v3/hunter.enc"] })).ok, false, "a file with no copy in the second home");
  const wrong = { ...bytes, "radar/state.enc": Buffer.from("radar-state-bytez") };
  const r = await run({ mirror: wrong });
  assert.deepEqual([r.ok, r.files.find((f) => f.name === "state.enc").bytesEqualSource], [false, false]);
  assert.equal((await run({}, { ...open, state: () => { throw new Error("bad key"); } })).ok, false, "reading encrypted bytes alone is not a restore");
  const noMonth = { ...open, memory: (buf) => (buf.equals(bytes["product-memory/index.enc"]) ? { shards: { "2026-11": {}, "2026-12": {} }, files: {} } : {}) };
  const m = await run({}, noMonth);
  assert.deepEqual([m.ok, m.files.find((f) => f.name === "index.enc").ok], [false, false]);
  await assert.rejects(drill({ workDir: mkdtempSync(join(tmpdir(), "drill-")), env: {}, fetchImpl: world(), open }), /drill_needs/);
});

test("pure parts: an unread listing is an error, an empty expectation is an error, only listed files are expected", () => {
  assert.throws(() => expectedFiles({ radar: [], "radar-v2": [], "radar-v3": [] }), /listing_unread:product-memory/);
  assert.throws(() => expectedFiles({ radar: [], "radar-v2": [], "radar-v3": [], "product-memory": [] }), /nothing_expected/);
  assert.deepEqual(expectedFiles({ radar: [{ name: "state.enc", digest: "sha256:ab", size: 1 }, { name: "board-public.json" }], "radar-v2": [], "radar-v3": [], "product-memory": [{ name: "2026-12.prev.enc" }] }).map((f) => f.name), ["state.enc"]);
  const b = Buffer.from("abc");
  assert.equal(judgeFile({ tag: "radar", name: "state.enc", digest: sha(b) }, { mirrorBytes: b, sourceBytes: b, parts: [{ ok: true }], opened: { opened: true, checked: true } }).ok, true);
  assert.equal(judgeFile({ tag: "radar", name: "state.enc", digest: sha(b) }, { mirrorBytes: b, sourceBytes: b, parts: [{ ok: true }], opened: { opened: true, checked: false } }).ok, false);
  assert.deepEqual(memoryPromises({ shards: { a: {}, b: {} }, files: { a: { sha256: "1" } } }, { a: "2" }), { months: 2, absent: ["b"], differs: ["a"], ok: false });
});

test("the drill is read only and isolated: its own folder, no write to a release or the bucket, weekly and by hand", () => {
  const src = readFileSync(new URL("../supabase/ops/restore/drill.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /release upload|release create|x-upsert|method: "(PUT|DELETE|PATCH)"/);
  const wf = readFileSync(new URL("../.github/workflows/restore-drill.yml", import.meta.url), "utf8");
  assert.match(wf, /permissions:\n  contents: read/);
  assert.match(wf, /workflow_dispatch:/);
  assert.match(wf, /set -o pipefail/);
  assert.match(wf, /RESTORE_STATUS_URL: \$\{\{ github\.ref == 'refs\/heads\/main' &&/);
});
