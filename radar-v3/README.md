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

## 🍬 The impulse gate (4.12)

The owner, on the two launches of 3.12 (a power bank, a keyboard with a screen): "niche gadgets, not an
impulse hit like the squishy… only impulse hits, as I defined from the start." From 4.12 a thing is a
call, a control or an early launch only when it is an impulse buy, by three measured conditions:

- **the price:** the median shekel price of its listings is at most ₪75 (about $20); a price that was
  not read never passes;
- **never bought by its specification:** electronics, computing, phone and car accessories;
- **never a thing worn by its size or type** (a garment, a shoe, a wig or hair extensions), **a part,
  a material or a tool.**

The kind is read from the store's own category name and its parent's (the radar's weekly category
tree) and from the listings' own words (the name, or at least half the titles). The refusal is
`not_impulse`, and the log prints how many fell on each condition.

A pick keeps the gate it was written under (`gate`: 1 until 4.12; 2 the gate as first written, under
which one control, a wig, was written before an eye over the view showed wigs still passing; 3 from
the same morning). The record counts the current gate; the earlier picks stay in the book, are
graded on their day, and are printed apart ("picks written before the impulse gate").

**What this says about the doors:** Makuake and the design and gadget press launch mostly dear,
technical things, so few of their stories will pass the gate. An impulse hit starts elsewhere: with
the sellers themselves (the stores-jumping measure, the hunter's core), with the first creators, and
in the press of cheap fun things, probed on 4.12 (run 47285407113) and collected from that day:
Shut Up And Take My Money, This Is Why I'm Broke, The Awesomer, Odditymall, SoraNews24 (Japan), Super
Cute Kawaii, The Toy Book, The Toy Insider and Toy World Magazine. Not connected: Laughing Squid,
Spoon & Tamago and Hypebeast (mostly not products); Dude I Want That, grape and ToyNews had no feed at
the address tried; Netlab, Fashion Press and Dengeki Hobby are closed by their own rules or unreadable.

## 🥚 Before the first store (4.12)

The owner, over the first pick after the impulse gate (a pen three stores already sold): "we need it long
before the stores, otherwise what is it worth". A pick inside the band is early; this one is earlier.

- **What it is.** A launch or a story from a door outside the marketplace, named by hand in
  `launch-names.json`, that the marketplace does not sell yet: the store's **whole** answer for the name
  was read (its best sellers first, up to 3 pages of 50) and fewer than three different stores hold the
  name; the market reads quiet; the thing is an impulse kind by its name (a price is asked only when a
  listing has one). `aheadVerdict`: AHEAD, or why not (INCOMPLETE when the store matched more than was
  read, IN_STORES, SELLING, KNOWN, NOT_IMPULSE, UNREAD).
- **What is written.** Role `ahead` on the day's sheet, with what was read that day (`base`) and its own
  rule on its line (`hit=3stores-to-75ils-by-due`). One claim a story, ever; a story written down before
  the stores is never picked again as a launch once they come.
- **The grade.** Read again every 3 days. HIT the first day three or more different stores hold the name
  at an impulse price (to ₪75), with the lead in days since it was written. MISS when the stores came at
  a price over the line, or when its day (30 days) came and they had not. UNREAD three days past it.
  Never edited.
- **Its limits, said wherever its record is shown.** No control stands beside it yet, so no edge is
  printed: its proof is the timing (under three stores on the written day, three or more on a later one).
  A name is the sellers' words, never a picture: a thing sold under other words reads as absent, and a
  later seller using the words reads as an arrival. Most stories never reach the stores; the record says
  how many did.

## The doors outside AliExpress, read on 4.12 (Actions run 47283577605)

- **Open, collected from 4.12** (each site's own feed, after its own robots.txt): the design and gadget
  press of the West (Yanko Design, designboom, Core77, The Gadgeteer, New Atlas, Cool Things), Japan
  (Gizmodo Japan, Gigazine) and China (ifanr, sspai), beside Makuake. Collected only: a story becomes a
  pick the same way a launch does (a name in `launch-names.json`, measured on the marketplace).
- **Open, not connected:** PR TIMES (200 releases a reading, every industry), Dezeen (mostly buildings),
  Product Hunt and Hacker News (mostly software), Mastodon's trends (tags and links, not products).
- **An official API that asks for a key** (asked once without one; a free registration is the owner's
  step): Rakuten Ichiba ranking and Yahoo Shopping (Japan), Naver Shopping (Korea), Etsy, Best Buy.
  eBay, Walmart and Mercado Libre refused the keyless request without saying what they ask for.
- **Never read:** the stores' own pages (Amazon, Temu, Shein, TikTok's Creative Center, Etsy, eBay,
  Walmart, Shopee, Mercari…). Their robots.txt leaves many paths open, and their terms of use still
  forbid automated reading (Amazon's Conditions of Use say so in words; the others' terms were not
  read on 4.12, so nothing is asked). Coupang's and JD's rules files could not be read.
- Closed or unreadable feeds: Trend Hunter (robots 403), 36Kr (a web page where the rules file should
  be), SMZDM (no feed at that address).

## What it has not shown

That it finds a hit before the market. The first runs found no two-world object in the pool; the first
launches from Japan measured on the marketplace gave two inside the band. Only a record of marked
candidates that later took off can show it.
