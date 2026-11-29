-- 🔔 "Tell me when the book locks" (the owner, 29.11: the Genesis Lock card). Applied through the Supabase MCP,
-- never from supabase/migrations/. A browser's push address only (no account, no name, no IP, no key of the
-- visitor's), one row per address, used once and deleted by the radar-v2 function (watch.js). RLS forced; no role
-- but the service role reads or writes it.
create table if not exists public.v2_watchers (
  endpoint text primary key check (endpoint ~ '^https://' and length(endpoint) <= 1024),
  topic text not null check (topic in ('seal', 'grade')),
  created_at timestamptz not null default now()
);
alter table public.v2_watchers enable row level security;
alter table public.v2_watchers force row level security;
revoke all on public.v2_watchers from public, anon, authenticated;
create index if not exists v2_watchers_topic on public.v2_watchers (topic, created_at);
