# 🏹 Radar V3: the hunter (look only)

Built on 3.12.2026, on the branch `claude/likelink2-design-execution-f0ga6q` only. It reads the radar's
encrypted state read only and writes nothing back. Nothing of V1 or V2 is edited, nothing runs from
`main`, nothing is sealed or published. It joins the main radar only after 29.12.2026 and only with the
owner's explicit yes.

## What it does each run

1. Opens the radar's state (`state.enc` of the `radar` release) on the runner, read only.
2. Groups the pool's listings into objects by meaning (the same open model as the radar; the listings
   the radar's budget left without a vector get one from the hunter).
3. Counts the different stores selling each object this week against a week earlier.
4. The gate: a thing with a name; never a brand, a maker's label or model, an accessory made for one
   brand, a holiday, a winter or summer kind, an unlisted kind, a watched kind.
5. The band: 3–40 stores, 50–800 orders together.
6. Two worlds: at least two families of signals inside 14 days, one of them from outside the
   marketplace (creators, shop domains). Sellers and buyers alone are one world.
7. The market read quiet (the radar's own check: listings for the name, Google's US suggestions).
8. Launches upstream: Makuake's own feed (Japan's crowdfunding), each launch kept once for 180 days;
   each named launch (`launch-names.json`) measured on the marketplace: stores, orders, quiet.

## What is measured and shown, and never counted

- Customs (EU, UK, US): the lines that doubled, by nearness of words. Read by eye on 3.12: not reliable
  enough to tie to one product (`customsCounts: false`).
- The year-ago season reading (Wikipedia readers by month): it failed its own self-check (a scarf read
  steady in December), so it is not used on a day it fails.
- The listing-number clock (a product's age on the marketplace): not proven by the line set before the
  run (78% of the steps against 80%), so no age is used.

## Where things are

- `radar-v3/lib/hunter.js` — the rules, pure.
- `scripts/radar-v3/run.mjs` — the run. `scripts/radar-v3/doors.mjs` — each upstream site's own rules.
- `radar-v3/mode.json` — `seal: false`. A test fails if it is turned on without the owner's yes.
- `radar-v3/launch-names.json` — each launch's product in plain store words, written by the session
  that reads the morning's view until a model does it.
- `radar-v3/eyes.json` — the owner's marks (wow / known / junk), under hashes.
- The `radar-v3` pre-release: `hunter.enc` (its own state) and `view.enc` (the morning's view), both
  encrypted. The log prints numbers only.
- `radar-v3/view-key.pem` — the viewing key's public half. The private half is kept outside the
  repository by the session; if it is lost, make a new pair, commit the public half and run again.

## How it runs

No schedule. A push to the branch that touches the hunter's files runs it; the latest run can be started
again with `gh api -X POST repos/<owner>/<repo>/actions/runs/<id>/rerun`.

## The doors read on 3.12 (each site's own robots.txt, from a runner)

Refuse a reader: Kickstarter, Indiegogo, zeczec, Rakuten's ranking, Naver shopping. Closed by their own
rules: Reddit, Xiaohongshu, 1688's product pages, Google News' feed, the EU's design search. Open with a
feed: Makuake, PR TIMES. Open without a feed (their terms are not read yet, so nothing is asked): Wadiz,
CAMPFIRE, GREEN FUNDING.

## What it has not shown

That it finds a hit before the market. The first runs found no two-world object in the pool; the first
launches from Japan measured on the marketplace gave two inside the band. Only a record of marked
candidates that later took off can show it.
