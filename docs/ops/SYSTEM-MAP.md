# System map (13.12.2026, from real checks; statuses as they are)

Statuses: LIVE_VERIFIED (checked on the live system today), RUNNING (its automatic run succeeded today),
PARTIAL, BLOCKED, NOT_BUILT. A green run is technical success only; business success is said apart.

| Component | Where | Status | Evidence |
|---|---|---|---|
| Site (Vercel, likelink2.vercel.app) | main → Vercel | LIVE_VERIFIED | `/version.json` = 4b21f0a7, 19:35 UTC |
| API (Supabase Edge `api`) | loader → edge/bundle at 4b21f0a7 | LIVE_VERIFIED | version 115; live `mode=magic&name=` answer |
| GitHub Pages mirror | deploy-frontend.yml | RUNNING | success 16:37 UTC |
| Radar 1 (frozen until 29.12) | trend-radar.yml | RUNNING | success 05:50 UTC; nothing of it changed |
| Radar 2 (frozen) | radar-v2.yml | RUNNING | success 06:26 UTC |
| Radar 2 sentinel | radar-v2-sentinel.yml | PARTIAL | 2 of last 12 runs failed on one probe (`fn_honeypot_after → 200`); frozen, not touched |
| Hunter (Radar 3) | radar-v3.yml | RUNNING, fix unproven | success 06:28 UTC; reliability fix merged 8e2e0056, first real morning 14.12 |
| Guardian | radar-guardian | RUNNING | success on 4b21f0a7 |
| Trend shelf, catalog sync, channel photos, cloud dispatcher, studio videos | Actions | RUNNING | latest run on main successful 12–13.12 |
| Product DNA engine `dna-1` | dna/ | BLOCKED by its gate | group precision lower bound 95.6% (gate 99%); not connected anywhere |
| DNA second reviewer | private review page | BLOCKED on the owner | 270 pairs wait for her labels |
| One answer / hype meter / home check | site + API | LIVE_VERIFIED (API), TESTED (screen) | docs/decision/README.md |
| Free check key (`/keys`, `mode=keys`) | site + API | PARTIAL | exists; no evidence fields, no usage dashboard |
| WhatsApp radar | API | BLOCKED | needs the owner's Meta secrets; never shown as active |
| Product memory (every morning's readings, kept for good) | product-memory.yml → `product-memory` release | LIVE_VERIFIED | 38 days, 867,164 readings; second run changed nothing (14.12) |
| Product Passport, lead-time research, developer portal, API v1 + OpenAPI, agent access, control centre | — | NOT_BUILT | packages 5–10 |

Business validation (accuracy before the market, paying users, API use by outside companies): NOT VALIDATED.
The blind test is read once on 29.12.2026.
