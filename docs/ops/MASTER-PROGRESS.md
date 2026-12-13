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
