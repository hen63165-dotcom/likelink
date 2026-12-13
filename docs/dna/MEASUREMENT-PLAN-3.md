# Product DNA — the measurement plan for the next blind sample (written 13.12.2026, before any draw)

Everything of `MEASUREMENT-PLAN.md` stands, with these changes. Nothing here is applied to batch 2 after the fact.

1. **A listing key on every pair.** The sealed verdicts carry, for both listings of every drawn pair, an opaque
   key (a salted hash, the salt kept on the runner). The reviewer's file never holds it.
2. **Groups for every stratum.** A group is a connected set of drawn pairs that share a listing key, in any
   stratum. The bootstrap resamples groups in every stratum (10,000 draws, percentile).
3. **No pair twice.** The draw removes a pair already chosen for another stratum; the run fails when the number
   of distinct keys differs from the number of pairs.
4. **New listings only.** The pool is the listings the radar first saw after 13.12.2026, so nothing of batches
   1 and 2 is in it. Both `dna-1` and any later ruleset are scored on the same sealed sample.
5. **Two human-readable gates before scoring.** The second reviewer's labels are committed, with their SHA-256,
   before the first reviewer's labels or the engine's verdicts are opened beside them.
6. **Blocking recall with its bound.** The NEAR probe is reported as found / labelled / in the pool with the
   one-sided 95% upper bound; the word "100%" is not used for a sample.
7. **The four states.** NUMERIC_PASS, VALIDATION_COMPLETE, RELEASE_ELIGIBLE and PRODUCTION_APPROVED are printed
   apart by the scorer from a status file a person keeps.
