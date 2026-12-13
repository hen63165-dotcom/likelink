# Product DNA — validation 2 (13.12.2026): the whole pool's SAME verdicts, by the measurement plan

Ruleset `dna-1`, unchanged (every run checks the engine files against `main`). Plan: `docs/dna/MEASUREMENT-PLAN.md`,
committed (a38a5f7d) before the sample was drawn (run 49084900954). Labels: `dna/labels/batch-2.json`, committed
(30203ae0) before scoring (run 49086307275; labels SHA-256 968b8f3f…a8612). **One reviewer (Claude, by eye) so far:
every number here is provisional until a second, human reviewer and the adjudication exist.**

## Result: the gate is NOT passed

| | result | the gate |
|---|---|---|
| SAME groups fully correct | 227 of 231 = 98.3%, 95% lower bound **95.6%** | ≥ 99% |
| SAME pairs correct (not independent, shown only) | 343 of 348 = 98.6% | — |
| Coverage | **49.1%**, interval 41.6%–58.0%: not established | ≥ 50%, established |
| Blocking recall (NEAR probe) | 0 truly-same of 100 labelled (1,502 in the pool) | reported |
| RANDOM probe | 0 truly-same of 99 (upper bound 3%) | reported |

The pool that morning: 6,000 listings, 171 shop areas, 2,952 stores, all 1,901 photos read. Verdicts: SAME 349,
VARIANT 63, SIMILAR 1,104, UNKNOWN 58, nothing kept 3,260. Labelled: 887 pairs (768 new, 121 carried from batch 1,
2 skipped). SAME, VARIANT and UNKNOWN in full; SIMILAR 120; nothing kept 100; NEAR 100; RANDOM 99.

## The five false merges (anonymous evidence)
1. different stores, exact title, picture 0.994 — the eye: a variant.
2–3. different stores, one group of three pairs, picture 0.958 (titles 1.0 and 0.93, prices ×1.3 and ×2.2) — the eye: similar.
4. the same store, the same photo file, title 0.875 — the eye: a variant (the titles state different models).
5. the same store, title 0.667, picture 0.954 — the eye: similar (the false merge of batch 1, carried).
Different stores: 335 of 338 correct. The same store: 8 of 10.

## Where the engine misses products that are the same (104 false splits)
43 "same picture, other words" (UNKNOWN: 48 of 57 are truly the same) · 31 "same words, a close picture" (VARIANT:
31 of 63) · 19 "same words, another picture" and 4 "close words and picture" (SIMILAR: 23 of 120) · 5 "prices far
apart" · 2 the engine kept nothing for. Estimated truly-same pairs among the candidates: about 700; the engine names 344.

## What this means
- In this pool `dna-1` cannot reach the gate: with 231 groups and 4 wrong, the bound is 95.6%. Even with zero
  errors 231 groups give 98.4%; the gate needs about 381 clean groups, or a rule that makes far fewer errors.
- The blocking is not the problem: nothing truly the same was found outside the candidates.
- The engine stays isolated. Nothing is connected to a radar, a score or the site.

## Honest limits
- One reviewer, who is an AI. A label can be wrong in either direction (false merges 1 and 4 are close calls).
- The reviewer saw the two photos, the words the titles do not share, the first shared words and the prices.
- The coverage bootstrap resamples SAME groups and, for the other strata, pairs: the sealed verdicts carry no
  listing identity for them, so pairs that share a listing outside SAME groups are treated as independent there.
- One pair was drawn twice (768 distinct of 769 shown); it got the same label both times.
- The pool changed between batch 1 (386 SAME) and this draw (349 SAME): this is a census of the 13.12 pool.
- It says nothing yet about products the radar has not seen: that is stage 6 of the plan.

## Recommendations only (nothing built)
1. Stage 2: a second, human reviewer on these pairs, then adjudication of every disagreement.
2. `dna-2` on its own branch, developed on new pairs only: stated model/variant words must block SAME even with
   one photo file; the same store needs a stricter rule; a "same picture, other words" path with a second proof.
3. Stage 6: both rulesets on a new blind sample of listings first seen after 13.12.

## Corrections (13.12, after the owner's review)
- **Four states, apart** (`scripts/dna/score.mjs releaseGate`, `dna/labels/status-2.json`, `tests/dnaGate.test.mjs`):
  NUMERIC_PASS **false** · VALIDATION_COMPLETE **false** (missing: the human reviewer, the adjudication, the
  sample-integrity check, the one-by-one review of the false splits) · RELEASE_ELIGIBLE **false** ·
  PRODUCTION_APPROVED **false**. One never stands in for another; the last is the owner's written approval only.
- **Blocking recall is not "100%"**: 0 of 100 sampled NEAR pairs were the same. With 95% confidence at most 3.0%
  of the 1,502 NEAR pairs are (up to about 45 pairs), so the blocking recall is at least about 94%; the RANDOM
  probe (0 of 99) bounds the rest at 3%. A sample, not a census.
- **The bootstrap does not match the plan in full**: the plan says a listing and everything paired with it move
  together; the scorer resamples SAME groups, and pairs for the other strata (the sealed verdicts carry no listing
  identity there). The interval 41.6%–58.0% may therefore be too narrow. Batch 2's plan and result stay as they
  are; `docs/dna/MEASUREMENT-PLAN-3.md` fixes it for the next sample, before any result exists.
