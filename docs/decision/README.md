# The decision layer (13.12.2026)

What a visitor is told after a check, and why. Interpretation and display only: no radar file, threshold,
sealed sheet or grading rule is read differently or changed.

## The failure that was reproduced

`scripts/audit/threshold-repro.mjs` prints what the check answers around the results line, with no search echo.
Before (`repro-before.json`, code at f04b6b42):

| results | orders | week | seller's title | home light |
|---|---|---|---|---|
| 1,999 | missing | missing | השוק פתוח (good) | כדאי לעקוב |
| 2,000 | missing | missing | השוק רווי (warn) | השוק כבר צפוף |
| 1,999 | 500 | -20% | השוק פתוח (good) | יש מקום להיכנס |
| 2,000 | 500 | -20% | השוק רווי (warn) | השוק כבר צפוף |

Three faults: one more search result turned "open" into "saturated"; a market with no measured demand was called
open; orders falling 20% sat under a positive title. A fourth, in the server: `Number(x?.lastest_volume)` and
`Number(total_record_count)` turn a missing value (`null`) into a measured 0.

After (`repro-after.json`):

| results | orders | week | seller's title | home light |
|---|---|---|---|---|
| 1,998–2,002 | missing | missing | חסר מידע להכרעה (pending) | כדאי לעקוב |
| 1,998–2,002 | 500 | -20% | הביקוש נחלש (warn) | see the limit below |

## The rule (src/lib/growth/oneAnswer.js `sellDecision`)

The order of the questions is the rule; no number of its own is added (the direction lines are the radar's,
+10% / -5% a week; the results line is the hype meter's 2,000).

1. orders falling → "הביקוש נחלש", whatever the results count;
2. demand never measured → no conclusion (`INSUFFICIENT_DATA`), whatever the results count;
3. many results AND a search echo → "שני סימנים לשוק צפוף";
4. orders rising → an inference under the line, `CONFLICTING_EVIDENCE` over it;
5. otherwise → what was measured, said as measured (`OBSERVED_SIGNAL`).

Every answer carries `basis`, `missing` and `next`; the page shows them, and "what was measured, and what each
number means" behind one tap.

## What each number is

- results: search results the store returns for the name. Not sellers, not a market size.
- orders: the store's 30-day orders for one listing. Not buyers. The number stays on the server; only
  BUYERS / FEW / NOT_MEASURED leaves it.
- Google's US completions: what people type beside the name. Not search volume, not activity inside a network.
- `measuredNumber` keeps null, undefined and "" as NOT measured; a real 0 is MEASURED_ZERO.

## Honest limits

- The home check's light knows no weekly direction. With orders measured it is green under the line and yellow
  from it ("orders exist, few results" → "orders exist, many results"): the colour still changes at the radar's
  line, the conclusion no longer says open, saturated, crowded or late. Red needs two signs together.
- The server's new fields (`demand`, `measuredAt`, `evidence` with orders, the two `Number()` fixes) are live only
  after the Edge loader is re-pinned. Until then the page decides from the level the old server sends: KNOWN reads
  as "demand not measured" (no conclusion), which is the cautious side.
- The free key API (`mode=keys`) still answers the radar's own market rule (over 2,000 → SATURATED) by name; it is
  the rule said as a rule, and gets its evidence fields with the API package.
- Browser check: `scripts/audit/decision-ui.mjs` opens the BUILT site's /magic in Chromium (1280 px and iPhone 13)
  with the store's answers stood in by the site's own code. It checks the screen, not the live store.

## 14.12 — an outside audit, and the second fix

An outside audit ran 4,400 simulated scenarios on the production functions (4b21f0a7) and found three faults the
first fix left. Each was reproduced here before it was fixed.

| Finding | Why it happened | Now |
|---|---|---|
| Zero orders said as "there are orders" (40 of 550 in the audit) | a measured 0 was grouped with "few" and both read as "demand measured" | `demandOf` has ZERO; the title is "אפס הזמנות ב־30 יום" |
| 1,999 → 2,000 still turned a positive answer into a warning (72 of 400) | with a search echo the count alone made "two signs" a warning; otherwise good → neutral | the results count changes one sentence of the line, never the tone, title, basis or light |
| A green light beside "the demand weakens" (60) | the price light stayed green for a seller, and the home light was green with the direction unread | for a seller the price is a neutral fact; the home light is green only with orders measured AND rising, red when falling, yellow with the direction unread |

Pinned by `tests/decisionLayer.test.mjs` "audit 1/2/3" over a grid of more than 5,000 cases.

Also from the same audit:
- The free key API said "the market is open / saturated" by the 2,000 line. It now names the reading ("under / over
  the radar's line", a count of search results) and adds `conclusion` (INSUFFICIENT_DATA for a name), `demand`,
  `evidence`, `method`, `limitations`. `market` keeps its values for existing callers.
- "Radar V2 pages" failed on 429 from the function's own limiter (twice on 13.12; the last good copy stayed). The
  reader now pauses between pages and waits out a 429, three times at most.
- "Trend radar cancelled at 22:17" is the database kick cancelling GitHub's late duplicate of a morning that already
  ran at 05:50 UTC (supabase/ops/radar_kick.sql). Not a fault; nothing changed.

Limits that remain: the static /en page passes no weekly pace, so its light is yellow for every measured item; the
hunter's one missing order reading of 13.12 stays unread (the store does not return that item).

## 14.12 — which product was measured (identity)

The outside audit's main finding: a Montessori toy shaped as a tissue box was measured by the two-word name
"tissue box", so the count (45,594) and the search signs belonged to plain tissue boxes.

Now (`hypeMeter.js phraseCandidates`, `identityOf`; `magicHandler.mjs measureHype`): the most specific name is
tried first (three at most), each asked once with the first 20 results, and a name is the item's only when more
than half of those results sit in the item's own store category. The first confirmed name is measured, and the
answer says how many of the first results matched. When no name is confirmed the level is OTHER_KIND: no count
and no search sign is reported, on any surface, and the item's own orders and price are still said.

Limits: the store's category is the only identity evidence here (a shared category can still hold different
products); a name typed by a visitor has no item to compare with, so it stays "measured by the name"; the same
product at another seller is still another listing (Product DNA's gate).
