# Product DNA — the measurement plan, fixed before batch 2 is drawn (13.12.2026)

The owner's quality-gate plan of 13.12. The bar is unchanged: precision ≥ 99% and coverage ≥ 50%. Nothing here
may be edited after batch 2's sample exists; a change is a new, dated plan and a new sample.

## 0. What is frozen
- Ruleset `dna-1` and its code: `dna/lib/cluster.js` cbcbbc298b990980, `eval.js` 5291ac7ca1064f9b,
  `evidence.js` 562c3da6f069a852, `match.js` f189ba7f55bb56a9, `scripts/dna/run.mjs` 7b8934bbe90f339a
  (first 16 hex of SHA-256; every sampling and scoring run prints them and fails if they differ from `main`).
- Batch 1: its sealed verdicts, labels (commit c96ab22c) and report stay as they are.
- The labelling rules: `dna/labels/RULES-batch-1.txt`, for every reviewer and every batch.
- Nothing of the engine reaches Radar 1, 2 or 3, a score or the site.

## 1. The population
The pool P is the radar's new-listings pool as stored on the day of the draw (read only). The pairs judged are
the candidate pairs the blocking proposes inside one shop area, each with the engine's verdict
(SAME / VARIANT / SIMILAR / UNKNOWN / nothing kept), plus two probe sets outside the blocking (section 5).

## 2. Precision
- Pair precision = pairs the engine called SAME and the final label says SAME ÷ pairs the engine called SAME
  that have a final label (SKIP by both reviewers is left out and counted).
- Pairs that share a listing are not independent. The unit of the gate is the **group**: a connected set of
  SAME pairs. A group is correct only when every one of its labelled pairs is SAME.
- Gate: the 95% Wilson lower bound of the share of correct groups ≥ 99% (z = 1.96). Pair precision is printed
  beside it and never used for the gate.
- Batch 2 labels every SAME pair of P (a census). In P itself the precision is then a count, not an estimate;
  the Wilson bound over groups is what speaks about products not seen yet.

## 3. Coverage
- Coverage = truly-same pairs the engine called SAME ÷ all truly-same pairs among the candidate pairs.
- Strata by verdict. SAME, VARIANT and UNKNOWN are labelled in full; SIMILAR and "nothing kept" are sampled by
  hash order and weighted by stratum size (Horvitz–Thompson).
- 95% interval: a stratified bootstrap that resamples groups (a listing and everything paired with it move
  together), 10,000 draws, percentile. Gate: the estimate ≥ 50%; when the interval crosses 50% the report says
  "not established" and the gate is not passed.

## 4. Two reviewers and the final label
- Reviewer A (Claude, by eye) and reviewer B (a person, independent). Each sees the same pairs with titles and
  photos only: no engine verdict, no label of the other. Their labels are stored apart.
- Reported: raw agreement and Cohen's kappa, on SAME against the rest and on the four labels; every
  disagreement listed by its opaque key.
- Final label: where A and B agree, that label. Where they disagree, an adjudication that sees both photos
  larger and the rules, never the engine's verdict; a pair that cannot be decided is SKIP. Until B and the
  adjudication exist every number is marked "one reviewer, provisional".

## 5. Blocking recall (measured apart)
- NEAR: pairs of one shop area whose titles are close by meaning (cosine ≥ 0.85) and that the blocking did not
  propose; counted in full, 100 labelled.
- RANDOM: 100 pairs of one shop area in hash order that the blocking did not propose, across the pool's areas
  and stores (their numbers are printed).
- Blocking recall = estimated truly-same pairs among the candidates ÷ (those + estimated truly-same pairs in
  NEAR). RANDOM gives only an upper bound for the rest (3 ÷ n when none is found), printed, never added in.

## 6. This pool and new products
Everything above describes P. Whether it holds for products not yet seen is tested only by stage 6: `dna-1`
and a later `dna-2` on a new blind sample drawn from listings the radar first saw after this plan's day.
`dna-2` is developed on its own branch and on new development pairs; batch 1 and batch 2 are never used to tune it.

## 7. What "passed" means
All of: the group precision bound ≥ 99%; coverage ≥ 50% and established; two reviewers and adjudication done;
blocking recall reported; every error listed. One missing → the engine stays isolated.
