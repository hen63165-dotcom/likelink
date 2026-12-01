-- ⛓️ V2's Bitcoin anchors (the owner, 1.12: "the first priority now: complete the anchoring to a block and update me
-- with proof the moment it is verified"). Applied through the Supabase MCP, never from supabase/migrations/.
-- One row per sealed day and proof (d, n): the complete OpenTimestamps proof the hourly anchor run made from the
-- calendar's answer, the Bitcoin block it arrives at and that block's Merkle root, written only after the radar-v2
-- function (anchors.js) found the same Merkle root at a public explorer. Written once: no role may change or delete a
-- row (the proof table rules); anyone may read them, as they read the ledger.
create table if not exists public.v2_anchors (
  d date not null references public.v2_ledger(d),
  n smallint not null check (n between 0 and 4),
  cal text not null check (char_length(cal) <= 80),
  height integer not null check (height > 0),
  block text not null check (block ~ '^[0-9a-f]{64}$'),
  merkle_root text not null check (merkle_root ~ '^[0-9a-f]{64}$'),
  block_time timestamptz,
  ots_b64 text not null check (char_length(ots_b64) between 40 and 20000),
  verified_at timestamptz not null default now(),
  primary key (d, n)
);
alter table public.v2_anchors enable row level security;
alter table public.v2_anchors force row level security;
revoke all on public.v2_anchors from public, anon, authenticated;
grant select on public.v2_anchors to anon, authenticated;
drop policy if exists v2_anchors_public_read on public.v2_anchors;
create policy v2_anchors_public_read on public.v2_anchors for select to anon, authenticated using (true);
drop trigger if exists v2_anchors_no_change on public.v2_anchors;
create trigger v2_anchors_no_change before update or delete on public.v2_anchors for each row execute function public.v2_append_only();
drop trigger if exists v2_anchors_no_truncate on public.v2_anchors;
create trigger v2_anchors_no_truncate before truncate on public.v2_anchors for each statement execute function public.v2_append_only();

-- Every hour at :53 the function asks the calendars about the proofs still waiting (the feed's Vault token is its
-- machine auth: only its SHA-256 is in v2_config feed_cron).
select cron.unschedule('v2-anchors') where exists (select 1 from cron.job where jobname = 'v2-anchors');
select cron.schedule('v2-anchors', '53 * * * *', $cron$
  select net.http_post(
    url := 'https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2/api/v2/anchors/run',
    headers := jsonb_build_object('content-type', 'application/json', 'x-v2-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'v2_feed_cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$cron$);
