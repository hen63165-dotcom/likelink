# One measurement sheet for every experiment (15.12.2026)

The owner, 15.12: "explain the differences between 20.9% vs 24.6%, 5/16 vs 24/39, 7/16 vs 9/12 and
verified_alpha_spread_vs_ranking = −43.6 … never mix results of different experiments." Each number below belongs to
one experiment only. Read 15.12 between 08:00 and 11:00 UTC from the sources named; nothing here changes a rule, a
line or a grade.

| # | Number | Experiment (engine, version) | Population | Dates | Numerator / denominator | Success line | Exclusions and missing | Compared with |
|---|---|---|---|---|---|---|---|---|
| 1 | **20.9% vs 24.6%** | V1's sealed daily duel (`radarVersus.js` v3, pinned until 29.12; the 30-morning blind test) | each morning a public sample of ≤ 400 listings with ≥ 10 orders in 30 days; 20 picks a contender | sheets 26.11 → graded through 15.12 (15 graded mornings at 3 days) | the protocol's leader 48 / 230 picks · the simple ranking 71 / 289 picks | the 30-day orders grow ≥ 10% in 3 days (≥ 1 order more, base ≥ 10) | a pick unread 3 days past due is left out (counted apart); denominators differ because each side's unread picks differ | mornings won-lost-tied, leader vs ranking: **0-2-10** (not significant). Random 7 / 297 (2.4%) |
| 1b | 22.8% vs 23.4% | same duel, 7-day line | same | 10 graded mornings | leader 29 / 127 · ranking 43 / 184 | ≥ 25% in 7 days | same | 0-0-7 |
| 2 | **5/16 vs 24/39** | the hunter's early race (`radar-v3/lib/race.js`), the 3-day line printed *beside* the rules | the race pool (10+ orders, a pace, no holiday listing); five picks a side a morning | sealed sheets from 8–9.12; the line graded from 11.12 | the radar's way (new, market open, world quiet) 5 hits / 16 graded · the simple ranking 24 / 39 | +10% in 3 days | 13 and 15 picks still open; 1 ranking pick unread | **not a ruled horizon**: the race's rule reads only 7 and 14 days. At 7 days (doubled): radar's way 0/7, ranking 8/18 |
| 3 | **7/16 vs 9/12** | Radar V2's grade of the sheet sealed 12.12, 3 days (`v2_outcomes`, engine 2.4.1) | V2's 16 claims = 8 growth claims (`g`) + 8 trap claims (`t`); the ranking's 12 growth claims | sealed 12.12, graded 15.12 | V2 growth 5 / 8 (62.5%) + traps held 2 / 8 → the post's "7 of 16" · ranking 9 / 12 (75%) · random 0 / 8 · twin 2 / 6 | growth: ≥ 10% in 3 days; trap: *stays under* that line | none unread that day | ⚠️ the feed's "7 of 16 vs 9 of 12" puts trap claims beside growth claims. The like-for-like line is **V2 growth 5/8 vs ranking 9/12** |
| 4 | **verified_alpha_spread_vs_ranking = −43.6** | V2's verification manifest (`radar-v2/edge/manifest.js`, `/.well-known/likelink-proof.json`) | V2's closed growth claims of every horizon (`sample_size_closed` 343) vs the ranking's | all closed claims 30.11 → 15.12 | V2's hit share minus the ranking's, in points | each claim's own line (3d +10%, 7d +25%, 14d +50%) | open and unread claims are not closed | recomputed here from `v2_outcomes`: V2 growth 122 / 349 (35.0%) vs ranking 231 / 310 (74.5%) → −39.5. The manifest's −43.6 uses its own closed set (343); the two counts are reconciled in a next step and neither is published as a lead |

## What these say, together

- Every rule is far above chance (random 2.4% in V1's duel at 3 days, 0–4.7% in V2).
- None is ahead of the simple ranking on its own experiment's rule. V1's leader is behind at 3 days
  (0-2-10) and tied at 7. V2 is well behind (35.0% vs 74.5% over all closed growth claims).
- The hunter's 3-day line is not a ruled result. At its first ruled horizon (7 days) it reads 0/7.
- A single receipt, such as one product +21% in 3 days, is one claim of a sheet. On the same sheet V2's growth claims
  hit 5 of 8 and the ranking's 9 of 12. A post must show that sheet's result beside the receipt (see item 2 below).

## Item 2: the "+21%" claim, in full

- Claim `2026-12-12|g|3|v2|12` (V2 growth claim, rank 12 of the sheet), canonical `lk_ax4zfcthi3`, listing
  `1005013585721887`.
- Sealed in V2's day 12.12 (Merkle leaf with inclusion proof in `v2_outcomes.proof`; the day's root signed with
  Ed25519 and timestamped with OpenTimestamps).
- Base: 100 orders in 30 days at the seal. Graded 15.12: +21.0%, so 121. The line was +10% in 3 days, so the claim
  is a HIT.
- Formula: (orders at grading − base) / base.
- Source: AliExpress's affiliate API (`productdetail.get`), as read by the radar's morning run.
- The same sheet: V2 growth 5/8 hit, traps 2/8 held, ranking 9/12, random 0/8, twin 2/6. The highest growth on the
  sheet was +27.2% (rank 7), so +21% was not even the sheet's best.
- Over all closed claims, V2 trails the ranking (row 4).
- Conclusion: the number is true for one claim. Shown alone it gives the impression of a hit rate the record does not
  have. The package cr-20261215 stays unpublished.

## Item 4: the lens council, 15/27 at 3 days vs 0/12 doubled in 7

These two numbers measure different lines:
- 3 days: +10%.
- 7 days: × 2.

The 15 early hits at 3 days are small-base listings that grew 10% or more, a weak line for a base of 10–50 orders.
None of them doubled in 7 days.

The study is written before its data, and it runs only on outcomes not yet graded today. It uses no sheet, rule or
candidate of the frozen race. It answers four questions:
1. Among early picks that rose ≥ 10% in 3 days, which ones still grow at 7 days?
2. Does that depend on the base (< 50 / 50–300 / > 300 orders)?
3. Does it depend on a price cut in the same days (the radar's daily price record, ≥ 5% under the usual price)?
4. Does it depend on a dated platform campaign, and on how many independent doors named the listing?

Control: the simple ranking's picks of the same mornings, split the same way. Method: one-sided Fisher test per split,
p ≤ 0.05, and ≥ 20 graded a side before any reading. It is written down here before the outcomes exist and is read
after 29.12.

A "durable" race side (base 50+, rising, named outside the order count) was merged on 15.12 and withdrawn the same
day, before its first sheet, so no sealed record was made or removed. Its practice read on the real pool read 46
names and all 46 were saturated: it looked where the market is already full, which is not the radar's goal. The gate
kept every one of them out, and `tests/v3RaceGuard.test.mjs` now pins that no choosing side ever keeps a saturated,
buzzing, world-known or unread name.
