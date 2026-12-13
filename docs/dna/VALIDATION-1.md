# Product DNA — blind validation, batch 1 (13.12.2026)

Ruleset `dna-1`, the engine exactly as merged (the scoring run compared `dna/lib` and `scripts/dna/run.mjs`
with `main` and printed their fingerprints). Nothing of Radar 1, 2 or 3 was touched; nothing is connected.

## The sample
- Pool: the radar's 6,000 new listings (read only). All 1,966 missing store photos were read (0 failed).
- Engine verdicts over 5,252 candidate pairs: SAME 386, VARIANT 66, SIMILAR 1,117, UNKNOWN 66, nothing kept 3,617.
- Drawn by hash, never by hand: SAME 120, VARIANT 30, SIMILAR 40, UNKNOWN 40, nothing kept 20, and 20 random
  pairs of one shop area the blocking never proposed. 270 pairs, shuffled, left/right by hash.
- Blind: the reviewer's file held titles and small photos under opaque keys; the verdicts were sealed with
  the machine secret and opened only by the scoring run (run 49069287856). Labels were committed (c96ab22c,
  sha256 bba7c5d0…6aec5) before that run. Rules: `dna/labels/RULES-batch-1.txt`, written before the first pair.
- Reviewer A: Claude, by eye. **No second, human reviewer yet**, so no disagreement or adjudication is recorded.

## Result
| | |
|---|---|
| Labelled / skipped | 264 / 6 |
| Engine SAME labelled | 119 |
| Correct / false merges | 118 / 1 |
| Precision | 99.2% (95% lower bound 95.4%; the gate asks 99.0%) |
| False splits (the eye says SAME, the engine did not) | 53 |
| Coverage (stratum-weighted estimate) | 54.0%, 95% range about 33–65% (the gate asks 50%) |
| Blocking probe | 0 truly-same of 20 "nothing kept", 0 of 20 random |
| Gate `dna-gate-1` | **NOT PASSED** |

Per stratum (labelled → truly the same): SAME 119 → 118 · VARIANT 29 → 15 · SIMILAR 37 → 8 · UNKNOWN 39 → 30 · nothing kept 20 → 0.

## Why it did not pass
1. Precision is not proven: 119 labelled SAME verdicts give a lower bound of 95.4%. With one false merge the
   bound reaches 99% only from 563 SAME verdicts; the whole pool holds 386 (all correct but that one: 98.6%).
   So `dna-1` cannot pass on a pool of this size, whatever else is labelled.
2. Coverage is not established: the estimate rests on 8 truly-same pairs among 37 labelled SIMILAR pairs
   (1,117 in the pool); its range crosses 50%.

## The errors, anonymously (evidence values only)
- The false merge: one store, two listings; words alike by meaning 0.96 (shared words 0.67), pictures alike 0.954,
  nothing stated differently, prices within 15%; the eye sees two designs of one kind.
- False splits, 53: "same picture, other words" 27 (sellers rewrite the title over the same photo) ·
  "same words, a close picture" (0.88–0.94) 14 · "same words and picture, prices far apart" (×3.7–8.3) 4 ·
  called SIMILAR 8 (another photo of the same thing, likeness 0.57–0.93).

## Recommendations (no rule was changed; none may be tuned on this batch's blind use)
1. A second reviewer (a person) on the same 270 pairs, then adjudication of every disagreement.
2. Precision needs volume: keep the daily pool's verdicts for several days, or label every SAME verdict, before
   the gate can be read at all.
3. For a later ruleset `dna-2`, on a NEW development batch only: the 27 "same picture, other words" pairs and
   the price rule are where coverage is lost; the one false merge is where "meaning" alone stood in for shared words.
4. Until the gate passes: nothing of the engine is used by a radar, a score or the site.
