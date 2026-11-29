-- 📣 V2's distribution, attribution and governed evolution (the owner, 29.11: "Closed-Loop Revenue
-- Attribution", "Tri-Level Governed Self-Evolution", "Multi-Channel ₪0 Distribution"). Applied through the
-- MCP (never in supabase/migrations/). RLS forced on every new table; nothing here is readable by anon.

-- The funnel per post and channel: a person's click → a passkey sign-up → a paid plan. A post id and a channel
-- name only: never an IP, an e-mail or a name. Append only.
create table if not exists public.v2_growth_events (
  id bigserial primary key,
  post_id text not null check (post_id ~ '^[a-z0-9_-]{6,64}$'),
  channel text not null check (channel in ('web', 'telegram', 'bluesky', 'mastodon', 'threads', 'youtube', 'rss', 'webhook', 'other')),
  stage text not null check (stage in ('click', 'signup', 'paid')),
  amount numeric(12, 2) check (amount is null or amount >= 0),
  at timestamptz not null default now()
);
create index if not exists v2_growth_events_post on public.v2_growth_events (post_id, stage);
alter table public.v2_growth_events enable row level security;
alter table public.v2_growth_events force row level security;
revoke all on public.v2_growth_events from public, anon, authenticated;
create or replace trigger v2_growth_events_no_change before update or delete on public.v2_growth_events for each row execute function public.v2_append_only();
create or replace trigger v2_growth_events_no_truncate before truncate on public.v2_growth_events for each statement execute function public.v2_append_only();

alter table public.v2_growth_posts add column if not exists revenue numeric(12, 2) not null default 0;
alter table public.v2_accounts add column if not exists src_post text check (src_post is null or src_post ~ '^[a-z0-9_-]{6,64}$');
alter table public.v2_accounts add column if not exists src_channel text check (src_channel is null or src_channel ~ '^[a-z]{2,12}$');

-- One step of the funnel: the event and the post's counters, together.
create or replace function public.v2_feed_step(p_id text, p_channel text, p_stage text, p_amount numeric default null) returns void
language plpgsql security definer set search_path = public, pg_catalog as $$
declare ch text := case when p_channel in ('web', 'telegram', 'bluesky', 'mastodon', 'threads', 'youtube', 'rss', 'webhook') then p_channel else 'other' end;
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

-- The governed evolution's daily beat (the same Vault token as the feed; the function is quiet on Saturday).
select cron.schedule('v2-evolve', '41 2 * * *', $cron$
  select net.http_post(
    url := 'https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2/api/v2/evolve/run',
    headers := jsonb_build_object('content-type', 'application/json', 'x-v2-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'v2_feed_cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000)
$cron$);
