// 🧠 The product memory (memory/lib/memory.js, scripts/memory/run.mjs): every morning's readings of every item
// kept for good, beside the radars. Read only on the radar's state, append only on its own files, private,
// and a file that exists is never treated as absent.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, copyFileSync, existsSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, basename } from "node:path";
import { calendarGaps, appendDays, brokenPromises, coverage, dayHash, dayText, daysIn, emptyShard, passportOf, shardIndex, MEMORY } from "../memory/lib/memory.js";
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
  assert.deepEqual(coverage(shards.map(shardIndex)), { version: MEMORY.version, months: ["2026-11", "2026-12"], days: 3, firstDay: "2026-11-29", lastDay: "2026-12-01", readings: 6, missingDays: [] }); // 14.12: the calendar gaps are part of the summary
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
  // 14.12: every month the index promises is checked, also one outside today's reading (2026-11 here, which the
  // older check never looked at because state2 holds only December), so the first missing month is named.
  assert.throws(() => go(gone, state2), /kept_month_missing:2026-11/);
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
    assert.doesNotMatch(read(f), /https?:\/\/(?!github\.com)/, `${f} names no site: the serving address comes from the workflow`);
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

// ── The memory through the API (memory/lib/serve.js, api/_utils/keysHandler.mjs op=passport / op=memory-put) ──
import { SERVE, SLOTS, cleanRow, groupOf, groupRows, groupText, otherSlot, publicPassport, servingRows } from "../memory/lib/serve.js";
import { createKeysHandler, hashKey, newFreeKey, KEYS_KEY, MEMORY_INDEX_KEY, memoryGroupKey, memorySlotKey } from "../api/_utils/keysHandler.mjs";
import { publishServe, restoreDrill } from "../scripts/memory/run.mjs";

const monthShards = () => { const found = daysIn(state1); return ["2026-11", "2026-12"].map((m) => appendDays(emptyShard(m), Object.fromEntries(Object.entries(found).filter(([d]) => d.startsWith(m)))).shard); };

test("the serving copy: one row a listing, in its group, and only what may leave the server", () => {
  const rows = servingRows(monthShards());
  // Changed 14.12 (night): a row also carries its day-by-day series `s` (days since the first reading, price,
  // orders), so /history and /changes can answer by day. The aggregates are exactly as before.
  const { s: sA, ...aggA } = rows[A];
  const { s: sB, ...aggB } = rows[B];
  assert.deepEqual(aggA, { f: "2026-11-29", l: "2026-12-01", n: 3, p: [19.9, 24.9, 22.4, 19.9, "2026-12-01", 2], o: ["2026-11-29", 120, "2026-12-01", 0, 3] });
  assert.deepEqual(aggB, { f: "2026-12-01", l: "2026-12-01", n: 1, p: null, o: ["2026-12-01", 900, "2026-12-01", 900, 1] });
  assert.equal(sA.length, 3);
  assert.deepEqual(sA.map((x) => x[0]), [0, 1, 2]);
  assert.deepEqual(sB, [[0, null, 900]]);
  const groups = groupRows(rows);
  assert.equal(Object.keys(groups).length, SERVE.groups);
  assert.ok(A in groups[groupOf(A)]);
  assert.equal(groupOf("abc"), null);
  const p = publicPassport(A, rows[A], { firstDay: "2026-11-29", lastDay: "2026-12-01" });
  assert.equal(p.status, "IN_MEMORY");
  assert.deepEqual(p.price_ils, { low: 19.9, high: 24.9, usual: 22.4, last: 19.9, last_day: "2026-12-01", readings: 2, kind: "VERIFIED_FACT", status: "MEASURED_VALUE" });
  assert.deepEqual(p.demand, { state_at_last_reading: "ZERO", last_day: "2026-12-01", readings: 3, change_between_first_and_last_reading: { from: "2026-11-29", to: "2026-12-01", pct: -100 }, kind: "VERIFIED_FACT", status: "MEASURED_ZERO" });
  assert.doesNotMatch(JSON.stringify(p), /"120"|:120[,}]|:140[,}]/, "the order counts stay on the server");
  const b = publicPassport(B, rows[B], {});
  assert.deepEqual([b.demand.state_at_last_reading, b.demand.change_between_first_and_last_reading, b.price_ils.status], ["BUYERS", null, "NOT_MEASURED"]);
  assert.doesNotMatch(JSON.stringify(b), /900/);
  const none = publicPassport("999999", null, {});
  assert.equal(none.status, "NOT_IN_MEMORY");
  assert.match(none.note, /says nothing about the product/);
  assert.ok(p.limitations.some((l) => /not the product's first day in the world/.test(l)));
  assert.equal("first_seen" in p, false);
  for (const bad of [null, {}, { f: "x", l: "2026-12-01", n: 1, p: null, o: null }, { f: "2026-12-02", l: "2026-12-01", n: 1, p: null, o: ["2026-12-01", 1, "2026-12-01", 1, 1] }, { f: "2026-12-01", l: "2026-12-01", n: 1, p: null, o: null }, { f: "2026-12-01", l: "2026-12-01", n: 1, p: [1, 2], o: null }]) assert.equal(cleanRow(bad), null);
});

function apiWith(seed = {}) {
  const kv = new Map(Object.entries(seed));
  let clock = Date.parse("2026-12-14T10:00:00Z");
  const key = newFreeKey();
  kv.set(KEYS_KEY, { [hashKey(key)]: { id: "k1", userId: "u1", createdAt: "2026-12-01T00:00:00Z" } });
  const handler = createKeysHandler({ kvGet: async (k) => (kv.has(k) ? structuredClone(kv.get(k)) : null), kvSet: async (k, v) => { kv.set(k, structuredClone(v)); }, verifyToken: async () => null, env: { AUTOPILOT_SECRET: "machine-secret-123" }, fetchImpl: async () => { throw new Error("the passport asks no store"); }, now: () => clock, sleep: async () => {} });
  const call = async ({ op, method = "GET", item, auth, body }) => {
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; }, status(c) { this.statusCode = c; return this; }, json(o) { this.body = JSON.stringify(o); } };
    const qs = new URLSearchParams({ mode: "keys", op, ...(item !== undefined ? { item } : {}) });
    const req = { method, url: `/api/store?${qs}`, headers: { ...(auth ? { authorization: `Bearer ${auth}` } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body };
    await handler(req, res);
    return { status: res.statusCode, json: JSON.parse(res.body || "{}") };
  };
  return { kv, key, call, tick: (ms) => { clock += ms; } };
}

test("the machine door fills the serving copy: machine auth only, every row checked, read back", async () => {
  const api = apiWith();
  const groups = groupRows(servingRows(monthShards()));
  const g = groupOf(A);
  assert.deepEqual([(await api.call({ op: "memory-put", method: "POST", body: { groups } })).status, (await api.call({ op: "memory-put", method: "POST", auth: api.key, body: { groups } })).status, (await api.call({ op: "memory-put", method: "GET", auth: "machine-secret-123" })).status], [404, 404, 404]);
  assert.equal(api.kv.has(memoryGroupKey(g)), false);
  const bad = { ...groups, [g]: { ...groups[g], "123456": { f: "2026-12-01", l: "2026-12-01", n: 1, p: null, o: ["2026-12-01", 1, "2026-12-01", 1, 1] }, [C]: { junk: true } }, zz: { [A]: groups[g][A] } };
  const r = await api.call({ op: "memory-put", method: "POST", auth: "machine-secret-123", body: { groups: bad, index: { items: 2, coverage: { firstDay: "2026-11-29", lastDay: "2026-12-01" } } } });
  assert.equal(r.status, 200);
  assert.deepEqual([r.json.rows, r.json.indexed, r.json.groups], [2, true, SERVE.groups]);
  assert.ok(r.json.refused >= 2, "a row in the wrong group, a malformed row and a bad group name are refused");
  assert.deepEqual(Object.keys(api.kv.get(memoryGroupKey(g))).sort(), [A, B].filter((id) => groupOf(id) === g).sort());
  assert.equal(api.kv.get(MEMORY_INDEX_KEY).version, SERVE.version);
});

test("the passport endpoint: a key, the daily allowance, and facts with their limits", async () => {
  const api = apiWith();
  assert.equal((await api.call({ op: "passport", item: A })).status, 401);
  assert.equal((await api.call({ op: "passport", item: A, auth: "llf_wrong" })).status, 401);
  assert.equal((await api.call({ op: "passport", item: "hello", auth: api.key })).json.error, "item_required");
  assert.equal((await api.call({ op: "passport", item: A, auth: api.key })).json.error, "memory_not_published");
  await api.call({ op: "memory-put", method: "POST", auth: "machine-secret-123", body: { groups: groupRows(servingRows(monthShards())), index: { items: 2, coverage: { firstDay: "2026-11-29", lastDay: "2026-12-01" } } } });
  const r = await api.call({ op: "passport", item: A, auth: api.key });
  assert.equal(r.status, 200);
  assert.deepEqual([r.json.status, r.json.first_read_by_radar, r.json.days_read, r.json.price_ils.usual, r.json.demand.state_at_last_reading], ["IN_MEMORY", "2026-11-29", 3, 22.4, "ZERO"]);
  assert.deepEqual([r.json.memory.first_day, r.json.memory.last_day], ["2026-11-29", "2026-12-01"]);
  assert.equal(r.json.usage.today, 1, "a passport counts toward the key's day");
  const byLink = await api.call({ op: "passport", item: `https://www.aliexpress.com/item/${B}.html?x=1`, auth: api.key });
  assert.deepEqual([byLink.json.item, byLink.json.demand.state_at_last_reading], [B, "BUYERS"]);
  const missing = await api.call({ op: "passport", item: "1005009999999999", auth: api.key });
  assert.deepEqual([missing.status, missing.json.status], [200, "NOT_IN_MEMORY"]);
  assert.equal((await api.call({ op: "passport", method: "POST", item: A, auth: api.key })).status, 405);
  const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(vercel.rewrites.find((x) => x.source === "/api/keys/passport").destination, "/api/store?mode=keys&op=passport");
});

test("the morning run sends the serving copy, and a refused send is reported, never hidden", async () => {
  const rel = fakeRelease();
  go(rel, state1);
  const api = apiWith();
  // 14.12: the run first asks which slot is served (GET op=memory-state), so the stand-in follows the address.
  const viaApi = async (url, init) => { const r = await api.call({ op: new URL(url).searchParams.get("op"), method: init.method, auth: init.headers.authorization.replace("Bearer ", ""), body: init.body ? JSON.parse(init.body) : undefined }); return { status: r.status, json: async () => r.json }; };
  const logs = [];
  const sent = await publishServe({ workDir: mkdtempSync(join(tmpdir(), "mem-serve-")), repo: "o/r", secret: "a-long-secret", url: "https://x/y?mode=keys&op=memory-put", token: "machine-secret-123", fetchImpl: viaApi, log: (l) => logs.push(l), run: rel.run });
  assert.deepEqual([sent.sent, sent.listings], [true, 2]);
  assert.equal((await api.call({ op: "passport", item: A, auth: api.key })).json.status, "IN_MEMORY");
  assert.doesNotMatch(logs.join("\n"), new RegExp(`${A}|${B}`));
  await assert.rejects(() => publishServe({ workDir: mkdtempSync(join(tmpdir(), "mem-serve-")), repo: "o/r", secret: "a-long-secret", url: "https://x/y?mode=keys&op=memory-put", token: "wrong", fetchImpl: viaApi, log: () => {}, run: rel.run }), /serve_refused:404/);
  assert.deepEqual(await publishServe({ workDir: mkdtempSync(join(tmpdir(), "mem-serve-")), repo: "o/r", secret: "a-long-secret", url: "https://x/y?mode=keys&op=memory-put", token: "t", fetchImpl: viaApi, log: () => {}, run: fakeRelease().run }), { sent: false });
});

// 22.12: one busy answer (546, the Edge worker's own limit) on the first batch left the whole morning's copy unsent.
test("a busy server is asked again, twice at most; any other refusal is final at once", async () => {
  const rel = fakeRelease();
  go(rel, state1);
  const api = apiWith();
  const base = async (url, init) => { const r = await api.call({ op: new URL(url).searchParams.get("op"), method: init.method, auth: init.headers.authorization.replace("Bearer ", ""), body: init.body ? JSON.parse(init.body) : undefined }); return { status: r.status, json: async () => r.json }; };
  const busy = (n, status = 546) => { let left = n, puts = 0; const f = async (url, init) => { if (init.method === "POST") { puts += 1; if (left > 0) { left -= 1; return { status, json: async () => null }; } } return base(url, init); }; f.puts = () => puts; return f; };
  const args = (fetchImpl, waits) => ({ workDir: mkdtempSync(join(tmpdir(), "mem-serve-")), repo: "o/r", secret: "a-long-secret", url: "https://x/y?mode=keys&op=memory-put", token: "machine-secret-123", fetchImpl, log: () => {}, run: rel.run, wait: async (ms) => { waits.push(ms); } });
  const w1 = [];
  assert.equal((await publishServe(args(busy(2), w1))).sent, true);
  assert.deepEqual(w1, [5000, 10000]);
  const w2 = [], three = busy(3);
  await assert.rejects(() => publishServe(args(three, w2)), /serve_refused:546/);
  assert.equal(w2.length, 2);
  const w3 = [], bad = busy(1, 400);
  await assert.rejects(() => publishServe(args(bad, w3)), /serve_refused:400/);
  assert.deepEqual(w3, []);
});

// ── 14.12: integrity of the whole history, not only of the months in today's reading ──

test("an old month outside the radar's window is verified every run: gone, cut or changed stops the run before any write", () => {
  const dec = { items: { [A]: [["2026-12-02", 30]] }, prices: { [A]: [["2026-12-02", 19.9]] } };
  const seed = () => { const rel = fakeRelease(); go(rel, state1); return rel; };
  // Gone.
  const a = seed(); unlinkSync(join(a.store, "2026-11.enc"));
  assert.throws(() => go(a, dec), /kept_month_missing:2026-11/);
  // Replaced by another file of the same name (its fingerprint differs from the one the index recorded).
  const b = seed(); writeFileSync(join(b.store, "2026-11.enc"), seal({ version: MEMORY.version, month: "2026-11", days: {} }, "a-long-secret"));
  const seeded = b.calls.length;
  assert.throws(() => go(b, dec), /kept_month_changed:2026-11/);
  assert.ok(!b.calls.slice(seeded).some((c) => c.includes("upload") && c.includes("2026-12")), "nothing uploaded after the stop");
  // Untouched: verified by fingerprint, without a download of the old month.
  const c = seed(); const before = c.calls.length;
  const r = go(c, dec);
  assert.ok(r.logs.some((l) => /every month the index promises is there and unchanged: 2 by fingerprint, 0 opened whole/.test(l)));
  assert.ok(!c.calls.slice(before).some((x) => x.includes("download") && x.includes("2026-11.enc")));
  assert.equal(open(readFileSync(join(c.store, "2026-11.enc")), "a-long-secret").days["2026-11-29"].o[A], 120, "the old month is as it was");
});

test("an index written before fingerprints were recorded: the month is opened whole once, checked day by day, then fingerprinted", () => {
  const rel = fakeRelease(); go(rel, state1);
  const idx = open(readFileSync(join(rel.store, "index.enc")), "a-long-secret");
  delete idx.files;
  writeFileSync(join(rel.store, "index.enc"), seal(idx, "a-long-secret"));
  const r = go(rel, { items: { [A]: [["2026-12-02", 30]] }, prices: { [A]: [["2026-12-02", 19.9]] } });
  assert.ok(r.logs.some((l) => /0 by fingerprint, 2 opened whole/.test(l)));
  assert.deepEqual(Object.keys(open(readFileSync(join(rel.store, "index.enc")), "a-long-secret").files).sort(), ["2026-11", "2026-12"]);
  // A day the index promised that the file lost: stop.
  const bad = fakeRelease(); go(bad, state1);
  const i2 = open(readFileSync(join(bad.store, "index.enc")), "a-long-secret"); delete i2.files;
  writeFileSync(join(bad.store, "index.enc"), seal(i2, "a-long-secret"));
  writeFileSync(join(bad.store, "2026-11.enc"), seal({ version: MEMORY.version, month: "2026-11", days: {} }, "a-long-secret"));
  assert.throws(() => go(bad, state1), /memory_broken_before_write:2026-11:.*day missing/);
});

test("a partial or empty input is never kept as a day: one file missing, unreadable or empty stops the run and says which", () => {
  const rel = fakeRelease(); go(rel, state1);
  const files = () => readdirSync(rel.store).map((f) => readFileSync(join(rel.store, f)).toString("hex")).join("|");
  const before = files();
  const dir = (make) => { const d = mkdtempSync(join(tmpdir(), "mem-part-")); make(d); return d; };
  const tryDir = (d) => runMemory({ stateDir: d, workDir: mkdtempSync(join(tmpdir(), "mem-w-")), repo: "o/r", secret: "a-long-secret", log: () => {}, run: rel.run });
  assert.throws(() => tryDir(dir((d) => writeFileSync(join(d, "items.json"), JSON.stringify(state1.items)))), /radar_state_partial:prices\.json/);
  assert.throws(() => tryDir(dir((d) => writeFileSync(join(d, "prices.json"), JSON.stringify(state1.prices)))), /radar_state_partial:items\.json/);
  assert.throws(() => tryDir(dir((d) => { writeFileSync(join(d, "items.json"), "{ cut"); writeFileSync(join(d, "prices.json"), JSON.stringify(state1.prices)); })), /radar_state_partial:items\.json/);
  assert.throws(() => tryDir(dir((d) => { writeFileSync(join(d, "items.json"), "{}"); writeFileSync(join(d, "prices.json"), "{}"); })), /radar_state_empty/);
  assert.equal(files(), before, "nothing was written by any of them");
});

test("the copy a run replaces is kept beside the new one, and a second run of the same morning writes nothing twice", () => {
  const rel = fakeRelease(); go(rel, state1);
  const oldDec = readFileSync(join(rel.store, "2026-12.enc"));
  const oldIndex = readFileSync(join(rel.store, "index.enc"));
  const next = { items: { [A]: [["2026-12-01", 0], ["2026-12-02", 30]] }, prices: { [A]: [["2026-12-02", 19.9]] } };
  const firstRun = rel.calls.length;
  const r = go(rel, next);
  assert.ok(readFileSync(join(rel.store, "2026-12.prev.enc")).equals(oldDec), "the replaced month is still there, byte for byte");
  assert.ok(readFileSync(join(rel.store, "index.prev.enc")).equals(oldIndex));
  const ups = rel.calls.slice(firstRun).filter((c) => c.includes("upload"));
  assert.ok(ups.findIndex((c) => c.includes(".prev.enc")) < ups.findIndex((c) => c.includes("2026-12.enc") && !c.includes(".prev")), "the way back goes up before the new file");
  // Every earlier value is exactly as it was; only the new day was added.
  const was = open(oldDec, "a-long-secret"), now = open(readFileSync(join(rel.store, "2026-12.enc")), "a-long-secret");
  for (const [d, day] of Object.entries(was.days)) assert.deepEqual(now.days[d], day);
  assert.equal(r.totals.conflicts, 0);
  const again = go(rel, next);
  assert.deepEqual([again.uploaded, again.written.length], [false, 0]);
});

test("the calendar is a real calendar: a day no file holds is a gap, never a zero", () => {
  assert.deepEqual(calendarGaps(["2026-11-29", "2026-12-02", "2026-12-03"]), ["2026-11-30", "2026-12-01"]);
  assert.deepEqual(calendarGaps(["2026-12-01"]), []);
  assert.deepEqual(calendarGaps([]), []);
  const rel = fakeRelease();
  const r = go(rel, { items: { [A]: [["2026-12-01", 5], ["2026-12-04", 9]] }, prices: { [A]: [["2026-12-01", 10]] } });
  assert.deepEqual(r.coverage.missingDays, ["2026-12-02", "2026-12-03"]);
  assert.ok(r.logs.some((l) => /calendar days with no reading between them: 2 \(2026-12-02, 2026-12-03\)/.test(l)));
});

// ── 14.12: the serving copy is published whole or not at all ──

const M = "machine-secret-123";
const sha = (t) => createHash("sha256").update(t).digest("hex");
const serveVia = (api, { failAfter = Infinity } = {}) => {
  let posts = 0;
  return async (url, init) => {
    const op = new URL(url).searchParams.get("op");
    if (init.method === "POST" && (posts += 1) > failAfter) throw new Error("network cut");
    const r = await api.call({ op, method: init.method, auth: init.headers.authorization.replace("Bearer ", ""), body: init.body ? JSON.parse(init.body) : undefined });
    return { status: r.status, json: async () => r.json };
  };
};
const publish = (api, rel, opts = {}) => publishServe({ workDir: mkdtempSync(join(tmpdir(), "mem-serve-")), repo: "o/r", secret: "a-long-secret", url: "https://x/y?mode=keys&op=memory-put", token: M, fetchImpl: serveVia(api, opts), log: () => {}, run: rel.run, batch: 8 });

test("a publish that stops midway leaves the readers on the previous copy, whole, with its own date", async () => {
  const rel = fakeRelease(); go(rel, state1);
  const api = apiWith();
  await publish(api, rel);
  const first = structuredClone(api.kv.get(MEMORY_INDEX_KEY));
  assert.deepEqual([first.slot, first.previousSlot, first.items], ["a", null, 2]);
  const before = (await api.call({ op: "passport", item: A, auth: api.key })).json;
  // The next morning's copy holds a new day; the network is cut after three of the eight batches.
  go(rel, { items: { [A]: [["2026-12-01", 0], ["2026-12-02", 30]], [B]: [["2026-12-02", 950]] }, prices: { [A]: [["2026-12-02", 18.5]] } });
  await assert.rejects(() => publish(api, rel, { failAfter: 3 }), /network cut/);
  assert.deepEqual(api.kv.get(MEMORY_INDEX_KEY), first, "the index did not move");
  const during = (await api.call({ op: "passport", item: A, auth: api.key })).json;
  assert.deepEqual({ ...during, usage: null }, { ...before, usage: null }, "the same answer as before the failed publish, the old date included");
  // The retry writes the same free slot again and switches once everything is there.
  await publish(api, rel);
  const second = api.kv.get(MEMORY_INDEX_KEY);
  assert.deepEqual([second.slot, second.previousSlot], ["b", "a"]);
  const after = (await api.call({ op: "passport", item: A, auth: api.key })).json;
  assert.deepEqual([after.last_read_by_radar, after.days_read, after.price_ils.last], ["2026-12-02", 4, 18.5]);
  // The previous copy is still whole in its slot.
  assert.ok(A in api.kv.get(memorySlotKey("a", groupOf(A))));
  assert.equal(otherSlot("b"), "a");
});

test("the switch is refused unless every one of the 64 groups is there and equals the sender's fingerprint", async () => {
  const api = apiWith();
  const groups = groupRows(servingRows(monthShards()));
  const names = Object.keys(groups).sort();
  const hashes = Object.fromEntries(names.map((g) => [g, sha(groupText(groups[g]))]));
  const act = (over = {}) => api.call({ op: "memory-put", method: "POST", auth: M, body: { activate: { slot: "a", hashes, items: 2, coverage: { firstDay: "2026-11-29", lastDay: "2026-12-01" }, ...over } } });
  assert.deepEqual([(await act()).status, (await act()).json.error], [409, "slot_incomplete"]);
  // All but one group written.
  await api.call({ op: "memory-put", method: "POST", auth: M, body: { slot: "a", groups: Object.fromEntries(names.slice(0, 63).map((g) => [g, groups[g]])) } });
  assert.deepEqual([(await act()).json.error, (await act()).json.group], ["slot_incomplete", "63"]);
  await api.call({ op: "memory-put", method: "POST", auth: M, body: { slot: "a", groups: { 63: groups["63"] } } });
  const g = groupOf(A);
  assert.deepEqual([(await act({ hashes: { ...hashes, [g]: sha("something else") } })).json.error, (await act({ items: 3 })).json.error], ["slot_differs", "slot_count_differs"]);
  assert.equal(api.kv.has(MEMORY_INDEX_KEY), false, "nothing switched yet");
  assert.equal((await api.call({ op: "passport", item: A, auth: api.key })).json.error, "memory_not_published");
  const ok = await act();
  assert.deepEqual([ok.status, ok.json.activated, ok.json.rows], [200, "a", 2]);
  // The served slot is never written or activated again; only the other one is free.
  assert.equal((await api.call({ op: "memory-put", method: "POST", auth: M, body: { slot: "a", groups: { "00": {} } } })).json.error, "slot_not_free");
  assert.equal((await act()).json.error, "slot_not_free");
  assert.equal((await api.call({ op: "memory-put", method: "POST", auth: M, body: { slot: "z", groups: {} } })).json.error, "slot_not_free");
  const st = await api.call({ op: "memory-state", auth: M });
  assert.deepEqual([st.json.slot, st.json.write], ["a", "b"]);
  assert.equal((await api.call({ op: "memory-state", auth: api.key })).status, 404);
  assert.deepEqual(SLOTS, ["a", "b"]);
});

test("a group that cannot be read is 'the memory is unavailable', never 'the listing is unknown'", async () => {
  const rel = fakeRelease(); go(rel, state1);
  const api = apiWith();
  await publish(api, rel);
  api.kv.delete(memorySlotKey("a", groupOf(A)));
  const r = await api.call({ op: "passport", item: A, auth: api.key });
  assert.deepEqual([r.status, r.json.error], [503, "memory_group_unavailable"]);
  assert.equal(r.json.status, undefined);
  // A listing the memory never read, in a group that is there, is still NOT_IN_MEMORY.
  const other = Array.from({ length: 64 }, (_, i) => String(1005009999990000n + BigInt(i))).find((id) => groupOf(id) !== groupOf(A));
  assert.equal((await api.call({ op: "passport", item: other, auth: api.key })).json.status, "NOT_IN_MEMORY");
});

test("the restore drill rebuilds the memory from the release in a separate folder, writes nothing, and stops on anything that differs", () => {
  const rel = fakeRelease(); go(rel, state1);
  go(rel, { items: { [A]: [["2026-12-01", 0], ["2026-12-02", 30]] }, prices: { [A]: [["2026-12-02", 19.9]] } });
  const filesBefore = readdirSync(rel.store).map((f) => `${f}:${createHash("sha256").update(readFileSync(join(rel.store, f))).digest("hex")}`).join("|");
  const calls = rel.calls.length;
  const logs = [];
  const d = restoreDrill({ workDir: mkdtempSync(join(tmpdir(), "mem-drill-")), repo: "o/r", secret: "a-long-secret", log: (l) => logs.push(l), run: rel.run });
  assert.deepEqual([d.ok, d.months, d.days, d.listings, d.gaps, d.previous], [true, 2, 4, 2, 0, 2]);
  assert.equal(d.readings, 8); // 6 readings of the first morning + one order and one price of the new day
  assert.equal(readdirSync(rel.store).map((f) => `${f}:${createHash("sha256").update(readFileSync(join(rel.store, f))).digest("hex")}`).join("|"), filesBefore, "the release is as it was");
  assert.ok(!rel.calls.slice(calls).some((c) => c.includes("upload") || c.includes("create")), "a drill only reads");
  assert.doesNotMatch(logs.join("\n"), new RegExp(`${A}|${B}`), "counts and hashes only");
  // The same drill twice gives the same serving fingerprint (the rebuild is deterministic).
  assert.equal(restoreDrill({ workDir: mkdtempSync(join(tmpdir(), "mem-drill-")), repo: "o/r", secret: "a-long-secret", log: () => {}, run: rel.run }).digest, d.digest);
  // A month replaced by another file: the drill says so.
  writeFileSync(join(rel.store, "2026-11.enc"), seal({ version: MEMORY.version, month: "2026-11", days: {} }, "a-long-secret"));
  assert.throws(() => restoreDrill({ workDir: mkdtempSync(join(tmpdir(), "mem-drill-")), repo: "o/r", secret: "a-long-secret", log: () => {}, run: rel.run }), /drill_fingerprint_differs:2026-11/);
  unlinkSync(join(rel.store, "2026-11.enc"));
  assert.throws(() => restoreDrill({ workDir: mkdtempSync(join(tmpdir(), "mem-drill-")), repo: "o/r", secret: "a-long-secret", log: () => {}, run: rel.run }), /drill_month_missing:2026-11/);
  assert.throws(() => restoreDrill({ workDir: mkdtempSync(join(tmpdir(), "mem-drill-")), repo: "o/r", secret: "a-long-secret", log: () => {}, run: fakeRelease().run }), /drill_no_memory/);
  // The wrong key opens nothing.
  const rel2 = fakeRelease(); go(rel2, state1);
  assert.throws(() => restoreDrill({ workDir: mkdtempSync(join(tmpdir(), "mem-drill-")), repo: "o/r", secret: "another-secret-entirely", log: () => {}, run: rel2.run }));
});

// 19.12: the store answers the radar already reads carry the buyer-satisfaction share, the store id and the
// category; the memory dropped them. Kept from fresh.json on the listing's own `seen` day only; days without them
// read exactly as before (their hashes unchanged); an extra value, once kept, is never replaced.
test("the memory keeps satisfaction, store and category on the listing's seen day, and nothing else changes", () => {
  const A = "1005001234567890", B = "1005009876543210";
  const plain = daysIn({ items: { [A]: [["2026-12-01", 10]] }, prices: {} });
  const withFresh = daysIn({ items: { [A]: [["2026-12-01", 10]] }, prices: {}, fresh: { [A]: { id: A, seen: "2026-12-02", sat: 96.4, shop: "1103456", category: "rings" }, [B]: { id: B, seen: "bad", sat: 90 } } });
  assert.equal(dayHash(withFresh["2026-12-01"]), dayHash(plain["2026-12-01"]));
  assert.deepEqual(withFresh["2026-12-02"], { o: {}, p: {}, s: { [A]: 96.4 }, h: { [A]: "1103456" }, c: { [A]: "rings" } });
  assert.equal(dayText(withFresh["2026-12-02"]), `c|${A}|rings\nh|${A}|1103456\ns|${A}|96.4`);
  const one = appendDays(emptyShard("2026-12"), withFresh).shard;
  const again = appendDays(one, { "2026-12-02": { o: {}, p: {}, s: { [A]: 50 } } });
  assert.equal(again.shard.days["2026-12-02"].s[A], 96.4);
  assert.equal(again.report.conflicts, 1);
  for (const bad of [{ sat: 0 }, { sat: 101 }, { sat: "96" }]) assert.deepEqual(daysIn({ fresh: { [A]: { id: A, seen: "2026-12-02", ...bad } } })["2026-12-02"]?.s, undefined);
});

// 19.12, found by the dry run 50463549316: adding the extra kinds to a day already kept changed its whole-day hash and
// the guard read it as "a reading changed". The index fingerprints the orders and prices (equal to the old hash for
// every day kept before), and the extra kinds may only grow.
test("extra kinds added to a day already kept are not a broken promise; a lost or changed reading still is", () => {
  const A = "1005001234567890";
  const kept = appendDays(emptyShard("2026-12"), daysIn({ items: { [A]: [["2026-12-18", 10]] }, prices: { [A]: [["2026-12-18", 9.9]] } })).shard;
  const before = shardIndex(kept);
  assert.equal(before.days["2026-12-18"].sha256, dayHash(kept.days["2026-12-18"]), "the old fingerprint is unchanged");
  const grown = appendDays(kept, daysIn({ fresh: { [A]: { id: A, seen: "2026-12-18", sat: 97 } } })).shard;
  assert.deepEqual(brokenPromises(before, grown), []);
  const changed = structuredClone(grown); changed.days["2026-12-18"].o[A] = 11;
  assert.equal(brokenPromises(before, changed).length, 1);
  const lost = structuredClone(grown); delete lost.days["2026-12-18"].s;
  assert.equal(brokenPromises(shardIndex(grown), lost).length, 1);
});
