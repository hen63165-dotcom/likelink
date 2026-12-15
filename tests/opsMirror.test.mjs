// 🪞 The second home of the radars' memory (supabase/ops/mirror/core.js, index.ts, supabase/ops/mirror.sql; the
// owner, 5.12: "there is no such thing as dependency"). Each radar's whole memory is one encrypted file on a GitHub
// release; the mirror keeps checked copies in the site's own database's private bucket. These tests pin that it copies
// only those files, only from their public GitHub address, checks GitHub's own SHA-256, keeps a bounded set of copies,
// holds no secret, and touches nothing of the radars.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { MIRROR, checkRequest, completeStamps, copyFolder, hex, isListed, manifestOf, partPlan, readBackOk, retention, sourceUrl } from "../supabase/ops/mirror/core.js";

const sql = readFileSync(new URL("../supabase/ops/mirror.sql", import.meta.url), "utf8");
const fn = readFileSync(new URL("../supabase/ops/mirror/index.ts", import.meta.url), "utf8");
const D = `sha256:${"ab".repeat(32)}`;

// 14.12: the list grew on purpose (the owner's memory directive: a second independent home for the product memory
// and for the hunter's permanent decision archive). It is still a closed list: exact names, and one pattern.
test("only the listed memory files, from their own public GitHub address, with GitHub's digest", () => {
  assert.deepEqual(MIRROR.files.map((f) => `${f.tag}/${f.name || f.pattern}`), ["radar/state.enc", "radar-v2/state-v2.enc", "radar-v3/hunter.enc", "radar-v3/decisions.enc", "product-memory/index.enc", "product-memory/^\\d{4}-(0[1-9]|1[0-2])\\.enc$"]);
  for (const [tag, name] of [["radar-v3", "decisions.enc"], ["product-memory", "index.enc"], ["product-memory", "2026-11.enc"], ["product-memory", "2027-01.enc"]]) {
    assert.equal(isListed(tag, name), true, `${tag}/${name}`);
    assert.equal(checkRequest({ tag, name, digest: D, size: 10, updated: "2026-12-14T00:00:00Z" }).url, sourceUrl(tag, name));
  }
  // The leftovers of a replace, another release's file of the same name, a 13th month and a path are refused.
  for (const [tag, name] of [["product-memory", "2026-12.prev.enc"], ["product-memory", "index.prev.enc"], ["radar-v3", "decisions.prev.enc"], ["radar", "2026-11.enc"], ["radar", "decisions.enc"], ["product-memory", "2026-13.enc"], ["product-memory", "x/2026-11.enc"], ["radar-v3", "view.enc"], ["product-memory", undefined]]) assert.equal(isListed(tag, name), false, `${tag}/${name}`);
  // The database's own list is the same list: every listed file passes its release's pattern, the leftovers fail.
  const listed = JSON.parse(/listed constant jsonb := '(\{[^']+\})'::jsonb;/.exec(sql)[1]);
  assert.deepEqual(Object.keys(listed).sort(), [...MIRROR.tags].sort());
  for (const [tag, name, want] of [["radar", "state.enc", true], ["radar-v2", "state-v2.enc", true], ["radar-v3", "hunter.enc", true], ["radar-v3", "decisions.enc", true], ["product-memory", "index.enc", true], ["product-memory", "2026-12.enc", true], ["product-memory", "2026-12.prev.enc", false], ["radar-v3", "hunter.prev.enc", false], ["radar-v3", "view.enc", false], ["radar", "board-public.json", false]]) {
    assert.equal(new RegExp(listed[tag]).test(name), want, `sql ${tag}/${name}`);
    assert.equal(isListed(tag, name), want);
  }
  assert.match(sql, /exit when calls >= max_calls;/);
  const ok = checkRequest({ tag: "radar", name: "state.enc", digest: D, size: 39_443_654, updated: "2026-12-05T06:21:48Z" });
  assert.equal(ok.ok, true);
  assert.equal(ok.url, "https://github.com/hen63165-dotcom/likelink/releases/download/radar/state.enc");
  assert.equal(sourceUrl("radar-v3", "hunter.enc"), "https://github.com/hen63165-dotcom/likelink/releases/download/radar-v3/hunter.enc");
  // Anything else is refused before a byte is fetched.
  assert.equal(checkRequest({ tag: "radar", name: "board-public.json", digest: D, size: 10, updated: "2026-12-05T00:00:00Z" }).why, "not_listed");
  assert.equal(checkRequest({ tag: "radar", name: "../state.enc", digest: D, size: 10, updated: "2026-12-05T00:00:00Z" }).why, "not_listed");
  assert.equal(checkRequest({ tag: "radar", name: "state.enc", digest: "sha256:xyz", size: 10, updated: "2026-12-05T00:00:00Z" }).why, "bad_digest");
  assert.equal(checkRequest({ tag: "radar", name: "state.enc", digest: D, size: MIRROR.maxBytes + 1, updated: "2026-12-05T00:00:00Z" }).why, "bad_size");
  assert.equal(checkRequest({ tag: "radar", name: "state.enc", digest: D, size: 10, updated: "soon" }).why, "bad_updated");
  // The request carries no address of its own: the function builds it.
  assert.equal(checkRequest({ tag: "radar", name: "state.enc", digest: D, size: 10, updated: "2026-12-05T00:00:00Z", url: "https://evil.example/x" }).url, sourceUrl("radar", "state.enc"));
});

test("a copy is cut into parts under the upload limit, described by a manifest a person can restore from, and read back", async () => {
  const size = 2 * MIRROR.partBytes + 123;
  const parts = partPlan(size);
  assert.deepEqual(parts.map((p) => [p.name, p.end - p.start]), [["part-01", MIRROR.partBytes], ["part-02", MIRROR.partBytes], ["part-03", 123]]);
  assert.ok(MIRROR.partBytes < 50 * 1024 * 1024, "every part under the project's 50 MB a file");
  const req = checkRequest({ tag: "radar", name: "state.enc", digest: D, size, updated: "2026-12-05T06:21:48Z" });
  assert.equal(copyFolder(req), "radar/state.enc/20261205T0621Z-abababababab");
  const m = manifestOf(req, parts.map((p) => ({ name: p.name, size: p.end - p.start, sha256: "00" })), { at: "2026-12-05T07:35:00Z" });
  assert.equal(m.githubDigest, D);
  const listed = [...m.parts.map((p) => ({ name: p.name, metadata: { size: p.size } })), { name: "manifest.json", metadata: { size: 900 } }];
  assert.equal(readBackOk(m, listed), true);
  assert.equal(readBackOk(m, listed.slice(1)), false, "a missing part fails the read-back");
  assert.equal(readBackOk(m, listed.map((o) => (o.name === "part-03" ? { ...o, metadata: { size: 122 } } : o))), false, "a short part fails it");
  // The digest the server computes is the same SHA-256 GitHub reports.
  const bytes = new TextEncoder().encode("sealed bytes");
  assert.equal(hex(await crypto.subtle.digest("SHA-256", bytes)), createHash("sha256").update(bytes).digest("hex"));
});

test("retention keeps the newest copies and one a week, and never touches a folder that is not a copy", () => {
  const stamps = ["20261205T0621Z-aaaaaaaaaaaa", "20261204T0621Z-bbbbbbbbbbbb", "20261203T0602Z-cccccccccccc", "20261202T0053Z-dddddddddddd",
    "20261128T1457Z-eeeeeeeeeeee", "20261121T1406Z-ffffffffffff", "20261114T1000Z-111111111111", "20261107T1000Z-222222222222", "notes"];
  const { keep, drop } = retention(stamps);
  assert.deepEqual(keep.slice(0, 3), ["20261205T0621Z-aaaaaaaaaaaa", "20261204T0621Z-bbbbbbbbbbbb", "20261203T0602Z-cccccccccccc"]);
  assert.ok(keep.includes("20261128T1457Z-eeeeeeeeeeee") && keep.includes("20261121T1406Z-ffffffffffff"), "a copy from each of the last weeks");
  assert.ok(drop.includes("20261107T1000Z-222222222222"), "older weeks leave");
  assert.ok(!drop.includes("notes") && !keep.includes("notes"));
  assert.equal(keep.length + drop.length, stamps.length - 1);
  // Bounded: the bucket can never hold more than this many copies of one file.
  assert.ok(keep.length <= MIRROR.keepNewest + MIRROR.keepWeeks);
});

test("the SQL lives outside migrations, holds no secret, closes everything to visitors and asks only its fixed doors", () => {
  assert.equal(existsSync(new URL("../supabase/migrations/mirror.sql", import.meta.url)), false);
  assert.doesNotMatch(sql + fn, /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|eyJ[A-Za-z0-9_-]{20,}/);
  assert.match(sql, /insert into storage\.buckets \(id, name, public, file_size_limit, allowed_mime_types\)\nvalues \('ops-mirror', 'ops-mirror', false,/);
  assert.doesNotMatch(sql, /create policy/i);
  assert.match(sql, /revoke all on table public\.ops_mirror from public, anon, authenticated;/);
  assert.match(sql, /revoke all on table public\.ops_mirror_conf from public, anon, authenticated;/);
  assert.match(sql, /revoke all on function public\.ops_mirror_tick\(\) from public, anon, authenticated;/);
  assert.match(sql, /api constant text := 'https:\/\/api\.github\.com\/repos\/hen63165-dotcom\/likelink\/releases\/tags\/';/);
  assert.match(sql, /fn constant text := 'https:\/\/vjitiuirqfysexsxdxqx\.supabase\.co\/functions\/v1\/ops-mirror';/);
  assert.doesNotMatch(sql, /dispatches|\/cancel|method := 'DELETE'|net\.http_delete/, "it never starts, stops or deletes anything on GitHub");
  // The function stores only its own bucket and refuses an unknown caller like an unknown address.
  assert.match(fn, /storage\/v1\/object\/\$\{MIRROR\.bucket\}/);
  assert.match(fn, /return notFound\(\);/);
  assert.doesNotMatch(fn, /api\.github\.com|releases\/assets|contents\//, "it never writes to GitHub");
  // A failure answers a fixed code; an error's own text goes only to the private log (CodeQL, 5.12).
  assert.doesNotMatch(fn, /return json\(\{ ok: false, why \}/);
  assert.match(fn, /why: "copy_failed" \}, 502\)/);
  assert.match(fn, /why: "drill_failed" \}, 502\)/);
});

// 14.12 (evening; the owner over an outside audit): the report is its own function and its own cron job. The copy
// job is the function that runs in production since 14.12 13:25 UTC (md5 of its body read from the database:
// 5470de72e1916ec99666fe4a0ab0ad19) and writes nothing to the summary, so a failed report can never cancel a copy.
// Changed expectation: the test before this one asked for the summary INSIDE the tick; that was the design the
// audit found unsafe, and it never reached the database.
const reportSql = readFileSync(new URL("../supabase/ops/mirror_report.sql", import.meta.url), "utf8");
const bodyOf = (text, name) => new RegExp(`function public\\.${name}\\(\\)[\\s\\S]*?as \\$\\$([\\s\\S]*?)\\$\\$;`).exec(text)[1];
test("the copy job is exactly the function that runs in production, and it never writes the summary", () => {
  const tick = bodyOf(sql, "ops_mirror_tick");
  assert.equal(createHash("md5").update(tick).digest("hex"), "5470de72e1916ec99666fe4a0ab0ad19");
  assert.doesNotMatch(tick, /public\.kv|ops:mirror:status/);
});

test("the report is a separate function and job: it reads, writes one server-only summary row, and touches nothing else", () => {
  const rep = bodyOf(reportSql, "ops_mirror_report");
  assert.match(reportSql, /cron\.schedule\('ops-mirror-report', '50 \* \* \* \*', 'select public\.ops_mirror_report\(\)'\)/);
  assert.match(rep, /insert into public\.kv \(key, value\) values \('ops:mirror:status', jsonb_build_object\(/);
  // It copies nothing, calls nothing, asks nothing and deletes nothing.
  assert.doesNotMatch(rep, /net\.http_(get|post)|delete from|update public\.ops_mirror|insert into public\.ops_mirror/);
  // Every way a listing can fail is named; none is read as "no files".
  for (const st of ["NOT_ASKED", "NO_RESPONSE", "TIMED_OUT", "HTTP_ERROR", "BAD_BODY", "ERROR"]) assert.match(rep, new RegExp(`'${st}'`));
  // No cut on the number of files.
  assert.doesNotMatch(rep, /limit \d{2,}/);
  // The same list of files in the copy job, the report and core.js.
  const listed = (t) => /listed constant jsonb := '(.*)'::jsonb;/.exec(t)[1];
  assert.equal(listed(rep), listed(bodyOf(sql, "ops_mirror_tick")));
  // The back-out is written beside it and loses no data.
  assert.match(reportSql, /Back out, with no data lost:[\s\S]*cron\.unschedule[\s\S]*drop function if exists public\.ops_mirror_report\(\)/);
  const handler = readFileSync(new URL("../api/_utils/keysHandler.mjs", import.meta.url), "utf8");
  assert.match(handler, /export const MIRROR_STATUS_KEY = "ops:mirror:status";/);
  const lockdown = readFileSync(new URL("../supabase/migrations/20260928000000_kv_lockdown.sql", import.meta.url), "utf8");
  assert.doesNotMatch(lockdown, /ops:mirror|ops:hunter|ops:restore/);
  const policy = readFileSync(new URL("../api/_utils/storeWritePolicy.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(policy, /ops:mirror|ops:hunter|ops:restore/);
});

// Changed 14.12 (late): the read for the restore drill is its own function (read.ts → `ops-restore-read`), so the
// copy worker stays exactly the code that runs since 13:25 UTC and a fault in the read can never stop a backup.
test("the restore drill's read is its own function: the machine secret only, a read only, and the copy worker untouched", () => {
  const read = readFileSync(new URL("../supabase/ops/mirror/read.ts", import.meta.url), "utf8");
  assert.match(read, /if \(req\.method !== "POST" \|\| !URL_ \|\| !KEY \|\| !\(await machine\(req\)\)\) return notFound\(\);/);
  assert.match(read, /expiresIn: 600/);
  assert.doesNotMatch(read, /x-upsert|method: "DELETE"|rest\/v1\/ops_mirror|githubusercontent|releases\/download/, "it writes nothing and downloads nothing");
  const worker = readFileSync(new URL("../supabase/ops/mirror/index.ts", import.meta.url), "utf8");
  assert.doesNotMatch(worker, /AUTOPILOT_SECRET|fetchCopy/);
  // Changed 15.12 (the owner: "build everything… then merge and connect"): the worker's retention and drill now
  // count only finished copies (a cut mid-write never pushes a good copy out); deployed as ops-mirror v4.
  assert.equal(createHash("sha256").update(worker).digest("hex"), "c5924efae3981cd1d0a2afe66e28b5909a67bfa64ff0edbec753f468d8ae8e93");
});

// 15.12, faults the copy worker can meet: a write cut in the middle, and two runs at once.
test("a write cut in the middle is never a copy: it neither displaces good copies nor gets deleted", () => {
  const req = checkRequest({ tag: "radar", name: "state.enc", digest: `sha256:${"a".repeat(64)}`, size: 45 * 1024 * 1024, updated: "2026-12-15T05:40:00Z" });
  const plan = partPlan(req.size);
  // Cut after the first two parts: no manifest, and the read-back refuses it.
  const stored = plan.slice(0, 2).map((p) => ({ name: p.name, metadata: { size: p.end - p.start } }));
  const m = manifestOf(req, plan.map((p) => ({ name: p.name, size: p.end - p.start, sha256: "x" })));
  assert.equal(readBackOk(m, stored), false);
  const good = ["20261210T0600Z-111111111111", "20261211T0600Z-222222222222", "20261212T0600Z-333333333333"];
  const cut = ["20261213T0600Z-444444444444", "20261214T0600Z-555555555555", "20261215T0600Z-666666666666"];
  const folders = Object.fromEntries([...good.map((s) => [s, [{ name: "part-01" }, { name: "manifest.json" }]]), ...cut.map((s) => [s, [{ name: "part-01" }]])]);
  const done = completeStamps(folders);
  assert.deepEqual(done.sort(), [...good].sort());
  const r = retention([...good, ...cut], { complete: done });
  assert.deepEqual(r.keep, [...good].reverse(), "three cut writes leave every good copy kept");
  assert.deepEqual(r.drop, []);
  assert.deepEqual(r.partial, [...cut].reverse(), "named, never deleted");
  // Before the fix the three cut folders took the three newest places and a good copy of the same week left.
  assert.ok(retention([...good, ...cut]).keep.slice(0, 3).every((s) => cut.includes(s)));
  // A restore takes the newest FINISHED copy.
  assert.equal(r.keep[0], "20261212T0600Z-333333333333");
});

test("two runs on the same file write the same folder with the same parts, so the second only rewrites equal bytes", () => {
  const body = { tag: "radar-v2", name: "state-v2.enc", digest: `sha256:${"b".repeat(64)}`, size: 5_650_583, updated: "2026-12-15T06:00:00Z" };
  const a = checkRequest(body), b = checkRequest({ ...body });
  assert.equal(copyFolder(a), copyFolder(b));
  assert.deepEqual(partPlan(a.size), partPlan(b.size));
  // A run that is still writing (no manifest yet) is not a copy for the other run's retention, so it is never deleted under it.
  const writing = copyFolder(a).split("/").pop();
  const r = retention(["20261201T0600Z-777777777777", writing], { complete: ["20261201T0600Z-777777777777"] });
  assert.ok(!r.drop.includes(writing) && r.partial.includes(writing));
  // A folder that could not be listed counts as unfinished, never as a copy.
  assert.deepEqual(completeStamps({ [writing]: [] }), []);
});
