-- 📡 Radar V2's tables (stage 5). PREPARED ONLY — kept outside supabase/migrations/ on purpose: a file
-- there is applied to PRODUCTION on the next push to main (CLAUDE.md). It runs only after the owner's
-- go-live "כן", by the Supabase MCP or the SQL editor, once, in one transaction.
-- Rules: new tables only (every name starts with v2_), nothing of Radar V1 or the site is touched;
-- RLS on every table; the proof tables are append only (a trigger refuses UPDATE, DELETE and TRUNCATE,
-- for every role, the service role included); no IP address, no buyer's name, no e-mail is stored:
-- a visit is a daily-salted hash only. Checked on a local Postgres 16 (tests/v2Sql.test.mjs).
begin;

-- The refusal every append-only table shares.
create or replace function public.v2_append_only() returns trigger
language plpgsql as $$
begin
  raise exception 'radar v2: % is append only (% refused)', tg_table_name, tg_op using errcode = '42501';
end $$;

-- 1. Entities: one product, one id.
create table public.v2_entities (
  canonical_id text primary key check (canonical_id ~ '^lk_[a-z2-9]{10}$'),
  category text not null default '',
  founder_source text not null default 'ae',
  founder_id text not null,
  first_seen date not null,
  created_at timestamptz not null default now()
);
create table public.v2_entity_members (
  source text not null check (source in ('ae')),
  source_id text not null check (source_id ~ '^[0-9]{6,20}$'),
  canonical_id text not null references public.v2_entities(canonical_id),
  how text not null check (how in ('founder', 'photo', 'title+photo', 'title', 'exact title')),
  confidence real not null check (confidence between 0 and 1),
  joined_on date not null,
  primary key (source, source_id)
);
create table public.v2_entity_events (
  id bigserial primary key,
  d date not null,
  kind text not null check (kind in ('split', 'merge')),
  from_id text not null,
  to_id text not null,
  member text not null,
  why text not null,
  created_at timestamptz not null default now()
);

-- 2. Predictions, outcomes and the ledger (the proof).
create table public.v2_predictions (
  id text primary key,
  d date not null,
  kind text not null check (kind in ('g', 'a')),
  h int not null check (h in (7, 14, 30)),
  contender text not null check (contender in ('v2', 'rank', 'random', 'twin', 'canary')),
  canonical_id text not null references public.v2_entities(canonical_id),
  claim jsonb not null,          -- basket + base (growth) or phrase + world base (arrival); never a score
  due date not null,
  weights_version text,
  created_at timestamptz not null default now()
);
create table public.v2_outcomes (
  prediction_id text primary key references public.v2_predictions(id),
  result text not null check (result in ('HIT', 'MISS', 'UNREAD')),
  pct real,
  lead_days int,
  graded_on date not null,
  created_at timestamptz not null default now()
);
create table public.v2_ledger (
  d date primary key,
  root text not null check (root ~ '^[0-9a-f]{64}$'),
  prev text not null check (prev ~ '^[0-9a-f]{64}$'),
  chain text not null unique check (chain ~ '^[0-9a-f]{64}$'),
  books jsonb not null,
  ots jsonb not null default '[]',
  sig jsonb,
  revealed jsonb not null default '{}',
  created_at timestamptz not null default now()
);
-- The weights, encrypted (the black box): only the version and the SHA-256 the w book commits to are
-- readable; the numbers are AES-256-GCM ciphertext, opened only in the daily run's memory.
create table public.v2_weights_vault (
  version text primary key,
  horizon int not null check (horizon in (7, 14, 30)),
  role text not null check (role in ('current', 'canary', 'retired')),
  committed_sha text not null check (committed_sha ~ '^[0-9a-f]{64}$'),
  ciphertext text not null,
  created_at timestamptz not null default now()
);

-- 3. The closed loop: attribution tokens and conversion events.
create table public.v2_workspaces (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  persona text not null check (persona in ('shop', 'importer', 'affiliate', 'media_buyer', 'creator')),
  markets text[] not null default '{}',
  niches text[] not null default '{}',
  consent_version text not null,      -- the V2 terms the owner accepted before anything was stored
  consent_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table public.v2_workspace_members (
  workspace_id uuid not null references public.v2_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  primary key (workspace_id, user_id)
);
create table public.v2_attribution_tokens (
  token text primary key check (token ~ '^[a-z2-9]{12}$'),
  canonical_id text references public.v2_entities(canonical_id),
  prediction_id text references public.v2_predictions(id),
  market text check (market ~ '^[A-Z]{2}$'),
  channel text not null check (channel ~ '^[a-z0-9_]{2,24}$'),
  workspace_id uuid references public.v2_workspaces(id) on delete cascade,
  kit_id text,
  destinations jsonb not null,        -- the ordered, checked store links (the failover list)
  arms jsonb not null default '[]',   -- the kit's variants for the bandit
  issued_on date not null default current_date,
  active boolean not null default true
);
create table public.v2_conversion_events (
  id bigserial primary key,
  token text references public.v2_attribution_tokens(token),
  type text not null check (type in ('click', 'dm', 'lead', 'purchase', 'refund')),
  arm smallint,
  market text check (market ~ '^[A-Z]{2}$'),
  value numeric,
  currency text check (currency ~ '^[A-Z]{3}$'),
  commission numeric,
  source text not null check (source in ('go', 'dm_bot', 'aliexpress_orders', 'shopify', 'wix', 'woocommerce', 'reported')),
  truth text not null check (truth in ('MEASURED', 'VERIFIED_BY_STORE', 'MATCHED_BY_ITEM_TIME', 'REPORTED')),
  provider_event_id text,
  session_hash text check (session_hash ~ '^[0-9a-f]{32}$'),   -- a daily-salted hash; never an IP
  at timestamptz not null default now(),
  unique (source, provider_event_id)
);
create table public.v2_conversion_daily (
  canonical_id text not null,
  market text not null,
  channel text not null,
  d date not null,
  clicks int not null default 0,
  dms int not null default 0,
  purchases int not null default 0,
  revenue numeric not null default 0,
  commission numeric not null default 0,
  primary key (canonical_id, market, channel, d)
);

-- 4. Workspaces: watching, alerts, decisions, automation rules, kits.
create table public.v2_watchlist (
  workspace_id uuid not null references public.v2_workspaces(id) on delete cascade,
  canonical_id text not null references public.v2_entities(canonical_id),
  added_at timestamptz not null default now(),
  primary key (workspace_id, canonical_id)
);
create table public.v2_alerts (
  id bigserial primary key,
  workspace_id uuid not null references public.v2_workspaces(id) on delete cascade,
  canonical_id text not null,
  kind text not null check (kind in ('window_open', 'window_closing', 'exit', 'failover')),
  d date not null,
  via text check (via in ('push', 'telegram', 'email')),
  sent_at timestamptz,
  provider_id text
);
create table public.v2_decisions (
  id bigserial primary key,
  workspace_id uuid not null references public.v2_workspaces(id) on delete cascade,
  canonical_id text not null,
  decision text not null check (decision in ('bought', 'listed', 'promoted', 'skipped')),
  note text check (char_length(note) <= 500),
  outcome jsonb,
  at timestamptz not null default now()
);
create table public.v2_automation_rules (
  id bigserial primary key,
  workspace_id uuid not null references public.v2_workspaces(id) on delete cascade,
  rule jsonb not null,                -- budget, margin floor, niches: the guardrails the owner set
  active boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.v2_kits (
  canonical_id text not null references public.v2_entities(canonical_id),
  market text not null,
  persona text not null check (persona in ('shop', 'importer', 'affiliate', 'media_buyer', 'creator')),
  d date not null,
  kit jsonb not null,
  primary key (canonical_id, market, persona, d)
);
create table public.v2_world_pulse (
  d date not null,
  market text not null check (market ~ '^[A-Z]{2}$'),
  kind text not null check (kind in ('holiday', 'fx', 'trending')),
  value jsonb not null,
  source text not null,
  primary key (d, market, kind)
);
create table public.v2_honeypot_hits (
  id bigserial primary key,
  at timestamptz not null default now(),
  path text not null,
  visitor_hash text not null check (visitor_hash ~ '^[0-9a-f]{32}$')   -- daily-salted; never an IP
);

-- Append only: the proof never changes once written.
do $$
declare t text;
begin
  foreach t in array array['v2_ledger', 'v2_predictions', 'v2_outcomes', 'v2_entity_events', 'v2_conversion_events', 'v2_weights_vault'] loop
    execute format('create trigger %I before update or delete on public.%I for each row execute function public.v2_append_only()', t || '_no_change', t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.v2_append_only()', t || '_no_truncate', t);
  end loop;
end $$;

-- RLS on every V2 table; nothing is readable or writable by default.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'v2\_%' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Public: the ledger only (hashes, proofs, signatures and texts already past their reveal day).
grant select on public.v2_ledger to anon, authenticated;
create policy v2_ledger_public_read on public.v2_ledger for select to anon, authenticated using (true);

-- A workspace is seen only by its members; created only by the signed-in owner, with consent.
grant select, insert, update on public.v2_workspaces to authenticated;
create policy v2_ws_read on public.v2_workspaces for select to authenticated
  using (exists (select 1 from public.v2_workspace_members m where m.workspace_id = id and m.user_id = auth.uid()));
create policy v2_ws_insert on public.v2_workspaces for insert to authenticated
  with check (owner = auth.uid() and consent_at is not null and consent_version <> '');
create policy v2_ws_update on public.v2_workspaces for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());

grant select on public.v2_workspace_members to authenticated;
create policy v2_members_read on public.v2_workspace_members for select to authenticated using (user_id = auth.uid());

-- The workspace's own records: members read and add; nobody reads another workspace's.
do $$
declare t text;
begin
  foreach t in array array['v2_watchlist', 'v2_decisions', 'v2_automation_rules', 'v2_alerts'] loop
    execute format('grant select, insert on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (exists (select 1 from public.v2_workspace_members m where m.workspace_id = %I.workspace_id and m.user_id = auth.uid()))', t || '_read', t, t);
    execute format('create policy %I on public.%I for insert to authenticated with check (exists (select 1 from public.v2_workspace_members m where m.workspace_id = %I.workspace_id and m.user_id = auth.uid()))', t || '_insert', t, t);
  end loop;
end $$;
grant usage, select on sequence public.v2_alerts_id_seq, public.v2_decisions_id_seq, public.v2_automation_rules_id_seq to authenticated;

-- The owner of a new workspace is its first member (the server writes it with the service role, in
-- the same request that creates the workspace).
commit;
