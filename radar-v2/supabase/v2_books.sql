-- 📚 The sealed book's format v2 (the owner, 29.11: "Uncopyable Hash-Chained Merkle Log", "אופקי אימות 3 / 7 / 14",
-- "TRAP LOCK"). Applied through the MCP before the first seal (never in supabase/migrations/). Widens only what the
-- tables accept; nothing stored is changed, every append-only trigger and RLS policy stays as it is.
--   - v2_ledger_reveals: the books revealed at once now include the input gate (i, added on 29.11 — the old check
--     refused it, so the first seal's mirror would have failed and taken the genesis key book k with it), the
--     day's Merkle book (m: the salted claims' tree root) and the release book (r: the versions and the core
--     registry's SHA-256); the sheets gain the 3-day growth book (g3) and the trap books (t3, t7, t14).
--   - v2_predictions: kind t (a trap: "will not reach its growth line by the due day") and the 3-day horizon.
--   - v2_outcomes: proof (the claim's line, its salt, its leaf and the Merkle path to the day's root), written once
--     with the grade, so one claim can be checked without opening any other claim of the same day.
alter table public.v2_ledger_reveals drop constraint if exists v2_ledger_reveals_book_check;
alter table public.v2_ledger_reveals add constraint v2_ledger_reveals_book_check
  check (book ~ '^(g3|g7|g14|g30|a7|a14|a30|t3|t7|t14|w|v1|k|i|m|r)$');

alter table public.v2_predictions drop constraint if exists v2_predictions_kind_check;
alter table public.v2_predictions add constraint v2_predictions_kind_check check (kind = any (array['g', 'a', 't']));
alter table public.v2_predictions drop constraint if exists v2_predictions_h_check;
alter table public.v2_predictions add constraint v2_predictions_h_check check (h = any (array[3, 7, 14, 30]));

alter table public.v2_outcomes add column if not exists proof jsonb;
