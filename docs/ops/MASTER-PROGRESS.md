# Master directive (13.12.2026) — progress, exact

Rollback point before this work: `main` 9332ce15. Radar 1 / Radar 2 / hunter rules, sheets and grades: untouched
(Radar guardian green on 1e66e3e, the frozen hashes included).

| Package | State | Evidence |
|---|---|---|
| 1 Audit and baseline | PARTIAL: hunter and DNA mapped from runs; no full 24-component status table yet | this file |
| 2 Hunter reliability | MERGED (PR 389 → 8e2e0056). VERIFIED ISOLATED: 9 tests; a read-only branch run on the real state (49132784983). NOT yet verified live on a morning with the spark burst | first automatic run after the merge |
| 3 DNA gate and human validation | MERGED (PR 390 → 1e66e3e1): four states, agreement tool, next plan. Review page published privately (270 pairs). BLOCKED on the owner's labels | status-2.json |
| 4 Truthful UI (hype meter wording, fact / signal / forecast labels) | NOT IMPLEMENTED | — |
| 5 Unified data, Product Passport | NOT IMPLEMENTED | — |
| 6 Lead time, opportunity research | NOT IMPLEMENTED | — |
| 7 Developer portal, API keys | NOT IMPLEMENTED (a free check key exists: `/keys`, `mode=keys`) | — |
| 8 Verified data API v1, OpenAPI | NOT IMPLEMENTED (Radar 2 has `/api/v2/*` and an OpenAPI file) | — |
| 9 AI agents / MCP access | NOT IMPLEMENTED | — |
| 10 Owner control centre, health | NOT IMPLEMENTED (the hunter's business result line exists) | — |
| 11 Production verification, final audit | PARTIAL: main green, Vercel success after both merges | — |

## Hunter: what is proven and what is not
- Proven from four logs (10–13.12): the store answered; the suggestion host answered nothing from the end of the
  3,884 spark questions to the end of the run (15–20 minutes); the old log line blamed the store.
- Not proven: that the spark burst is the cause (the old code kept no status code), and that the 25-minute
  second pass is long enough. The next morning's log prints the host's codes.
- The one order reading missing on 13.12: the store does not return that item number (asked again by three
  runs, 0 read); nothing was invented, it stays unread and leaves the record 3 days past its day by the rule.

## Next exact steps
1. Read the first automatic hunter run after 8e2e0056: `hunter business result`, `suggestion host asks`.
2. The owner labels the 270 pairs on the review page; her code is committed as `dna/labels/batch-1-B.json`;
   `node scripts/dna/agree.mjs dna/labels/batch-1.json dna/labels/batch-1-B.json`.
3. Package 4: hypeMeter / oneAnswer wording by evidence type (SEARCH_PROXY, never "viral on TikTok").

## Update, 13.12 evening

### Package 4, first part: signal honesty — MERGED, DEPLOYED
- PR 391 → merge `f04b6b422fb92eef72420424db1bd9334358c3cf`. Vercel production deployment `dpl_9kQrmThCoJqw6J7xmTPY6jiW2MUx` READY; `/version.json` on likelink2.vercel.app answers that commit (read through Vercel, 17:03 UTC).
- Changed: `src/lib/growth/hypeMeter.js` (wording names Google's US searches; `EVIDENCE_TYPES`, `PROXY_NOTE`, `evidenceOf`, `evidence` on every reading), `oneAnswer.js`, `whatsappBot.js`, `src/lib/v2/trapCheck.js` + `public/v2-check.js`, `magic.jsx` (words from the page's own code by level), `api/_utils/magicHandler.mjs` (answer gains `evidence`), `edge/bundle` rebuilt.
- Tests: `npm test` 2,346 tests, 0 failed; new `tests/signalHonesty.test.mjs` (6). Two assertions that pinned the old wording were updated (`oneAnswer`, `anyLink`).
- Not done: the Edge loader is NOT re-pinned, so the server's own answer text (used by WhatsApp replies, which are not connected) is still the old bundle; the site's pages do not depend on it. The live `/v2-check.js` text itself was not fetched (the container cannot reach the site; only `version.json` was read).
- Still open in package 4: labels VERIFIED FACT / OBSERVED SIGNAL / FORECAST / INSUFFICIENT DATA across the one-click answers.

### Found while mapping (package 1), read only
- "Radar V2 sentinel" failed 2 of its last 12 runs (11.12 03:35, 13.12 02:59 UTC), both on one probe: `fn_honeypot_after → 200`. Every other probe passed. Not changed (V2's security code is frozen; a change there is the owner's decision).
- Every other workflow's latest run on main was successful at 16:40 UTC on 13.12 (31 workflows listed).

### Next exact step
1. 14.12 08:10 UTC: read the first automatic hunter morning after merge 8e2e0056 (scheduled, read only).
2. Package 1: `docs/ops/SYSTEM-MAP.md` with a status per component from real checks.
3. Package 3 waits for the owner's 270 labels on the review page.

## Update, 13.12 night — the decision layer (directive "Evidence, Decision Intelligence")

Baseline before the change: main f04b6b42, Vercel production dpl_9kQrmThCoJqw6J7xmTPY6jiW2MUx, Edge function `api` version 114 pinned to 0ac9859f. Rollback: revert 4b21f0a7; redeploy the loader with 0ac9859f.

| Item | State |
|---|---|
| 1,999 / 2,000 reproduced (`scripts/audit/threshold-repro.mjs`, `docs/decision/repro-before.json`) | TESTED |
| Decision layer (`sellDecision`, `measuredNumber`, lights, page details) — PR 392, merge 4b21f0a73ae9d8d7a89e6b6ec4590e16340dc5d8 | MERGED, DEPLOYED |
| Site: `/version.json` answers 4b21f0a7 (read through Vercel 19:35 UTC) | LIVE_VERIFIED (version only) |
| API: Edge function `api` version 115 → bundle at 4b21f0a7 (sha256 afe17488…, equal on GitHub and locally). Live `mode=magic&name=soap dispenser` answered `demand: NOT_MEASURED`, `method: hype-2`, `measuredAt`, evidence with statuses | LIVE_VERIFIED |
| Screen: built site in Chromium, 1280 px and iPhone 13, 8 cases, no overflow (`scripts/audit/decision-ui.mjs`; store answers stood in) | TESTED (simulated data, real screen) |
| The live page opened in a browser by a person or by this session | NOT DONE (the container cannot reach the site) |
| Business outcome | NOT VALIDATED |

Tests: 2,355 run, 2,353 passed, 0 failed, 2 skipped ("no local Postgres here", the same two as on main), 0 cancelled.

Open from the directive: evidence fields on the free-key API and the other answers; buyer / creator variants; stages 5–9 (research, passport, developer portal, control centre). The home check's colour still changes at the radar's line when orders are measured (documented in docs/decision/README.md).

## Update, 14.12 01:00 Israel — the outside audit's three findings

An outside audit (4,400 simulated scenarios on production 4b21f0a7) found three faults the first fix left; all three
were reproduced here and are true. Fixed in PR 393, merge 82ed95de707cde38aab1323709aafadaead54954.

| Item | State |
|---|---|
| Zero orders said as orders; 1,999→2,000 still changing the answer; green beside "demand weakens" | MERGED, DEPLOYED |
| Site `/version.json` = 82ed95de (read through Vercel 22:59 UTC) | LIVE_VERIFIED (version) |
| Edge `api` version 116 → bundle at 82ed95de (sha256 d899fef9…, equal on GitHub and locally); live `mode=magic&hype=` answered `demand: BUYERS`, evidence with statuses | LIVE_VERIFIED |
| Free key API: honest labels + conclusion/demand/evidence/limitations | DEPLOYED; not called live (needs a key) |
| Proof pages reader waits out 429 | MERGED; first real run not yet read |
| Hunter after the reliability fix: evening run 49159460908 on main read its state whole, COMPLETE, suggestion host 18/18 | one real run; the morning run with the spark burst is still unproven |

Tests: 2,357 run, 2,355 passed, 0 failed, 2 skipped (no local Postgres), 0 cancelled.
Rollback: revert 82ed95de; redeploy the loader to 4b21f0a7.

## Update, 14.12 02:00 Israel — the product memory (package 5, first part)

Gap named by the owner: data kept in limited windows, and no proven unified long-term memory per product.

| Item | State |
|---|---|
| `memory/` engine, guarded run, workflow, docs — PR 394, merge e44fd7026bc1205eb2d0a4e88a8330d467d75262 | MERGED |
| Dry run on the real state (branch, run 49177201171): 38 days, 867,164 readings, 0 conflicts | TESTED on real data |
| First run on main (49177313092): release `product-memory` created; 2026-11.enc 4,631,817 B, 2026-12.enc 2,562,461 B, index.enc; "kept and read back" | LIVE_VERIFIED |
| Second run on main (49177386562): "nothing new to keep", the three files' SHA-256 unchanged | LIVE_VERIFIED (append-only, idempotent) |
| Runs by itself after the hunter each morning + 11:41 UTC fallback | first automatic run not yet seen |
| "Over years" | NOT PROVEN: the rule prunes nothing; today it holds 2026-11-06 … 2026-12-13 |
| Passport served by an API or a page | NOT BUILT (a function and a command only) |
| One product across sellers / stores | BLOCKED by Product DNA's gate |

Tests: 2,366 run, 2,364 passed, 0 failed, 2 skipped (no local Postgres).
Rollback: revert e44fd702; delete the `product-memory` release.

## Update, 14.12 01:25 Israel — which product was measured (identity)

The outside audit's main finding, reproduced live before the fix: item 1005007382224504 (a toy shaped as a tissue
box) was measured as "tissue box": 45,594 results.

| Item | State |
|---|---|
| Identity check — PR 395, merge c74ffc143acbe9ed8f4510290df806c6ad090e6b | MERGED, DEPLOYED |
| Site `/version.json` = c74ffc14 (through Vercel, 23:23 UTC) | LIVE_VERIFIED (version) |
| Edge `api` version 117 → bundle at c74ffc14 (sha256 dc86c3ff…, equal on GitHub and locally) | DEPLOYED |
| The same item, live after the fix: name "tissue box finger", 66 results, identity CONFIRMED 15 of 20 in the item's own store subcategory | LIVE_VERIFIED on one item |
| The OTHER_KIND path (no name confirmed) on a live item | NOT SEEN LIVE (tested in code only) |

Tests: 2,368 run, 2,366 passed, 0 failed, 2 skipped. Rollback: revert c74ffc14; loader back to 82ed95de.

Still open from the audit's table: one product across stores (DNA gate, waits for the owner's 270 labels); price
freshness 15/147 and media matching 4/19 (not touched); proof of finding products before the market (the frozen
blind test, read on 29.12); passport served by API, developer portal, agent access, control centre (not built).

## Update, 14.12 morning — verified live, and packages 7–10 in their first real form

Verified on the live system (read only, except one temporary key removed right after):
- Site `/version.json` = 5d4b9ecb (read through Vercel 23:53 UTC 13.12). LIVE_VERIFIED (version).
- Passport with a real key: a temporary key (hash only in `keys:free`, deleted after the calls; no key existed before or after) called the Edge function: `IN_MEMORY` for item 1005007382224504 (32 days read, price low 20.65 / usual 23 / last 24.17, demand BUYERS, +6.6% first to last reading), `NOT_IN_MEMORY` for an unknown number, and `check` for "soap dispenser" (SATURATED, demand NOT_MEASURED, conclusion INSUFFICIENT_DATA). LIVE_VERIFIED.
- "Radar V2 pages" after the 429 fix: run 49175351767 on main, success, 68 proof pages. LIVE_VERIFIED (one run).
- Price freshness: the "15" is 15 products the store no longer returns (NOT_RETURNED), not 15 fresh of 147; 132 are fresh (checked 4 hours before the read). No code fault; the guardian's own rule hides a product the store stopped returning twice.

Built in this package (PR "API v1"):
| Item | State |
|---|---|
| API v1: `/api/v1`, `/api/v1/check`, `/api/v1/passport`, `/api/v1/forecasts` (the key API's own operations under one versioned path; no new measurement) | IMPLEMENTED, TESTED |
| OpenAPI 3.1 at `/developers/openapi.json`, pinned equal to the code by a test | IMPLEMENTED, TESTED |
| Developers' section on `/keys` (addresses, error codes, limits of what is known); checked in Chromium at 1280 px and iPhone 13, no overflow | TESTED (built site) |
| AI agents: `/api/v1` self-description (open) and an API section in `llms.txt`. No MCP server was built | IMPLEMENTED |
| Owner's control view: `op=control` (admin token or machine secret, 404 otherwise) and a card in the admin panel: keys, today's answers, the product memory's coverage and age | IMPLEMENTED, TESTED (not opened in the live admin panel by a person) |
| The creator's answer on the magic page (third role: the seller's decision with a creator's next step) | IMPLEMENTED, TESTED |

Not done, said as it is:
- Stages 5–6 (isolated decision research with baselines) and the final proof report.
- Media matching (4 of 19): needs a person's eye on each seller clip; nothing automatic marks a clip as matched.
- An MCP server for agents; paid API tiers; per-customer usage reports beyond the key's daily count.
- "Radar V2 sentinel" `fn_honeypot_after → 200` on 2 of 12 runs: unchanged (frozen security code).
- Blocked as before: the memory into the forecasting engines (freeze to 29.12), one product across sellers (the 270 labels), lead over the market (read once on 29.12).

## Update, 14.12 afternoon — the master directives of 14.12, packages in order

The one register of requirements, with an id, state and evidence per row: `docs/ops/MASTER-REQUIREMENTS.md`.

| Package | PR → merge | Server | Live evidence |
|---|---|---|---|
| Hunter: planned recovery pass, eight separate statuses, `/keys` label rule, the register | 398 → 8cc572c5 | api v120 | hunter run 49275476747 (hand-started pass on main): today's sheet written and kept, 30 picks, host 966/966; statuses line printed |
| Memory integrity: promised months verified, `.prev` copies, atomic two-slot publish, restore drill | 399 → 0f1238da | api v121 | run 49269906509: 81,600 listings into slot a, 64 groups fingerprinted, one switch; drill: 39 days, 891,740 readings, 0 calendar gaps, 25 sample passports equal; database read back (index slot a, 64 groups) |
| Server/site drift: the bundle's own id, guardian check `server_serves_main` | 400 → 321dfa69 | api v122 | guardian run 49273236903: `server_serves_main — live ff4ea74628deced5 · main ff4ea74628deced5` |
| Hunter decision archive, exact time, fingerprint reproduction | 401 → 81b4bf77 | unchanged | NOT yet: the first real write is the next kept hunter run (the evening run on main) |

Tests after the last package: 2,400 run, 2,398 passed, 0 failed, 2 skipped ("no local Postgres"), 0 cancelled.

Facts found on the way:
- The 404 on `/api/v1` the owner saw: the server ran the previous bundle from the merge (00:15 UTC) to the re-pin
  (07:42 UTC). Both domains answer since; the guardian now fails on such a drift.
- The suggestion host refused after about 4,100 questions (06:47–07:26 UTC) and answered 966 of 966 at 10:09 and
  again at 11:26 UTC. That it is the volume (and not pace, hour or the runner's address) is not proven.
- The same reading gave the same sheet fingerprint in two separate runs (d4ffb703…), 80 minutes apart.
- One expectation was changed with its reason: "the hunter has no clock of its own" now asserts the same rule
  inside the recovery check (no pass while a radar runs).

Not started (rows in the register): H-04 shadow reorder of the spark burst, H-06 shared measurement layer, a
second independent home for the memory files, R-04 missed winners, R-05 source value, R-06 product relations,
R-07 external benchmark, R-08 champion/challenger protocol, R-10 the full control centre, A-05 further data
contracts. Blocked: Product DNA (the owner's 270 labels), anything touching the frozen engines (29.12).

Rollback of each package: revert its merge commit and re-pin the loader to the previous merge's bundle. No data is
deleted by any rollback; `product-memory` and `decisions.enc` are never removed.

## Update, 14.12 evening — the answer card, on the page and as data

- **Missed winners research and EXP-001** (PR 403, merged 565fbf12): registered before any real run; first real read (run 49281459083): 6 sealed sheets, 0 graded at 7 days yet. NOT_PROVEN until 16.12 at the earliest.
- **The answer card** (requirement A-06): `src/lib/growth/answerCard.js` is one pure function for the magic page and for `GET /api/v1/answer?item=…&role=buy|sell|create` (the same key and allowance). It adds the kind's stage (only when the radar measured it; else "השלב עוד בדרך למדידה"), the evidence coverage as a count of the five measurements, and the three buttons (history → the price record, proofs → `/audit`, follow → `/watch`).
- **Not built, on purpose:** a grade of evidence quality ("medium"). Nothing measures it; a count of measured readings is what is true.
- **Honest limits:** the stage is the stage of the item's KIND on the radar, not of the item; the API reads the board as a visitor without a radar subscription does; sentences are Hebrew, the codes beside them are for programs.
- **A second home for the memory** (PR 405, merged 3405b96c; function `ops-mirror` version 3 and `ops_mirror_tick()` applied 14.12 13:25 UTC): the product memory's `index.enc`, `2026-11.enc`, `2026-12.enc` were copied into the private bucket at 13:26 UTC, each equal to GitHub's SHA-256, and a drill read each back whole (ok). `decisions.enc` joins on the hour after its first real write. Honest limit: the second home is the site's own database (another company and country than GitHub), not a third party's cold storage; copies: the newest 3 and one a week for 4 weeks per file.
- **The request meter** (register H-06 / H-02): passive, at the hunter run's own entry; hosts and counts only.
- **14.12 evening, live checks after PR 408 and a fix of my own error (PR 409):** `/version.json` = 43259e46 at 16:48 UTC, `/api/v1` `server.bundle` 29d10fbb, `op=item-history` for item 1005007382224504 → 200, IN_MEMORY, 33 days read. The guardian's workflow file was invalid YAML from PR 408 (14:24 UTC) until PR 409 (16:55 UTC); run 49340997004 then passed 11 of 11. Not seen live: the red path on a real failed check (only the test runs it). GitHub's hourly schedule fired the guardian once on 14.12 (08:18 UTC). Still open: `ops_mirror_tick()` with the control-view summary is in the repository, not yet applied to the database (waits for the owner's yes); the hunter's two scheduled recovery passes have never fired.
- **14.12 night, the backup's reliability layer (PRs 411, 412; register BK-01…BK-09).** In the code and tested: the control view's report apart from the copy job; every promised file judged against the source by SHA-256; a failed listing is UNKNOWN; an empty list is never a success; no 40-file cut; report / source / completeness / copies / restore as separate answers. Played on a local Postgres 16 (`node supabase/ops/check/sql-check.mjs`): 24 of 24, the owner's case included (10 expected, 8 copied, 2 never started, 0 failed → INCOMPLETE, both files named). `npm test` 2,449 of 2,449. Deployed: Edge `api` v125 (bundle 0ce05388, equal to main), new Edge function `ops-restore-read` v1. **Live proof:** restore drill run 49365189020, 6 of 6. **NOT in production yet (waits for the owner's yes, the exact difference shown to her first):** `ops_mirror_report()` with its cron job, and `ops_hunter_recover()` with its table and cron job. Until then the control view says the backups are NOT_REPORTED, and the hunter's automatic recovery is unproven. `ops_mirror_tick()` in production is unchanged (md5 5470de72e1916ec99666fe4a0ab0ad19 read from the database, equal to the repository). Honest limits: the drill opens the radars' files with the radars' own open functions imported read only from the operations folder (no radar file changed); `decisions.enc` is not on the release yet (first write with the next main hunter run), so it is not in the drill; completeness is unknown in production until the report runs.
- **The question "does the radar name a product that will succeed before a person reading the plain sales ranking does?" — by the records of 14.12: NOT PROVEN, and at 7 days the ranking is ahead.** Hunter main run 49275476747: race at 7 days (doubled) the radar's way 0 of 6, the simple ranking 6 of 13, chance 0 of 15, the ranking gated early 0 of 7; at 3 days (+10%, beside the rules) the radar's way 4 of 13, the ranking 20 of 34, the ranking gated early 11 of 20 with every hit early. World grade at 7 days: 0 of 6 early picks reached 3 countries. Money duel 3 days: every contender at or under the ranking (47/78, 46/78, 43/78 against 50/77). The one sign in the other direction, not significant: names a door outside the marketplace named, stores doubled in 7 days 5 of 37 (13.5%) against 138 of 2,363 (5.8%), p 0.0504. Sample sizes are small; the sealed rules decide, on 29.12 for the blind test and as the race's mornings accumulate.
- **14.12 late, the trust layer (PR 414, merged 191d7cf2; Edge `api` v126, bundle 6c5b4919 equal to main; guardian run 49370174042 green, 11 of 11, `backups_watch` pending).** Lights per area with evidence (`src/lib/keys/controlLights.js`), the summary checked against the bucket itself (`COPY_LOST`; copied by the log / seen in storage / restored and compared), the guardian's outside liveness check, the answer's `support` block (FULL / PARTIAL / NOT_ENOUGH_DATA) on the site and `/api/v1/answer`, the drill's duration and restore point. 32 SQL cases on a local Postgres. The exact production difference, its writes and its way back: `supabase/ops/PRODUCTION-CHANGE.md`. Not applied: the two new database functions (the owner's focused yes is still awaited).
- **14.12 late, the commercial surface of the API (`src/lib/keys/commercial.js`, `tests/apiCommercial.test.mjs`).** Ten addresses under `/api/v1`: product, history, demand, changes, opportunities, accuracy, forecast, alerts (read from the memory or the board: their own allowance of 1,000 reads a key a day, no store reading, answered in the morning window) and competition, evidence (measured now, on the 50 measurements a day). Each answers only from records the server holds; what cannot be answered yet is `NOT_AVAILABLE` with its reason: the cross-seller identity (Product DNA behind its gate), variants, other countries, seller counts, the day-by-day series, the lead time (EXP-003), accuracy by category, webhooks, and sealed forecasts on a key (needs a key joined to a paid account: the owner's terms and price). Unchanged on purpose: 50 measurements a day, 10 a minute, 1,000 store readings a day for all keys (they are the owner's AliExpress allowance, shared with the radar's morning reading), and the key terms.
- **14.12 night, what was still missing from the API (`tests/apiBuildRest.test.mjs`).** Built: the day-by-day series in the memory's serving copy (the newest 60 days read per listing; prices as read, demand as a state and its change, an order count never leaves) → `/history` `series`, `/demand` `acceleration` (two halves as change per week; a description, never a forecast), `/changes` `day_by_day`; `/accuracy` `by_category` (the board's own new-product record, a rate only from 20 graded); webhooks (`POST/DELETE /api/v1/alerts`: a public https host only, a derived secret shown once, one signed POST per listing per new reading right after the memory's switch, a redirect never followed, paused after 5 failures; a failed delivery never fails the publish); `POST /api/v1/feedback` (a partner's own report, stored as REPORTED_BY_PARTNER, used by no score); availability (the guardian's run probes the API from outside and the server counts it; a percentage only from 24 probes). Not built, and why: sealed forecasts on a key (the owner's terms and price); the cross-seller identity, variants, seller counts and price erosion (Product DNA's gate waits for the owner's 270 labels); other countries (one market is read); profitability (no cost data of a merchant reaches the server; the merchant unit computes it on her device); rejected candidates of the race (inside the frozen race until 29.12); fault tests of the copy worker under parallel runs and a cut mid-write (the worker runs on Deno in the cloud; only its pure rules are tested here). Not applied: the two database additions (the owner's focused yes).
- **14.12 23:11 UTC, the two database additions applied (the owner: "תפעיל תמזג ותחבר", her answer to the focused question).** `ops_mirror_report()` + cron `ops-mirror-report` (`50 * * * *`) and `ops_hunter_recover` (table, RLS on, closed to anon/authenticated) + function + cron `ops-hunter-recover` (`10,40 9-19 * * *`), exactly the files in the repository. `ops_mirror_tick()` read before and after: md5 5470de72…, unchanged. **Live:** the report's own cron run at 22:50 UTC wrote `ops:mirror:status`: every listing answered OK, 6 expected files, 6 copied, a manifest in the bucket beside each, the copy job 24 of 24 runs succeeded, 0 failed copies. One hand run of `ops_hunter_recover()` (23:11 UTC, outside its hours) answered `ok` and GitHub answered its three questions with 200. The hunter's evening run on main (49419149090, 23:25 UTC) succeeded and the `radar-v3` release now holds `decisions.enc` (23:36 UTC). **Not proven yet:** an automatic recovery start (first scheduled tick 15.12 09:10 UTC; it starts something only on a day the hunter is late).
- **15.12, built on the owner's yes ("אני מאשרת לך שתבנה הכל לפי איך שכתבתי… ואז תמזג תחבר הכל").** (1) The copy worker's faults: a write cut in the middle (parts without the manifest) is no longer counted as a copy — before, three cut writes would have taken the three newest places and pushed a good copy of the same week out; now such a folder is neither counted nor deleted (it may be a parallel run still writing), and the restore drill and its read take the newest FINISHED copy (`completeStamps`, `retention(…, { complete })`; `tests/opsMirror.test.mjs`: a cut write, two runs on one file, an unlistable folder). Deployed as `ops-mirror` and `ops-restore-read` new versions. (2) `/api/v1/profit`: the price that keeps the caller's margin and what one sale leaves, from the costs the caller sends and the price the radar recorded (last and usual); a cost not sent counts as 0 and is named; nothing stored; the merchant unit's own functions do the arithmetic. Still not built, and why: sealed forecasts on a key (her terms and price), the cross-seller identity (her 270 labels), other countries (one market read), the race's rejected candidates (frozen until 29.12).

## 15.12 — /api/v1/lifecycle (stage and clocks per listing)

On the owner's "build and merge everything not yet done today": her 14.12 messages were read again in full. Built: `/api/v1/lifecycle` (LC-01). Checked in the database: the serving slot `a` (switched 14.12 23:46 UTC) carries the day-by-day series in all 64 groups, so `/history` serves `series` from now on. Still blocked on her: sealed forecasts through a key (terms and price), Product DNA (her 270 labels), a second market, the first stores. Frozen until 29.12: the race's rejected candidates.

Live check 15.12 07:40 UTC (Edge `api` v130): with a temporary key whose hash was added to `keys:free` and removed right after (none existed before or after; the probe's usage count removed), `/api/v1/history` answered 200 with the day-by-day series and acceleration, `/api/v1/profit` 200 COMPUTED, `/api/v1/lifecycle` 200 (MATURITY, with days and evidence), and an unknown item 400 `item_required`.

- 15.12 (later): `docs/radar/WEAKNESSES-PLAN.md`, the plan for the two weaknesses (forecasting edge, sources), written before the blind test's result; numbers read from the live board 15.12 08:30 UTC (no edge over the simple ranking yet; 14 of 15 sources reliable, news 16.5%). A proposal only: nothing changes before 29.12 or without her yes. The lifecycle stage on the site's history panel merged in PR 421 (live, version 9f99a73).
- 15.12 (later): the guardian went red twice on `edge_bundle_current` (runs 49493959460, 49500049318): PR 421 changed `answerCard.js`, which the API imports, without rebuilding `edge/bundle`. Root cause fixed: the bundle rebuilt (sha256 5af43ff9…), and `tests/edgeBundleCurrent.test.mjs` now rebuilds into a temporary folder (`EDGE_OUT_DIR`) in every PR's own tests, so a stale bundle fails before a merge. The guardian's own check is unchanged.
