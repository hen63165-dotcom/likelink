# Radar V2 — the go-live of stages 5–9 (the owner's "כן", 29.11.2026)

The owner approved the tables, the function and the routes, and the V2 terms ("כן לטבלאות", "כן לפונקציה ולנתיבים", "כן לתנאים"). Radar V1, its routes and its 30-morning test stay untouched: `tests/v2Isolation.test.mjs` pins all 86 of V1's engine files, and the hourly sentinel checks the same pin from outside.

| # | Step | State | How it was checked |
|---|---|---|---|
| 1 | `radar-v2/supabase/v2_tables.sql` applied (Supabase MCP `apply_migration`: `radar_v2_tables`, `radar_v2_append_only_search_path`, `radar_v2_ledger_reveals`) | **Live** 29.11 | 23 `v2_*` tables, RLS forced on all 23, 8 append-only triggers, anon reads only `v2_ledger` and `v2_ledger_reveals` (`v2_security_check()`). V1 unchanged: the `kv` policies' md5 `50fd4546…` before and after, the 84 grants and the 1,402 kv rows the same. `tests/v2Sql.test.mjs` runs the same file on a local Postgres 16. |
| 2 | Edge Function `radar-v2` (`radar-v2/edge/index.js`, `core.js`, `public.js`, `../lib/ledger.js`, `../lib/config.js`), `verify_jwt: false` | **Live**, version 3 | Probed from the database (pg_net) and through the site: pulse 200, an unsealed day 404 `not_sealed`, a forged `/go` token 404 before any read, ingest and selfcheck 401 without the machine secret, a honeypot 404 and the same visitor 429 after it, a 32-hex daily hash stored and never an IP. `radar-v2/edge/deployed.json` pins the deployed files' SHA-256 and `tests/v2Edge.test.mjs` fails when the repository differs from what runs. `api` was not redeployed. |
| 3 | The run mirrors what it sealed (`scripts/radar-v2/ingest.mjs`, the last step of `radar-v2.yml`, main only, `AUTOPILOT_SECRET`) | Ready; first real mirror after the first sealed morning (30.11) | `tests/v2Ingest.test.mjs`: claims only (never a score, flag or weight), tables in reference order, insert-or-ignore, stops at the first refusal, sends nothing without the secret. |
| 4 | Routes: `/api/v2/*` → `radar-v2` | **Live** | A Vercel project route `api-v2-to-radar-v2` placed **before** the existing `api-to-edge` (the dashboard's `/api/*` route runs first; that route was not edited). Checked on the staged alias first: `/api/v2/pulse` reached radar-v2 and `/api/autopilot?mode=status` still reached `api`. Undo: restore route version `401e1d2c-ab0f-4cf8-b103-89f50920aa2f`. The same rewrite is in `vercel.json` too. |
| 4b | `/go/:token` → `radar-v2` | With the merge to main | A `vercel.json` rewrite only (no project route matches `/go`). |
| 5 | The V2 terms and privacy | Drafts in `radar-v2/legal/` | They are shown and accepted in the login flow before anything of a user is stored; the `[OWNER_INPUT: …]` places (contact e-mail, retention periods) need the owner, and a lawyer's review is recommended. |
| 6 | `/v2` (the ledger, checked in the visitor's browser) and `/v1-benchmark` (V1's 30-morning test) | With the merge to main | `tests/v2Page.test.mjs`: the page's texts equal the ledger's byte for byte, a real Ed25519 signature passes and a forged one fails, the GitHub Pages mirror's HTML is never read as data, no outside script or font, `noindex` for now, and public copy says only what is. |
| 7 | The hourly sentinel (`.github/workflows/radar-v2-sentinel.yml`, `scripts/radar-v2/sentinel.mjs`) | From the merge to main | `tests/v2Sentinel.test.mjs`. Every hour: the dependency scan (high and above), V1's freeze, simulated attacks on both doors (the function and the site), the database's own check; all recorded in `v2_security_audits`. A route that leaked, let an unauthenticated write through, or redirected a forged link is switched off in `v2_flags` (it answers "paused") until a person switches it back on. A slow or failed answer is reported and never isolates. |

## What the sentinel never does by itself

- **Rotate a key.** Every `/go` token's check letters, every visitor hash and every signature depend on the keys; a rotated key breaks them all. Rotation is the owner's decision, done by hand.
- **Change a table, a policy or code.** It reports; the fix goes through a branch, the tests, a PR and the owner's yes.
- **Turn an isolated route back on.** That is a person's step: `update v2_flags set enabled = true, reason = null where name = '<route>'`.

## Not built yet (each waits for the owner)

- **Login** (magic link / one-time code; Google needs her OAuth client), **PayPal tiers** (Free / Pro / Business: the prices are hers to set) and the **webhook** to radar-v2 (verified by fetching the subscription from PayPal itself).
- **The main site's redesign**: shown to her as a design first, before it replaces the live home page.

## Honest limits

- **AliExpress's sub-tracking.** `/go/` adds `af` (channel), `dp` (token) and `cn` (campaign), the parameters AliExpress Portals' help page names. Whether the order report returns them is known only from the first real order; until then a sale is matched by item and time and labelled `MATCHED_BY_ITEM_TIME`, never `VERIFIED_BY_STORE`.
- **Failover** moves a click to another listing of the same product. Each destination needs the owner's tracked link for that listing (`link.generate`, on the app V1 uses, so it is capped and runs after V1's morning run).
- **No rates before 30 real clicks.** No CVR, EPC or "winning variant" is shown below 30 real clicks.
- **The rate limit is per instance** (in memory): a determined scraper across many instances is slowed, not stopped. The honeypots and robots.txt (`Disallow: /api/`) are the other layers.
- **Commit, then reveal** is not zero-knowledge: an open sheet's text is hidden by its SHA-256 until its reveal day; the reveal shows it whole.
- **The world pulse** is context only; weather is left out (the free weather APIs found are non-commercial).
- **Stock and returns.** Stock is in no open door V2 reads. Returns exist only in the owner's own order report.

## Stage 6b–6c: the command room, passkey accounts and PayPal (29.11)

- Function `radar-v2` version 5 (`radar-v2/edge/deployed.json`, build fingerprint on `/api/v2/pulse`).
- Tables: `v2_accounts`, `v2_passkeys`, `v2_challenges`, `v2_daily_digests`, `v2_push_subscriptions`, `v2_config`, `v2_payment_events` (append only, 7 years), `v2_brain_vault`, `v2_growth_posts`, `v2_refund_requests`; functions `v2_purge()`, `v2_build_digest()`, `v2_overview()`; pg_cron jobs `v2-purge` 01:30 UTC and `v2-digest` 03:50 UTC. Applied through the MCP (`radar-v2/supabase/v2_accounts.sql`, `v2_cron.sql`, `v2_billing.sql`).
- The owner's first visit: sign in to the Studio in the same browser, open `/admin`, press "רישום המכשיר הזה". From then on the passkey alone opens the room.
- Lost device: Actions → "Radar V2 sentinel" → Run workflow → `reset_owner_key` = `RESET`, then register the new device as on the first day.
- Paid plans: the room's "תשלומים" tab → "הכנת המסלולים ב־PayPal" (creates the product, 4 plans and the webhook in the current `PAYPAL_ENV`), then "פתיחת הרכישה". Before opening: the dealer's identity that 14ג requires for a distance sale.
- Checked live after the deploy: the room's addresses answer 404 exactly like an unknown address, `/api/v2/me` 401, a forged PayPal event 401, the running build = the repository's.

## Stage 6d: sold to businesses, the dealer's details, what a plan opens (29.11, function version 6)

- (Superseded the same day, see 6e.) Checkout asked the buyer to confirm a business purchase. Terms `v2-2026-11-29b`.
- The command room's "תשלומים" tab has "פרטי העסק": saved encrypted, shown on `/v2-account` before payment only when "show" is ticked and name, dealer number and address are filled.
- `/api/v2/me/picks`: Free sees the count of open sealed picks, Pro V2's own open picks, Business every contender and a daily file. Real content exists from the first sealed sheet (30.11).
- Live checks after the deploy (pg_net): pulse `build` 0c29f5c496099749 = the repository; `/api/v2/business` 200 `{"set":false}` (also through likelink2.vercel.app); `/api/v2/admin/business` 404 without her session; `/api/v2/me/picks` 401 without a sign-in.
- Her three steps to open paid plans: `/admin` (signed in to the Studio in the same browser) → register the passkey → "הכנת המסלולים ב־PayPal" → "פתיחת הרכישה". Nothing in PayPal is created before she presses the button.

## Stage 6e: open to everyone, the machine's door to billing, the feed on Supabase Cron (29.11, function version 7)

- Checkout is open to everyone (B2C and B2B, the owner's decision). The business box is optional and stored when ticked. Terms `v2-2026-11-29c` (from release 2.3.0: `v2-2026-11-30a`, the gold envelope and the monthly credit).
- `POST /api/v2/admin/billing/open` (cron auth only): the same idempotent PayPal setup and switch as the room's buttons. Actions → "Radar V2 sentinel" → `billing=OPEN` (main only).
- The feed: pg_cron `v2-feed` hourly at :12 → `/api/v2/feed/run` with the Vault token. Posts only from the sealed ledger and the graded claims; the site's list, Atom, the brand Telegram channel and webhook. Quiet on Saturday and Friday from 15:00.
- Live checks (pg_net): pulse `build` cd0e864f24da3018 = the repository; `/api/v2/feed` 200 `{"posts":[]}`; `/api/v2/feed.xml` 200 through likelink2.vercel.app; `/api/v2/feed/run` and `/api/v2/admin/billing/open` 404 without auth; the scheduled call with the Vault token 200.


## Stage 6f: the home page is Radar V2, and an hourly encrypted backup (29.11, function version 8)

- `/` is the Radar V2 home (`src/components/discover/radarHome.jsx`, words and plans in `src/lib/v2Home.js`): the title, the proof sentence, the badge "מאומת קריפטוגרפית מראש ✓" only after `/api/v2/pulse` says `sealedDays > 0` and `chainOk === true` (before the first seal: "הנעילה הראשונה נכתבת בריצת הבוקר הקרובה"), the day's root in eight groups, "מפרט אימות טכני ▾" isolated `dir="ltr"`, live alerts (V2's feed and V1's public envelopes, never what is inside), the plans in shekels from `GET /api/v2/plans` (the constants are only the fallback; a test keeps them equal to `V2_PLANS`), and the passkey sign-in inline. The creators' home moved whole to `/shop`. The build writes the home's first paint into `dist/index.html` (`withHomeMain`).
- Checked before the switch: the build (no "not exported" warnings), and six layouts in Chromium — desktop and phone, Hebrew and English, light and dark: no horizontal scroll, RTL and LTR right, the badge shown only with a sealed chain.
- The hourly backup (`radar-v2/edge/backup.js`, `scripts/radar-v2/backup.mjs`, `radar-v2/supabase/v2_backups.sql`, `tests/v2Backup.test.mjs`): the sentinel's own `backup` job (main only, the only job with `contents: write`) asks `POST /api/v2/backup/make` (cron auth; a 404 otherwise) for one snapshot of the sealed book (days, reveals, entities, predictions, outcomes), the vault (v2_config, v2_brain_vault) and the subscribers (accounts, their passkeys but never the owner's, subscriptions, refund requests). The function compresses it (gzip), encrypts it (AES-256-GCM, a key derived with HKDF from `V2_BACKUP_KEY` when it has 32+ characters, else the function's service key; never stored in the database) and signs it (Ed25519, a random key made on the first backup, its private half sealed in `v2_config` `backup_sign`). The file goes to the `radar-v2-backups` pre-release; the record (`v2_backups`: id, time, size, counts, sha256, key id, state made/stored/pruned) stays in the database. History: the newest 48 and the newest of each day for 30 days; the rest is deleted from the release and marked pruned.
- The command room → "גיבויים": the history, a check that opens a file, verifies its hash, signature and key, and says what a restore would add per part; the restore adds only missing rows (never overwrites, never deletes), never brings back an account its owner deleted (`v2_deleted_accounts` keeps the SHA-256 of the id for 45 days) and never the owner's passkey; it is written to the security log (`backup_restore`).
- Honest limits: the backup's key lives in the function's secrets. If the whole Supabase project is lost with its secrets, the files on the release cannot be opened, unless `V2_BACKUP_KEY` was also kept somewhere else by her. The file is public on the release (the repository is public) but encrypted; its head shows only counts.

## Release 2.3.0: the gold envelope, the calibration loop, the credit, the live trap check (live 30.11: SQL applied, function version 20, merged)

Built on `claude/radar-v2-core-unification-rghyzr` after the owner's "אשרי"; nothing merged, deployed or applied until her
explicit yes. The order when she approves (each step checked before the next):

1. Apply `radar-v2/supabase/v2_gold.sql` through the MCP (two new tables with RLS forced, the vault kind `signals`, the
   refund reason `monthly_credit`). It must be applied BEFORE the merge: the run seals gold claims from the first
   morning after the merge, and the mirror would otherwise refuse nothing (the claim JSON is free-form) but the room's
   gold tab and the credit sweep would answer errors.
2. Merge to main. The next morning's sheet carries at most one `|gold=1` line on its 14-day book (the format stays 2:
   the books, the root and every verifier are unchanged; days sealed before keep their lines).
3. Deploy the `radar-v2` function as the one-line loader at the merged commit, then re-pin `radar-v2/edge/deployed.json`
   (`tests/v2Isolation`'s deploy-pin test fails until then, by design).
4. Check live: `/api/v2/pulse` has `gold` (state, area, window, opens; never a product), `/api/v2/plans` has `credit`
   (null until she sets the line), `POST /api/v2/me/gold` answers `sign_in_required` signed out, `/api/v2/admin/gold` is the
   stealth 404 without her cookie, the home page and `/en` show the live trap check, `/v2-account#gold` the gold box.

What each piece is: the gate (`predict.js goldOf/signalsOf`, `config.js V2.gold`), the holder (`edge/gold.js claimGold`,
`holdFor` in `/api/v2/me/picks`), the credit (`creditSweep` from the mirror, `decideCredit` from the room; a refund
request she pays in PayPal), the calibration report (`lib/signals.js`, sealed in `v2_brain_vault` kind `signals`,
proposals only — weights still change only through the walk-forward fit and the sealed canary), the trap check
(`src/lib/v2/trapCheck.js`, `public/v2-check.js`, through the magic button's existing door), the creative's
`trapwarn` format (Sundays and Wednesdays) and receipts right after the morning run (`workflow_run` on "Radar V2 (shadow)").
Tests: `tests/v2Gold.test.mjs`.
