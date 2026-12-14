// 🪞 The second home of the radars' memory (supabase/ops/mirror/core.js, index.ts, supabase/ops/mirror.sql; the
// owner, 5.12: "there is no such thing as dependency"). Each radar's whole memory is one encrypted file on a GitHub
// release; the mirror keeps checked copies in the site's own database's private bucket. These tests pin that it copies
// only those files, only from their public GitHub address, checks GitHub's own SHA-256, keeps a bounded set of copies,
// holds no secret, and touches nothing of the radars.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { MIRROR, checkRequest, copyFolder, hex, isListed, manifestOf, partPlan, readBackOk, retention, sourceUrl } from "../supabase/ops/mirror/core.js";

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

// 14.12: the owner's control view shows the second home. The tick writes one summary row into the site's key
// store; the key is server-only (on no browser allowlist) and holds file names, times and sizes, never a secret.
test("the tick reports the second home to the control view: a summary of names, times and sizes in a server-only key", () => {
  assert.match(sql, /insert into public\.kv \(key, value\) values \('ops:mirror:status', jsonb_build_object\(/);
  assert.match(sql, /on conflict \(key\) do update set value = excluded\.value, updated_at = now\(\);/);
  const handler = readFileSync(new URL("../api/_utils/keysHandler.mjs", import.meta.url), "utf8");
  assert.match(handler, /export const MIRROR_STATUS_KEY = "ops:mirror:status";/);
  const lockdown = readFileSync(new URL("../supabase/migrations/20260928000000_kv_lockdown.sql", import.meta.url), "utf8");
  assert.doesNotMatch(lockdown, /ops:mirror|ops:hunter/);
  const policy = readFileSync(new URL("../api/_utils/storeWritePolicy.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(policy, /ops:mirror|ops:hunter/);
});
