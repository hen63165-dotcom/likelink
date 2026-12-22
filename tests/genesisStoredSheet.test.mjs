import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { open, seal } from "../memory/lib/vault.js";
import { run } from "../scripts/research/genesis-challenge.mjs";

// In-memory release, local vault files and a stub calendar. No GitHub or store access.
const file = "genesis-sheets.enc", secret = "synthetic-only";
const date = i => "2026-11-" + String(i).padStart(2, "0");
function fixture(t) {
  const workDir = mkdtempSync(join(tmpdir(), "genesis-log-"));
  t.after(() => rmSync(workDir, { recursive: true, force: true }));
  const state = { logs: [], uploads: 0, requests: 0, book: null, onRead: x => x };
  const days = {};
  for (let d = 1; d <= 22; d++) {
    days[date(d)] = { o: Object.fromEntries(Array.from({ length: 25 }, (_, k) =>
      [String(70000000 + k), 10 + k + d * (k % 3)])) };
  }
  function exec(args) {
    if (args[0] === "api") return JSON.stringify({ assets: [{name:"2026-11.enc"}, ...(state.book ? [{name:file}] : [])] });
    assert.equal(args[0], "release");
    if (args[1] === "upload") {
      state.uploads++;
      state.book = open(readFileSync(args[3]), secret);
      return;
    }
    assert.equal(args[1], "download");
    const name = args[args.indexOf("--pattern") + 1], dir = args[args.indexOf("--dir") + 1];
    const content = name === file ? state.onRead(structuredClone(state.book), dir !== workDir) : { days };
    writeFileSync(join(dir, name), seal(content, secret));
  }
  state.execute = (write, sha = "a") => {
    state.logs = [];
    return run({ workDir, repo:"test/only", write, exec, env:{ MEMORY_KEY:secret, GITHUB_SHA:sha.repeat(40) },
      log: x => state.logs.push(x), fetchImpl: async () => { state.requests++; return {ok:false}; } });
  };
  state.days = days;
  return state;
}

test("a second run verifies the actual stored sheet even when source and observations change", async t => {
  const f = fixture(t);
  await f.execute(true);
  const original = structuredClone(f.book), requests = f.requests;
  const entry = original.sheets[date(22)];
  const sealed = f.logs.findIndex(x => x.startsWith("genesis sealed "));
  assert.ok(sealed > 0 && f.logs[sealed - 1].endsWith("read back 2026-11-22: OK"));
  f.days[date(22)].o["70000000"] = 900;
  for (const write of [true, false]) {
    await f.execute(write, "b");
    const reports = f.logs.filter(x => x.startsWith("genesis sealed "));
    assert.equal(reports.length, 1);
    assert.ok(reports[0].includes(entry.sha) && reports[0].includes("source aaaaaaaaaaaa"));
    assert.ok(!f.logs.some(x => x.includes("genesis candidate") || x.includes("new paired slots")));
    assert.deepEqual(f.book, original);
    assert.equal(f.uploads, 1);
    assert.equal(f.requests, requests);
  }
});

test("a dry run never claims to have saved its candidate", async t => {
  const f = fixture(t);
  await f.execute(false);
  assert.ok(f.logs.some(x => x.startsWith("genesis candidate ")));
  assert.ok(!f.logs.some(x => x.startsWith("genesis sealed ")));
  assert.equal(f.uploads + f.requests, 0);
});

test("reject an incompatible book, a misdated commitment or a changed previous record during readback", async t => {
  const f = fixture(t);
  f.book = {version:1, sheets:{}};
  await assert.rejects(f.execute(true), /unrecognized genesis book/);
  assert.equal(f.uploads + f.requests, 0);
  f.book = null;
  await f.execute(true);
  const original = f.book;
  f.book = {version:2, sheets:{[date(21)]: original.sheets[date(22)]}};
  await assert.rejects(f.execute(true), /date mismatch/);
  assert.equal(f.uploads, 1);
  f.book = original;
  f.days[date(23)] = structuredClone(f.days[date(22)]);
  f.onRead = (book, back) => {
    if (back) book.sheets[date(22)].ots = ["changed"];
    return book;
  };
  await assert.rejects(f.execute(true, "b"), /read back differ/);
  assert.ok(f.logs.some(x => x.includes("MISMATCH")));
  assert.ok(!f.logs.some(x => x.startsWith("genesis sealed ") || x.endsWith("new today · kept")));
});
