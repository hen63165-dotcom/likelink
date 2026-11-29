-- 📣 Radar V2's feed (the owner, 29.11: verified updates from the radar's own record, posted by
-- themselves 24/7 through Supabase Cron to the site's feed and the channels V1 already uses). Applied
-- through the Supabase MCP, never from supabase/migrations/. New v2_* objects and columns only.

-- Each post keeps the wording variant it used (the choice learns from its clicks), what each channel
-- answered (Telegram's message id, the webhook's status, or the channel's missing connection), how
-- many times a send was tried, and its own counted link.
alter table public.v2_growth_posts add column if not exists variant smallint not null default 0 check (variant between 0 and 9);
alter table public.v2_growth_posts add column if not exists sent jsonb not null default '{}';
alter table public.v2_growth_posts add column if not exists attempts smallint not null default 0 check (attempts between 0 and 9);
alter table public.v2_growth_posts add column if not exists link text check (link is null or link ~ '^https://likelink2\.vercel\.app/');

-- A person's click on a post's link (a preview bot is filtered by the function before this).
create or replace function public.v2_feed_click(p_id text) returns void
language sql security definer set search_path = public, pg_catalog as $$
  update v2_growth_posts set clicks = clicks + 1 where id = p_id and published
$$;
revoke all on function public.v2_feed_click(text) from public, anon, authenticated;
grant execute on function public.v2_feed_click(text) to service_role;

-- The schedule's own key: 32 random bytes made here, kept in Supabase Vault (encrypted), never printed.
-- Only its SHA-256 is in v2_config, where the function compares it; the machine secret stays out of SQL.
do $$
declare t text;
begin
  if not exists (select 1 from vault.secrets where name = 'v2_feed_cron') then
    t := encode(extensions.gen_random_bytes(32), 'hex');
    perform vault.create_secret(t, 'v2_feed_cron', 'radar-v2 feed schedule token');
    insert into public.v2_config (name, value, updated_at)
      values ('feed_cron', jsonb_build_object('sha', encode(extensions.digest(t, 'sha256'), 'hex'), 'at', now()), now())
      on conflict (name) do update set value = excluded.value, updated_at = now();
  end if;
end $$;

-- Every hour at :12 (the function itself is quiet on Saturday and on Friday from 15:00, Israel time).
select cron.schedule('v2-feed', '12 * * * *', $cron$
  select net.http_post(
    url := 'https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2/api/v2/feed/run',
    headers := jsonb_build_object('content-type', 'application/json', 'x-v2-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'v2_feed_cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000)
$cron$);
