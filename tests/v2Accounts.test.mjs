// 🗄️ V2's accounts, passkeys, payments, brain vault and nightly purge (radar-v2/supabase/v2_accounts.sql)
// on a real Postgres, when one is on this machine (skipped otherwise, never faked).
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const FILES = ["radar-v2/supabase/v2_tables.sql", "radar-v2/supabase/v2_accounts.sql", "radar-v2/supabase/v2_billing.sql"];
const DB = `v2acc_${process.pid}`;
const psqlOk = (() => { try { return spawnSync("pg_isready", [], { encoding: "utf8" }).status === 0 && spawnSync("su", ["postgres", "-c", "psql -tAc 'select 1'"], { encoding: "utf8" }).stdout.trim() === "1"; } catch { return false; } })();
const sql = (q, { db = DB, role = null, fail = false } = {}) => {
  const r = spawnSync("su", ["postgres", "-c", `psql -q -v ON_ERROR_STOP=1 -tA -d ${db}`], { input: `${role ? `set role ${role};` : ""}${q}`, encoding: "utf8" });
  if (fail) return r.status !== 0 ? (r.stderr || "error") : null;
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
};

test("the files add only v2_* tables, no person's details and no IP, outside supabase/migrations/", () => {
  const text = readFileSync(FILES[1], "utf8") + readFileSync(FILES[2], "utf8");
  assert.ok(!existsSync("supabase/migrations/v2_accounts.sql") && !existsSync("supabase/migrations/v2_billing.sql"));
  for (const m of text.matchAll(/create table public\.(\w+)/g)) assert.match(m[1], /^v2_/);
  assert.ok(!/\b(email|phone|full_name|first_name|address|ip)\s+(text|inet|varchar|citext)/i.test(text), "no e-mail, phone, name, address or IP column");
  assert.ok(!/public\.(kv|profiles|app_state)\b/.test(text), "never V1's or the site's tables");
});

test("on a real Postgres: one owner key, payments kept, brain versions fixed, the nightly purge and the digest", { skip: psqlOk ? false : "no local Postgres here" }, () => {
  sql(`drop database if exists ${DB}`, { db: "postgres" });
  sql(`create database ${DB}`, { db: "postgres" });
  try {
    sql(`do $$ begin if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if; if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; if not exists (select from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if; end $$;
      create schema auth; create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
      grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
      grant usage on schema public to anon, authenticated, service_role;`);
    for (const f of FILES) sql(readFileSync(f, "utf8"));
    const chk = JSON.parse(sql(`select public.v2_security_check()`));
    assert.equal(chk.tables, chk.rls_forced, "RLS forced on every V2 table");
    assert.equal(chk.append_only_triggers, 9, "the 8 proof tables and the payment records");
    assert.deepEqual(chk.anon_readable, ["v2_ledger", "v2_ledger_reveals"]);
    for (const t of ["v2_accounts", "v2_passkeys", "v2_config", "v2_daily_digests", "v2_brain_vault", "v2_payment_events", "v2_refund_requests"]) {
      assert.match(sql(`select count(*) from public.${t}`, { role: "anon", fail: true }) || "", /permission denied/, `${t} closed to anon`);
      assert.match(sql(`select count(*) from public.${t}`, { role: "authenticated", fail: true }) || "", /permission denied/, `${t} closed to signed-in users`);
    }

    // The command room has one key; a second owner key is refused by the database itself.
    const jwk = `'{"kty":"EC"}'`;
    sql(`insert into public.v2_passkeys (credential_id, owner, alg, jwk) values ('ownerkey0000000001', true, -7, ${jwk})`);
    assert.match(sql(`insert into public.v2_passkeys (credential_id, owner, alg, jwk) values ('ownerkey0000000002', true, -7, ${jwk})`, { fail: true }) || "", /v2_passkeys_one_owner/);
    assert.match(sql(`insert into public.v2_passkeys (credential_id, owner, alg, jwk) values ('orphankey000000001', false, -7, ${jwk})`, { fail: true }) || "", /check/, "a user key needs its account");

    // Payment records stay (7 years): no update, no delete.
    sql(`insert into public.v2_payment_events (event_id, type, env, verified, amount, currency, tier) values ('WH-1', 'PAYMENT.SALE.COMPLETED', 'live', true, 149, 'ILS', 'pro')`);
    assert.match(sql(`update public.v2_payment_events set amount = 1`, { fail: true }) || "", /append only/);
    assert.match(sql(`delete from public.v2_payment_events`, { fail: true }) || "", /append only/);

    // A brain version's content is fixed; only its status moves.
    sql(`insert into public.v2_brain_vault (version, kind, status, committed_sha, ciphertext) values ('brain-1', 'brain', 'shadow', '${"c".repeat(64)}', 'x')`);
    sql(`update public.v2_brain_vault set status = 'live' where version = 'brain-1'`);
    assert.match(sql(`update public.v2_brain_vault set ciphertext = 'y' where version = 'brain-1'`, { fail: true }) || "", /fixed once written/);
    assert.match(sql(`delete from public.v2_brain_vault`, { fail: true }) || "", /kept/);

    // The nightly purge: yesterday's visitor hashes go, the events stay; only the purge may do it.
    const H = "d".repeat(32);
    sql(`insert into public.v2_conversion_events (type, source, truth, session_hash, at) values ('click', 'go', 'MEASURED', '${H}', now() - interval '2 days'), ('click', 'go', 'MEASURED', '${H}', now())`);
    assert.match(sql(`update public.v2_conversion_events set session_hash = null`, { fail: true }) || "", /append only/, "outside the purge the hash cannot be touched either");
    sql(`insert into public.v2_security_audits (check_name, ok, at) values ('old', true, now() - interval '400 days'), ('new', true, now())`);
    const A = "aaaaaaaa-0000-0000-0000-000000000001"; const B = "bbbbbbbb-0000-0000-0000-000000000002";
    sql(`insert into public.v2_accounts (id, terms_version, terms_at, last_seen_at) values ('${A}', 'v2-2026-11-29', now(), now() - interval '100 days'), ('${B}', 'v2-2026-11-29', now(), now() - interval '100 days');
      insert into public.v2_subscriptions (account_id, tier, provider, provider_ref, env, status) values ('${B}', 'pro', 'paypal', 'I-1', 'live', 'ACTIVE');
      insert into public.v2_honeypot_hits (path, visitor_hash, at) values ('/x', '${H}', now() - interval '2 days');`);
    const purged = JSON.parse(sql(`select public.v2_purge()`));
    assert.deepEqual(purged, { hashes: 1, honeypot: 1, challenges: 0, inactive_free_accounts: 1, old_audits: 1 });
    assert.equal(sql(`select count(*) from public.v2_conversion_events`), "2", "the events stay");
    assert.equal(sql(`select count(*) from public.v2_conversion_events where session_hash is not null`), "1", "today's hash stays");
    assert.equal(sql(`select count(*) from public.v2_accounts`), "1", "an inactive free account goes; a paying one stays");
    assert.equal(sql(`select count(*) from public.v2_security_audits`), "1");
    assert.match(sql(`delete from public.v2_security_audits`, { fail: true }) || "", /append only/, "a recent audit is still kept");
    assert.match(sql(`select public.v2_purge()`, { role: "anon", fail: true }) || "", /permission denied/);

    // The digest: counts only, written once a day.
    const d = JSON.parse(sql(`select public.v2_build_digest((now() at time zone 'utc')::date + 1)`));
    assert.equal(d.money.payments, 1);
    assert.equal(Number(d.money.revenue_ils), 149);
    assert.equal(sql(`select count(*) from public.v2_daily_digests`), "1");
    assert.ok(!/[0-9a-f]{32}/.test(JSON.stringify(d)), "no hash in the digest");

    // The command room's overview: counts and sums only; only the service role may run it.
    const ov = JSON.parse(sql(`select public.v2_overview()`));
    assert.equal(Number(ov.money.revenue_total_ils), 149);
    assert.equal(ov.users.accounts, 1);
    assert.equal(ov.digests_unread, 1);
    assert.ok(!/[0-9a-f]{32}/.test(JSON.stringify(ov)), "no hash in the overview");
    assert.match(sql(`select public.v2_overview()`, { role: "anon", fail: true }) || "", /permission denied/);
    assert.equal(sql(`select string_agg(name, ',' order by name) from public.v2_flags`), "accounts,billing,go,ingest,public,pulse,verify");
    assert.match(sql(`insert into public.v2_refund_requests (id, provider_ref, env, amount, reason) values ('rr_x', 'I-1', 'live', 1, 'gift')`, { fail: true }) || "", /check/, "only the two lawful reasons");
  } finally {
    sql(`drop database if exists ${DB}`, { db: "postgres" });
  }
});
