// 🗄️ V2's tables (radar-v2/supabase/v2_tables.sql) on a real Postgres, when one is on this machine
// (skipped otherwise, never faked): every table has RLS, the proof tables refuse UPDATE/DELETE/TRUNCATE
// for every role, anonymous visitors read the ledger only, a signed-in user sees only her own
// workspace, and nothing outside v2_* is touched. The file stays outside supabase/migrations/.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const SQL = "radar-v2/supabase/v2_tables.sql";
const DB = `v2test_${process.pid}`;
const psqlOk = (() => { try { return spawnSync("pg_isready", [], { encoding: "utf8" }).status === 0 && spawnSync("su", ["postgres", "-c", "psql -tAc 'select 1'"], { encoding: "utf8" }).stdout.trim() === "1"; } catch { return false; } })();
const sql = (q, { db = DB, role = null, uid = null, fail = false } = {}) => {
  const pre = role ? `set role ${role}; ${uid ? `set request.jwt.claim.sub = '${uid}';` : ""}` : "";
  const r = spawnSync("su", ["postgres", "-c", `psql -q -v ON_ERROR_STOP=1 -tA -d ${db}`], { input: `${pre}${q}`, encoding: "utf8" });
  if (fail) return r.status !== 0 ? (r.stderr || "error") : null;
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
};

test("the file stays outside supabase/migrations/ (that folder deploys to production on push)", () => {
  assert.ok(existsSync(SQL));
  assert.ok(!existsSync("supabase/migrations/v2_tables.sql"));
  const text = readFileSync(SQL, "utf8");
  for (const m of text.matchAll(/create table public\.(\w+)/g)) assert.match(m[1], /^v2_/, `${m[1]} is not a V2 table`);
  assert.ok(!/\b(alter|drop|grant[^;]*on all|revoke[^;]*on all)\b[^;]*public\.(kv|profiles|app_state)\b/i.test(text), "never V1's or the site's tables");
  assert.ok(!/on all (tables|sequences) in schema/i.test(text), "no blanket grant");
  assert.ok(!/\bip\b\s+(inet|text)/i.test(text), "no IP column");
});

test("on a real Postgres: RLS everywhere, append-only proof, the ledger public, a workspace only for its members", { skip: psqlOk ? false : "no local Postgres here" }, () => {
  sql(`drop database if exists ${DB}`, { db: "postgres" });
  sql(`create database ${DB}`, { db: "postgres" });
  try {
    // The Supabase pieces the file relies on, as stand-ins: the two API roles, auth.users, auth.uid().
    sql(`do $$ begin if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if; if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; if not exists (select from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if; end $$;
      create schema auth; create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
      grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
      grant usage on schema public to anon, authenticated, service_role; grant select on auth.users to authenticated;
      create table public.kv (key text primary key, value text);`);
    sql(readFileSync(SQL, "utf8"));
    const tables = sql(`select count(*) from pg_tables where schemaname='public' and tablename like 'v2\\_%'`);
    const rls = sql(`select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'v2\\_%' and c.relkind='r' and c.relrowsecurity and c.relforcerowsecurity`);
    assert.equal(rls, tables, "every V2 table has RLS, forced");
    assert.equal(sql(`select relrowsecurity from pg_class where relname='kv'`), "f", "V1's kv is exactly as it was");
    // The proof: written once, then refused.
    const h = "a".repeat(64);
    sql(`insert into public.v2_ledger (d, root, prev, chain, books) values ('2026-11-30', '${h}', '${"0".repeat(64)}', '${"b".repeat(64)}', '{}')`);
    for (const q of [`update public.v2_ledger set ots='[1]'`, `delete from public.v2_ledger`]) assert.match(sql(q, { fail: true }) || "", /append only/, q);
    assert.match(sql(`truncate public.v2_ledger cascade`, { fail: true }) || "", /append only/, "truncate refused, cascade included");
    assert.equal(sql(`select count(*) from public.v2_ledger`), "1");
    // Anonymous: the ledger, nothing else.
    assert.equal(sql(`select count(*) from public.v2_ledger`, { role: "anon" }), "1");
    assert.match(sql(`select count(*) from public.v2_predictions`, { role: "anon", fail: true }) || "", /permission denied/);
    assert.match(sql(`select count(*) from public.v2_conversion_events`, { role: "authenticated", fail: true }) || "", /permission denied/);
    // Two users, two workspaces: each sees only her own.
    const A = "11111111-1111-1111-1111-111111111111"; const B = "22222222-2222-2222-2222-222222222222";
    sql(`insert into auth.users values ('${A}'), ('${B}');
      insert into public.v2_workspaces (id, owner, name, persona, consent_version, consent_at) values ('aaaaaaaa-0000-0000-0000-000000000001', '${A}', 'A shop', 'shop', 'v2-2026-11-29', now()), ('bbbbbbbb-0000-0000-0000-000000000002', '${B}', 'B creator', 'creator', 'v2-2026-11-29', now());
      insert into public.v2_workspace_members values ('aaaaaaaa-0000-0000-0000-000000000001', '${A}', 'owner'), ('bbbbbbbb-0000-0000-0000-000000000002', '${B}', 'owner');`);
    assert.equal(sql(`select string_agg(name, ',') from public.v2_workspaces`, { role: "authenticated", uid: A }), "A shop");
    assert.equal(sql(`select string_agg(name, ',') from public.v2_workspaces`, { role: "authenticated", uid: B }), "B creator");
    assert.match(sql(`select count(*) from public.v2_workspaces`, { role: "anon", fail: true }) || "", /permission denied/, "an anonymous visitor reads no workspace");
    assert.match(sql(`insert into public.v2_decisions (workspace_id, canonical_id, decision) values ('bbbbbbbb-0000-0000-0000-000000000002', 'lk_aaaaaaaaaa', 'bought')`, { role: "authenticated", uid: A, fail: true }) || "", /row-level security/, "never into another's workspace");
    assert.match(sql(`insert into public.v2_workspaces (owner, name, persona, consent_version, consent_at) values ('${A}', 'no consent', 'shop', '', now())`, { role: "authenticated", uid: A, fail: true }) || "", /row-level security/, "no workspace without consent");
    assert.match(sql(`insert into public.v2_workspaces (owner, name, persona, consent_version, consent_at) values ('${B}', 'as someone else', 'shop', 'v2', now())`, { role: "authenticated", uid: A, fail: true }) || "", /row-level security/, "never in another's name");
    // Subscriptions: each reads her own; nobody writes one from the browser.
    sql(`insert into public.v2_subscriptions (user_id, tier, provider, provider_ref, env, status) values ('${A}', 'pro', 'paypal', 'I-A', 'live', 'ACTIVE'), ('${B}', 'business', 'paypal', 'I-B', 'live', 'ACTIVE')`);
    assert.equal(sql(`select string_agg(provider_ref, ',') from public.v2_subscriptions`, { role: "authenticated", uid: A }), "I-A");
    assert.match(sql(`update public.v2_subscriptions set tier='business'`, { role: "authenticated", uid: A, fail: true }) || "", /permission denied/, "a tier is never changed from the browser");
    // The sentinel's own check: the service role only; it sees every table locked.
    const chk = JSON.parse(sql(`select public.v2_security_check()`, { role: "service_role" }));
    assert.equal(chk.tables, chk.rls_forced, "every V2 table has RLS forced");
    assert.equal(chk.append_only_triggers, 8);
    assert.deepEqual(chk.anon_readable, ["v2_ledger", "v2_ledger_reveals"]);
    assert.match(sql(`select public.v2_security_check()`, { role: "anon", fail: true }) || "", /permission denied/);
    sql(`insert into public.v2_security_audits (check_name, ok) values ('rls', true)`);
    assert.match(sql(`delete from public.v2_security_audits`, { fail: true }) || "", /append only/, "the security record is never erased");
  } finally {
    sql(`drop database if exists ${DB}`, { db: "postgres" });
  }
});
