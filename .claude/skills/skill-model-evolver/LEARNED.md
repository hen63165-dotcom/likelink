# Learned by Radar V2's governed loop

Updated 2026-12-14T02:41:02.265Z. Written by the daily evolution run from signed vault versions and graded records only. Never a weight, a threshold, a source or an amount of money.

## Wording (the feed's bandit)
- cr_reel: variant 2 · 2 posts, variant 5 · 1 posts, variant 7 · 2 posts → INSUFFICIENT.
- cr_carousel: variant 2 · 2 posts, variant 5 · 1 posts, variant 7 · 2 posts → INSUFFICIENT.
- cr_post: variant 2 · 2 posts, variant 5 · 1 posts, variant 7 · 2 posts → INSUFFICIENT.
- proof: variant 1 · 9 posts, variant 0 · 5 posts → INSUFFICIENT.
- log: variant 0 · 12 posts, variant 1 · 8 posts → INSUFFICIENT.

## Signed versions
- None yet. A version is created only after the proof gate passes.

## The radar's own shadow (canary vs V2)
- 10 graded mornings: canary ahead 9, behind 1, ties 0 → PROMOTION_DUE (sign test p 0.0215).

## Rules that held
- Nothing is promoted without p ≤ 0.05 out of sample and passing security checks.
- A promoted version that falls clearly below its parent is rolled back automatically and logged.
