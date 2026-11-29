-- 📡 Radar V2, stage 6c (the owner, 29.11: the command room's overview, the lockdown switch, refund
-- requests). Applied through the Supabase MCP, never from supabase/migrations/. New v2_* objects only.

-- A refund is never sent by the code: the cancellation records a request, the owner pays it in PayPal
-- and marks it done with PayPal's refund id. Kept with the payment records (no foreign key, 7 years).
create table public.v2_refund_requests (
  id text primary key check (id ~ '^rr_[A-Za-z0-9_-]{6,80}$'),
  account_id uuid,
  provider_ref text not null,
  env text not null check (env in ('sandbox', 'live')),
  amount numeric not null check (amount >= 0),
  fee numeric not null default 0 check (fee >= 0),
  currency text not null default 'ILS' check (currency ~ '^[A-Z]{3}$'),
  reason text not null check (reason in ('cooling_off_14d', 'yearly_unused_months')),
  created_at timestamptz not null default now(),
  done_at timestamptz,
  done_ref text check (done_ref is null or done_ref ~ '^[A-Z0-9]{8,30}$')
);
alter table public.v2_refund_requests enable row level security;
alter table public.v2_refund_requests force row level security;
revoke all on public.v2_refund_requests from anon, authenticated;

-- The owner's switches beside the sentinel's: `public` (lockdown: every public route paused at once),
-- `accounts` (sign-in and sign-up) and `billing` (checkout). All on; the owner turns them off herself.
insert into public.v2_flags (name, enabled) values ('public', true), ('accounts', true), ('billing', true) on conflict (name) do nothing;

-- The command room's overview: counts and sums only, from V2's own tables; never a person or a hash.
create or replace function public.v2_overview() returns jsonb
language sql stable security definer set search_path = public, pg_catalog as $$
  select jsonb_build_object(
    'at', now(),
    'money', jsonb_build_object(
      'revenue_month_ils', (select coalesce(sum(amount), 0) from v2_payment_events where verified and currency = 'ILS' and type in ('PAYMENT.SALE.COMPLETED', 'PAYMENT.CAPTURE.COMPLETED') and created_at >= date_trunc('month', now())),
      'revenue_total_ils', (select coalesce(sum(amount), 0) from v2_payment_events where verified and currency = 'ILS' and type in ('PAYMENT.SALE.COMPLETED', 'PAYMENT.CAPTURE.COMPLETED')),
      'payments_month', (select count(*) from v2_payment_events where verified and type in ('PAYMENT.SALE.COMPLETED', 'PAYMENT.CAPTURE.COMPLETED') and created_at >= date_trunc('month', now())),
      'active_by_tier', (select coalesce(jsonb_object_agg(tier, n), '{}') from (select tier, count(*) n from v2_subscriptions where status = 'ACTIVE' group by tier) x),
      'pending', (select count(*) from v2_subscriptions where status = 'PENDING' and created_at > now() - interval '1 day'),
      'failed_payments_30d', (select count(*) from v2_payment_events where verified and type in ('BILLING.SUBSCRIPTION.PAYMENT.FAILED', 'PAYMENT.SALE.DENIED') and created_at > now() - interval '30 days'),
      'refunds_open', (select count(*) from v2_refund_requests where done_at is null)),
    'users', jsonb_build_object(
      'accounts', (select count(*) from v2_accounts),
      'active_7d', (select count(*) from v2_accounts where last_seen_at > now() - interval '7 days'),
      'new_7d', (select count(*) from v2_accounts where created_at > now() - interval '7 days'),
      'by_goal', (select coalesce(jsonb_object_agg(coalesce(goal, 'none'), n), '{}') from (select goal, count(*) n from v2_accounts group by goal) x)),
    'radar', jsonb_build_object(
      'sealed_days', (select count(*) from v2_ledger),
      'first_sealed', (select min(d) from v2_ledger),
      'latest_sealed', (select max(d) from v2_ledger),
      'claims', (select count(*) from v2_predictions),
      'graded', (select count(*) from v2_outcomes where result <> 'UNREAD'),
      'hits', (select count(*) from v2_outcomes where result = 'HIT')),
    'security', jsonb_build_object(
      'checks_24h', (select count(*) from v2_security_audits where at > now() - interval '24 hours'),
      'failed_24h', (select count(*) from v2_security_audits where at > now() - interval '24 hours' and not ok),
      'last_check', (select max(at) from v2_security_audits where check_name = 'sentinel_outside'),
      'honeypot_24h', (select count(*) from v2_honeypot_hits where at > now() - interval '24 hours'),
      'blocks_24h', (select count(*) from v2_security_audits where at > now() - interval '24 hours' and check_name = 'admin_block')),
    'v1', (select jsonb_build_object('freeze_ok', detail->'v1_freeze_ok', 'checked_at', at) from v2_security_audits where check_name = 'sentinel_outside' order by id desc limit 1),
    'digests_unread', (select count(*) from v2_daily_digests where read_at is null)
  )
$$;
revoke all on function public.v2_overview() from public, anon, authenticated;
grant execute on function public.v2_overview() to service_role;

-- The buyer's confirmation that the purchase is for business use (the owner, 29.11: Radar V2 is sold to
-- businesses, shops and marketers), recorded with the subscription it was given for.
alter table public.v2_subscriptions add column if not exists purpose text check (purpose is null or purpose = 'business');
alter table public.v2_subscriptions add column if not exists purpose_at timestamptz;
