# Observable growth v1

This is a separate research candidate. It does not replace the live ranking, change previous trials, send messages or access the network. Its score estimates the chance of observing a qualifying increase in a rolling order count. It is not a calibrated probability of a person making a sale.

## Predictor

Use the miss duel's same-morning pool, weekly ordering and tie break. Compute the chance of obtaining a reading from the last nine days of coverage, the weekly lag and current size. Separately estimate the chance of qualifying growth given a reading. This second fit uses only measured examples. Additional features include recent steps relative to the required increase, concentration of gains, and the historical change near the portion of the rolling window about to drop out. Only fixed lags are used. Multiply both scores and select 20 per horizon. Missing training outcomes inform only the coverage fit.

Training uses whole eligible days from the last 60 calendar days, up to 150,000 examples. Even the fallback observation date must precede selection. With fewer than 1,200 examples or fewer than 20 positives or negatives, use the baseline and label it cold_start. A pool under 60 yields no selections. Preserve the original miss duel's floating-point comparison including exact-boundary behavior. The replay is a 45-day lookback through the final fully mature selection date. Every candidate is ranked before consulting its outcome. A retained source can have survivor bias.

With Python 3.12, NumPy, scikit-learn 1.8.0 and threadpoolctl, from the repository root:

    python3 scripts/radar-v3/test_observable_growth.py
    python3 scripts/radar-v3/observable_growth.py evidence.json 2027-01-01 --replay

Omit --replay to generate a research sheet. Keep sheets private. The predictor also accepts the internal items.json format for offline analysis. The public archive is a different, smaller universe. Never combine results across the two.

## Separate local observation window

Use only the public evidence.json from https://hen63165-dotcom.github.io/likelink/radar/ and the matching UTC day. Run the following locally once per day from 2 January through 8 February 2027. Local file creation is exclusive. Do not backfill a gap, reuse an old export, or change the clock. The local digest does not prove an independent timestamp.

    python3 scripts/radar-v3/observable_trial.py /private/receipts --source evidence.json

Without --source it reads existing observations. Select on 30 consecutive days through 31 January. Grade each list on day +3 or +7, using only the next day if the due reading is unavailable. Both absent means missing and remains in the denominator. Thresholds are +10% and +25%. A missing day or thin pool prevents completion. A cold start blocks a pass. Require unchanged estimator version, all 38 receipts, 594/600 or more in each horizon, a positive worst-case difference for unmatched missing observations, more winning than losing days and two-sided sign p ≤ 0.025 per horizon. A tie at 100% fails. No automatic promotion. Days and products may be dependent. This checks a local ranking, never international leadership.
