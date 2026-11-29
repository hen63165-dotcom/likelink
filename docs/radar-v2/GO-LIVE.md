# Radar V2 — the go-live of stages 5–9 (prepared, waiting for the owner's "כן")

Everything below is written, tested where it can be tested here, and **not applied**. Each step changes something live, so it runs only after the owner's explicit go-live yes. The order keeps Radar V1, its routes and its 30-morning test untouched:

| # | Step | What changes | How it is checked |
|---|---|---|---|
| 1 | Apply `radar-v2/supabase/v2_tables.sql`, once, in one transaction (Supabase MCP `apply_migration`) | New `v2_*` tables, RLS, append-only triggers. Nothing of V1 or the site changes. | `tests/v2Sql.test.mjs` ran the same file on a local Postgres 16 (RLS forced on every table, the proof tables refuse UPDATE/DELETE/TRUNCATE, anon reads the ledger only, each user sees only her own workspace). On production: `select` from `pg_policies` / `pg_trigger` after the apply, and `kv`'s policies compared before and after. |
| 2 | Deploy the Edge Function `radar-v2` (`radar-v2/edge/index.js` + `core.js`), `verify_jwt: false` | A new function beside `api`. `api` is not redeployed. | `/functions/v1/radar-v2/api/v2/verify/<day>` answers 404 (an empty ledger). `/go/<forged token>` answers 404 with no database read. A honeypot path answers 404 and is noted. |
| 3 | The run mirrors its sealed days into `v2_ledger` (`POST /api/v2/ingest`, `AUTOPILOT_SECRET`) | A new step at the end of `radar-v2.yml` only. | `verify/<day>` returns the same chain as `v2-ledger-public.json`, and `verifyLedger` passes on both. |
| 4 | `vercel.json` gets the two rewrites below, **before** its SPA catch-all, as new entries only | `/api/v2/*` and `/go/*` reach `radar-v2`. Every existing rewrite, header and route stays as it is. | Every existing route probed before and after (`/`, `/radar`, `/api/store?mode=radar-board`, `/r`, `/p/<id>`). |
| 5 | The V2 terms and privacy (`radar-v2/legal/*.md`) become pages under `/v2/legal/`, after the owner fills every `[OWNER_INPUT: …]` | New static pages. The site's legal pack and `LEGAL_VERSION` are unchanged. | No workspace can be created without consent (RLS `v2_ws_insert`). |
| 6 | The `/v2` page (verification screen) | A new static page under `public/v2/`. V1's pages and routing are unchanged. | The page reads only `/api/v2/verify/*` and the public ledger. |

## The rewrites (step 4)

On the Hobby plan the limit is 12 serverless functions, and it is reached. These rewrites go straight to the Supabase Edge Function, and no Vercel function is added:

```json
{ "source": "/api/v2/:path*", "destination": "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2/api/v2/:path*" },
{ "source": "/go/:token", "destination": "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2/go/:token" }
```

**Check before relying on it.** Today `/api/*` is sent to the `api` function by a project route in Vercel's dashboard (CLAUDE.md, "Repo notes"). Such a route may run before `vercel.json`'s rewrites. After step 4 on a preview deployment:
- If `/api/v2/verify/x` reaches `api` (its 404 differs from `radar-v2`'s), the V2 rewrite gets its own project route, placed **before** the existing `/api/*` route.
- The new route is added only. The existing route is never edited.

## Honest limits, said before going live

- **AliExpress's sub-tracking.**
  - `/go/` adds `af` (channel), `dp` (token) and `cn` (campaign) to the store link: the parameters AliExpress Portals' help page names.
  - The official API pages could not be read from this environment, so it is not yet known whether the order report returns them.
  - Until the first real order shows it, a sale is matched by item and time and labelled `MATCHED_BY_ITEM_TIME`, never `VERIFIED_BY_STORE`.
- **Failover** moves a click to another listing of the same product (the entity's members). Each destination needs the owner's tracked link for that listing. Making one is an AliExpress call (`link.generate`) on the same app V1 uses, so it is capped and runs only after V1's morning run.
- **No rates before 30 real clicks.** No CVR, EPC or "winning variant" is shown below 30 real clicks. Today the site has about 180 recorded store exits in all, so the bandit and the closed loop start empty.
- **The world pulse** (holidays, currency, trending) is context only. It joins the score only if calibration shows it adds value on days it never saw. Weather is left out: the free weather APIs found are for non-commercial use.
- **Stock and returns.** Stock is not in any open door V2 reads. Returns exist only in the owner's own order report.
