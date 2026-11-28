# Radar V2 — shadow mode

The owner approved the architecture on 2026-11-28 ("כן לארכיטקטורה") and asked for stages 1–4 first:
- the skeleton and a sealed ledger that starts on 30.11;
- entity resolution;
- the early score and the cross-market gap;
- the backtest and calibration.

None of these stages touches the live database or the live site.

## The iron rule: Radar V1 stays exactly as it is

Radar V1 runs its 30-morning blind test from 29.11 to 28.12.2026, and its report is on 29.12. During that time nothing V1 runs, imports or reads may change.

- **The freeze.** `tests/v2Isolation.test.mjs` pins the SHA-256 of every file in V1's engine, 86 files in all, until 2026-12-29:
  - every script that `trend-radar.yml` runs;
  - every file those scripts import, followed import by import (`scripts/radar-v2/v1-closure.mjs`);
  - the data files they read;
  - the workflow itself.

  The pins live in `tests/fixtures/v1-freeze.json`. A change to any of these files fails CI. If a change truly has to happen, re-pin with `node scripts/radar-v2/v1-closure.mjs --pin` in a commit that says why, and publish the change with its date. This works the same way as `tests/blindTestFreeze.test.mjs`.
- **New files only.** V2 lives in `radar-v2/lib/` (pure modules), `scripts/radar-v2/`, `.github/workflows/radar-v2.yml`, `tests/v2*.test.mjs` and this folder.
- **Outside `src/` on purpose.** Tailwind scans `src/**` for class names. When the V2 modules sat under `src/`, the site's CSS changed. Two builds with `PRERENDER_LIVE=0 PINS_LIVE=0`, on 28.11, show the difference:
  - V2 outside `src/`: the site's build output is identical to main's (238 files; only build timestamps differ).
  - V2 under `src/`: every asset hash changed.
- **Nothing outside V2 loads V2.** A test checks `src/`, `api/`, `scripts/` and every workflow.
- **V2 never writes into V1.**
  - V2 downloads V1's `state.enc` from the `radar` release, unpacks it into its own copy, and never uploads anything back.
  - A test runs V2 on a V1 state directory and checks every file byte for byte afterwards.
  - V2 writes only `v2-*` files and only to its own release: `radar-v2` from main, `radar-v2-preview` from any other branch.
- **None of V1's quotas or powers.** The V2 workflow gets no AliExpress, YouTube, Meta, Pinterest, Instagram, Census, Telegram or database key, and calls no API.
  - The only network V2 asks is Google's public suggestions, for its own claims, after reading robots.txt.
  - From main it also asks the OpenTimestamps calendars.
  - V2 adds no AliExpress call, so V1's store limits stay V1's.
- **Its own keys.**
  - V2's state is encrypted the way V1's is: AES-256-GCM with scrypt, using V1's `sealStrong`/`open`, read only. The key labels are V2's own.
  - The key is `RADAR_V2_STATE_KEY` (the owner's GitHub secret, at least 32 characters). If it is missing, a V2-labelled key is derived from `AUTOPILOT_SECRET`.
  - Unpack tries both keys, so the first run with the owner's key moves the state over.
  - V2's Ed25519 signing key is random, made once on main, and is never V1's key.

## The daily run (`scripts/radar-v2/run.mjs`)

`radar-v2.yml` starts on `workflow_run` after "Trend radar" succeeds on main. It can also start by hand, or from a push to a `claude/**` branch that touches V2 files.

1. **Entities** (`entities.js`): one product, one `lk_…` id. Listings from V1's new-listings pool (`fresh.json`) join within the same shop area by these rules:
   - the same store photo: MobileCLIP cosine ≥ 0.95, from V1's `look-embeds.json`;
   - a close title and a close photo: ≥ 0.86 and ≥ 0.88;
   - a near-identical title by meaning: MiniLM ≥ 0.92 from `embeds.json`, with the price within ×3;
   - an identical normalized title, when no vector exists.

   An id is never moved silently. A listing joins on the day it is first seen, and the method and confidence are kept.

   The photos are the independent witness. A title-only join is refused when both store photos were read and look different (cosine under 0.75). A title join that a photo read later contradicts is split into its own entity, as a logged `split` event. Sealed sheets keep their item numbers, so no grade changes.

   The run log counts, with no titles, how alike the photos of the title joins are (median, 10th percentile, how many are under 0.85).
2. **Score** (`score.js`), per entity and per day, using only readings up to that day:
   - **Velocity** of the members read in both readings, with a base 3–14 days older (V1's `itemMomentum` rule): the weekly pace, and the growth at the low end of a one-sided 95% Poisson bound (`growthOverDays`).
   - **Turn:** acceleration in log-weekly units.
   - **Size, sellers** (distinct stores) and **age**.
   - **Supply:** V1's listing counts for the entity's names.
   - **World:** V1's world-gap readings, plus V2's own, country by country.

   The score is logistic, with versioned weights. The starting weights are a stated **PRIOR** (`prior-1`): growth beyond the noise while small, new, with few sellers and the world quiet. The hard filters are:
   - saturated (more than 2,000 listings);
   - world KNOWN;
   - fading;
   - noise;
   - under 10 or over 25,000 orders;
   - holiday listings.

   Windows: `ARBITRAGE` (searched in 1–2 countries, quiet in the rest), `EARLY` (quiet everywhere), `SPREADING`, `KNOWN` and `UNMEASURED`.
3. **World reads.** Google's suggestions from the 51 world-gap countries (Israel excluded, because a new listing has no Hebrew words):
   - V2's open arrival claims are read every 3 days and on their due day.
   - V2's best candidates whose world is unread are read too.
   - Limits: at most 20 phrases, 4 at a time, a 6-minute budget, and a stop after 25 unusable answers in a row.
4. **Predictions** (`predict.js`), sealed from **30.11** for each horizon of 7, 14 and 30 days:
   - **Growth:** V2's top 20, the simple ranking's top 20 (the fastest weekly pace) and chance's 20 (the day's hash order), all from the same pool. A hit is when the basket's 30-day orders grew at least 25%, 50% or 100% by the due day.
   - **Arrival:** V2's top 10 among `EARLY`/`ARBITRAGE` entities. A hit is when Google completes the phrase in 3 or more countries by the due day. The lead time is kept in days, with the first day each country searched it.

   The same rule grades every contender, and a grade is never edited. With no reading within 3 days after the due day, a claim is **UNREAD** and never counted.
5. **Ledger** (`ledger.js`): each day has the books `g7, g14, g30, a7, a14, a30`, `w` (the weights used) and `v1` (Radar V1's own root that day).
   - The books produce a root. Each day's chain entry is SHA-256(day | root | the previous day's chain).
   - From main, the chain goes to OpenTimestamps and is signed with V2's key.
   - Commit, then reveal: a sheet's text stays private until 3 days after its claims are due, and only its hash is public until then.
   - A day already sealed is never replaced.
   - `verifyLedger` recomputes everything from the public file.
6. **Calibration** (`calibrate.js`) runs on Mondays, or once when no weights were ever chosen.
   - It fits an L2 logistic regression on outcomes already known, choosing on the earlier days and checking on the later ones.
   - New weights are adopted only when they are better on **both** log loss and the top-20 hit share.
   - Every version is sealed in that day's `w` book.
7. **Backtest** (`backtest.js`): walk-forward on V1's order history.
   - Every past day is scored with only the readings up to it, picked exactly like the live sheet, and graded by the live rule.
   - The comparison: V2 prior, V2 walk-forward, the simple ranking, chance, and V1's new-product calls under V2's rule.
   - Every number comes with a sign test and AUC.

### What the backtest is not

- **Order part only.** There is no history of the world-search and listing parts before V2 reads them every day, so the backtest measures only the order part of the score. The world part is measured forward from 30.11.
- **Today's pool only.** The pool holds the listings V1 saw in the last 21 days, so listings that left the pool earlier are not tested (survivorship).
- **No 30-day result yet.** The 30-day horizon needs more history before it can be backtested.

## Files on the `radar-v2` release

| File | What | Public |
|---|---|---|
| `state-v2.enc` | everything below, encrypted | encrypted |
| `v2-ledger-public.json` | every day's book hashes, root, chain, proofs and signature, plus the texts already past their reveal day | yes |
| `v2-record-public.json` | totals only: entities, the record per claim/horizon/contender, the backtest, the weights versions | yes |

The state includes `v2-entities.json`, `v2-world.json`, `v2-predictions.json`, `v2-ledger.json`, `v2-weights.json`, `v2-backtest.json` and `v2-sign-key.json` (main only). The run log is public, so it prints totals only: never a title, a phrase, an item id or a link of anything open.

## Switches

- `V2_WORLD=0`: no Google reads.
- `V2_OTS=0`: no OpenTimestamps.
- `V2_CALIBRATE=0`: no calibration.
- `V2_BACKTEST=0`: no backtest.
- `V2_TODAY=YYYY-MM-DD`: forces the day (tests only).
- `V2_MAIN`: set by the workflow.

## Next stages (each needs the owner's separate approval)

5. **Tables.** The `v2_*` tables (schema in the plan of 28.11), prepared as a migration **outside** `supabase/migrations/` until she approves, because that folder deploys to production on push. The runner then mirrors its state into them through a new Edge Function `radar-v2`, not the existing `api`.
6. **Routes.** `/api/v2/*` and `/go/<token>` (the attribution token) are `vercel.json` rewrites straight to the Supabase Edge Function `radar-v2`, with no new Vercel serverless function (the owner, 28.11; the Hobby plan's limit of 12 is reached).
   - Today `/api/*` is sent to the `api` function by a project route in Vercel's dashboard. Before relying on it, check that the `/api/v2/*` rewrite wins over that route; otherwise add the V2 route before it, as a new route only.
7. **Execution kits.**
8. **Workspaces, alerts and store connections.** These need V2's own terms and privacy text first.
9. **The "V1 מול V2" page.**
