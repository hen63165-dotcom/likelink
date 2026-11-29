-- 📡 Radar V2's two nightly jobs inside the database (pg_cron), applied through the Supabase MCP. Both
-- run plain SQL functions from v2_accounts.sql: no secret, no outside call, nothing of V1.
--   v2-purge   01:30 UTC  hashed visitor ids older than 24 h, honeypot notes, stale challenges, free
--                         accounts idle 90 days (never one with a live subscription), audits after 365 days
--   v2-digest  03:50 UTC  yesterday's digest for the command room (counts only)
create extension if not exists pg_cron;
select cron.schedule('v2-purge', '30 1 * * *', $$select public.v2_purge()$$);
select cron.schedule('v2-digest', '50 3 * * *', $$select public.v2_build_digest()$$);
