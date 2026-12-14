-- 🪞 The second home of the radars' memory (operations, outside the frozen radars; applied through the MCP, never in
-- supabase/migrations/). Why and what: supabase/ops/mirror/core.js. The owner, 5.12: "the radar must always run
-- smoothly and reliably; there is no such thing as dependency".
--
-- Every hour at :35, ops_mirror_tick():
--   1. reads the answers it asked for on the previous tick: GitHub's own listing of the releases radar, radar-v2,
--      radar-v3 and product-memory (public data, asked with the owner's token already in Vault for the morning kick, 'gh_actions_dispatch',
--      only to stay under GitHub's limits);
--   2. for each memory file (state.enc, state-v2.enc, hunter.enc; since 14.12 also the hunter's decisions.enc and
--      the product memory's index.enc and month files) whose GitHub SHA-256 has no good copy yet,
--      calls the Edge Function ops-mirror once (again two hours later if that call did not end in a good copy), which
--      downloads the file from its public address, checks it against that SHA-256, stores it in the private bucket
--      ops-mirror and reads it back;
--   3. asks GitHub for the three listings again.
-- It changes no code, rule, date, input or file of any radar, and never writes to GitHub.
-- The bucket and both tables are closed to the site's visitors (no policy: anon and authenticated read nothing).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ops-mirror', 'ops-mirror', false, 52428800, array['application/octet-stream', 'application/json'])
on conflict (id) do nothing;

create table if not exists public.ops_mirror (
  id bigserial primary key,
  at timestamptz not null default now(),
  step text not null check (step in ('ask', 'call', 'copy', 'drill')),
  tag text,
  name text,
  digest text,
  size bigint,
  path text,
  parts int,
  ok boolean,
  detail jsonb not null default '{}'::jsonb
);
alter table public.ops_mirror enable row level security;
revoke all on table public.ops_mirror from public, anon, authenticated;
revoke all on sequence public.ops_mirror_id_seq from public, anon, authenticated;
create index if not exists ops_mirror_step_at on public.ops_mirror (step, at desc);
create index if not exists ops_mirror_name_digest on public.ops_mirror (name, digest);

-- The Edge Function's token: made here, kept in Vault, and only its SHA-256 where the function reads it.
create table if not exists public.ops_mirror_conf (k text primary key, v text not null);
alter table public.ops_mirror_conf enable row level security;
revoke all on table public.ops_mirror_conf from public, anon, authenticated;
do $$
declare t text;
begin
  if not exists (select 1 from vault.secrets where name = 'ops_mirror_cron') then
    t := encode(extensions.gen_random_bytes(32), 'hex');
    perform vault.create_secret(t, 'ops_mirror_cron', 'token of the ops-mirror Edge Function (pg_cron ops_mirror_tick)');
    insert into public.ops_mirror_conf (k, v) values ('cron_sha256', encode(extensions.digest(t, 'sha256'), 'hex'))
      on conflict (k) do update set v = excluded.v;
  end if;
end $$;

create or replace function public.ops_mirror_tick() returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  api constant text := 'https://api.github.com/repos/hen63165-dotcom/likelink/releases/tags/';
  fn constant text := 'https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/ops-mirror';
  -- The files copied, per release (the same list as core.js MIRROR.files; a test keeps the two equal).
  listed constant jsonb := '{"radar": "^state\\.enc$", "radar-v2": "^state-v2\\.enc$", "radar-v3": "^(hunter|decisions)\\.enc$", "product-memory": "^(index|\\d{4}-(0[1-9]|1[0-2]))\\.enc$"}'::jsonb;
  max_calls constant int := 6;
  tok text;
  mtok text;
  hdr jsonb;
  prev jsonb;
  resp jsonb;
  a jsonb;
  t text;
  reqs jsonb := '{}'::jsonb;
  calls int := 0;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'gh_actions_dispatch' order by created_at desc limit 1;
  select decrypted_secret into mtok from vault.decrypted_secrets where name = 'ops_mirror_cron' order by created_at desc limit 1;
  if tok is null or length(tok) < 20 or mtok is null then return 'no_token'; end if;
  hdr := jsonb_build_object('Authorization', 'Bearer ' || tok, 'Accept', 'application/vnd.github+json',
                            'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'likelink-ops-mirror');

  -- 1–2. The previous tick's listings → one call per new memory file (at most max_calls a tick; the rest next hour).
  select detail into prev from public.ops_mirror where step = 'ask' and at > now() - interval '3 hours' order by at desc limit 1;
  if prev is not null then
    for t in select jsonb_object_keys(listed) loop
      resp := null;
      begin
        select content::jsonb into resp from net._http_response where id = (prev->'reqs'->>t)::bigint and status_code = 200;
      exception when others then resp := null;
      end;
      if resp is null or jsonb_typeof(resp->'assets') <> 'array' then continue; end if;
      for a in select e from jsonb_array_elements(resp->'assets') e where e->>'name' ~ (listed->>t) order by e->>'name' loop
        exit when calls >= max_calls;
        if coalesce(a->>'digest', '') !~ '^sha256:[0-9a-f]{64}$' then continue; end if;
        if exists (select 1 from public.ops_mirror where step = 'copy' and ok and tag = t and name = a->>'name' and digest = a->>'digest') then continue; end if;
        if exists (select 1 from public.ops_mirror where step = 'call' and tag = t and name = a->>'name' and digest = a->>'digest' and at > now() - interval '2 hours') then continue; end if;
        perform net.http_post(url := fn,
          body := jsonb_build_object('tag', t, 'name', a->>'name', 'digest', a->>'digest', 'size', (a->>'size')::bigint, 'updated', a->>'updated_at'),
          headers := jsonb_build_object('content-type', 'application/json', 'x-ops-mirror', mtok),
          timeout_milliseconds := 145000);
        insert into public.ops_mirror (step, tag, name, digest, size) values ('call', t, a->>'name', a->>'digest', (a->>'size')::bigint);
        calls := calls + 1;
      end loop;
    end loop;
  end if;

  -- 3. Ask again.
  for t in select jsonb_object_keys(listed) loop
    reqs := reqs || jsonb_build_object(t, net.http_get(url := api || t, headers := hdr, timeout_milliseconds := 20000));
  end loop;
  insert into public.ops_mirror (step, detail) values ('ask', jsonb_build_object('reqs', reqs));
  -- The owner's control view reads this summary from the site's key store (server-only: the key is on no browser
  -- allowlist). Per file: the newest good copy, its time and size; and the copies that failed in the last day.
  insert into public.kv (key, value) values ('ops:mirror:status', jsonb_build_object(
    'at', now(),
    'failed24h', (select count(*) from public.ops_mirror where step = 'copy' and ok is false and at > now() - interval '24 hours'),
    'files', coalesce((select jsonb_agg(jsonb_build_object('tag', x.tag, 'name', x.name, 'at', x.at, 'size', x.size) order by x.tag, x.name)
                       from (select distinct on (tag, name) tag, name, at, size from public.ops_mirror where step = 'copy' and ok order by tag, name, at desc) x), '[]'::jsonb)
  )::text)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  delete from public.ops_mirror where step = 'ask' and at < now() - interval '2 days';
  delete from public.ops_mirror where at < now() - interval '180 days';
  return calls || ' call(s)';
end;
$$;
revoke all on function public.ops_mirror_tick() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'ops-mirror';
select cron.schedule('ops-mirror', '35 * * * *', 'select public.ops_mirror_tick()');
