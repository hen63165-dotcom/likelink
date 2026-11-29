-- 🛡️ The no-fixture guard (the owner, 29.11: "ודא שאפס רשומות בדיקה/Seed קיימות במסד הנתונים החי"). Applied
-- through the MCP (never in supabase/migrations/). A row the sealed book refuses before it is written:
--   - a day after today in Israel (the book only records days that have come), or before V2's first day;
--   - a root or chain that is not 64 lowercase hex characters, or one character repeated 64 times (aaaa…);
--   - a previous link that is neither a real hash nor the genesis (64 zeros).
-- Predictions and outcomes are held to the same calendar. The append-only triggers are unchanged.
create or replace function public.v2_ledger_guard() returns trigger
language plpgsql set search_path = public as $$
declare today date := (now() at time zone 'Asia/Jerusalem')::date;
begin
  if new.d > today or new.d < date '2026-11-30' then raise exception 'v2_ledger_guard: day out of range'; end if;
  if new.root !~ '^[0-9a-f]{64}$' or new.root ~ '^(.)\1{63}$' then raise exception 'v2_ledger_guard: root'; end if;
  if new.chain !~ '^[0-9a-f]{64}$' or new.chain ~ '^(.)\1{63}$' then raise exception 'v2_ledger_guard: chain'; end if;
  if new.prev !~ '^[0-9a-f]{64}$' or (new.prev ~ '^(.)\1{63}$' and new.prev <> repeat('0', 64)) then raise exception 'v2_ledger_guard: prev'; end if;
  return new;
end $$;
create or replace trigger v2_ledger_guard before insert on public.v2_ledger for each row execute function public.v2_ledger_guard();

create or replace function public.v2_day_guard() returns trigger
language plpgsql set search_path = public as $$
declare today date := (now() at time zone 'Asia/Jerusalem')::date;
begin
  if new.d > today or new.d < date '2026-11-30' then raise exception 'v2_day_guard: day out of range'; end if;
  return new;
end $$;
create or replace trigger v2_predictions_day_guard before insert on public.v2_predictions for each row execute function public.v2_day_guard();
create or replace trigger v2_reveals_day_guard before insert on public.v2_ledger_reveals for each row execute function public.v2_day_guard();
revoke all on function public.v2_ledger_guard() from public, anon, authenticated;
revoke all on function public.v2_day_guard() from public, anon, authenticated;
