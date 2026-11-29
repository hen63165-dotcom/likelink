-- 🥇 The gold envelope's one holder, the monthly credit's flags, and the calibration loop's sealed report (the owner,
-- 29.11: "שער ביטחון גבוה", "מעטפות בלעדיות 1-of-1 + אחריות אפס סיכון", "לולאת כיול סגורה"). Prepared on a branch;
-- applied through the MCP only with her approval, and BEFORE the code that uses it is merged (never in
-- supabase/migrations/). New v2_* objects and two widened checks only; nothing stored is changed, every append-only
-- trigger and RLS policy stays as it is.
--   - v2_gold_claims: which Business account holds which envelope, from when, until when (one holder per envelope,
--     ever: the primary key). Readable by the service role only; deleted with its account.
--   - v2_credit_flags: one row per account and month whose verified record fell under the owner's line; PENDING until
--     she approves (a refund request she pays in PayPal) or dismisses it.
--   - v2_brain_vault: the kind `signals` (the calibration loop's per-signal report, AES-256-GCM, status shadow).
--   - v2_refund_requests: the reason `monthly_credit`.
create table if not exists public.v2_gold_claims (
  prediction_id text primary key references public.v2_predictions(id),
  d date not null,
  canonical_id text not null references public.v2_entities(canonical_id),
  account_id uuid not null references public.v2_accounts(id) on delete cascade,
  claimed_on date not null,
  until date not null check (until > claimed_on),
  created_at timestamptz not null default now()
);
create index if not exists v2_gold_claims_account on public.v2_gold_claims (account_id, until);
create index if not exists v2_gold_claims_until on public.v2_gold_claims (until);
alter table public.v2_gold_claims enable row level security;
alter table public.v2_gold_claims force row level security;
revoke all on public.v2_gold_claims from anon, authenticated;

create table if not exists public.v2_credit_flags (
  id text primary key check (id ~ '^cf_[0-9]{4}-[0-9]{2}_[0-9a-f-]{36}$'),
  month text not null check (month ~ '^[0-9]{4}-[0-9]{2}$'),
  account_id uuid not null references public.v2_accounts(id) on delete cascade,
  tier text not null check (tier in ('pro', 'business')),
  provider_ref text not null,
  env text not null check (env in ('sandbox', 'live')),
  rate numeric not null check (rate >= 0 and rate <= 100),
  line int not null check (line between 1 and 99),
  n int not null check (n > 0),
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'DISMISSED')),
  amount numeric check (amount is null or amount >= 0),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.v2_credit_flags enable row level security;
alter table public.v2_credit_flags force row level security;
revoke all on public.v2_credit_flags from anon, authenticated;

alter table public.v2_brain_vault drop constraint if exists v2_brain_vault_kind_check;
alter table public.v2_brain_vault add constraint v2_brain_vault_kind_check
  check (kind in ('brain', 'weights', 'thresholds', 'strategy', 'copy', 'signals'));

alter table public.v2_refund_requests drop constraint if exists v2_refund_requests_reason_check;
alter table public.v2_refund_requests add constraint v2_refund_requests_reason_check
  check (reason in ('cooling_off_14d', 'yearly_unused_months', 'monthly_credit'));
