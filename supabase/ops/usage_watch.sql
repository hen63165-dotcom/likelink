-- 📈 Early warning on read volume (operations; applied through the MCP, never in supabase/migrations/). 16.12.
--
-- Why: on 15–16.12 the project was restricted (402) and the usage page that names the cause is closed to this
-- session. What the database itself can tell is how many full reads of kv values it served: pg_stat_statements
-- counts every PostgREST query that selects `kv.value`. That count is a proxy, never bytes and never the official
-- egress: a read of a small row and of the 1 MB product list count the same.
--
-- Every hour at :07 it stores the hour's new reads (the counter's difference since the last tick; a reset of the
-- statistics is recorded as 'reset', never as a negative), the database's size, and a flag when the hour's reads
-- are at least 3× the median of the previous 24 hours and at least 500. The owner's metrics door reads the
-- newest rows (kv 'ops:usage', server-only: not on the anon allowlist). Nothing is deleted but its own rows
-- older than 30 days.

create table if not exists public.ops_usage (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('tick', 'reset')),
  total bigint not null,
  reads bigint,
  db_bytes bigint,
  spike boolean not null default false
);
alter table public.ops_usage enable row level security;
revoke all on table public.ops_usage from public, anon, authenticated;
revoke all on sequence public.ops_usage_id_seq from public, anon, authenticated;

create or replace function public.ops_usage_tick() returns text
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  tot bigint;
  last record;
  hour_reads bigint;
  med numeric;
  is_spike boolean := false;
  size bigint := pg_database_size(current_database());
  recent jsonb;
begin
  select coalesce(sum(calls), 0) into tot from extensions.pg_stat_statements
    where query ilike '%"public"."kv"."value"%' and query ilike 'WITH pgrst_source AS ( SELECT%';
  select * into last from ops_usage order by at desc limit 1;
  if last is null or tot < last.total then
    insert into ops_usage (kind, total, db_bytes) values (case when last is null then 'tick' else 'reset' end, tot, size);
  else
    hour_reads := tot - last.total;
    select percentile_cont(0.5) within group (order by reads) into med from ops_usage
      where kind = 'tick' and reads is not null and at > now() - interval '25 hours';
    is_spike := med is not null and hour_reads >= 500 and hour_reads >= 3 * med;
    insert into ops_usage (kind, total, reads, db_bytes, spike) values ('tick', tot, hour_reads, size, is_spike);
  end if;
  delete from ops_usage where at < now() - interval '30 days';

  select jsonb_build_object(
    'kind', 'proxy_full_value_reads',
    'note', 'Full reads of kv values per hour from the database statistics: a proxy, never bytes or the official egress.',
    'at', now(),
    'db_bytes', size,
    'hours', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'reads', reads, 'spike', spike) order by at desc)
                        from (select * from ops_usage where kind = 'tick' and reads is not null order by at desc limit 48) h), '[]'::jsonb),
    'spike_now', is_spike)
  into recent;
  insert into kv (key, value) values ('ops:usage', recent::text) on conflict (key) do update set value = excluded.value;
  return case when is_spike then 'spike' else 'ok' end;
end;
$$;
revoke all on function public.ops_usage_tick() from public, anon, authenticated;

select cron.unschedule('ops-usage-tick') where exists (select 1 from cron.job where jobname = 'ops-usage-tick');
select cron.schedule('ops-usage-tick', '7 * * * *', $c$select public.ops_usage_tick()$c$);
