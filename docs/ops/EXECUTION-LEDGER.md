# Execution ledger — "LIKELINK.AI | COMPLETE PRODUCTION EXECUTION" (the owner, 16.12.2026)

One row per requirement. Statuses are never interchanged:
IMPLEMENTED (code merged) · TESTED (automated tests pass) · VERIFIED_IN_PRODUCTION (seen on the live system from outside) ·
PENDING_MEASUREMENT (built; needs data that does not exist yet) · BLOCKED (cannot be done; the blocker named) · OPEN (not started).

Base: server `api` version 139 (merge e8599132) at start. Then 140 (PR 441, merge `c03e2dec`), 141 (PR 442, merge `1c16b991`, bundle `ee6809bb…`). The continuation round (PR 443) is recorded below with its own version once deployed.

## 1. Keys: the race in keysHandler.mjs (e8599132, lines 593–609)

| ID | Requirement | Acceptance | Status | Evidence |
|---|---|---|---|---|
| K1 | Reproduce the third-key failure and prove its cause | The old read-check-write issues > 2 of 10 parallel requests on a realistic store | TESTED | `tests/freeKey.test.mjs` "the reproduction" |
| K2 | Atomic quota check + counter + issue | Every shared row changes by compare-and-swap on its version | IMPLEMENTED, TESTED, VERIFIED_IN_PRODUCTION | PR 441; 10 parallel from one address → exactly 2 (5 rounds); production run 49855925646: 5 parallel → each address bucket holds exactly 2 (DB row `keys:instant:2026-12-16`) |
| K3 | No key overwritten, no valid key revoked by accident | Parallel creates and a revoke: every key survives, only the revoked one closes | TESTED | test "parallel keys from different addresses" |
| K4 | Trusted client address | A forged X-Forwarded-For does not open a new allowance | VERIFIED_IN_PRODUCTION | runs 49851604734, 49852219454: forged addresses on both doors (likelink.ai and the function URL) landed in one counter |
| K5 | Separate server instances | Counting lives in the database row, not in memory | IMPLEMENTED | CAS on `kv` (updated_at trigger) |
| K6 | Deleting a key or redeploying does not reset quotas | Counters are per day in kv, independent of keys and deploys | IMPLEMENTED | `keys:instant:<day>`, `keys:free:usage`, `mcp:*:<day>` |
| K7 | Storage failure stops issuing | A failed read → 503 `storage_unavailable`, nothing written, store never asked | TESTED | test "a storage failure fails closed"; MCP test "fails closed" |
| K9 | No allowance lost without a key (reservation and save are two steps) | IMPLEMENTED, TESTED | A failed key save gives the day's allowance back by compare-and-swap (`released: true`); test "a failed key save gives the day's allowance back" |
| K10 | No silent invalidation of issued keys | IMPLEMENTED, TESTED | The 20,000 eviction is removed (the terms give a key no end date; a key is stopped only for misuse). A full store answers 503 `instant_store_full` and keeps every key; test "a full instant-key store refuses new keys" |
| K8 | Limit holds per real address | — | VERIFIED_IN_PRODUCTION, with a named limit | One machine behind several public IPv4 addresses (GitHub's NAT pool, run 49856…) gets one allowance per address; IPv6 counted per /64; the 300-a-day cap bounds the total |

## 2. Quotas and resources

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| Q1 | 2 keys/day/address | VERIFIED_IN_PRODUCTION | sixth request → 429 `instant_limit` (run 49855925646) |
| Q2 | 300 keys/day total | TESTED | test "the day-wide cap of 300 holds under parallel requests" |
| Q3 | 3 free MCP calls/day/address | VERIFIED_IN_PRODUCTION | SDK run: 4th call → `trial_limit`; `-4` run: refused past 3 |
| Q4 | 50 calls/day per free key | TESTED | test "a key's 50 a day hold under parallel checks" (at 48: exactly 2 of 6) |
| Q5 | 1,000 free calls/day total (MCP trial breaker) | TESTED | `tests/antenna.test.mjs` breaker test |
| Q6 | 20,000 keyed calls/day (breaker) | TESTED | same |
| Q7 | Reset by Israel day | IMPLEMENTED | `israelDay` in every counter key |
| Q8 | Keys stored as SHA-256 only, never logged | VERIFIED_IN_PRODUCTION | `keys:free` rows hold hashes; probe logs mask the key |
| Q9 | Store (AliExpress) allowance apart from users' | IMPLEMENTED (internal limits); external quota BLOCKED | Internal: 1,000 store reads/day for all keys (`FREE_KEY.globalPerDay`), counted before the read; no key store reads 05:40–07:40 UTC (the radar's morning). Observed (production receipt on `radar:board`, run of 15.12): 697 AliExpress requests, 6 refused `err_ApiCallLimit`; 49 such refusals over the last 30 runs; valid-answer rate 99.7%. AliExpress publishes no daily number to this account; confirming it needs the owner's Open Platform console. The hunter and shelf run partly after 07:40 UTC, so the key reads share the account then (bounded by the 1,000/day cap). |
| Q10 | No key → cached data only, no live store read, no new tracking | VERIFIED_IN_PRODUCTION | SDK run: `check_product_saturation` without key → `NOT_IN_CACHE`; `verify_deal_authenticity` → `tracking_started: false` |
| Q11 | Pricing, key validity, user rights unchanged | IMPLEMENTED | nothing changed there |

## 3. MCP

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| M1 | Standard client lifecycle: initialize, notifications/initialized, tools/list, tools/call | VERIFIED_IN_PRODUCTION | official `@modelcontextprotocol/sdk` 1.32.1, `scripts/ops/mcp-client-check.mjs`, Actions "MCP client check": protocol 2025-11-25, 3 tools listed and called |
| M2 | Three tools, English only | VERIFIED_IN_PRODUCTION | `hebrew=false` on every result |
| M3 | Keyed access | VERIFIED_IN_PRODUCTION | keyed `verify_deal_authenticity` answered past the trial (run 49855925646) |
| M4 | Errors and limits | VERIFIED_IN_PRODUCTION | `trial_limit` as an MCP tool error; breaker 429 (tested) |
| M5 | Measurement time, sources, certainty, limits in answers | IMPLEMENTED | `scanned_on`, `source`, `readings`, `note` fields |
| M6 | Real product links | VERIFIED_IN_PRODUCTION | open list returns item ids and the store's own links |
| M7 | Registry and discovery files | VERIFIED_IN_PRODUCTION | `ai.likelink/radar` active (16.12); `/.well-known/mcp-registry-auth` 200 |
| M8 | Other platforms' free registration | BLOCKED (accounts) | The official MCP registry is done (`ai.likelink/radar`). Smithery, Glama and mcp.so list a server only from a signed-in account; the brief allows no new accounts. Clients that read the official registry find it there. |

## 4. Brand reliability engine

| ID | Requirement | Status | Evidence / blocker |
|---|---|---|---|
| B1 | Official-store evidence, seller verification, brand attribution | PARTIAL: store id IMPLEMENTED; official-store BLOCKED (data) | The open list now keeps the store's `shop_id` (MCP `store_id`, `value.brand.store_id`), an identifier only. `official_store` is always `UNVERIFIED`. | The AliExpress affiliate API (the only legal door) returns no official-store, seller-verification or brand-authorization field; the store's pages answer servers with a slider check, which is never worked around. Without a field, any "official" verdict would be invented. |
| B2 | Brand named → warning; unbranded look kept | IMPLEMENTED (existing) | `identityRefusal`, `hasBrandName` warning on /magic; counterfeit/replica wording refused |
| B3 | "Cannot verify" shown when data is missing | IMPLEMENTED (existing) | /magic says a brand-name item is unchecked |

## 5. Value-for-money engine (4.8★)

| ID | Requirement | Status | Evidence / blocker |
|---|---|---|---|
| V1a | Evidence-based value engine | IMPLEMENTED, TESTED | `src/lib/growth/valueCheck.js` inside `verify_deal_authenticity` (`value`): the price record's verdict + the store's positive-feedback % + 30-day orders + weekly growth + similar listings, bars 95%/300 (the deal gate's); verdicts GOOD_VALUE_BY_EVIDENCE / PRICE_GOOD_QUALITY_SIGNALS_WEAK / PRICE_GOOD_QUALITY_UNMEASURED / NOT_A_DEAL_NOW / INSUFFICIENT_EVIDENCE; `tests/valueCheck.test.mjs`. Feedback % and store id come from the open-list scan's existing productdetail.get answer (no extra store call) and appear from the next morning's list: PENDING_MEASUREMENT until then. |
| V1 | Rating 4.8+ and review counts | BLOCKED (data) | The affiliate API returns `evaluate_rate` (positive feedback %), no star rating and no review count. A "4.8" filter cannot be measured. Mapping positive % to stars would be a new rule: her decision. |
| V2 | Real price vs usual, history | IMPLEMENTED (existing) | `dealVerdict` on the radar's sealed daily record; MCP `verify_deal_authenticity` |
| V3 | Unsaturated market, demand trend | IMPLEMENTED (existing) | open list, saturation rule |

## 6. Four principles

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| P1 | History protected, restorable | VERIFIED_IN_PRODUCTION (14.12) | second home `ops-mirror`, weekly restore drill (Actions "Restore drill") |
| P2 | Learning from mistakes without rewriting | IMPLEMENTED (existing) | sealed books, upgrade rule pinned until 29.12, labs graded on the later half |
| P3 | Measured lead against ranking and chance | PENDING_MEASUREMENT | blind test read on 29.12; the race's first rules-graded sheets |
| P4 | Unmeasured stays unmeasured; clicks are not orders | IMPLEMENTED | `apiMetrics` notes; MCP fields |

## 7. Site and visuals

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| S1 | Radar first, three doors | VERIFIED_IN_PRODUCTION (PR 439) | first paint `href="/api-keys"`, doors on the home |
| S2 | Radar-first first screen | IMPLEMENTED, TESTED (browser) | One sentence of what the radar does; this morning's real scan (read / crowded / open, up to 3 products with their measured numbers, from `open-list.json`; nothing shown when the file is unread); three journeys by audience (buyers & sellers, creators, developers & AI agents). Chromium at 1366×900 and 390×844 with the real 16.12 list: 3 products, 0 px horizontal overflow, 0 page errors, all three doors answer 200. A deeper visual system pass of the rest of the home is not done. |
| S3 | /shop, keys page, pricing in account kept | VERIFIED_IN_PRODUCTION | 200 on each (probe 49836422572) |

## 8. Organic exposure

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| G1 | canonical, sitemap, robots, llms.txt, 308 | VERIFIED_IN_PRODUCTION (PR 438) | 308 likelink2 → likelink.ai; canonicals on likelink.ai |
| G2 | Search Console | BLOCKED (her step) | not connected to this session |
| G3 | llms.txt opens with the radar | IMPLEMENTED | first paragraph: what the radar does, the three doors, the MCP server and registry name, stars/reviews named as outside the source data |
| G4 | Registry and discovery files live | VERIFIED_IN_PRODUCTION | registry search returns `ai.likelink/radar` (2025-12-11 schema, streamable-http); `/.well-known/mcp-registry-auth`, `/llms.txt`, `/sitemap-pages.xml` all 200 from likelink.ai (pg_net, 16.12) |

## 9. Business measurement

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| D1 | Visits, sources, product clicks, purchases | IMPLEMENTED (existing) | `op=metrics` (`growthMetrics`) |
| D2 | Keys issued, keys in use, MCP calls, repeat use | IMPLEMENTED, TESTED, deployed (v141); the owner's view itself NOT VERIFIED (needs her sign-in) — the door answers 401 to anyone else (checked) | `src/lib/growth/apiMetrics.js` in `op=metrics` (`api`), owner only, counts only |
| D3 | Unique visitors | BLOCKED (privacy design) | No visitor id is stored, by design. Measured: visits = one `landing` per browser session (`trackLanding`), product views, exits to the store (clicks), purchases from the store's own report. Users = account holders only. Repeat API use = keys used today that were created earlier. An aggregate unique-visitor count would need a persistent id or fingerprint: not built. |
| D4 | Separate test / internal / bot traffic | IMPLEMENTED (partial) | bots dropped (`BOT_UA`); the MCP trial key excluded; test traffic named in this ledger and deleted |

## 10. Release

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| R1 | CI gates before merge | VERIFIED | PR 441: verify + build 18/20/22 green |
| R2 | Deployed version | VERIFIED_IN_PRODUCTION | `api` v140 → c03e2dec, bundle sha256 checked on raw.githubusercontent |
| R3 | Test data removed | VERIFIED_IN_PRODUCTION | 4 probe keys deleted 16.12 (by id); `keys:free` holds the trial key only |

## Continuation checkpoint

Next eligible: PR 443 merge + Edge deploy + outside check of `value` → next morning: confirm `rate`/`shop` in open-list.json → a fuller design pass of the rest of the home (with her eye). V1 (stars) and B1 (official store) stay BLOCKED by the source's data.

## Round 3 (16.12, after the independent review of PR 443) — PR 444

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| K9b | The return of an allowance is itself reliable, idempotent and never claimed unless done | IMPLEMENTED, TESTED | Each reservation is a token in the day's row (`_res`), written in the same compare-and-swap as the counts; the key record carries it. A failed save settles the token (return once); if that write fails too the answer says `released: false, pending_return: true` (never "given back"), and any later request's reservation returns tokens older than 2 minutes that no key holds, in its own single CAS. Tests: storage failure, failed compensation then sweep (exactly once, under parallel requests), ambiguous write (key written, answer lost: the key keeps its allowance), concurrency (8 parallel, 5 rounds × 3 runs, retries with jittered backoff). |
| K10b | Capacity monitored, no key removed | IMPLEMENTED, TESTED | `op=metrics` → `api.capacity`: instant keys stored, the 20,000 room left, the last 7 days' pace, days left at that pace. Sustainable beyond 20,000 needs the map split into several kv rows: an architectural change left for her decision; until then new instant keys are refused at capacity, never an issued key removed. |
| Q12 | The hunter protected across its whole run | IMPLEMENTED, TESTED; VERIFIED_IN_PRODUCTION after the next hunter/shelf run | `op=store-lease` (machine auth, else 404): the hunter (`radar-v3.yml`, 120 min) and the shelf (`trend-shelf.yml`, 35 min) take a lease at their start and give it back at their end (`if: always()`); a lease ends by itself (≤ 150 min). While any lease is live, free-key checks and answers make no store read (503 `radar_busy`, answers already measured still served). The lease step never blocks the run (`continue-on-error`). The radar's morning window (05:40–07:40 UTC) stays for V1/V2. |
| V1b | Buyer value, demand and competition apart; only what decides is said to decide | IMPLEMENTED, TESTED | `valueCheck.js` returns `buyer_value` (decided_by: price vs usual, positive-feedback %, 30-day orders), `demand` (RISING ≥ +10%/week, COOLING ≤ −5%) and `competition` (OPEN ≤ 2,000 similar listings, else CROWDED), each with source and `measured_on`; figures older than 2 days, out of range or missing are not used (UNMEASURED, never 0). Boundary tests at 95/94.9%, 300/299 orders, +10/9.9%, −5/−4.9%, 2,000/2,001 listings, 2 vs 3 days old. The MCP tool description says the same. |
| V1c | rate/shop flow from the morning scan into user-facing results | PENDING_MEASUREMENT | The next normal hunter morning (17.12) publishes them; nothing triggered early. |
| S2b | Why the history matters, on the home | IMPLEMENTED, TESTED (browser) | `RadarHistory`: only the public pulse's own numbers (days in a row since the first seal, the Bitcoin block of the newest anchored day; forecasts of the latest morning and "0 records edited" show only when the pulse's filter passes them), links to /ledger, /audit, /blindtest. Chromium 1366/390 with the real pulse values of 16.12: 2 facts shown, 0 overflow, 0 errors, three doors 200. The remaining sections of the home (envelopes, proof band) are unchanged this round. |
| R4 | Noted while checking | OPEN (not this round's code) | The V2 pulse on 16.12 18:00 UTC still names 15.12 as the latest sealed day. |

## Round 4 (16.12): the edge loop — memory, learning, prediction as one measured mechanism

- `src/lib/radar/edgeLoop.js` (pure, outside every frozen engine), `/edge` + `/edge.json` built every deploy from the public walk-forward cases (`radar/backtest.json`), `tests/edgeLoop.test.mjs` (no future leakage, the bar, the sign test, the page).
- Memory = a learner that remembers every graded morning against one that remembers only the last 3; learning = that learner against the simple ranking; prediction = against chance. Bar written in the code before the run: more mornings won than lost, two-sided sign test p ≤ 0.05.
- First reading (13,199 cases, 26 days). 3 days, 21 mornings: loop 27.1%, short memory 25.7%, ranking 26.4%, chance 2.5%; memory 5-1 (p 0.219), learning vs ranking 4-2 (p 0.688), vs chance 20-1. 7 days, 6 mornings: loop 15.8%, ranking 15.8%, chance 1.2%; vs chance 6-0 (p 0.031).
- Status: TESTED. Verdict NOT_PROVEN — the three together beat chance about tenfold and tie the simple ranking; the memory's direction is positive and not significant. An advantage over the ranking needs information the ranking lacks and the forward sealed record (29.12).

## Round 5 (16.12 evening): the master execution protocol — status with evidence

| Task | Status | Evidence |
|---|---|---|
| P0 · cause of the 402 (15.12 21:54 → 16.12 ~02:26) | TESTED ONLY (cause measured, the usage page itself is BLOCKED: org access) | Database 55 MB of 500 MB, so not size. The API logs of 24 h: `marketplace:products` (1.03 MB) read in full ~444 times (196 by the Edge function, 248 by GitHub runners), `radar:board` (1.24 MB) 66, `marketplace:events` (0.66 MB) 78 → about 0.6 GB a day, ~18 GB a month against the free plan's 5 GB egress. Every compare-and-swap write also asked the whole row back (`return=representation`). |
| P0 · egress fix | IMPLEMENTED, AWAITING VERIFICATION | `edge/kvCache.mjs`: the five big rows are read in full once per change (a version probe of a few bytes first; failures pass through untouched; 10-minute ceiling). CAS writes ask back only `key` (`&select=key`) in `api/autopilot.mjs`, `blindTestHandler.mjs`, `catalogArchive.js`, `catalogPrices.js`. `tests/kvCache.test.mjs`. Verify: the next 24 h of `edge_logs` show the probes and far fewer full reads. |
| P0 · the two lost writes of 16.12 | IMPLEMENTED, AWAITING VERIFICATION (self-heal, nothing recomputed) | Radar 2's mirror (`scripts/radar-v2/ingest.mjs`) resends every sealed day insert-or-ignore, so 17.12's run copies 16.12's sealed entry exactly; `v2_ledger` holds up to 15.12 today. V1's `radar:board` is replaced by the next morning's board; 16.12's own board stays in the `radar` release. Nothing written by hand. |
| P1 · the lease when taking it fails | TESTED ONLY | Three tries (0, 5, 15 s) in `radar-v3.yml` and `trend-shelf.yml`, and a `::warning::` in the run log when none answered 200. A failed lease read already refuses store reads (`storage_unavailable`, fail closed). First real reading: the hunter and shelf runs of 17.12. |
| P2 · memory, learning, prediction | TESTED ONLY (verdict NOT_PROVEN) | `edge-loop-2`: each listing's own graded past (47% of the 3-day pool already remembered) added as the memory only the radar holds. 3 days: loop 27.1%, with the listing memory 27.1%, ranking 26.4%, chance 2.5%; listing memory vs ranking 6-5 (p 1); learning curve: lead over the ranking 0 points on the earlier half of the mornings, 1.4 on the later half (direction only). 7 days: tie. |
| P3 · rate and store id in the morning list | IMPLEMENTED, AWAITING VERIFICATION | 16.12's `open-list.json` was written at 13:34 UTC, before PR 445; the fields arrive with 17.12's scan. |
| P4 · iPhone security messages | TESTED ONLY | The crash probe's WebKit log: "frame-ancestors is ignored when delivered in a report-only policy" (6 pages) and the report-only notice. The directive left the report-only policy; the enforced policy keeps `frame-ancestors 'none'` (`tests/cspReportOnly.test.mjs`). Nothing weakened. |
| P4 · full visual redesign | NOT DONE | Needs her eye on a preview; the home's radar-first doors are live since 16.12. |
| P5 · usage metrics apart from internal tests | TESTED ONLY (from 16.12) | Owner metrics count keys, repeat use, API and MCP calls apart; probe keys were deleted after each probe. Real visitors and conversions: too few to report. |

## Round 6 (16.12 night)

| Task | Status | Evidence |
|---|---|---|
| Egress · check builds | TESTED ONLY | The logs by hour: the GitHub runners' full reads of the product rows rose from 1–2 an hour to 17–33 an hour exactly while PRs were open (each push: three CI builds, the verify job and a Netlify preview, each reading ~1.1 MB). CI and Netlify previews now read no live rows (`LIVE_CATALOG_READ=0`, Netlify `CONTEXT`); the production builds still do. |
| Egress · early warning | BLOCKED | Supabase's usage numbers need the organisation's access (the MCP is refused) or a management token; the unblock is her usage page or that token through the secure form. Until then the hourly logs are read by hand. |
| Commercial doors on v146 | VERIFIED IN PRODUCTION | `POST likelink.ai/mcp tools/list` 200 with the three tools; `/api/v1/accuracy` without a key 401 `key_required`; `llms.txt` lists `/edge`. |
| Forward sealed experiment for the edge loop | NOT DONE | The morning pool is read only inside the frozen radar run; the hunter's sealed race is the forward test that runs now. Wiring the loop into a morning run waits for 29.12. |
| Full visual redesign | NOT DONE | Needs a preview she approves by eye. |

## Round 7 (16–17.12): final execution order

| Task | Status | Evidence |
|---|---|---|
| Hunter/shelf lease when the runner cannot take it | VERIFIED IN PRODUCTION (the hold path in a rolled-back transaction) | `supabase/ops/lease_watch.sql`, pg_cron `ops-lease-watch` every 5 min: asks GitHub for runs in progress on main (answers 200, 0 at night); a simulated running hunter wrote `holders.hunter` = now + 15 min (rolled back). Extends only; starts and cancels nothing. First real hold: the 17.12 hunter run. |
| Visitors' reads of the big public rows | TESTED ONLY | `src/lib/kvBrowserCache.js`: a few-byte version check (anon may read `updated_at`, checked as role anon), then this browser's copy or the build's CDN copy (`dist/kv/*.json`, same version only), else the database. Verify after the merge: the hourly read counter falls. |
| Early warning on usage | VERIFIED IN PRODUCTION (installed, two ticks) | `supabase/ops/usage_watch.sql`, pg_cron `ops-usage-tick` at :07: full kv value reads per hour from pg_stat_statements (a proxy, never bytes or the official egress), a spike flag at ≥ 3× the 24-hour median and ≥ 500, kv `ops:usage` → the owner metrics' `db_reads`. |
| kvCache test | TESTED ONLY | The production path must ask exactly once (`asked === 1`), not `asked >= 0`. |
| CodeQL Swift | IMPLEMENTED, AWAITING VERIFICATION | The Swift job stopped at exactly 15 minutes on 6 of 12 runs of 16.12 (others passed in 13–16 min); one re-run requested. |
| Forward sealed test of the new model | NOT DONE (checked) | The edge loop needs the morning's pool, read only inside the frozen run; the hunter's sealed race is the forward test until 29.12. |
| Full visual redesign | NOT DONE | Not started in this round. |

## Round 8 (17.12 morning)

| Task | Status | Evidence |
|---|---|---|
| Lease keeper: no lost concurrent write | VERIFIED IN PRODUCTION (rolled-back transaction) | One `insert … on conflict do update` per holder, computed from the row at that instant (the row lock serialises it; the keys doors' CAS sees the new `updated_at` and retries). Test: an existing `shelf` holder was kept and `hunter` added; rolled back. |
| Usage alert through the existing channel | TESTED ONLY | `usageFindings` in the Radar Guardian: a spike is a `high` finding `read_spike` in the guard report, labelled `estimate_full_value_reads_per_hour` with `official_egress: not_available_here`; a silent watch is a finding too. |
| Visitors' cache: no private data | VERIFIED IN PRODUCTION | The live `/kv/marketplace-products.json` (1.1 MB) and `/kv/marketplace-marketers.json` (780 B): 0 e-mail addresses, 0 Israeli phone numbers, no payout, PayPal or affiliate-account fields (the one "phone" was "earphones"). The same rows the anon key already reads. |
| Forward sealed test, prepared | TESTED ONLY | `docs/radar/EDGE-LOOP-PROTOCOL.md` + `src/lib/radar/edgeLoop.js` pinned by SHA-256 (`tests/edgeLoopProtocol.test.mjs`); starts only after 29.12 and her yes. |
| Design: touch targets | TESTED ONLY | Real phone viewport (iPhone 13), small controls per page before → after: home 22 → 13, products 96 → 53, radar 17 → 10, magic 16 → 10, api-keys 14 → 11; no sideways scroll. The heart on product photos keeps its look with a 44px invisible tap area (still measured 32px). |
| Full redesign | NOT DONE | Touch targets only in this round. |

## Round 9 (17.12, the morning verified)

| Check | Status | Evidence |
|---|---|---|
| Trend radar, Radar V2, hunter on main | VERIFIED IN PRODUCTION | runs 49986848352 (05:50), 49991997308 (06:26), 49992282648 (06:28–07:37) all success. |
| Hunter lease | VERIFIED IN PRODUCTION | hunter log: `lease 200`, `release 200`; the keeper wrote 15 `hold` rows while it ran and kept the runner's later end; the lease is empty again after the release. |
| 16.12 self-heal | VERIFIED IN PRODUCTION | `v2_ledger` holds 15.12, 16.12, 17.12; `radar:board` updated 06:26. |
| Store rate and store id | VERIFIED IN PRODUCTION | `open-list.json` of 17.12: all 6 open items carry `rate` (89.2–100) and `shop`. |
| Visitors' reads | VERIFIED IN PRODUCTION | 05:40–08:10: browsers made 22 version checks and 2 full reads of the product list; the Edge 24 checks and 9 full reads; GitHub runners 8. Before (16.12): ~444 full reads a day (~46 in the same span). |
| Read watch | VERIFIED IN PRODUCTION | 250, 375, 367 full kv value reads an hour (an estimate), no spike. |
| CodeQL | VERIFIED | all four analyses green on main, Swift included. |

## Round 10 (17.12 evening): "MASTER EXECUTION DIRECTIVE", sections 01–15

States: IMPLEMENTED · TESTED · MERGED · DEPLOYED · PRODUCTION VERIFIED · PREDICTIVE ADVANTAGE VERIFIED · PENDING EVIDENCE · BLOCKED.
Nothing of V1, V2 or the hunter's sealed race changed (freeze until 29.12.2026).

| § | Requirement | State | Evidence |
|---|---|---|---|
| 01 | Inspect and repair PR 457 (creator lab) | MERGED (withdrawn) | Its eligibility read demand on the grading day (a look-ahead) and YouTube's Developer Policies (III.E.4: at most 30 days; III.E.6: no aggregated or derived data) forbid its memory. PR 459 removed the lab and the 180-day memory; no hunter run on main stored anything between the merges. |
| 01 | Why the race's creators side picks nothing | DIAGNOSED, fix after 29.12 | `lensContext` counts a name only when the haul phrase's key equals the listing's one distinct name; the lens record on 17.12: 0/0 with, 1/25 without (missed-winners run). A wider match changes the sealed race, so it waits. |
| 02 | Reverse discovery of missed opportunities | PRODUCTION VERIFIED (research), PENDING EVIDENCE | EXP-001 (protocol sha256 2c171eab…), run 50112327644: 2 sealed mornings graded at 7 days; 10,498 listings in the population, 8,207 read on the target day, 13 doubled (0.2%); 12 of the 13 picked by no side; the simple ranking 1/10, chance 0/10, council 0/5, gated 0/3, radar's way 0/2; why each was missed: UNKNOWN (the candidate pool is kept only inside the frozen run). Every side INSUFFICIENT_EVIDENCE. |
| 03 | Demand before products | DEPLOYED, PENDING EVIDENCE | Launch register and birth certificate run every morning; first 7-day births: 0 of 4 reached the world, control 0 of 14 (20 a side needed). |
| 04 | Discover the discoverers, permitted data only | MERGED (no edge), BLOCKED for YouTube data | Stores as discoverers, run 50101915031: no edge (3 days 18.1% vs ranking 25.8%). Creators from YouTube API data: forbidden by its policy. A permitted source must be data LikeLink may keep (its own visitors, open feeds whose terms allow it). |
| 05 | Proprietary memory | PRODUCTION VERIFIED | Product memory 42 days, decision archive 13 sheets (9 sealed), sealed daily ledgers in Bitcoin (V1 and V2). |
| 06 | Global diffusion | DEPLOYED, PENDING EVIDENCE | World gap from 51 countries, race world grades from 13 countries at 7/14/28 days; no 28-day grade yet. |
| 07 | Commercial window ACT NOW / WAIT / SKIP | DEPLOYED (as GO / CHECK / WAIT), predictive value unverified | `merchantUnit.js decide`; its timing rests on the call gate, which has no proven forecasting edge. |
| 08 | Self-improving shadow research | TESTED, starts after 29.12 | `docs/radar/EDGE-LOOP-PROTOCOL.md` + `edgeLoop.js` pinned by SHA-256; the pinned upgrade rule chooses only by sealed results. |
| 09 | First-party intelligence | DEPLOYED, volume not measured in this round | Magic checks, watch list, crowd sensor (counts only). |
| 10 | Competitive benchmark | BLOCKED | Nextatlas, Exploding Topics, Heuritech, WGSN, Amazon POE, Sell The Trend, FastMoss, Kalodata and TrendMark keep their forecasts closed or paid; a same-items, same-days comparison needs their data. No uniqueness claim is made. |
| 11 | Pre-registered scientific proof | PREDICTIVE ADVANTAGE: NOT VERIFIED | Walk-forward labs, the sealed race and the blind test. V1's sealed duel at 3 days: noise 25.6% (68/266) vs ranking 24.8%, not significant; the hunter's race at 7 days doubled: radar's way 0/9 vs ranking 9/28. |
| 12 | States shown to users | DEPLOYED as PROVEN / NOT_MET / IN_TEST / RAW | `proven.js`, `/audit`. The directive's five labels map: VALIDATED FORECAST = PROVEN (momentum, ranges and 3-day chance), EXPERIMENTAL FORECAST = IN_TEST, INSUFFICIENT EVIDENCE = NOT_MET or IN_TEST below its sample. |
| 13 | Production runs | PRODUCTION VERIFIED | 17.12: trend radar, Radar V2, hunter, product memory all success. |
| 14 | One execution document | this section | — |

## Round 11 (17.12 night): "PREDICTIVE EDGE DISCOVERY & VALIDATION"

| Item | State | Evidence |
|---|---|---|
| 1. Missing readings (2,291 of 10,498 on the two sealed mornings) | MEASURED over the whole memory | EXP-004, run 50141446584, 35 mornings, 158,666 listing-mornings: 112,843 read on the target day; of the rest 19,999 read 1–3 days late, 11,122 read only before the target, 10,203 only later, 4,499 never again. Read rate falls with size: 55.8% at 10–29 orders, 77.1% at 1,000+. Survivorship: the listings read in between then missing changed ×1.000 (median), the same as the on-time ones. A missing reading is never a zero. |
| 1. The rolling 30-day count | MEASURED | Winner share falls with size: 0.50% at 10–29 orders, 0.02% at 1,000+; a large count moves slowly because old orders leave as new ones arrive. |
| 2. Why winners were missed | FOUND | 141 of 197 winners (72%) had no reading 7 days before their morning, so the 7-day pace ranking could not see them; the ones it could see stood at its 0.4th percentile (28 in its top 20). Listings that already doubled in the week before won 21% (24/114). |
| 3. Demand ahead of supply | READ from the sealed record | V1's "room to make it" calls: sellers followed 3 of 31 (9.7%) against 3 of 113 controls (2.7%); one-sided Fisher p 0.115: not significant. |
| 4. YouTube collection | BLOCKED by the freeze guard | The switch (`RADAR_HAULS=0` and deleting `hauls.json`) is in `.github/workflows/trend-radar.yml`, pinned until 29.12; the repository's hook refuses the edit. Waits for the owner's explicit approval to touch the frozen file. |
| 6. EXP-005 H-AGE14 | REJECTED on the look back | decision half 5.3% (8/150) vs the simple ranking 12.3% (19/154), 0 won 10 lost, p 0.002. |
| 6. EXP-006 H-SHORT | LEADS on the look back, NOT PROVEN | Pace from the closest earlier reading (1–7 days): decision half 20.1% (48/239) vs the simple ranking 11.2% (27/241), random 0/290, 14 won 2 lost, p 0.004. Not independent: written after EXP-004 read the same period. The untouched future test (outcome from 17.12) runs daily in "Product memory"; so far 1 morning (1/16 vs 1/14). Nothing of the frozen radars changed. |

## Round 12 (17.12 night): the five gaps the owner named

| Gap | State | Evidence |
|---|---|---|
| 1. Time advantage, proven independently | BUILT, IN_TEST | EXP-007 (`research/lib/edgeSeal.js`): every morning H-SHORT's, the simple ranking's and chance's 20 are fingerprinted in the public log of "Product memory" before any outcome (first: 17.12, sha256 6367d8a5…b086b2) and graded at 7 days; 20 graded mornings decide (about 13.1.2027). Look back over 35 past mornings (not sealed, written after seeing the data): H-SHORT 61/524 (11.6%) vs the ranking 28/450 (6.2%) vs chance 1/597, 19 mornings won 3 lost; of its 61 hits 37 entered the ranking's 20 later, median 4 days, 18 were there the same morning, 6 never by day 6. |
| 2. Exclusive intelligence | EXISTS, MEASURED | The product memory: 42 days, 158,666 listing-mornings with orders and prices, kept for good; the sealed ledgers. Gap found: small listings are read on 56% of mornings against 77% for big ones (EXP-004); reading them more is a change to V1, after 29.12. |
| 3. Learning from its own mistakes | SHOWN ONCE, PENDING EVIDENCE | Error (EXP-001/004: 141 of 197 winners invisible to a 7-day pace) → hypothesis (EXP-006) → sealed forward test (EXP-007). A rejected one is kept too (EXP-005 H-AGE14, 0-10). Proven only when EXP-007 passes. |
| 4. Commercial decisions that save or make money | NOT PROVEN | Orders only: the median 7-day orders ratio of the picks (look back: short ×1.12, ranking ×1.09, chance ×1.00). Money needs a merchant's own sales; affiliate orders in 30 days: 0 paid, 0 confirmed (17.12). |
| 5. Real adoption | MEASURED, SMALL | 30 days: 559 site landings (54 in 7 days), 20 product checks, 8 people on the watch list, 1 free API key, 0 Radar 2 accounts, 0 subscribers, 0 affiliate purchases. |
| YouTube haul collection | DONE, VERIFIED | PR 463; radar run 50167815495 on main: `RADAR_HAULS: 0`, `hauls.json` removed before packing, no haul reading in the log. |

## Round 13 (17.12 night): the decision proof (EXP-008)

| Item | State | Evidence |
|---|---|---|
| The site's price advice graded by what the price did next | LOOK BACK SUPPORTED, SEALED FORWARD STARTED | `research/lib/decisionProof.js`, EXP-008 registered before its first run; the advice is the frozen `dealVerdict`, imported read only. Branch run 50176726347, later half (1–17.12): on 18,664 "above the usual price" mornings the price fell within 7 days 46.9% of the time against 20.6% at the usual price; following the wait saved money in 8,533 of 9,989 decisions and cost money in 698 (median saving 5.6%, ₪128,812 in all, median wait 6 days). On 4,139 "real deal" mornings the price rose within 7 days 83.8% of the time against 58.6% at the usual price. The earlier half agrees. |
| Limits | STATED | A look back, not independent. Part of the wait effect is a high price returning to its usual level, which is what the advice says, not a forecast. December prices rose broadly after the November sales. Store items, not real shoppers (30 days: 20 product checks, 0 purchases). |
| Forward | STARTED | Every morning's advice (14,863 lines on 17.12) fingerprinted in the "Product memory" log, kept encrypted from main (`decision-sheets.enc`), graded at 7 days, read at 20 graded mornings. |

## Round 14 (17.12 night): the outside review of EXP-007

| Item | State | Evidence |
|---|---|---|
| The first sealed morning was not kept | CHECKED, KEPT | The branch run keeps nothing by design. Main run 50177324503 sealed 17.12 (`b2affa3d…`), printed it in its public log and kept `edge-sheets.enc` on the `product-memory` release. The branch fingerprint `6367d8a5…` was a practice sheet. |
| A morning with one side unread could count as a win | FIXED before any grade | decide-2: a morning counts only when both H-SHORT and the simple ranking had at least 10 of their 20 picks read on time; otherwise UNREAD, never a win, loss or tie. Tested. |
| The decision kept moving after 20 mornings | FIXED before any grade | decide-2: read once on the first 20 counted mornings and kept; later mornings printed apart. The same lock for EXP-008's sealed advice. Both amendments are recorded in the experiments' JSON with the old and new protocol hashes; the sheets' text is unchanged. |

## Round 15 (18.12): the second outside review of EXP-008 (decide-3)

| Item | State | Evidence |
|---|---|---|
| 8,675 of 18,664 wait decisions had no simulated purchase | FIXED before any grade | Cause found in the code: the protocol said "else at the last price read", the code required a reading on day 14 exactly. Now every wait decision is printed as saved / cost / flat / no reading, and the WAIT claim must hold with every no-reading counted as money lost. |
| A grade could change after it was given | FIXED | A decision is graded only once its whole window is in the memory; before that it is PENDING and never counted. Tested: later readings leave a final grade as it was. |
| 14-day wait against a 7-day comparison | FIXED | The wait follows the advice for the same 7 days the move is read on. |
| Kept sheets not verified | ADDED | After keeping, the run downloads the encrypted sheets again, opens them and compares the morning's SHA-256 (`read back … OK` in the log), else the step fails. Same for EXP-007. |
| The other way | ADDED | For a real deal, the median cost of waiting a week instead. |
| Category reliability, total price, personal savings | NOT BUILT | The memory has no category per item and no shipping, coupon or tax; personal savings need real purchases (0 in 30 days). Said, never estimated. |
