-- 🗄️ Radar V2's hourly snapshot backup (the owner, 29.11). Applied through the Supabase MCP, never from
-- supabase/migrations/. New v2_* objects only; RLS forced, no role but the service role reads or writes.

-- One row per snapshot: what it holds (counts per part, never a row), the file's SHA-256 and the signing
-- key that signed it, and whether the file is on the release (stored) or the clean history let it go.
create table if not exists public.v2_backups (
  id text primary key check (id ~ '^v2b-[0-9]{8}T[0-9]{4}Z-[a-z0-9]{4}$'),
  at timestamptz not null default now(),
  name text not null unique check (name ~ '^v2b-[0-9]{8}T[0-9]{4}Z-[a-z0-9]{4}\.json$'),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  size integer not null check (size > 0),
  counts jsonb not null default '{}'::jsonb,
  kid text not null check (kid ~ '^[0-9a-f]{16}$'),
  pub text not null check (pub ~ '^[A-Za-z0-9_-]{40,60}$'),
  state text not null default 'made' check (state in ('made', 'stored', 'pruned')),
  stored_at timestamptz,
  pruned_at timestamptz
);
alter table public.v2_backups enable row level security;
alter table public.v2_backups force row level security;
revoke all on public.v2_backups from public, anon, authenticated;
create index if not exists v2_backups_at on public.v2_backups (at desc);

-- An account its owner deleted is never brought back by a restore: only the SHA-256 of its random id is
-- kept, for 45 days (longer than any snapshot is kept).
create table if not exists public.v2_deleted_accounts (
  account_hash text primary key check (account_hash ~ '^[0-9a-f]{64}$'),
  at timestamptz not null default now()
);
alter table public.v2_deleted_accounts enable row level security;
alter table public.v2_deleted_accounts force row level security;
revoke all on public.v2_deleted_accounts from public, anon, authenticated;

-- After a restore added subscriptions back with their own numbers, the next new one gets a free number.
create or replace function public.v2_backup_reseq() returns void
language sql security definer set search_path = public, pg_catalog as $$
  select setval('public.v2_subscriptions_id_seq', greatest(1, (select coalesce(max(id), 0) from public.v2_subscriptions), (select last_value from public.v2_subscriptions_id_seq)), true)
$$;
revoke all on function public.v2_backup_reseq() from public, anon, authenticated;
grant execute on function public.v2_backup_reseq() to service_role;
