# Execution ledger — "LIKELINK.AI | COMPLETE PRODUCTION EXECUTION" (the owner, 16.12.2026)

One row per requirement. Statuses are never interchanged:
IMPLEMENTED (code merged) · TESTED (automated tests pass) · VERIFIED_IN_PRODUCTION (seen on the live system from outside) ·
PENDING_MEASUREMENT (built; needs data that does not exist yet) · BLOCKED (cannot be done; the blocker named) · OPEN (not started).

Base: server `api` version 139 (merge e8599132) at start. Now: version 140, loader → merge `c03e2dec` (PR 441), bundle sha256 `6e75b1bb…`.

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
| Q9 | Store (AliExpress) allowance apart from users' | IMPLEMENTED | 1,000 store reads/day for all keys (`FREE_KEY.globalPerDay`), counted before the read; no store reads during the radar's morning (05:40–07:40 UTC). AliExpress's own account quota is not published to us: PENDING_MEASUREMENT |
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
| B1 | Official-store evidence, seller verification, brand attribution | BLOCKED (data) | The AliExpress affiliate API (the only legal door) returns no official-store, seller-verification or brand-authorization field; the store's pages answer servers with a slider check, which is never worked around. Without a field, any "official" verdict would be invented. |
| B2 | Brand named → warning; unbranded look kept | IMPLEMENTED (existing) | `identityRefusal`, `hasBrandName` warning on /magic; counterfeit/replica wording refused |
| B3 | "Cannot verify" shown when data is missing | IMPLEMENTED (existing) | /magic says a brand-name item is unchecked |

## 5. Value-for-money engine (4.8★)

| ID | Requirement | Status | Evidence / blocker |
|---|---|---|---|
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
| S2 | Apple-level simplicity redesign | OPEN | not started this round; the security fixes came first by the order of work |
| S3 | /shop, keys page, pricing in account kept | VERIFIED_IN_PRODUCTION | 200 on each (probe 49836422572) |

## 8. Organic exposure

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| G1 | canonical, sitemap, robots, llms.txt, 308 | VERIFIED_IN_PRODUCTION (PR 438) | 308 likelink2 → likelink.ai; canonicals on likelink.ai |
| G2 | Search Console | BLOCKED (her step) | not connected to this session |

## 9. Business measurement

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| D1 | Visits, sources, product clicks, purchases | IMPLEMENTED (existing) | `op=metrics` (`growthMetrics`) |
| D2 | Keys issued, keys in use, MCP calls, repeat use | IMPLEMENTED, TESTED | `src/lib/growth/apiMetrics.js` in `op=metrics` (`api`), owner only, counts only |
| D3 | Unique visitors | BLOCKED (privacy design) | no visitor id is stored by design; sessions only |
| D4 | Separate test / internal / bot traffic | IMPLEMENTED (partial) | bots dropped (`BOT_UA`); the MCP trial key excluded; test traffic named in this ledger and deleted |

## 10. Release

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| R1 | CI gates before merge | VERIFIED | PR 441: verify + build 18/20/22 green |
| R2 | Deployed version | VERIFIED_IN_PRODUCTION | `api` v140 → c03e2dec, bundle sha256 checked on raw.githubusercontent |
| R3 | Test data removed | VERIFIED_IN_PRODUCTION | 4 probe keys deleted 16.12 (by id); `keys:free` holds the trial key only |

## Continuation checkpoint

Next eligible: D2 PR merge + deploy → S2 (site redesign, show her first) → M8. B1/V1 wait for a data source or her rule decision.
