---
name: skill-fortress-guard
description: Run and read Radar V2's security checks and keep the command room locked to the owner — the hourly sentinel (scripts/radar-v2/sentinel.mjs), the stealth 404 of /api/v2/admin/*, the passkey rules, the lockdown switch, the database's RLS and append-only triggers, the zero-leakage answer rules, and the owner's lost-key reset. Use when the owner asks "is it safe?", after any change to radar-v2/edge or the v2_* tables, when the sentinel or the security log shows a failure, or before adding any new /api/v2 route.
---

# Fortress guard (Radar V2)

## The rules (never relax them)

- `/api/v2/admin/*` answers **exactly** like an unknown address (404 `not_found`) to everyone without the owner's `ll2_owner` cookie. A new admin route goes under `owner.js` after `if (!s) return nf(route)`.
- One owner key: the first passkey only with her verified Studio session (`OWNER_EMAIL` → `ADMIN_EMAIL` → first confirmed account); the database refuses a second (`v2_passkeys_one_owner`). No code path creates another admin.
- Sessions: HttpOnly, Secure, SameSite=Strict cookies, HMAC with a key derived from `AUTOPILOT_SECRET` (`io.js` `sessionMac`); owner 15 minutes renewed per request; `logout` bumps the epoch.
- Every POST that a cookie authorises passes `sameSite(req)` (Origin = the site, or `sec-fetch-site: same-origin`).
- Every answer goes through `out`/`fail`; an error is a fixed code (`public.js` `ERRORS`), never a message; `FORBIDDEN` words never appear (`leaks`).
- Payments: nothing is written before PayPal's own `verify-webhook-signature` says SUCCESS for this webhook id; the subscription is then read back from PayPal.
- No IP is stored anywhere; the visitor hash is daily-salted and erased after 24 hours (`v2_purge`).

## Checks

- Locally: `node --test tests/v2*.test.mjs` (auth flow, stealth 404, strikes, lockdown, push, webhook, isolation, sentinel).
- Live, from the database (the sandbox cannot reach supabase.co): `select net.http_get('https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2/api/v2/admin/overview')`, then read `net._http_response`. Expect 404 for the room, 401 for `/api/v2/me`, 401 for a forged webhook.
- Database: `select public.v2_security_check()` → `tables = rls_forced`, `anon_readable` only `v2_ledger`, `v2_ledger_reveals`.
- The hourly sentinel (Actions → "Radar V2 sentinel", from main) records in `v2_security_audits`; the room's "אבטחה" tab shows it.

## When something fails

- A leak or an open door on a public route: the sentinel already switched it off (`v2_flags`). Fix the code, deploy, verify, then switch it back on from the room. The sentinel never switches a route back on.
- An attack in progress: the room's "הפעלת מצב נעילה" pauses every public route at once (`public` flag); payments keep arriving.
- The owner lost her device: Actions → "Radar V2 sentinel" → Run workflow → `reset_owner_key` = `RESET`; she registers the new device with her Studio session.
- Never rotate `AUTOPILOT_SECRET` to "fix" something: every issued link, session and sealed VAPID key depends on it.

## Honest limits (say them)

- The rate limiter and the 3-strike block are per function instance (in memory).
- The repository is public: the code can be read; the keys, the state and the owner's passkey cannot.
- A passkey that syncs (iCloud Keychain, Google Password Manager) lives on her other devices of the same account too.
