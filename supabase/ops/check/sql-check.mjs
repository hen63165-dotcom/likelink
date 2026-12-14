// 🧪 The operations SQL, run for real on a local, throwaway Postgres (never the site's database):
//   node supabase/ops/check/sql-check.mjs            (needs a local server; `psql` as the postgres user)
// It builds an empty database with stand-ins for the hosted pieces (pg_net's response table, Vault, pg_cron),
// loads the functions exactly as the repository's .sql files define them, plays the cases the owner named, and
// feeds the function's own output to the same judge the control view uses. Prints PASS/FAIL lines; exit 1 on a fail.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mirrorHealth } from "../mirror/health.js";

const DB = "ops_sql_check";
const psql = (sql, db = DB) => execFileSync("su", ["postgres", "-c", `psql -X -q -t -A -v ON_ERROR_STOP=1 -d ${db}`], { input: sql, encoding: "utf8" });
const fn = (file, name) => { const m = new RegExp(`create or replace function public\\.${name}\\(\\)[\\s\\S]*?\\n\\$\\$;`).exec(readFileSync(file, "utf8")); if (!m) throw new Error(`no ${name}`); return m[0]; };
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? ` · ${extra}` : ""}`); if (!ok) failed++; };

psql(`drop database if exists ${DB}; create database ${DB};`, "postgres");
psql(`
create schema net; create schema vault; create schema cron;
create table net._http_response (id bigint primary key, status_code int, content text, timed_out boolean, error_msg text, created timestamptz default now());
create sequence net.req_seq start 1000;
create table net.sent (id bigint, kind text, url text, body jsonb);
create function net.http_get(url text, headers jsonb default '{}', timeout_milliseconds int default 1000) returns bigint language plpgsql as $f$ declare i bigint := nextval('net.req_seq'); begin insert into net.sent values (i, 'get', url, null); return i; end $f$;
create function net.http_post(url text, body jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 1000) returns bigint language plpgsql as $f$ declare i bigint := nextval('net.req_seq'); begin insert into net.sent values (i, 'post', url, body); return i; end $f$;
create table vault.decrypted_secrets (name text, decrypted_secret text, created_at timestamptz default now());
insert into vault.decrypted_secrets values ('gh_actions_dispatch', 'x-local-stand-in-token-0000000000'), ('ops_mirror_cron', 'y-local-stand-in');
create table public.kv (key text primary key, value text, updated_at timestamptz default now());
create table public.ops_mirror (id bigserial primary key, at timestamptz not null default now(), step text not null, tag text, name text, digest text, size bigint, path text, parts int, ok boolean, detail jsonb not null default '{}'::jsonb);
create table public.ops_hunter_recover (id bigserial primary key, at timestamptz not null default now(), kind text not null, detail jsonb not null default '{}'::jsonb);
`);
psql(fn("supabase/ops/mirror.sql", "ops_mirror_tick"));
psql(fn("supabase/ops/mirror_report.sql", "ops_mirror_report"));

const d = (n) => `sha256:${String(n).padStart(64, "0")}`;
const asset = (name, n, hoursOld = 30) => ({ name, digest: d(n), size: 1000 + n, updated_at: new Date(Date.now() - hoursOld * 3_600_000).toISOString() });
const report = () => { psql("select public.ops_mirror_report();"); return JSON.parse(psql("select value from public.kv where key = 'ops:mirror:status';")); };
const reset = () => psql("truncate public.ops_mirror, net._http_response, public.kv;");
const ask = (reqs, minutesAgo = 15) => psql(`insert into public.ops_mirror (step, at, detail) values ('ask', now() - interval '${minutesAgo} minutes', '${JSON.stringify({ reqs })}');`);
const resp = (id, status, content, timedOut = false) => psql(`insert into net._http_response (id, status_code, content, timed_out) values (${id}, ${status === null ? "null" : status}, ${content === null ? "null" : `'${JSON.stringify(content).replace(/'/g, "''")}'`}, ${timedOut});`);
const copy = (tag, a, ok = true) => psql(`insert into public.ops_mirror (step, tag, name, digest, size, ok, at) values ('copy', '${tag}', '${a.name}', '${a.digest}', ${a.size}, ${ok}, now() - interval '20 hours');`);

// Case 1 — the owner's case: ten files expected, eight copied, two never started, zero failed copies.
const mem = [asset("index.enc", 1), ...["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].map((m, i) => asset(`${m}.enc`, 10 + i))];
const radar = [asset("state.enc", 2)], v2 = [asset("state-v2.enc", 3)], v3 = [asset("hunter.enc", 4)];
reset();
ask({ radar: 1, "radar-v2": 2, "radar-v3": 3, "product-memory": 4 });
resp(1, 200, { assets: [...radar, { name: "board-public.json", digest: d(99), size: 5, updated_at: "2026-12-14T00:00:00Z" }] });
resp(2, 200, { assets: v2 }); resp(3, 200, { assets: v3 });
resp(4, 200, { assets: mem.slice(0, 7) });
// expected: 1 + 1 + 1 + 7 = 10; copied: radar, v2, v3 and five of the memory's seven = 8.
for (const [t, list] of [["radar", radar], ["radar-v2", v2], ["radar-v3", v3], ["product-memory", mem.slice(0, 5)]]) for (const a of list) copy(t, a);
let s = report();
let h = mirrorHealth({ status: s });
check("10 expected, 8 copied, 2 never started, 0 failed → the report is fresh AND the set is INCOMPLETE", h.report.state === "FRESH" && h.completeness.state === "INCOMPLETE" && h.completeness.expected === 10 && h.completeness.copied === 8 && h.completeness.missing.length === 2 && h.completeness.missing.every((m) => m.why === "NOT_STARTED") && s.failed24h === 0, `expected ${h.completeness.expected} copied ${h.completeness.copied} missing ${h.completeness.missing.map((m) => m.name).join(",")}`);
check("only the listed files are expected (the radar's public board is not)", !h.completeness.files.some((f) => f.name === "board-public.json"));

// Case 2 — the listings fail in every way: no answer, a time-out, a refusal, a body that is not a listing.
reset();
ask({ radar: 11, "radar-v2": 12, "radar-v3": 13, "product-memory": 14 });
resp(12, null, null, true); resp(13, 403, { message: "rate limit" }); resp(14, 200, { message: "not a listing" });
s = report(); h = mirrorHealth({ status: s });
const st = Object.fromEntries(s.listings.map((l) => [l.tag, l.state]));
check("a listing with no answer, a time-out, a refusal and a wrong body are each named", st.radar === "NO_RESPONSE" && st["radar-v2"] === "TIMED_OUT" && st["radar-v3"] === "HTTP_ERROR" && st["product-memory"] === "BAD_BODY", JSON.stringify(st));
check("…and completeness is UNKNOWN, never complete", h.completeness.state === "UNKNOWN" && h.source.state === "PARTLY_UNREAD");

// Case 3 — every listing answers, with no file at all: an empty list is not a success.
reset();
ask({ radar: 21, "radar-v2": 22, "radar-v3": 23, "product-memory": 24 });
for (const i of [21, 22, 23, 24]) resp(i, 200, { assets: [] });
s = report(); h = mirrorHealth({ status: s });
check("an empty list is EMPTY and raises attention", h.completeness.state === "EMPTY" && h.attention.some((a) => a.startsWith("backups_empty")) && h.attention.filter((a) => a.startsWith("backups_source_empty")).length === 4);

// Case 4 — a call was sent and never finished; another copy failed.
reset();
ask({ radar: 31, "radar-v2": 32, "radar-v3": 33, "product-memory": 34 });
resp(31, 200, { assets: radar }); resp(32, 200, { assets: v2 }); resp(33, 200, { assets: v3 }); resp(34, 200, { assets: mem.slice(0, 2) });
copy("radar", radar[0]); copy("radar-v3", v3[0]); copy("product-memory", mem[0]);
psql(`insert into public.ops_mirror (step, tag, name, digest, size, at) values ('call', 'radar-v2', 'state-v2.enc', '${v2[0].digest}', 1, now() - interval '50 minutes');`);
copy("product-memory", mem[1], false);
s = report(); h = mirrorHealth({ status: s });
const why = Object.fromEntries(h.completeness.missing.map((m) => [m.name, m.why]));
check("a call that never finished and a failed copy are both missing, each with its reason", why["state-v2.enc"] === "CALLED_NOT_FINISHED" && why["2026-05.enc"] === "COPY_FAILED" && h.completeness.state === "INCOMPLETE", JSON.stringify(why));

// Case 5 — everything copied: COMPLETE, and no limit on the count (60 month files).
reset();
const many = [asset("index.enc", 1), ...Array.from({ length: 60 }, (_, i) => asset(`${2026 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}.enc`, 100 + i))];
ask({ radar: 41, "radar-v2": 42, "radar-v3": 43, "product-memory": 44 });
resp(41, 200, { assets: radar }); resp(42, 200, { assets: v2 }); resp(43, 200, { assets: v3 }); resp(44, 200, { assets: many });
for (const [t, list] of [["radar", radar], ["radar-v2", v2], ["radar-v3", v3], ["product-memory", many]]) for (const a of list) copy(t, a);
s = report(); h = mirrorHealth({ status: s });
check("64 files, all copied → COMPLETE with all 64 judged (no 40-file cut)", h.completeness.state === "COMPLETE" && h.completeness.expected === 64 && h.completeness.copied === 64 && h.copies.files.length === 64);

// Case 6 — the copy job stopped asking: the report itself is fresh, the source is NOT_READ.
reset();
ask({ radar: 51 }, 400);
s = report(); h = mirrorHealth({ status: s });
check("a copy job that stopped asking is seen (fresh report, source NOT_READ, completeness UNKNOWN)", h.report.state === "FRESH" && h.source.state === "NOT_READ" && h.completeness.state === "UNKNOWN");

// Case 7 — the report cannot touch the copy job: with the summary table gone the report fails and the tick still runs.
reset();
ask({ radar: 61, "radar-v2": 62, "radar-v3": 63, "product-memory": 64 }, 20);
resp(61, 200, { assets: radar }); resp(62, 200, { assets: v2 }); resp(63, 200, { assets: v3 }); resp(64, 200, { assets: mem.slice(0, 2) });
psql("alter table public.kv rename to kv_gone;");
let reportFailed = false;
try { psql("select public.ops_mirror_report();"); } catch { reportFailed = true; }
const tick = psql("select public.ops_mirror_tick();").trim();
const calls = Number(psql("select count(*) from public.ops_mirror where step = 'call';").trim());
psql("alter table public.kv_gone rename to kv;");
check("with the summary's table gone the report fails and the copy job still makes its calls", reportFailed && tick === "5 call(s)" && calls === 5, `tick: ${tick}`);
check("the copy job writes nothing to the summary (kv untouched by the tick)", psql("select count(*) from public.kv;").trim() === "0");

export const helpers = { psql, fn, check, DB };
if (process.argv[1]?.endsWith("sql-check.mjs")) {
  const more = await import("./sql-check-hunter.mjs").catch(() => null);
  if (more?.run) failed += more.run({ psql, fn, check: (n, ok, e) => { check(n, ok, e); return ok; } }) || 0;
  psql(`drop database if exists ${DB};`, "postgres");
  console.log(failed ? `\n${failed} FAILED` : "\nall passed");
  process.exit(failed ? 1 : 0);
}
