-- 🎙️ The owner's voice sample for the creative reel (the owner, 30.11: "if it is encrypted and protected so nobody can
-- know, I approve"). Two locks: the sample is sealed before it reaches the database (ECIES: X25519 → HKDF-SHA256 →
-- AES-256-GCM, scripts/radar-v2/voice.mjs; the private key opens only on the creative workflow's runner, sealed with
-- the workflows' secret), and the sealed bytes are kept in Supabase Vault (encrypted at rest), as base64, under the name
-- v2_owner_voice. Nothing in the repository holds it. The one reader returns it to the service role only (the
-- function's machine door /api/v2/creative/voice, cron auth; anyone else gets the same 404 as an unknown address).
-- The secret itself is written once by hand (vault.create_secret) and never appears in this file.
create or replace function public.v2_owner_voice() returns text
language sql stable security definer set search_path = '' as $$
  select encode(decode(s.decrypted_secret, 'base64'), 'hex') from vault.decrypted_secrets s where s.name = 'v2_owner_voice' limit 1;
$$;
revoke all on function public.v2_owner_voice() from public, anon, authenticated;
grant execute on function public.v2_owner_voice() to service_role;
