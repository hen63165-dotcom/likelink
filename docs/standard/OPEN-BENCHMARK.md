# The open trend test (LikeLink Open Trend Benchmark, v1)

Trend companies publish accuracy figures they measured themselves. This test is open: anyone (a person, a
company, a trend tool, an AI agent) can pick products on the same day, from the same listings, and be graded
by the same rule as the LikeLink radar, the simple ranking and chance. Every pick is committed before anyone
can know its outcome, and every result, losses included, is public.

## Every morning

After the radar's morning reading, the release `open-bench` publishes `pools.json`: the day's pool, which is
the sample the radar sealed for its own duel (up to 400 AliExpress listings with at least 10 orders in their
last 30 days, chosen by a hash of the day and the item number). Each listing has its item number, its 30-day
order count that day, and the `cutoff`: the next day at 05:00 UTC, before the radar reads the store again.

## How to take part

1. Choose a name: 2–32 characters, lowercase letters, digits and hyphens. A name belongs to the first GitHub
   account that uses it, and an account uses one name. `likelink-radar`, `simple-ranking` and `random` are reserved.
2. Pick 1–20 item numbers from that day's pool and write exactly this text (two lines, the numbers sorted,
   no spaces):

   ```
   obench|1|<day>|<name>
   pick|<id>,<id>,...
   ```

3. Before the cutoff, open an issue in this repository titled `open-bench <day> <name>` whose body contains
   `sha256: <the SHA-256 of that text in hex>`. GitHub's own creation time of the issue is the commitment time.
4. Reveal: by the 7th day after the pool's day, add a comment to that issue, from the same account, containing
   the two lines. A commitment never revealed by then is counted on the board against its name.

The first commitment per name and day counts.

## Grading (the radar's own duel rule, read from its frozen code)

- After 3 days a listing grew when its 30-day orders reached +10% of the pool's count and at least one more order.
  After 7 days, +25%.
- A listing the store did not answer on its due day waits up to 3 days, then is left out (never counted as zero).
- The radar, the simple ranking and chance take part every day with exactly the picks they sealed that morning.

## The board

`board.json` on the same release: for each name and horizon the mornings graded, the listings graded, the hits,
the share (from 20 graded listings), and the mornings won, lost and tied against the simple ranking on the same
days, with a two-sided sign test. Nothing is ranked by a share alone.

## What this test is and is not

- It measures picking products whose orders will grow, on one marketplace's own order counts. It does not
  measure world search arrival or anything outside that pool.
- The pool is AliExpress only, because it is the one large store that publishes order counts through an
  official, legal door.
- Code: `src/lib/standard/openBench.js` (rules and grading), `scripts/standard/open-bench.mjs` (the daily run),
  `.github/workflows/open-bench.yml`; tests in `tests/openBench.test.mjs`.
