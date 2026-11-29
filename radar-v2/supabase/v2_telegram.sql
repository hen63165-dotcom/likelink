-- 📨 Radar V2 on Telegram (the owner, 29.11: "תחבר לי את הטלגרם לרדאר V2"). Applied through the MCP (never in
-- supabase/migrations/). The owner already runs one Telegram bot, the one her studio's autopilot posts with to
-- @likelink_deals (server-only kv `marketplace:autopilot`). V2 reads Telegram from BRAND_TELEGRAM_BOT/CHAT in the
-- function's environment, which this project never had, so every V2 Telegram send answered telegram_not_connected.
-- This copies that bot and chat into Supabase Vault inside the database (the token never leaves Postgres, never
-- reaches a log, a chat or a file) and opens one reader to the service role only. Run again to pick up a new bot.
do $$
declare b text; c text;
begin
  select ch->>'botToken', ch->>'chatId' into b, c
  from public.kv k,
       jsonb_each(case when jsonb_typeof(k.value::jsonb) = 'object' then k.value::jsonb else '{}'::jsonb end) e,
       jsonb_path_query(e.value, 'strict $.**? (@.type == "telegram")') ch
  where k.key = 'marketplace:autopilot'
    and ch->>'botToken' ~ '^[0-9]{6,}:[A-Za-z0-9_-]{20,}$'
    and ch->>'chatId' ~ '^(@[A-Za-z0-9_]{4,}|-?[0-9]{5,})$'
  limit 1;
  if b is null then raise notice 'v2_telegram: no Telegram channel in the studio autopilot'; return; end if;
  if exists (select 1 from vault.secrets where name = 'v2_tg_bot') then
    perform vault.update_secret((select id from vault.secrets where name = 'v2_tg_bot'), b);
  else
    perform vault.create_secret(b, 'v2_tg_bot', 'radar-v2 Telegram bot (copied from the studio autopilot)');
  end if;
  if exists (select 1 from vault.secrets where name = 'v2_tg_chat') then
    perform vault.update_secret((select id from vault.secrets where name = 'v2_tg_chat'), c);
  else
    perform vault.create_secret(c, 'v2_tg_chat', 'radar-v2 Telegram chat');
  end if;
end $$;

-- The one reader: two names only, service role only (anon and signed-in browsers get no execute).
create or replace function public.v2_channel_secret(n text) returns text
language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret from vault.decrypted_secrets s where s.name = n and n in ('v2_tg_bot', 'v2_tg_chat');
$$;
revoke all on function public.v2_channel_secret(text) from public, anon, authenticated;
grant execute on function public.v2_channel_secret(text) to service_role;
