# Completion audit — the 16.12 master specification, requirement by requirement

Written 16.12.2026 after PRs 441–444 and this audit's own PR. Every original section is judged on its whole scope.
Statuses: COMPLETE (every acceptance criterion verified) · PARTIAL (some criteria verified, the rest named) ·
PENDING_MEASUREMENT (built; waits for data that does not exist yet) · BLOCKED (cannot be done here; the exact unblock).
The per-item evidence is in `docs/ops/EXECUTION-LEDGER.md`.

## 1. Keys: the root cause of the race — PARTIAL

| Criterion | Status | Evidence / what remains |
|---|---|---|
| Reproduce the third-key failure, prove its cause | COMPLETE | Reproduction test: the old read-check-write issued > 2 of 10 parallel requests |
| Atomic quota + counter + issue | COMPLETE | Compare-and-swap on every shared row; production: 5 parallel from one runner → each address bucket held exactly 2 (run 49855925646) |
| No overwrite, no unintended revoke | COMPLETE (tested) | Parallel creates + revoke test |
| Trusted client address | COMPLETE | Forged X-Forwarded-For on both doors landed in one counter (runs 49851604734, 49852219454) |
| Separate instances, redeploys, deleted keys do not reset quotas | COMPLETE | Counters live in the kv row per Israel day |
| Storage failure stops issuing; allowance never lost or falsely claimed returned | COMPLETE (tested) | Reservation tokens; `released`/`pending_return` truthful; sweep tested under failure, ambiguity, concurrency |
| Limit per *person* | PARTIAL | Counted per public IPv4 address / IPv6 /64. One machine leaving through several public addresses (GitHub's NAT pool) gets one allowance per address; the 300-a-day cap bounds the total. A per-person limit would need an identity (account) — the instant key is account-free by her design. |

## 2. Quotas and resources — PARTIAL

| Criterion | Status | Evidence / what remains |
|---|---|---|
| 2/address, 3 free MCP calls, keys stored as SHA-256 | COMPLETE (production) | Probe runs; `keys:free` holds hashes only |
| 300/day, 50/key, 1,000 trial breaker, 20,000 keyed breaker | TESTED, not exercised in production | Exercising them live would need hundreds of real keys or thousands of calls (a destructive test the brief forbids) |
| No key → cache only, no store read, no tracking | COMPLETE (production) | SDK run: `NOT_IN_CACHE`, `tracking_started: false` |
| The hunter protected across its whole run | PARTIAL → production door verified; first real lease pending | `op=store-lease` verified in production with the real machine secret (run 49876111810: take 200 with `until`, outsider 404, release `until: null`). The hunter's and shelf's own first lease happens on their next run (17.12). |
| The AliExpress account's real quota | BLOCKED | AliExpress publishes no daily number to this account; observed: 6 `err_ApiCallLimit` of 697 calls on 15.12, 49 over 30 runs. Unblock: the owner reads the limit in the AliExpress Open Platform console (App Management → the app → API permissions/limits). |

## 3. MCP — PARTIAL

| Criterion | Status | Evidence / what remains |
|---|---|---|
| Lifecycle with a standard client; 3 English tools; keyed and trial; errors and limits; real links | COMPLETE (production) | Official SDK 1.32.1 runs |
| Official registry and discovery files | COMPLETE (production) | Registry search returns `ai.likelink/radar`; `.well-known/mcp-registry-auth` 200 |
| Other directories (Smithery, Glama, mcp.so) | BLOCKED | Each lists a server only from a signed-in account; the brief allows no new accounts. Unblock: the owner signs in at smithery.ai/new, glama.ai/mcp/servers (Add server) and mcp.so/submit and submits `https://likelink.ai/mcp`. |

## 4. Brand intelligence — PARTIAL

| Criterion | Status | Evidence / what remains |
|---|---|---|
| Store identifier | IMPLEMENTED; PENDING_MEASUREMENT | `shop_id` kept from the open-list scan (no extra call), shown as `store_id`; appears from 17.12's list |
| Official store / seller verification / brand authorization | BLOCKED | The affiliate API has no such field; store pages answer servers with a slider check (never bypassed). Unblock: an official data source with that field (e.g. AliExpress's brand-store program data, granted to the account). |
| Never infer authenticity; counterfeit stays refused | COMPLETE | `official_store: "UNVERIFIED"` always; identity checks unchanged |

## 5. Value for money — PARTIAL

| Criterion | Status | Evidence / what remains |
|---|---|---|
| Evidence-based engine, decision boundaries tested, buyer value / demand / competition apart, provenance and staleness | COMPLETE (production) | `verify_deal_authenticity` → `value` live on v143 |
| Feedback % and store id flowing to users | PENDING_MEASUREMENT | First published with the 17.12 morning list |
| 4.8★ and review counts | BLOCKED | Not in the source; never converted from the percentage |
| Comparable products | BLOCKED | Needs Product DNA's gate (frozen until 29.12) |

## 6. The four principles — PARTIAL

| Criterion | Status | Evidence |
|---|---|---|
| Memory protected and restorable | COMPLETE (14.12 drill) | Second home + weekly restore drill |
| Learning without rewriting; nothing of the blind test touched | COMPLETE | No frozen file changed in 441–444 or here |
| Measured advantage | PENDING_MEASUREMENT | 29.12 |
| A production incident affecting the record | OPEN — reported | 15.12 21:54 → 16.12 ~02:26 UTC Supabase answered 402 to every request (a project restriction). Lost writes: V1's board of 16.12 (`radar-board put`), V2's mirror of 16.12 (the ledger day is sealed on V2's release but absent from the database, so the pulse names 15.12). Not re-run: both radars are frozen; the owner decides. The restriction's cause is visible only on her Supabase usage page (the session's access to the organization is refused). |

## 7. Site and visuals — PARTIAL

| Criterion | Status | Evidence / what remains |
|---|---|---|
| Radar first; what it does; how to check; creators; developers; real data | COMPLETE (browser) | First screen + live scan + three journeys + "why the history matters" |
| Full redesign of every home section (envelopes, proof band, how it works), typography and navigation across the site | NOT DONE | Executable, but a whole-site visual change needs her eye before release (the owner approves designs); continuation checkpoint below |
| Real journeys on the live site in desktop and mobile browsers | PARTIAL | Verified in Chromium on a local build with production data; the container cannot open likelink.ai in a browser (proxy). Unblock: run Actions → "Live crash probe" (WebKit + Chromium on the live site). |

## 8. Organic discovery — PARTIAL

| Criterion | Status | Evidence / what remains |
|---|---|---|
| Canonicals on likelink.ai | COMPLETE except one frozen pair | /, /api-keys, /en, /blindtest live; /audit fixed in this PR; `v2-terms`/`v2-privacy` still name the old host: they are copies of V2's frozen legal sources (until 29.12). `/v2-account` stays on the old host on purpose (passkeys). |
| Open Graph on public pages | COMPLETE for /en (this PR) | `/v2`, `/v1-benchmark` are V2's frozen static pages |
| Search Console / Bing | BLOCKED | Her step: search.google.com/search-console → add `https://likelink.ai` → submit `https://likelink.ai/sitemap.xml`; bing.com/webmasters → import from Google |

## 9. Business measurement — PARTIAL

| Criterion | Status | Evidence |
|---|---|---|
| Sessions, clicks, keys, active keys, repeat use, MCP calls, conversions apart | COMPLETE (integration-tested) | `tests/ownerMetricsHandler.test.mjs` through the server handler; outsider 401 in production |
| Synthetic / internal traffic labelled | PARTIAL | Probe keys deleted; today's MCP trial counters include about 25 probe calls that cannot be separated (addresses are hashed by design) |
| Unique visitors | BLOCKED (by design) | No persistent identifier; sessions only |

## 10. Release — COMPLETE for what shipped

PRs 441, 442, 443, 444 (+ this audit's PR), each with green CI, merged, Edge deployed (v140 → v143+) and checked from outside.

## Continuation checkpoint

1. 17.12 morning: confirm `rate`/`shop` in `open-list.json` and in `verify_deal_authenticity`; confirm the hunter's and shelf's lease lines in their run logs.
2. With her yes: the full visual pass (envelopes, proof band, navigation) and a "Live crash probe" run.
3. Her decision: the 16.12 radar writes lost to the 402 window (leave as a named fault, or re-run only the mirror/put steps).
4. Her steps: Search Console, Bing, MCP directories, AliExpress console limit.
5. After 29.12: V2's legal pages' canonicals; comparable products via Product DNA.
