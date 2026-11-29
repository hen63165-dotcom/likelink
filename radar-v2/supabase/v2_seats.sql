-- 🪑 Capacity-constrained alpha (the owner, 29.11): the crowding guard's record and the leak finder's block. Applied
-- through the MCP (never in supabase/migrations/). New table v2_pick_views (which paying account opened which open pick,
-- once; never readable by anon or a signed-in browser; deleted with its account) and v2_accounts.blocked_at (a blocked
-- account is signed out everywhere and every route answers it as signed out). The seat and crowding caps are v2_config
-- rows (business_seats, crowding), written only from the command room.
create table if not exists public.v2_pick_views (
  account_id uuid not null references public.v2_accounts(id) on delete cascade,
  prediction_id text not null check (char_length(prediction_id) between 10 and 80),
  first_at timestamptz not null default now(),
  primary key (account_id, prediction_id)
);
create index if not exists v2_pick_views_pick on public.v2_pick_views (prediction_id);
alter table public.v2_pick_views enable row level security;
alter table public.v2_pick_views force row level security;
revoke all on public.v2_pick_views from anon, authenticated;

alter table public.v2_accounts add column if not exists blocked_at timestamptz;
