# Verified growth per selection, version 1

The [retrospective run](https://github.com/hen63165-dotcom/likelink/actions/runs/51862394257) at a9794c672c50582ad3c2eb3029e4a610e0ec2495 reported 308 verified gains vs 259 over 540 positions each on 27 mornings from 25 Nov through 21 Dec 2026. Selections without follow-up numbered 62 and 117. Assigning unknown outcomes adversarially on either side gives a difference between −46 and +89. The stored history can be affected by retention. This is a research result.

## Forward protocol

* Lock the 28 consecutive UTC mornings 26 Dec 2026 through 22 Jan 2027. Only the normal writing run can store today's choices. Print the dated digest of both ordered lists and their base counts. No backfill. Any missed morning makes the result incomplete.
* Use the same candidate pool and ordered weekly top 20 as the learn duel. A mismatch invalidates the new selection. For the model, fit trees to the last 150,000 eligible rows through day −4 in date and ID order. Target a verified gain, including an absent reading as zero verified hits. Use only fixed recent lags. Daily ties break by pace then ID. Do not change the existing duel.
* Grade both sets once after the fourth day. Count at least 10% growth in trailing marketplace orders using integer comparison on day +3 or, only if missing, day +4. Both missing means an unverified slot. Report those separately. Shared missing outcomes cancel in the lower and upper bounds on growth.
* Review on 26 Jan 2027 or later after all 560 slots per side mature. Require at least 28 extra verified gains, more winning than losing mornings, and a strictly positive difference for each of the four subsets starting on mornings 1 through 4 and stepping four days at a time. These are replication criteria. No automatic promotion, no claim of independent trials, sales revenue, early discovery or superiority on other horizons.

Run python3 scripts/radar-v3/test_measured_gain.py and node --test tests/v3MeasuredGain.test.mjs for method checks. The public numerical excerpt allows totals to be checked. Replaying the full model requires the private morning data.

## Supplemental direct observations

The separate store audit is descriptive only. It does not change the primary
score, inputs, dates or promotion rule. From 29 Dec through 26 Jan inclusive
the main run can request the union of both third-day lists by product ID,
plus fourth-day gaps. Shared items have one observation. Batch order depends
on date and ID only. At most four calls of 20, no retries within a pass.
Encrypted day files are append-only in the runner. A new reading cannot
replace an earlier zero or a measured miss.

Read the direct-gain audit log alongside the original measured-gain-v1 log.
It reports aggregate counts after day four. Missing sheets and passes are
explicit. Low and high bound the hit difference if unresolved exclusive
picks all favor one side. A positive low only supports an advantage on
the observed sheets. A zero-crossing interval cannot settle the direction
of underlying growth. These bounds do not quantify sampling uncertainty.
Neither audit measures local sales.

## Descriptive diagnostic added 26 December before any grades

Report the first pick, the first five and all twenty in the sealed order on both sides. Always show all three prefixes. Coverage uses observed slots over all slots. Verified yield uses hits over all slots. Observed hit rate uses hits over observed slots only and is undefined with no readings. First appearances count a listing once per method and prefix, including unresolved first attempts. Omit the diagnostic if ordered status codes are absent or inconsistent with the official counts. This does not change the original twenty-pick test. No subgroup establishes the probability of a future hit. Repeated listings and overlapping mornings need not be independent.
