-- 📦 Radar V2's creative approval queue (the owner, 29.11: "every daily package goes, ready and verified, into
-- a queue waiting for my approval in /admin; once I approve it publishes by itself"). Applied through the MCP,
-- never from supabase/migrations/. RLS forced: no row is readable or writable by anon or authenticated; only the
-- radar-v2 function (service role) reads and writes it. The growth tables learn the creative angles and the
-- channels that are posted by hand (Instagram, TikTok, Facebook groups, WhatsApp), so their clicks, sign-ups and
-- paid plans count for the bandit and the governed loop.

create table if not exists public.v2_creative_queue (
  id text primary key check (id ~ '^cr-[0-9]{8}$'),
  d date not null,
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED', 'PUBLISHED', 'EXPIRED')),
  pkg jsonb not null,
  files jsonb not null,
  qa jsonb not null,
  measured jsonb not null default '{}'::jsonb,
  facts jsonb not null default '{}'::jsonb,
  sent jsonb not null default '{}'::jsonb,
  attempts int not null default 0 check (attempts between 0 and 9),
  run text check (run is null or run ~ '^https://github\.com/hen63165-dotcom/likelink/actions/runs/[0-9]+$'),
  decided_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.v2_creative_queue enable row level security;
alter table public.v2_creative_queue force row level security;
revoke all on public.v2_creative_queue from anon, authenticated;

-- The creative angles beside the feed's own.
alter table public.v2_growth_posts drop constraint if exists v2_growth_posts_angle_check;
alter table public.v2_growth_posts add constraint v2_growth_posts_angle_check check (angle in ('shield', 'lead', 'proof', 'log', 'cr_reel', 'cr_carousel', 'cr_post'));
-- The channels posted by hand count too.
alter table public.v2_growth_events drop constraint if exists v2_growth_events_channel_check;
alter table public.v2_growth_events add constraint v2_growth_events_channel_check check (channel in ('web', 'telegram', 'bluesky', 'mastodon', 'threads', 'youtube', 'rss', 'webhook', 'instagram', 'tiktok', 'facebook', 'whatsapp', 'other'));

create or replace function public.v2_feed_step(p_id text, p_channel text, p_stage text, p_amount numeric default null) returns void
language plpgsql security definer set search_path = public, pg_catalog as $$
declare ch text := case when p_channel in ('web', 'telegram', 'bluesky', 'mastodon', 'threads', 'youtube', 'rss', 'webhook', 'instagram', 'tiktok', 'facebook', 'whatsapp') then p_channel else 'other' end;
begin
  if not exists (select 1 from v2_growth_posts where id = p_id and published) then return; end if;
  insert into v2_growth_events (post_id, channel, stage, amount) values (p_id, ch, p_stage, case when p_stage = 'paid' then p_amount end);
  update v2_growth_posts set
    clicks = clicks + (p_stage = 'click')::int,
    signups = signups + (p_stage = 'signup')::int,
    upgrades = upgrades + (p_stage = 'paid')::int,
    revenue = revenue + case when p_stage = 'paid' then coalesce(p_amount, 0) else 0 end
  where id = p_id;
end $$;
revoke all on function public.v2_feed_step(text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.v2_feed_step(text, text, text, numeric) to service_role;

-- The hourly beat: publishes approved packages (never on Saturday or Friday from 15:00; the function checks) and
-- expires packages nobody decided on within three days. The same Vault token as the feed.
select cron.schedule('v2-creative', '27 * * * *', $cron$
  select net.http_post(
    url := 'https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2/api/v2/creative/run',
    headers := jsonb_build_object('content-type', 'application/json', 'x-v2-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'v2_feed_cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000)
$cron$);
