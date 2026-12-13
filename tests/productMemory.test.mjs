// 🧠 The product memory (memory/lib/memory.js, scripts/memory/run.mjs): every morning's readings of every item
// kept for good, beside the radars. Read only on the radar's state, append only on its own files, private,
// and a file that exists is never treated as absent.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, copyFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, basename } from "node:path";
import { appendDays, brokenPromises, coverage, dayHash, dayText, daysIn, emptyShard, passportOf, shardIndex, MEMORY } from "../memory/lib/memory.js";
import { open, seal } from "../memory/lib/vault.js";
import { runMemory, copyProblem, TAG } from "../scripts/memory/run.mjs";

const A = "1005000000000001", B = "1005000000000002", C = "1005000000000003";
const state1 = {
  items: { [A]: [["2026-11-29", 120], ["2026-11-30", 140], ["2026-12-01", 0]], [B]: [["2026-12-01", 900]], "not-an-id": [["2026-12-01", 5]] },
  prices: { [A]: [["2026-11-30", 24.9], ["2026-12-01", 19.9]], [B]: [["2026-12-01", 0]] },
};

test("the radar's state is read as it is: a real zero is kept, a missing reading is not written", () => {
  const d = daysIn(state1);
  assert.deepEqual(Object.keys(d).sort(), ["2026-11-29", "2026-11-30", "2026-12-01"]);
  assert.equal(d["2026-12-01"].o[A], 0, "a measured zero of orders is a reading");
  assert.equal(B in d["2026-11-30"].o, false, "an item unread that day gets no row, never a zero");
  assert.equal(B in d["2026-12-01"].p, false, "a price of 0 is no price");
  assert.equal(Object.keys(d["2026-12-01"].o).includes("not-an-id"), false);
  assert.equal(dayText(d["2026-12-01"]), `o|${A}|0\no|${B}|900\np|${A}|19.9`);
  for (const bad of [null, undefined, {}, { items: null, prices: "x" }, { items: { [A]: "x" } }, { items: { [A]: [["2026-13-99x", 1], ["2026-12-01", NaN], ["2026-12-01", -1], ["2026-12-01", "7"]] } }]) assert.deepEqual(daysIn(bad), {});
});

test("append only: kept values never change, a late reading is added, a differing one is dropped and counted", () => {
  const found = daysIn(state1);
  const dec = Object.fromEntries(Object.entries(found).filter(([d]) => d.startsWith("2026-12")));
  const first = appendDays(emptyShard("2026-12"), dec);
  assert.deepEqual(first.report, { newDays: 1, added: 3, late: 0, conflicts: 0, same: 0 });
  const again = appendDays(first.shard, dec);
  assert.deepEqual(again.report, { newDays: 0, added: 0, late: 0, conflicts: 0, same: 3 });
  assert.deepEqual(again.shard, first.shard, "the same morning twice changes nothing");
  const later = appendDays(first.shard, { "2026-12-01": { o: { [A]: 55, [C]: 7 }, p: {} }, "2026-11-30": { o: { [A]: 1 }, p: {} } });
  assert.equal(later.shard.days["2026-12-01"].o[A], 0, "the first value written stays");
  assert.equal(later.shard.days["2026-12-01"].o[C], 7);
  assert.deepEqual([later.report.late, later.report.conflicts, later.report.newDays], [1, 1, 0]);
  assert.equal("2026-11-30" in later.shard.days, false, "a day of another month never enters this file");
  assert.deepEqual(first.shard.days["2026-12-01"].o, { [A]: 0, [B]: 900 }, "the input shard is not mutated");
});

test("what the index promised must still hold", () => {
  const { shard } = appendDays(emptyShard("2026-12"), { "2026-12-01": { o: { [A]: 1, [B]: 2 }, p: { [A]: 9.9 } } });
  const idx = shardIndex(shard);
  assert.equal(idx.days["2026-12-01"].sha256, dayHash(shard.days["2026-12-01"]));
  assert.deepEqual(brokenPromises(idx, shard), []);
  assert.deepEqual(brokenPromises(idx, appendDays(shard, { "2026-12-01": { o: { [C]: 3 }, p: {} } }).shard), [], "a late reading is allowed");
  assert.match(brokenPromises(idx, emptyShard("2026-12"))[0], /day missing/);
  assert.match(brokenPromises(idx, { month: "2026-12", days: { "2026-12-01": { o: { [A]: 1 }, p: { [A]: 9.9 } } } })[0], /readings lost/);
  assert.match(brokenPromises(idx, { month: "2026-12", days: { "2026-12-01": { o: { [A]: 1, [B]: 99 }, p: { [A]: 9.9 } } } })[0], /a reading changed/);
});

test("a listing's passport says only what was read, and what it is not", () => {
  const found = daysIn(state1);
  const shards = ["2026-11", "2026-12"].map((m) => appendDays(emptyShard(m), Object.fromEntries(Object.entries(found).filter(([d]) => d.startsWith(m)))).shard);
  const p = passportOf(shards, A);
  assert.equal(p.status, "IN_MEMORY");
  assert.deepEqual([p.firstSeenByRadar, p.lastSeenByRadar, p.daysRead, p.daysUnread], ["2026-11-29", "2026-12-01", 3, 0]);
  assert.deepEqual(p.orders30d, [["2026-11-29", 120], ["2026-11-30", 140], ["2026-12-01", 0]]);
  assert.deepEqual(p.price, { low: 19.9, high: 24.9, usual: 22.4, readings: 2 });
  assert.deepEqual(p.identity, { by: "store_item_number", certainty: "EXACT_LISTING", merged: false });
  assert.ok(p.limits.some((l) => /not the product's first day in the world/.test(l)));
  assert.equal("firstSeen" in p, false, "never a bare 'first seen'");
  const b = passportOf(shards, B);
  assert.deepEqual([b.daysRead, b.price], [1, null]);
  assert.equal(passportOf(shards, "999999").status, "NOT_IN_MEMORY");
  assert.deepEqual(coverage(shards.map(shardIndex)), { version: MEMORY.version, months: ["2026-11", "2026-12"], days: 3, firstDay: "2026-11-29", lastDay: "2026-12-01", readings: 6 });
});

test("the files are private: sealed, opened only with the key, and a changed byte is refused", () => {
  const value = { month: "2026-12", days: { "2026-12-01": { o: { [A]: 5 }, p: {} } } };
  const buf = seal(value, "a-long-secret");
  assert.equal(buf.includes(Buffer.from(A)), false, "no item number in the clear");
  assert.deepEqual(open(buf, "a-long-secret"), value);
  assert.throws(() => open(buf, "another-secret"));
  const bent = Buffer.from(buf); bent[bent.length - 1] ^= 1;
  assert.throws(() => open(bent, "a-long-secret"));
  assert.throws(() => open(Buffer.from("hello"), "a-long-secret"), /not_recognised/);
  assert.throws(() => seal(value, ""), /memory_key_missing/);
});

// A stand-in for the `gh` CLI over a folder: the release's files, their sizes and GitHub's own SHA-256.
function fakeRelease({ exists = false, corrupt = null, failDownload = null, changeDuring = false } = {}) {
  const store = mkdtempSync(join(tmpdir(), "mem-release-"));
  let made = exists, id = 100, lists = 0;
  const ids = {};
  const calls = [];
  const run = (args) => {
    calls.push(args.join(" "));
    if (args[0] === "api") {
      if (!made) { const e = new Error("gh: Not Found (HTTP 404)"); e.stderr = "HTTP 404: Not Found"; throw e; }
      lists += 1;
      if (changeDuring && lists === 2) { writeFileSync(join(store, "index.enc"), Buffer.from("someone else wrote")); ids["index.enc"] = (id += 1); }
      return JSON.stringify({ assets: readdirSync(store).map((n) => { const b = readFileSync(join(store, n)); return { name: n, id: ids[n], size: b.length, digest: `sha256:${createHash("sha256").update(b).digest("hex")}` }; }) });
    }
    if (args[1] === "create") { made = true; return ""; }
    if (args[1] === "download") {
      const name = args[args.indexOf("--pattern") + 1], dir = args[args.indexOf("--dir") + 1];
      if (failDownload === name) throw new Error("network");
      const b = readFileSync(join(store, name));
      writeFileSync(join(dir, name), corrupt === name ? b.subarray(0, b.length - 3) : b);
      return "";
    }
    if (args[1] === "upload") { const f = args[3]; copyFileSync(f, join(store, basename(f))); ids[basename(f)] = (id += 1); return ""; }
    throw new Error(`unexpected gh ${args.join(" ")}`);
  };
  return { run, store, calls, has: () => made };
}
const stateDir = (state) => { const d = mkdtempSync(join(tmpdir(), "mem-state-")); writeFileSync(join(d, "items.json"), JSON.stringify(state.items)); writeFileSync(join(d, "prices.json"), JSON.stringify(state.prices)); return d; };
const go = (rel, state, extra = {}) => { const logs = []; const r = runMemory({ stateDir: stateDir(state), workDir: mkdtempSync(join(tmpdir(), "mem-work-")), repo: "o/r", secret: "a-long-secret", log: (l) => logs.push(l), run: rel.run, ...extra }); return { ...r, logs }; };

test("the daily run: the first run creates the memory, the next morning only adds, and the radar's window can shrink", () => {
  const rel = fakeRelease();
  const r1 = go(rel, state1);
  assert.equal(r1.uploaded, true);
  assert.deepEqual(readdirSync(rel.store).sort(), ["2026-11.enc", "2026-12.enc", "index.enc"]);
  assert.equal(r1.coverage.days, 3);
  assert.ok(rel.calls.findLast((c) => c.includes("upload")).includes("index.enc"), "the index is uploaded last");
  // The next morning: the radar has pruned its oldest day (its window) and read a new one.
  const state2 = { items: { [A]: [["2026-12-01", 0], ["2026-12-02", 30]], [B]: [["2026-12-01", 900], ["2026-12-02", 950]] }, prices: { [A]: [["2026-12-02", 19.9]] } };
  const r2 = go(rel, state2);
  assert.deepEqual([r2.totals.newDays, r2.totals.conflicts], [1, 0]);
  assert.equal(r2.coverage.days, 4, "the days the radar pruned are still in the memory");
  assert.deepEqual(r2.written.sort(), ["2026-12.enc", "index.enc"], "an untouched month is not rewritten");
  const nov = open(readFileSync(join(rel.store, "2026-11.enc")), "a-long-secret");
  assert.equal(nov.days["2026-11-29"].o[A], 120);
  const r3 = go(rel, state2);
  assert.deepEqual([r3.uploaded, r3.written.length], [false, 0], "the same morning again keeps nothing new");
  for (const l of [...r1.logs, ...r2.logs]) assert.doesNotMatch(l, new RegExp(`${A}|${B}`), "counts only in the log");
});

test("a dry run reads everything and keeps nothing", () => {
  const rel = fakeRelease();
  const r = go(rel, state1, { dry: true });
  assert.deepEqual([r.uploaded, rel.has(), readdirSync(rel.store).length], [false, false, 0]);
  assert.equal(r.coverage.days, 3);
});

test("a memory that exists is never replaced by an empty one", () => {
  const seed = () => { const rel = fakeRelease(); go(rel, state1); return rel; };
  const state2 = { items: { [A]: [["2026-12-02", 30]] }, prices: {} };
  for (const [name, over, why] of [["a failed download", { failDownload: "index.enc" }, /kept_file_unreadable:index\.enc:DOWNLOAD_FAILED/], ["a cut file", { corrupt: "2026-12.enc" }, /kept_file_unreadable:2026-12\.enc:SIZE_MISMATCH/]]) {
    const rel = seed();
    const bad = fakeRelease({ exists: true, ...over });
    for (const f of readdirSync(rel.store)) copyFileSync(join(rel.store, f), join(bad.store, f));
    const before = readdirSync(bad.store).map((f) => readFileSync(join(bad.store, f)).toString("hex")).join("|");
    assert.throws(() => go(bad, state2), why, name);
    assert.equal(readdirSync(bad.store).map((f) => readFileSync(join(bad.store, f)).toString("hex")).join("|"), before, `${name}: nothing was written`);
    assert.ok(!bad.calls.some((c) => c.includes("upload")), name);
  }
  // Month files with their index gone, or an index naming a month that is gone: stop.
  const noIndex = seed(); const lost = fakeRelease({ exists: true });
  copyFileSync(join(noIndex.store, "2026-12.enc"), join(lost.store, "2026-12.enc"));
  assert.throws(() => go(lost, state2), /index_missing_beside_kept_months/);
  const noMonth = seed(); const gone = fakeRelease({ exists: true });
  copyFileSync(join(noMonth.store, "index.enc"), join(gone.store, "index.enc"));
  assert.throws(() => go(gone, state2), /kept_month_missing:2026-12/);
  // Another run wrote while this one worked: stop before the upload.
  const race = seed(); const moving = fakeRelease({ exists: true, changeDuring: true });
  for (const f of readdirSync(race.store)) copyFileSync(join(race.store, f), join(moving.store, f));
  assert.throws(() => go(moving, state2), /release_changed_during_run:index\.enc/);
  assert.throws(() => runMemory({ stateDir: mkdtempSync(join(tmpdir(), "mem-none-")), workDir: mkdtempSync(join(tmpdir(), "mem-w-")), repo: "o/r", secret: "a-long-secret", log: () => {}, run: fakeRelease().run }), /radar_state_missing/);
  assert.equal(copyProblem(Buffer.alloc(0), { size: 0 }), "EMPTY_FILE");
});

test("beside the radars: it imports nothing of them, nothing of theirs loads it, and it writes only its own release", () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  for (const f of ["memory/lib/memory.js", "memory/lib/vault.js", "scripts/memory/run.mjs"]) {
    const imports = [...read(f).matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    for (const i of imports) assert.ok(i.startsWith("node:") || /^(\.\.\/)+memory\/lib\/|^\.\/(memory|vault)\.js$/.test(i), `${f} imports ${i}`);
    assert.doesNotMatch(read(f), /fetch\(|https?:\/\/(?!github\.com)/, `${f} asks no site`);
  }
  const wf = read(".github/workflows/product-memory.yml");
  assert.match(wf, /gh release download radar --dir memory-state --pattern state\.enc/);
  assert.match(wf, /radar-state\.mjs unpack memory-state/);
  assert.doesNotMatch(wf, /gh release upload|radar-state\.mjs pack/, "the workflow itself uploads nothing; the guarded script does, to its own tag");
  assert.match(wf, /github\.event_name == 'push' \|\| github\.ref != 'refs\/heads\/main'/, "a branch run is a dry run");
  assert.equal(TAG, "product-memory");
  const run = read("scripts/memory/run.mjs");
  assert.equal([...run.matchAll(/"release", "(upload|create)", ([A-Za-z"]+)/g)].every((m) => m[2] === "TAG"), true, "uploads go to its own tag only");
  for (const dir of ["src/lib/growth", "radar-v2/lib", "radar-v3/lib", "scripts/catalog", "scripts/radar-v2", "scripts/radar-v3", "api"]) {
    const walk = (d) => readdirSync(new URL(`../${d}`, import.meta.url), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.(m?js)$/.test(e.name) ? [`${d}/${e.name}`] : []));
    for (const f of walk(dir)) assert.doesNotMatch(read(f), /memory\/lib\/(memory|vault)\.js|scripts\/memory\//, `${f} loads the memory`);
  }
  assert.ok(existsSync(new URL("../docs/memory/README.md", import.meta.url)));
});
