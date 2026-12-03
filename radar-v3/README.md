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

Actions → "Radar V3 hunter": by hand, on a push to a `claude/**` branch that touches its files, and,
once the workflow file is on `main`, by itself every morning after both radars finished ("Radar V2
(shadow)" starts when "Trend radar" ends; the hunter starts when V2 ends), look only. It has no clock
of its own and a push to `main` never starts it.

## The practice record (from 4.12): graded with nobody looking

While `mode.json` says look only, every morning's picks are still written down as a **practice sheet**
(kept in the hunter's encrypted state, never sent to the calendars) and graded on their day by the
rule written in the sheet's first line. A practice sheet never counts in a sealed record.

- **Rule 2** (`hit=x2orders-or-25stores-or-noise`, 14 days): a hit is the pick's 30-day orders at
  least doubled **by the same measurement that wrote its base** (`base=<stores>/<orders>` on its line);
  or its stores reaching 25 when the base had fewer; or the market no longer quiet. The trial sheet of
  3.12 keeps rule 1.
- **Calls and controls** are measured in the radar's own pool (the listings near the pick's centre).
- **Launches** (a launch upstream that the marketplace shows inside the band and quiet) and **their
  own controls** (names from the day's control pool, kept only when the same by-name measurement finds
  them inside the band and quiet) are measured by name on the marketplace, the 50 best sellers.
- An edge is printed only once both of its sides have three grades. Until then the record says how
  many are open. The first practice grades fall due 14 days after the first practice sheet.
- A practice sheet may gain picks during its own day (a later run that measured a new launch); a pick
  once written is never changed or removed.

## The doors read on 3.12 (each site's own robots.txt, from a runner)

Refuse a reader: Kickstarter, Indiegogo, zeczec, Rakuten's ranking, Naver shopping. Closed by their own
rules: Reddit, Xiaohongshu, 1688's product pages, Google News' feed, the EU's design search. Open with a
feed: Makuake, PR TIMES. Open without a feed (their terms are not read yet, so nothing is asked): Wadiz,
CAMPFIRE, GREEN FUNDING.

## What it has not shown

That it finds a hit before the market. The first runs found no two-world object in the pool; the first
launches from Japan measured on the marketplace gave two inside the band. Only a record of marked
candidates that later took off can show it.
