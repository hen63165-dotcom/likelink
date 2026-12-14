// 🗄️ The hunter's permanent decision archive (14.12). What must hold: a sheet enters once and is kept after the
// race's own 60-day window dropped it; a later run only ADDS readings; a value already kept never changes (the
// first stays, the conflict is counted); a sealed sheet reproduces its fingerprint from its own text; a reading
// made late is said as late, apart from one made on its day, with the official grade untouched; an archive that
// exists is never replaced by an empty one; and the race's own code is not changed by any of it.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RACE, addSheet, gradeOf, raceSheetText, recordReadings } from "../radar-v3/lib/race.js";
import { ARCHIVE, archiveBook, archiveBroken, archiveSummary, emptyArchive, runRecord, timingRows, timingTable } from "../radar-v3/lib/archive.js";
import { ARCHIVE_FILE, inputSnapshot, reproduce, runArchive } from "../scripts/radar-v3/archive.mjs";
import { openAny, sealStrong, stateKeys } from "../scripts/catalog/radar-state.mjs";

const sha = (t) => createHash("sha256").update(t).digest("hex");
const sheetOf = (d, picks) => { const s = { d, v: 2, picks }; s.sha = sha(raceSheetText(s)); return s; };
const pick = (side, id, base, early = true) => ({ side, id, name: `name ${id}`, key: `key ${id}`, base, early });
const D1 = "2026-12-05";
const first = () => sheetOf(D1, [pick("radar", "1001", 20), pick("rank", "1002", 50, false), { side: "doors", key: "moon lamp", name: "moon lamp", early: true }]);

test("a sheet enters once, later runs only add readings, and the archive keeps a sheet the race's window dropped", () => {
  let book = { sheets: [first()] };
  let { archive, report } = archiveBook(emptyArchive(), book, { now: "t1" });
  assert.deepEqual([report.newSheets, report.newReadings, report.conflicts], [1, 0, 0]);
  // Day 7: the store's reading arrives on its day for one pick.
  book = recordReadings(book, { 1001: 45 }, "2026-12-12");
  ({ archive, report } = archiveBook(archive, book, { now: "t2" }));
  assert.deepEqual([report.newSheets, report.newReadings, report.same, report.conflicts], [0, 1, 0, 0]);
  assert.deepEqual(archive.sheets[D1].picks[0].at[7], { d: "2026-12-12", orders: 45 });
  // The same book again changes nothing.
  ({ archive, report } = archiveBook(archive, book, { now: "t3" }));
  assert.deepEqual([report.newReadings, report.same], [0, 1]);
  // 61 days later the race's own book no longer holds the sheet (keepDays 60): the archive still does.
  const later = addSheet(book, sheetOf("2027-02-05", [pick("radar", "2001", 30)]));
  assert.equal(later.sheets.some((s) => s.d === D1), false, "the race dropped it, as its frozen rule says");
  ({ archive, report } = archiveBook(archive, later, { now: "t4" }));
  assert.deepEqual(Object.keys(archive.sheets).sort(), [D1, "2027-02-05"]);
  assert.deepEqual(archive.sheets[D1].picks[0].at[7], { d: "2026-12-12", orders: 45 });
  assert.deepEqual(archiveSummary(archive), { sheets: 2, firstDay: D1, lastDay: "2027-02-05", picks: 4, readings: 1, runs: 0, conflicts: 0 });
  assert.equal(RACE.keepDays, 60, "the frozen window itself is as it was");
});

test("a value already kept never changes: a differing reading, base or pick list is a conflict and the first stays", () => {
  const book = recordReadings({ sheets: [first()] }, { 1001: 45 }, "2026-12-12");
  const { archive } = archiveBook(emptyArchive(), book, { now: "t1" });
  const changed = JSON.parse(JSON.stringify(book));
  changed.sheets[0].picks[0].at[7].orders = 999;
  let r = archiveBook(archive, changed, { now: "t2" });
  assert.equal(r.report.conflicts, 1);
  assert.equal(r.archive.sheets[D1].picks[0].at[7].orders, 45);
  assert.deepEqual(r.archive.conflicts[0], { d: D1, pick: "radar|1001", field: "at", h: "7", what: "reading_differs", at: "t2" });
  const rebased = JSON.parse(JSON.stringify(book)); rebased.sheets[0].picks[0].base = 5;
  r = archiveBook(archive, rebased, { now: "t3" });
  assert.equal(r.archive.sheets[D1].picks[0].base, 20);
  assert.equal(r.archive.conflicts.at(-1).what, "base_or_early_differs");
  const fewer = JSON.parse(JSON.stringify(book)); fewer.sheets[0].picks.pop();
  r = archiveBook(archive, fewer, { now: "t4" });
  assert.equal(r.archive.sheets[D1].picks.length, 3);
  assert.equal(r.archive.conflicts.at(-1).what, "picks_differ");
  // The guard on the whole archive: anything lost or changed is named.
  assert.deepEqual(archiveBroken(archive, r.archive), []);
  const lost = JSON.parse(JSON.stringify(archive)); delete lost.sheets[D1];
  assert.deepEqual(archiveBroken(archive, lost), [`${D1}: sheet missing`]);
  const edited = JSON.parse(JSON.stringify(archive)); edited.sheets[D1].picks[0].at[7].orders = 46;
  assert.deepEqual(archiveBroken(archive, edited), [`${D1}: a reading changed`]);
  const resealed = JSON.parse(JSON.stringify(archive)); resealed.sheets[D1].sha = "0".repeat(64);
  assert.deepEqual(archiveBroken(archive, resealed), [`${D1}: fingerprint changed`]);
});

test("exact time: a reading on its day is apart from a late one, an unread one is unread, and the official grade is untouched", () => {
  let book = { sheets: [first()] };
  book = recordReadings(book, { 1001: 45, 1002: 51 }, "2026-12-08"); // day 3, on time
  book = recordReadings(book, { 1001: 45 }, "2026-12-14"); // day 7 read two days late (target 12.12)
  const { archive } = archiveBook(emptyArchive(), book);
  const rows = timingRows(archive, "2026-12-20", { horizons: RACE.horizons, slack: RACE.slack, line: RACE.line });
  const of = (id, h) => rows.find((r) => r.side === (id === "1001" ? "radar" : "rank") && r.h === h);
  assert.deepEqual([of("1001", 3).measurement_quality, of("1001", 3).measurement_delay, of("1001", 3).target_time, of("1001", 3).actual_measurement_time], ["ON_TIME", 0, "2026-12-08", "2026-12-08"]);
  assert.deepEqual([of("1001", 7).measurement_quality, of("1001", 7).measurement_delay, of("1001", 7).hit], ["LATE", 2, true]);
  assert.equal(of("1002", 7).measurement_quality, "UNREAD");
  assert.equal(of("1001", 14).measurement_quality, "WAITING");
  assert.equal(timingRows(archive, "2026-12-10").find((r) => r.h === 14).measurement_quality, "NOT_DUE");
  assert.equal(rows.some((r) => r.side === "doors"), false, "a door's name has no store reading to time");
  const t = timingTable(rows);
  assert.deepEqual([t[3].ON_TIME, t[3].hitsOnTime, t[7].LATE, t[7].hitsLate, t[7].delays[2], t[7].UNREAD], [2, 1, 1, 1, 1, 1]);
  // The research table agrees with the race's own grade on what a hit is, and changes none.
  const p = archive.sheets[D1].picks[0];
  assert.equal(gradeOf(p, D1, 7, "2026-12-20"), "HIT");
  assert.equal(gradeOf(archive.sheets[D1].picks[1], D1, 7, "2026-12-20"), "UNREAD");
});

test("a sealed sheet reproduces its fingerprint from its own text; one that does not is named", () => {
  const { archive } = archiveBook(emptyArchive(), { sheets: [first(), { d: "2026-12-04", v: 1, picks: [pick("rank", "9", 12)] }] });
  assert.deepEqual(reproduce(archive), { verified: 1, differs: [], noFingerprint: 1 });
  archive.sheets[D1].picks[0].base = 21;
  assert.deepEqual(reproduce(archive).differs, [D1]);
  const rec = runRecord({ day: D1, at: "t", code: "abc", inputs: { files: 3, sha256: "x" }, params: "p", sheet: first(), sheetSha: first().sha });
  assert.deepEqual([rec.output.reproduces, rec.output.timestamp_state, rec.candidate_universe_hash], [true, "HASH_CREATED", "NOT_RECORDED"]);
  assert.equal(runRecord({ day: D1, at: "t" }).output, "NO_SHEET_TODAY");
  assert.equal(runRecord({ day: D1, at: "t" }).code_version, "NOT_RECORDED");
});

// ── the runner, with a stand-in release ──
const ENV = { AUTOPILOT_SECRET: "machine-secret-for-tests-0123456789", GITHUB_REPOSITORY: "o/r", GH_TOKEN: "t", GITHUB_SHA: "c0ffee" };
function fakeRelease() {
  const files = new Map();
  let id = 1;
  const ids = new Map();
  const fetchImpl = async (url) => {
    if (url.includes("/releases/tags/")) return { status: 200, json: async () => ({ assets: [...files].map(([name, buf]) => ({ name, id: ids.get(name), size: buf.length, digest: `sha256:${sha(buf)}` })) }) };
    const m = /assets\/(\d+)$/.exec(url);
    const name = [...ids].find(([, v]) => v === Number(m[1]))?.[0];
    return { status: 200, arrayBuffer: async () => files.get(name) };
  };
  const upload = (file) => { const name = file.split("/").pop(); files.set(name, readFileSync(file)); ids.set(name, (id += 1)); };
  return { files, fetchImpl, upload, cut: (name) => files.set(name, files.get(name).subarray(0, 40)) };
}
const outWith = (book) => {
  const out = mkdtempSync(join(tmpdir(), "arch-out-"));
  writeFileSync(join(out, "hunter.enc"), sealStrong({ "hunter.json": JSON.stringify({ v: 1, sheets: [], runs: [], race: book }) }, stateKeys(ENV)[0].key));
  return out;
};
const inDir = () => { const d = mkdtempSync(join(tmpdir(), "arch-in-")); writeFileSync(join(d, "items.json"), "{}"); writeFileSync(join(d, "fresh.json"), "{}"); return d; };

test("the runner: kept encrypted, read back, the replaced copy beside it, counts only in the log, and never an empty archive over a real one", async () => {
  const rel = fakeRelease();
  const logs = [];
  const go = (book, extra = {}) => runArchive({ dir: inDir(), out: outWith(book), env: ENV, log: (l) => logs.push(l), fetchImpl: rel.fetchImpl, upload: rel.upload, now: "2026-12-14T10:00:00.000Z", ...extra });
  let book = { sheets: [first()] };
  const r1 = await go(book);
  assert.deepEqual([r1.summary.sheets, r1.summary.runs, r1.report.newSheets], [1, 1, 1]);
  assert.ok(rel.files.has(ARCHIVE_FILE) && !rel.files.has("decisions.prev.enc"));
  assert.ok(!rel.files.get(ARCHIVE_FILE).toString("latin1").includes("moon lamp"), "the file is encrypted");
  const firstBytes = rel.files.get(ARCHIVE_FILE);
  book = recordReadings(book, { 1001: 45 }, "2026-12-12");
  const r2 = await go(book);
  assert.deepEqual([r2.report.newReadings, r2.summary.runs], [1, 2]);
  assert.ok(rel.files.get("decisions.prev.enc").equals(firstBytes), "the copy it replaced is kept, byte for byte");
  const kept = JSON.parse(openAny(rel.files.get(ARCHIVE_FILE), stateKeys(ENV)).files["decisions.json"]);
  assert.equal(kept.version, ARCHIVE.version);
  assert.deepEqual([kept.runs[1].code_version, kept.runs[1].input_snapshot.files, kept.runs[1].parameters_hash.length], ["c0ffee", 2, 64]);
  assert.doesNotMatch(logs.join("\n"), /moon lamp|name 1001|key 1001/, "counts only in the log");
  assert.ok(logs.some((l) => /exact time at 7 days: read on the target day 1 \(hits 1\)/.test(l)));
  assert.ok(logs.some((l) => /1 sealed sheets reproduce their fingerprint/.test(l)));
  // A dry run uploads nothing.
  const before = [...rel.files.keys()].sort().join();
  const dry = await go(book, { dry: true });
  assert.equal(dry.dry, true);
  assert.equal([...rel.files.keys()].sort().join(), before);
  // An archive that exists and cannot be read whole stops the step: nothing is written in its place.
  rel.cut(ARCHIVE_FILE);
  const cutBytes = rel.files.get(ARCHIVE_FILE);
  await assert.rejects(() => go(book), /exists and could not be read whole|unsupported|decrypt|auth|bad|tag/i);
  assert.ok(rel.files.get(ARCHIVE_FILE).equals(cutBytes), "the damaged file was not replaced by an empty archive");
  // No hunter state this run: nothing to archive, and nothing is written.
  const empty = mkdtempSync(join(tmpdir(), "arch-none-"));
  assert.deepEqual(await runArchive({ dir: inDir(), out: empty, env: ENV, log: () => {}, fetchImpl: rel.fetchImpl, upload: rel.upload }), { ok: true, skipped: "NO_STATE" });
  assert.equal(inputSnapshot(inDir()).files, 2);
});

test("beside the race, never inside it: the race's code is untouched and the archive reads it only", () => {
  const lib = readFileSync("radar-v3/lib/archive.js", "utf8");
  assert.doesNotMatch(lib, /from "node:|fetch\(/, "the core is pure");
  const runner = readFileSync("scripts/radar-v3/archive.mjs", "utf8");
  assert.doesNotMatch(runner, /writeFileSync\(join\(out, "hunter\.enc"\)|addSheet\(|recordReadings\(|recordWorld\(/, "it never writes the hunter's state or the race's book");
  for (const f of ["radar-v3/lib/race.js", "scripts/radar-v3/race.mjs", "scripts/radar-v3/run.mjs"]) assert.doesNotMatch(readFileSync(f, "utf8"), /archive\.(js|mjs)/, `${f} does not load the archive`);
  const wf = readFileSync(".github/workflows/radar-v3.yml", "utf8");
  const step = wf.slice(wf.indexOf("- name: The decision archive"), wf.indexOf("- name: The morning's business result"));
  assert.ok(step.includes("continue-on-error: true") && step.includes("node scripts/radar-v3/archive.mjs hunter-in hunter-out"));
  assert.ok(wf.indexOf("- name: Keep (encrypted files only)") < wf.indexOf("- name: The decision archive"), "after the hunt kept its own state");
  assert.ok(existsSync("radar-v3/lib/archive.js"));
});
