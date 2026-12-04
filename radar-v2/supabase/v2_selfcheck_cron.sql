-- 🛡️ The database's own hourly lock check (the owner, 29.11: the Genesis Lock card's "live" word comes from the
-- hourly sentinel). GitHub fires the sentinel's schedule late or not at all on busy hours (29.11: one scheduled run in
-- five hours), so the part of it that needs no outside call — RLS forced on every v2_* table, the append-only
-- triggers in place, nothing but the ledger, its reveals and (since 2.4.0) the Bitcoin anchors readable by anon — also runs inside the database every
-- hour at :41, with the same rule as /api/v2/selfcheck, and records the same row (check_name rls_and_triggers) in
-- v2_security_audits. No secret, no outside call, nothing of V1. Applied through the Supabase MCP.
create or replace function public.v2_selfcheck_db() returns void
language sql security definer set search_path = public, pg_catalog as $$
  insert into public.v2_security_audits (check_name, ok, detail)
  select 'rls_and_triggers',
         (c->>'tables')::int > 0
           and (c->>'tables')::int = (c->>'rls_forced')::int
           and (c->>'append_only_triggers')::int >= 8
           and (c->'anon_readable') <@ '["v2_ledger", "v2_ledger_reveals", "v2_anchors"]'::jsonb,
         jsonb_build_object('tables', (c->>'tables')::int, 'rls_forced', (c->>'rls_forced')::int, 'append_only', (c->>'append_only_triggers')::int, 'anon_readable', jsonb_array_length(c->'anon_readable'), 'by', 'pg_cron')
  from (select public.v2_security_check() as c) x
$$;
revoke all on function public.v2_selfcheck_db() from public, anon, authenticated;
grant execute on function public.v2_selfcheck_db() to service_role;
select cron.schedule('v2-selfcheck', '41 * * * *', $$select public.v2_selfcheck_db()$$);
