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
