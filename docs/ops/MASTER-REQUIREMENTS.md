# LikeLink Radar — the one binding requirements register

Source: the owner's master directives of 13–14.12.2026 (Reliability/Memory/Recovery; Strategic Extension; Final
Strategic Completion; Unified Master Execution). One row per requirement, a fixed id, its acceptance test, its real
state and its evidence. Updated after every package. Detail and history: `docs/ops/MASTER-PROGRESS.md`.

States: NOT_STARTED · IN_PROGRESS · IMPLEMENTED · TESTED · MERGED · DEPLOYED · LIVE_VERIFIED ·
STATISTICALLY_SUPPORTED · BUSINESS_VALIDATED · BLOCKED · FAILED. A state is the highest one PROVEN, never the hoped one.

Standing rules (never relaxed by a row below): the frozen experiment until 29.12.2026 (no threshold, weight,
score, selection or success rule changes); no secret or key replaced; nothing deleted; no new cost; a source's
refusal is respected; Product DNA is connected nowhere before its gate; no invented data; no human label made by an AI.

## Priority 1 — the hunter (H)

| id | Requirement | Acceptance | State | Evidence / what is missing |
|---|---|---|---|---|
| H-01 | Reproduce the 14.12 morning failure from the log | every number matches run 49227088225 | LIVE_VERIFIED (read) | 31/32 order readings; 11/11 race world grades; sparks: 4,128 asked, 4,101 answered in the first pass (the directive's 3,884 is the spark seeds' questions; the log's total includes the other askers); then SOURCE_NOT_PERMITTED 27; second pass after 25 min: 35 failures, 0 answered; INCOMPLETE, sheet not written |
| H-02 | Root cause, fact apart from guess | stated per kind | IN_PROGRESS | FACT: the host refused every question after the spark burst in both passes (until 07:26 UTC), answered on 13.12 20:25 in a run with no burst, and answered 966 of 966 on 14.12 10:09–10:19 UTC (branch run 49261576465, no burst, another runner). TIME LINK: refusal starts right after ~4,100 questions; it was over 2 h 45 min later. NOT PROVEN: that volume (and not pace, hour or the runner's address) is the trigger |
| H-03 | A planned recovery instead of luck | a later pass writes the sheet when the morning could not; nothing of the experiment changes | LIVE_VERIFIED (by a hand-started pass) | PR 398. 14.12: the morning ended with no sheet; a pass on main at 11:26 UTC (run 49275476747, the same hunt on the same reading) wrote and kept today's sheet: 30 picks, host 966/966, result COMPLETE (1 order reading still due). The two scheduled passes (10:23 / 14:23 UTC) have not fired by themselves yet: GitHub's clock is not proven |
| H-04 | Reorder / budget the spark burst so the race reads first | identical candidates, order, scores, sheet text on recorded input | NOT_STARTED | the race's door candidates come from the sparks, so a reorder can change the sealed pool: only as an isolated shadow run with a recorded-input comparison |
| H-05 | Eight separate statuses; ordersDue shown; a green run with something missing never reads COMPLETE | per-status evidence | TESTED | `statusOf` / `statusLine` in state-guard.mjs; red mark in the run summary when the business result is not complete |
| H-06 | Shared measurement layer (dedup, single-flight, cache, source health, checkpoints) | requests saved, measured | IN_PROGRESS (measuring first) | 14.12: a passive request meter (`radar-v3/lib/meter.js`) prints, per host, the requests, the ones asked again inside the run and the busiest minute; the layer itself is built only if the meter shows something to save. Exists in part: readings kept per day, seeds not asked twice, BOX_ASKS / STORE_ASKS counters, box recovery |
| H-07 | Seven consecutive mornings measured | 7 mornings, each with coverage, failures, archive and sheet | IN_PROGRESS | morning 1 (14.12): INCOMPLETE at 07:26 UTC (source refused), sheet written at 11:38 UTC by a recovery pass; memory archive and drill complete. Counted as a morning that needed recovery, not a clean one |

## Findings of the outside audit of 14.12 (15:17 Israel), each taken as a requirement (AU)

| id | Finding | Acceptance | State | Evidence |
|---|---|---|---|---|
| AU-01 | A wrong statement of mine: "the 10:23 UTC recovery pass did not run because the fix was not on main yet". PR 398 merged at 10:12:50 UTC, before 10:23 | the fact corrected; the cause stated only with evidence | CORRECTED · cause UNKNOWN | GitHub's API: `merged_at 2026-12-14T10:12:50Z`; scheduled runs of `radar-v3.yml`: 0 so far. Why GitHub started none is NOT known (a cron added minutes before its first time; GitHub's schedule also started this repository's other workflows late or never, see the kicks). No cause is claimed. The automatic recovery is still unobserved |
| AU-02 | One run said "hunter business result: COMPLETE" and BUSINESS_STATUS PARTIAL (run 49275476747, one order reading due) | one word for the business result in every report; the need for a second pass said apart; the frozen race untouched | TESTED | `businessText` now prints `statusOf(b).BUSINESS_STATUS` and ends with "second pass needed / not needed"; the run's own log line is that same function; `tests/v3Recovery.test.mjs`. What triggers a second pass (`complete`) is unchanged |
| AU-03 | The guardian ended green with a failed check (run 49287422060: server_serves_main failed, passed 10, failed 1) | a failed check ends the run red and raises an alert; a passing one stays green; a regression test | TESTED | cause: the check's exit code was lost in the pipe to `tee` (a step's default shell has no pipefail). The line sets pipefail itself; an `if: failure()` step writes an error annotation; `tests/guardian.test.mjs` runs the workflow's own line with a failing and a passing check |
| AU-04 | The live card: "proofs" led to the general audit page, "history" to the price summary, the seller's and the creator's answers read the same | proofs of this item; history from the product memory with its limits; a line of its own for each role | TESTED | `proofRows` (seven rows: value, source, time, how to check; the sealed price list's SHA-256 and file), `historyView` + the visitor's door `op=item-history` (no key, asks the store nothing, 10 a minute), `createAngle` (the creator reads the search signs as existing content; the price-and-differentiation sentence stays the seller's). The API's answer carries `history`, `proofs` and `answer.angle` |
| AU-05 | Continue H-06, the independent backup, the decision archive and the registered research | per their own rows | see H-06, M-04, M-06, R-05, R-07 | — |

## Priority 2 — memory integrity and recovery (M)

| id | Requirement | Acceptance | State | Evidence / what is missing |
|---|---|---|---|---|
| M-01 | Product memory archive, append-only, encrypted | kept and read back | LIVE_VERIFIED | run 49237031617: 39 days, 891,740 readings, 81,600 listings, 64 groups sent and read back |
| M-02 | Every month the index promises is verified before a new version | isolated tests of a missing old month, missing prices/items file, damaged file, missing calendar day, index mismatch, interrupted write, double write, two runs | LIVE_VERIFIED (PR 399, run 49269906509: both months opened whole, equal the index) + SIMULATED faults | tests/productMemory.test.mjs: old month gone / changed, partial and empty input, fingerprints, real-calendar gaps, the replaced copy kept as `.prev.enc`, same morning twice writes nothing, a release changed during the run stops it |
| M-03 | Versioned, atomic publish of the 64 serving groups | a failed publish leaves the previous version whole | LIVE_VERIFIED for a good publish (run 49269906509: 81,600 listings into slot a, 64 groups fingerprinted, one switch; database read back) · a cut publish SIMULATED only | two slots, `activate` after 64 fingerprints and the total agree, one index write; a cut publish leaves the same answer as before; a missing group answers 503, never NOT_IN_MEMORY |
| M-04 | Proven restore in isolation | counts, fingerprints and sample passports equal | LIVE_VERIFIED (real release, read only, runs 49268618298 and 49269906509: 39 days, 891,740 readings, 81,600 listings, 0 calendar gaps, 25 sample passports equal; second home 14.12 13:26 UTC: index, 2026-11 and 2026-12 copied, each equal to GitHub's SHA-256, and read back whole by a drill) | `restoreDrill`, a step of every memory run; a second independent home: since 14.12 the ops mirror (`supabase/ops/mirror/`) also copies the product memory's index and month files and the hunter's `decisions.enc` into the private bucket of the site's database, each checked against GitHub's SHA-256 (state of that copy: see MASTER-PROGRESS) |
| M-05 | Key rotation plan (no rotation) | written plan with restore and way back | IMPLEMENTED (a document) | docs/memory/README.md "Changing the key later"; nothing rotated |
| M-06 | Permanent decision archive before the race's 60-day window drops a sheet | every sheet, pick, reading and grade kept elsewhere, verified | TESTED (SIMULATED) | `radar-v3/lib/archive.js`, `scripts/radar-v3/archive.mjs`, a step after the hunt keeps its state: `decisions.enc` on the radar-v3 release, append only, the replaced copy kept; the race's window and code untouched. First real write: the next kept hunter run |

## Priority 3 — the public API (A)

| id | Requirement | Acceptance | State | Evidence / what is missing |
|---|---|---|---|---|
| A-01 | `/api/v1` answers on both domains | 200 on likelink.ai and likelink2.vercel.app | LIVE_VERIFIED | 14.12 09:53 UTC, both: 200. The 404 the owner saw: the server ran the previous bundle from the merge (00:15 UTC) until the loader was re-pinned (07:42 UTC) |
| A-02 | OpenAPI, check, passport, forecasts | each answers as documented | LIVE_VERIFIED | openapi 200; forecasts 402; passport 401 without a key; with a temporary key (13.12): IN_MEMORY, NOT_IN_MEMORY, check |
| A-03 | The site and the server never drift again after a merge | a check goes red when the live server's bundle is older than main's | TESTED | the bundle carries its own id (`edge/bundle/api.id`), `/api/v1` answers it, the guardian's `server_serves_main` fails after 12 minutes of drift; the re-pin itself is still a manual step |
| A-04 | No wording that reads a results count as business saturation | keys page and answers | TESTED | RULE_TEXT reworded as "how to read the label"; hero line in English fixed |
| A-06 | The answer card (the owner's drawing, 14.12): the stage, the evidence coverage, one sentence, history / proofs / follow, and the same answer as data for a key holder | the page and `GET /api/v1/answer` read one function (`src/lib/growth/answerCard.js`); the coverage is a count ("3 of 5 measured"), never a grade; the stage only when the radar measured the item's kind | TESTED | `tests/answerCard.test.mjs` (10): the API's title, line, lights, stage and coverage equal the page's for the same readings; a locked board gives no stage; a remembered answer reads the store nothing. Screens checked on a phone and a desktop build. "Evidence quality: medium" from the drawing is NOT built: nothing measures quality, so the count is said instead |
| A-05 | Data contracts beyond check / passport (discovery, demand, competition, price history, forecasts, evidence, alerts) | only with a real source and a real answer | NOT_STARTED | nothing is published before it works |

## Priority 4–10 — decisions, time, errors, sources, relations, benchmarks, audit (R)

| id | Requirement | State | What exists / what is missing |
|---|---|---|---|
| R-01 | Decision record per forecast (what was known, missing, version, reasons) | TESTED in part | every run writes a run record (code commit, input snapshot fingerprint, parameters fingerprint, sheet fingerprint, business result). NOT recorded: the rejected candidates and their reasons (inside the frozen race run; `candidate_universe_hash: NOT_RECORDED`) |
| R-02 | Exact time: target day, actual reading day, delay; on-time apart from late (slack 3) | TESTED (SIMULATED) | `timingRows` / `timingTable`: ON_TIME, LATE (by days), UNREAD, WAITING, NOT_DUE per horizon, hits apart; printed every run; the official grade untouched. Real numbers with the first kept run |
| R-03 | Reproducibility record (input, pool, code, parameters, output fingerprints) | LIVE evidence, once | two separate runs on the same reading, 80 minutes apart and on different runners (49261576465 at 10:19 UTC, kept nothing; 49275476747 at 11:38 UTC, kept), produced the same sheet fingerprint d4ffb703cbc57667…: the decision reproduced from the same input. Every archived sheet's fingerprint is recomputed from its text each run. The candidate pool is still not recorded |
| R-04 | Missed winners and error classes | TESTED, run on real data (no outcome yet) | `research/lib/missedWinners.js`, EXP-001 registered before any real run (protocol sha256 2c171eab…). Real read-only run 49281459083: 6 sealed sheets, 0 due at 7 days yet (the first sealed sheet's day 7 is 16.12), so every number is still empty: NOT_PROVEN. Why a winner was not picked stays UNKNOWN (the candidate pool is not recorded outside the frozen run) |
| R-05 | Source value study | NOT_STARTED | giants lab measured lens lifts once (5.12) |
| R-06 | Product relations study | NOT_STARTED | — |
| R-07 | External independent benchmark for lead time | NOT_STARTED | Google race and news race exist for Radar 1 |
| R-08 | Champion / challenger with a pre-written protocol | IN_PROGRESS | `research/experiments/EXP-001.json`: hypothesis, population, baselines, metric, sample size, stopping rule and acceptance, pinned by hash; status REGISTERED, no result. No challenger engine exists and nothing is promoted (frozen until 29.12) |
| R-09 | Product DNA gate | BLOCKED | waits for the owner's 270 labels; an AI never labels in her place |
| R-10 | Owner control centre: four areas, no single green score | TESTED | the view has four areas apart: keys and usage, the product memory (with its served slot), the hunter's last reported statuses (sent by its own run from main, words and counts only), the second home's copies (written by the database's tick) and the running server bundle. A missing report is NOT_REPORTED and an alert, never green |

## The four assets, as they stand (14.12)

| Asset | Built | Works live | Proven on future data | Missing | What would refute it |
|---|---|---|---|---|---|
| Historical memory | product-memory archive (integrity checks, `.prev` copies, restore drill), atomic passport publish, point-in-time passport (`passportAsOf`), the hunter's decision archive | yes: 81,600 listings, 39 days, 891,740 readings; drill reproduced on real data; the decision archive's first real write is still due | n/a | one product across sellers (DNA gate), a second independent home for the memory files, as-of passports through the API, rejected candidates | a restore drill that does not reproduce the fingerprints |
| Controlled learning | labs, pinned upgrade rule, missed-winners research, one registered experiment (EXP-001) | the research runs daily, read only | NO: no outcome exists yet for a sealed sheet (first 16.12) | a completed experiment from error to accepted or rejected change, error reasons beyond UNKNOWN, source and relation studies | a challenger that wins on the past and loses forward |
| Verified early discovery | sealed race, births, launch register | sheets sealed daily (when the source answers) | NOT YET: first 7-day grades 12.12 onward, the rule decides | on-time vs late readings, external benchmark | the simple ranking's early hits ≥ the radar's by the race's own rule |
| Verifiable reliability | seals, signature, receipts, audit kit | yes for Radar 1 / 2; hunter INCOMPLETE on 14.12 morning | n/a | seven clean mornings, server/site drift check | a morning with no sheet and no alert |
