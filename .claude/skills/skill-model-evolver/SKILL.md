---
name: skill-model-evolver
description: The rules for changing anything Radar V2 uses to choose its calls (weights, thresholds, strategies) — shadow first, then an out-of-sample proof gate, then a signed, sealed version in v2_brain_vault, with rollback — and what of that loop exists today. Use before changing any V2 scoring, threshold or model, when the owner asks for "self-upgrading", "the brain", "evolve the model", or when a canary loses to the live version.
---

# Model evolver (Radar V2)

## The loop (every change goes through all of it)

1. **Shadow.** A candidate runs beside the live version on the same days and items, sealed in the same books as the `canary` contender (`radar-v2/lib/config.js` `CONTENDERS`). It changes nothing anyone sees.
2. **Proof gate.** It may replace the live version only when, on days it did **not** see while being chosen (walk-forward, `radar-v2/lib/backtest.js`), it beats the live version AND the simple ranking, on the same grading rule, with a two-sided sign test p ≤ 0.05 over the graded mornings — and every test and the sentinel pass.
3. **Signed version.** The winner is stored in `v2_brain_vault` as a new `version` (its content encrypted, AES-256-GCM, decrypted only in memory; `committed_sha` = the commit that produced it; `metrics` = the out-of-sample record that decided; `sig` = the radar's Ed25519 signature over `version|sha|status`). The table refuses any change to a version's content; only `status` moves (`shadow → canary → live → retired / rolled_back`), and a version is never deleted.
4. **Rollback.** If the live version's graded record falls below its parent's over the same mornings, the parent goes back to `live` and the child to `rolled_back`, written in the security log.

## What exists today (29.11, evening)

- The vault table with its fixed-content trigger (`radar-v2/supabase/v2_accounts.sql`), the `canary` contender in the sealed books, the walk-forward backtest and calibration (`radar-v2/lib/backtest.js`, `calibrate.js`).
- **The daily governed run** (`radar-v2/edge/evolve.js`, pg_cron `v2-evolve` at 02:41 UTC, `tests/v2Growth.test.mjs`): layer 1 replays the logged posts per wording variant (value = the funnel: click, sign-up, shekels); layer 2 promotes a wording only with p ≤ 0.05 on ≥ 20 posts per arm AND both security checks passed within 3 hours, as a new `kind: copy` version (content sealed, SHA-256, Ed25519 signature with the vault key `vault_sign`), and rolls a live version back automatically when its posts since promotion fall clearly below what came before (both logged in `v2_security_audits`); for the radar's own picks it reads canary vs V2 on the graded mornings (two-sided sign test, ≥ 10 mornings) and records `PROMOTION_DUE` / `HOLD` / `CANARY_WORSE`; layer 3 writes notes (rules and counts only) that the weekly "Radar V2 distill" workflow commits to `LEARNED.md` here and in `growth-distributor`.
- Not automatic: replacing the radar's picking rule itself. A `PROMOTION_DUE` verdict is the evidence for a reviewed change; the runner's weights are never edited by the Edge function.

## Format 2 (29.11)

- Two new claim kinds are sealed and graded by the same rules, so the loop can judge them: growth at 3 days (+10%) and the
  trap warnings `t3/t7/t14` (the ranking's fastest that V2 refused; HIT = stayed under its line). The walk-forward backtest
  reports traps held against the ranking's own picks under the line; that is evidence for a reviewed change, never a promotion.

## The calibration loop's evidence (29.11, release 2.3.0)

- Every V2 growth pick keeps its day's signals in V2's encrypted state (`predict.js signalsOf`: top, rankAgrees, clean,
  worldQuiet, supplyLow, accel, beatsNoise, sellers; an unmeasured signal is false).
- At every window that closes, `lib/signals.js signalReport` counts per horizon and signal the hits with and without it;
  a proposal (strengthen / weaken) only at p ≤ 0.05 with ≥ 20 graded on each side. The mirror seals the report in
  `v2_brain_vault` (kind `signals`, status `shadow`); the room's "זהב וזיכויים" tab reads it.
- Proposals never change a weight. Weights change only through the walk-forward fit → the sealed canary → its own record.
- The gold gate (`goldOf`) asks every signal to agree; it adds no guess. Gold keeps a record of its own beside V2's.

## Never

- Never change V1 (the 86 pinned files) — V1's blind test runs 29.11–28.12.
- Never tune on the days used to judge; never drop a missed call from the record; never call a backtest a sealed result.
- Never publish a weight, a threshold or a score (`public.js` `FORBIDDEN`).
