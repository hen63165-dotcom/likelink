-- 📡 Radar V2, stage 6b (the owner, 29.11: passkeys instead of e-mail, digests and push in the command
-- room, PayPal tiers, the brain vault, automatic deletion). Applied through the Supabase MCP, never from
-- supabase/migrations/ (that folder deploys to production on push). New v2_* tables only; nothing of V1.
-- Every table: RLS forced and no policy, so only the service role (the radar-v2 function) reads or
-- writes it. No e-mail, name, phone or IP column anywhere: an account is a random id and its passkeys.

create table public.v2_accounts (
  id uuid primary key default gen_random_uuid(),
  goal text check (goal in ('store', 'affiliate', 'creator')),
  tier text not null default 'free' check (tier in ('free', 'pro', 'business')),
  locale text not null default 'he' check (locale in ('he', 'en')),
  terms_version text not null check (char_length(terms_version) between 3 and 40),
  terms_at timestamptz not null,
  session_epoch int not null default 0,          -- bumped on "sign out everywhere": every older cookie dies
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table public.v2_passkeys (
  credential_id text primary key check (char_length(credential_id) between 16 and 1400 and credential_id ~ '^[A-Za-z0-9_-]+$'),
  account_id uuid references public.v2_accounts(id) on delete cascade,
  owner boolean not null default false,          -- the command room's one key
  alg int not null check (alg in (-7, -8, -257)),
  jwk jsonb not null,
  sign_count bigint not null default 0,
  synced boolean not null default false,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  check (owner or account_id is not null)
);
-- The command room is locked to one credential: a second owner key is refused by the database itself.
create unique index v2_passkeys_one_owner on public.v2_passkeys ((owner)) where owner;
create index v2_passkeys_account on public.v2_passkeys (account_id);

create table public.v2_challenges (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{16,64}$'),
  kind text not null check (kind in ('owner_register', 'owner_login', 'user_register', 'user_login')),
  challenge text not null,
  expires_at timestamptz not null,
  used boolean not null default false
);

create table public.v2_daily_digests (
  d date primary key,
  body jsonb not null,                           -- counts and codes only: no person, no hash, no key
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create table public.v2_push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{22,64}$'),
  created_at timestamptz not null default now()
);

create table public.v2_config (
  name text primary key check (name ~ '^[a-z0-9_]{2,40}$'),
  value jsonb not null,                          -- a secret in here is stored encrypted by the function
  updated_at timestamptz not null default now()
);

create table public.v2_payment_events (
  event_id text primary key,                     -- PayPal's own event id: a resend is the same row
  type text not null,
  resource_id text,
  account_id uuid,                               -- no foreign key: the record outlives a deleted account (7 years)
  tier text check (tier in ('free', 'pro', 'business')),
  amount numeric,
  currency text check (currency ~ '^[A-Z]{3}$'),
  env text not null check (env in ('sandbox', 'live')),
  verified boolean not null,                     -- PayPal's verify-webhook-signature said SUCCESS
  created_at timestamptz not null default now()
);

create table public.v2_brain_vault (
  version text primary key check (version ~ '^[a-z0-9._-]{3,80}$'),
  parent text references public.v2_brain_vault(version),
  kind text not null check (kind in ('brain', 'weights', 'thresholds', 'strategy', 'copy')),
  status text not null check (status in ('shadow', 'canary', 'live', 'rolled_back', 'retired')),
  committed_sha text not null check (committed_sha ~ '^[0-9a-f]{64}$'),
  ciphertext text not null,                      -- AES-256-GCM, decrypted only in memory at run time
  metrics jsonb not null default '{}',           -- out-of-sample results that decided its status
  sig jsonb,                                     -- the radar's Ed25519 signature over version|sha|status
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.v2_growth_posts (
  id text primary key check (id ~ '^[a-z0-9_-]{6,64}$'),
  event_kind text not null,
  angle text not null check (angle in ('shield', 'lead', 'proof', 'log')),
  text_he text not null,
  text_en text not null,
  token text,
  impressions int not null default 0,
  clicks int not null default 0,
  signups int not null default 0,
  upgrades int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.v2_subscriptions add column account_id uuid references public.v2_accounts(id) on delete set null;
alter table public.v2_subscriptions alter column user_id drop not null;

do $$ declare t text; begin
  foreach t in array array['v2_accounts', 'v2_passkeys', 'v2_challenges', 'v2_daily_digests', 'v2_push_subscriptions', 'v2_config', 'v2_payment_events', 'v2_brain_vault', 'v2_growth_posts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- A payment record is never changed or deleted (7 years, tax law).
create trigger v2_payment_events_no_change before update or delete on public.v2_payment_events for each row execute function public.v2_append_only();
create trigger v2_payment_events_no_truncate before truncate on public.v2_payment_events for each statement execute function public.v2_append_only();

-- A brain version's content is fixed once written; only its status may move (promote, roll back).
create or replace function public.v2_brain_fixed() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if tg_op = 'DELETE' then raise exception 'radar v2: brain versions are kept' using errcode = '42501'; end if;
  if new.version <> old.version or new.committed_sha <> old.committed_sha or new.ciphertext <> old.ciphertext or new.kind <> old.kind or coalesce(new.parent, '') <> coalesce(old.parent, '') then
    raise exception 'radar v2: a brain version is fixed once written' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger v2_brain_vault_fixed before update or delete on public.v2_brain_vault for each row execute function public.v2_brain_fixed();

-- The append-only rule, with the one door the nightly purge needs (the owner, 29.11: hashed visitor
-- ids deleted every 24 hours; security records after 365 days). Anything else is still refused. The
-- existing row-level `_no_change` and statement-level `_no_truncate` triggers call this same function.
create or replace function public.v2_append_only() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if current_setting('v2.purge', true) = 'on' and tg_level = 'ROW' then
    if tg_table_name = 'v2_conversion_events' and tg_op = 'UPDATE' then
      if new.session_hash is null and (to_jsonb(new) - 'session_hash') = (to_jsonb(old) - 'session_hash') then
        return new;
      end if;
    elsif tg_table_name = 'v2_security_audits' and tg_op = 'DELETE' then
      if old.at < now() - interval '365 days' then
        return old;
      end if;
    end if;
  end if;
  raise exception 'radar v2: % is append only (% refused)', tg_table_name, tg_op using errcode = '42501';
end $$;

-- The nightly purge (pg_cron, v2_cron.sql). Returns what it removed, by kind, as counts.
create or replace function public.v2_purge() returns jsonb
language plpgsql security definer set search_path = public, pg_catalog as $$
declare n_hash int; n_honey int; n_chal int; n_acc int; n_audit int;
begin
  perform set_config('v2.purge', 'on', true);
  update public.v2_conversion_events set session_hash = null where session_hash is not null and at < now() - interval '24 hours';
  get diagnostics n_hash = row_count;
  delete from public.v2_honeypot_hits where at < now() - interval '24 hours';
  get diagnostics n_honey = row_count;
  delete from public.v2_challenges where expires_at < now() - interval '1 hour';
  get diagnostics n_chal = row_count;
  delete from public.v2_accounts a where a.tier = 'free' and a.last_seen_at < now() - interval '90 days'
    and not exists (select 1 from public.v2_subscriptions s where s.account_id = a.id and s.status in ('ACTIVE', 'PENDING', 'SUSPENDED'));
  get diagnostics n_acc = row_count;
  delete from public.v2_security_audits where at < now() - interval '365 days';
  get diagnostics n_audit = row_count;
  perform set_config('v2.purge', 'off', true);
  return jsonb_build_object('hashes', n_hash, 'honeypot', n_honey, 'challenges', n_chal, 'inactive_free_accounts', n_acc, 'old_audits', n_audit);
end $$;
revoke all on function public.v2_purge() from public, anon, authenticated;
grant execute on function public.v2_purge() to service_role;

-- The daily digest (pg_cron, v2_cron.sql): counts only, from V2's own tables; never a person.
create or replace function public.v2_build_digest(day date default (now() at time zone 'utc')::date) returns jsonb
language plpgsql security definer set search_path = public, pg_catalog as $$
declare body jsonb; since timestamptz := (day::timestamptz - interval '1 day'); until timestamptz := day::timestamptz;
begin
  body := jsonb_build_object(
    'day', day,
    'money', jsonb_build_object(
      'payments', (select count(*) from v2_payment_events where verified and created_at >= since and created_at < until and type in ('PAYMENT.SALE.COMPLETED', 'PAYMENT.CAPTURE.COMPLETED')),
      'revenue_ils', (select coalesce(sum(amount), 0) from v2_payment_events where verified and currency = 'ILS' and created_at >= since and created_at < until and type in ('PAYMENT.SALE.COMPLETED', 'PAYMENT.CAPTURE.COMPLETED')),
      'new_subscriptions', (select count(*) from v2_payment_events where verified and created_at >= since and created_at < until and type = 'BILLING.SUBSCRIPTION.ACTIVATED'),
      'cancellations', (select count(*) from v2_payment_events where verified and created_at >= since and created_at < until and type = 'BILLING.SUBSCRIPTION.CANCELLED'),
      'failed_payments', (select count(*) from v2_payment_events where verified and created_at >= since and created_at < until and type in ('BILLING.SUBSCRIPTION.PAYMENT.FAILED', 'PAYMENT.SALE.DENIED')),
      'active_by_tier', (select coalesce(jsonb_object_agg(tier, n), '{}') from (select tier, count(*) n from v2_subscriptions where status = 'ACTIVE' group by tier) x),
      'affiliate_commission', (select coalesce(sum(commission), 0) from v2_conversion_events where type = 'purchase' and at >= since and at < until)),
    'users', jsonb_build_object(
      'new_accounts', (select count(*) from v2_accounts where created_at >= since and created_at < until),
      'active_accounts', (select count(*) from v2_accounts where last_seen_at >= since),
      'accounts', (select count(*) from v2_accounts),
      'links_created', (select count(*) from v2_attribution_tokens where issued_on = (day - 1)),
      'clicks', (select count(*) from v2_conversion_events where type = 'click' and at >= since and at < until),
      'purchases', (select count(*) from v2_conversion_events where type = 'purchase' and at >= since and at < until)),
    'radar', jsonb_build_object(
      'sealed_days', (select count(*) from v2_ledger),
      'latest_sealed', (select max(d) from v2_ledger),
      'claims_sealed', (select count(*) from v2_predictions where d = (day - 1)),
      'graded', (select count(*) from v2_outcomes where graded_on = (day - 1)),
      'hits', (select count(*) from v2_outcomes where graded_on = (day - 1) and result = 'HIT')),
    'security', jsonb_build_object(
      'checks', (select count(*) from v2_security_audits where at >= since and at < until),
      'failed_checks', (select count(*) from v2_security_audits where at >= since and at < until and not ok),
      'isolations', (select count(*) from v2_security_audits where at >= since and at < until and action like 'isolate:%'),
      'honeypot_hits', (select count(*) from v2_honeypot_hits where at >= since and at < until),
      'routes_off', (select coalesce(jsonb_agg(name order by name), '[]') from v2_flags where not enabled)),
    'v1', (select jsonb_build_object('freeze_ok', detail->'v1_freeze_ok', 'checked_at', at) from v2_security_audits where check_name = 'sentinel_outside' order by id desc limit 1),
    'growth', (select jsonb_build_object('id', id, 'angle', angle, 'clicks', clicks, 'signups', signups) from v2_growth_posts where created_at >= since - interval '6 days' order by signups desc, clicks desc limit 1)
  );
  insert into v2_daily_digests (d, body) values (day, body) on conflict (d) do update set body = excluded.body, created_at = now();
  return body;
end $$;
revoke all on function public.v2_build_digest(date) from public, anon, authenticated;
grant execute on function public.v2_build_digest(date) to service_role;
