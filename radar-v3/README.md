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
9. 👁️ The eye (from 4.12, gate 4): every story's own picture is read; the stories that pass the word
   gate and the wow gate are asked about on the marketplace by the hunter itself (its own names), the
   photos of what the store answered are read beside the story's picture, and a pick needs both keys,
   the name and the picture. Its section below says how, with the measured accuracy.

## What is measured and shown, and never counted

- Customs (EU, UK, US): the lines that doubled, by nearness of words. Read by eye on 3.12: not reliable
  enough to tie to one product (`customsCounts: false`).
- The year-ago season reading (Wikipedia readers by month): it failed its own self-check (a scarf read
  steady in December), so it is not used on a day it fails.
- The listing-number clock (a product's age on the marketplace): not proven by the line set before the
  run (78% of the steps against 80%), so no age is used.

## Where things are

- `radar-v3/lib/hunter.js` — the rules, pure. `radar-v3/lib/eye.js` — the same object and the wow gate,
  pure. `radar-v3/lib/naming.js` — a story's questions, pure.
- `scripts/radar-v3/run.mjs` — the run. `scripts/radar-v3/eye.mjs` — the picture model on the runner.
  `scripts/radar-v3/look.mjs` — the eye's passes. `scripts/radar-v3/doors.mjs`, `doors-world.mjs`,
  `doors-impulse.mjs` — each upstream site's own rules, probed. `scripts/radar-v3/eye-eval.mjs` — the
  comparison of open picture models on real pairs (a `[probe]` commit on a working branch).
- `radar-v3/mode.json` also has `dry`: a dry run writes its view and leaves the hunter's state as it was.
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
  Until gate 4 a name alone decided: a thing sold under other words read as absent, and a later seller
  using the words read as an arrival. From gate 4 the picture decides with the name (the eye, below).
  Most stories never reach the stores; the record says how many did.

## 👁️ The eye: two keys for every story, and a hunter that asks by itself (4.12)

The owner, over the first candidate: "the match to the marketplace was made by the name alone, never by
the picture, so the 3 stores and 127 orders may be another pen altogether… there is no mechanism that
looks at a product and says there is a twist here… an automatic hunter". From **gate 4** a story's pick
needs two keys, its name and its picture. By its name alone a story is shown in the view and counted
in the log, and is never written down as a pick.

- **The model.** An open picture model on the runner's CPU through transformers.js (no key, nothing
  paid): CLIP ViT-B/16. Chosen by a reading, not by habit: on 4.12 five open models scored real pairs
  marked by eye (Actions runs 47310703740 and 47313130825: a story's picture beside the photos of what
  the store answered for it), and this one told "the same object" from the rest best, and best of all
  when each picture is read **whole and by its centre** (a caption or a frame around the thing moves the
  whole picture's reading; the centre keeps the thing) and a listing in the unsure middle also by its
  **second gallery photo**. The radar's small lens model was the weakest of the five at this (it read
  the same crab-shaped holder as 0.62 once a caption was printed on the photo, and an unrelated rack 0.61).
- **The calibration of the eye** (216 pairs marked by eye; the nearness of two pictures is the best
  cosine of any reading of one with any reading of the other). Four lines, pinned by a test:

  | line | value | pairs showing the same object that reach it | pairs showing different things that reach it | what it decides |
  |---|---|---|---|---|
  | `same` | 0.77 | 25 of 28 (89%) | 5 of 188 (2.7%) | the same object, sure enough alone |
  | `near` | 0.74 | 27 of 28 (96%) | 10 of 188 (5.3%) | may be the same object: counted **against** "not sold yet", never **for** "sold" |
  | `confirm` | 0.70 | — | 26 of 188 (14%) | confirms a listing that already holds the product's name |
  | `kin` | 0.62 | — | — | a thing of its kind: the store understood the question |

  A variant (the same idea in another design) reaches `same` in 12% of the pairs, `near` in 24% and
  `confirm` in 53%: the eye tells an object, and tells a design less well. That is its measured limit.
- **Two keys** (`pictureVerdict`): **EARLY** only when the name's own reading is inside the band and
  quiet, AND at least three stores' listings hold the name **and** their photos confirm it (their orders
  inside the band, an impulse price); a name whose listings show something else is `NAME_ONLY`.
  **AHEAD** (before the first store) only when the store's whole answer for the name holds under three
  stores AND nothing the store answered — for the name, for the title's own phrase, for the kinds its
  picture looks like — may be the same object in three stores or more, or sells much (`LOOKS_SOLD`,
  `LOOKS_SELLING`). "Nothing looks like it" is a count only when nearly every photo was read; an empty
  answer for one name proves nothing (`UNREAD`, `UNCLEAR`).
- **A question the hunter made itself** (`storyVerdict`). "Not sold yet" is only as good as the question.
  For a name the hunter made, AHEAD stands only when the name is a product's own (the title's phrase or
  the title's words its picture agrees with; never a kind alone, never words made from a translation)
  and the store understood the question: it answered with at least three things of the story's kind,
  and none of them is it. Otherwise the story is `UNCLEAR`: shown with the nearest photos, for a
  person's eye; a name a person then writes makes it a question a person vouches for.
- **Its own names** (`radar-v3/lib/naming.js`). Until 4.12 a person wrote each story's product name.
  Now the hunter makes the questions: the title's words **its picture agrees with** (every content word
  of the title is held against the story's picture; the three it shows best are the question — a
  sentence's grammar does not name a thing, what is in the picture does), the title's own phrase before
  its verb, and the picture's nearest **kinds** among the store's own product phrases. A title in
  another language is read in English first (the radar's own open translation model, NLLB-200, its
  input cleaned of bracketed tags and site tails); a translation is a model's, so its words can find a
  product sold and can never say one is not sold. A maker's trade name is never part of a question; a
  kind alone is too wide to make a pick. A story whose feed carries no picture has its own page read
  once for the picture it names as its own (og:image; its site's robots.txt first). A name a
  person wrote in `launch-names.json` stays the first question of its story.
- **The wow gate.** A picture's margin: how much nearer it is to its three nearest descriptions of a
  thing with a trick (a squish, a pop, a surprise, a small cute novelty) than to its three nearest
  descriptions of plain goods and non-products. The bar is no fixed number: once a week the gate reads
  the store's own photos of twenty kinds everyone knows as impulse hits and twenty plain goods (the
  owner's own examples among them: a scarf, socks, an ordinary clip, a laptop), and the bar is the
  margin nine in ten of the plain goods' photos stay under. The gate is believed that week only when the
  two groups separate (AUC ≥ 0.8) on the photos and on the labelled names; on a week it is not, the
  hunter asks about nothing by itself. (The first real run, 47352023801, turned itself off this way:
  three readings of one week gave the same separation, 0.883–0.887, and bars of 0.034, 0.034 and 0.048
  from five photos a name; a condition on how many hits pass the bar, 59%–72%, failed by the noise of
  a few photos. The pass share is now printed, not a condition, and eight photos a name steady the bar.) A reading of what a picture shows, never a forecast.
- **The word gate for the press** (`storyRefusal`), before anything is asked: a famous character or
  brand, a collaboration, a holiday, a rude or adult gag, alcohol, food, an event, tech, tools and gear,
  a trade paper's business news, a retailer's notice, and a title that names its own price over the
  impulse line (round fixed rates: a coarse gate) are never the hunter's find. A list, a deal or a
  report is not one product. From gate 4 the weather rule's "plush" is a winter thing only with what it
  lines or covers (plush slippers, a plush blanket): the bare word had refused every plush toy.
- **The grade.** A pick written by the picture (`via=name+picture` on its sheet line) keeps its
  questions and its picture's readings, and is read again the same way: a store "arrived" when its
  listing holds the name and its photo confirms it, or its photo alone surely shows the object. The
  controls beside the launch picks are measured the same way (an object of the radar's own pool, its
  best seller's photo standing where a story's picture stands).
- **What leaves the runner.** The hunter's state keeps vectors and numbers; small copies of pictures
  live only inside the encrypted view, for the owner's eyes; the log prints counts.
- **More doors of cheap fun things** (probed open on 4.12, run 47308150755, each site's own robots.txt
  first): from Japan iemone, yomuno, RocketNews24, Pouch, Hobby Watch, Bun2 (stationery), Kitan, so-ta
  and PR TIMES (only releases whose own title fits a toy, a capsule, a stationery or a novelty word);
  from the West The Green Head, Incredible Things, Gadget Flow and The Pop Insider. Dropped after an eye
  over their content: grape (lifestyle and sales), Kawaii Kakkoii Sugoi (anime news).
- **Names from Japanese, read by eye (4.12, run 47357440098).** Four open translation models read 64
  real titles from the hunter's Japanese doors, whole and by the product's own name inside the title's
  brackets (NLLB-200 600M, OPUS-MT ja-en at two precisions, M2M-100 418M). None names a product surely:
  "beautiful jellyfish marker charm" came out as "a nice crab", "Beautiful jellyfish, Markham" and "The
  beautiful Crague Mark Cham"; a plush wrist rest named "snake-cat" came out as "Snake.", "The cat." and
  an insult. So the rule stands: words from a translation can find a product sold and never say one is
  not sold, and Japan's stories (capsule toys and stationery, which the wow gate ranks first) read
  `UNCLEAR` until a person names them or the store can be asked by the picture itself (below).
- **What still waits, and for what** (each is the owner's step, free):
  - *The store's own picture search.* `aliexpress.affiliate.image.search` exists (asked once on 4.12,
    run 47308323072) and answered "InsufficientPermission: App does not have permission to access this
    api". With that permission on her Open Platform app the hunter can ask the store by the picture
    itself, beyond the words.
  - *Sparks at small creators.* YouTube's own pages (read on 4.12): the Data API gives 100 searches
    and 10,000 units a day, and its developer policy forbids "new or derived data or metrics" from API
    data unless the "Analytics & Reporting" amendment was accepted through YouTube's API form; channel
    statistics may be kept 30 days. A views-over-subscribers spark is such a metric. So it needs a key
    of its own in a separate Google project (secret `HUNTER_YOUTUBE_KEY`; never the radar's morning
    key) and that form. Nothing of it is built or running.
  - *Korea and Japan by their official APIs.* Naver's shop search (25,000 calls a day, newest first)
    and Rakuten Ichiba's ranking each ask for a free application key. Not connected.
- **The first real run under gate 4** (4.12, 47354255480, look only): the gate believed (149 photos of
  known hits, 72 of plain goods, AUC 0.89, bar 0.035), 649 stories kept, 381 read by picture, 12 asked
  about, 780 listing photos read. No pick: 7 `UNCLEAR` (Japan's capsule toys and stationery, unnamed),
  2 `KNOWN`, 1 `LOOKS_SOLD`, 1 `MANY_STORES`, 1 `FEW_ORDERS`. A quiet day by the rules.
- **What the first real readings showed** (4.12, two dry runs, 47344644844 and 47348289598; a dry run
  keeps nothing). 641 stories from 33 doors; 403 carry a picture in their feed, 51 more were read from
  the story's own page; the pictures of five doors are closed by their hosts' own rules (Makuake, Core77,
  New Atlas, This Is Why I'm Broke, yomuno) and are not read. The wow gate on real store photos: AUC
  0.88, 68 of 95 photos of known hits past the bar, 9 of 100 photos of plain goods. After the word gate
  and the wow gate 13 stories were asked about, 844 listing photos read. By eye, on contact sheets:
  - the eye found the same object under other words: a crab-shaped spoon holder that read 2 stores and
    64 orders by its name is sold with 5,953 orders in 30 days by its picture; a "one wish willow stick"
    is 24 stores and 5,205 orders; a wooden dragon automaton is sold at ₪560–650. None is a find, and by
    their names alone two of the three would have looked early;
  - of the single products the Western press of fun things wrote about that day, most were already
    selling on the marketplace in thousands: that press comes after the marketplace more often than before it;
  - seven "not sold yet" answers were wrong questions, not finds (words from a machine's translation;
    a TV segment about many toys; a retailer's notice; a robot): each is now refused by its words or
    reads `UNCLEAR`, by rules replayed on those same real rows before anything was kept;
  - a chess-piece puzzle box drew five chess sets over the `same` line: the eye tells an object and
    tells a kind with a strong look less well. A picture alone never makes a pick; it can only block one
    (`LOOKS_SOLD`) or count a store on the grade's day.
- **Its limits.** The press of fun things is mostly brand merchandise, holiday gags, food and events:
  after the gates few stories a day are asked about, and a quiet day is a quiet day. The eye tells an
  object and tells a design less well. A translation is a model's: the words asked are kept beside
  every answer. Nothing here is a forecast, and nothing is proven until picks written this way are graded.

## 🌍 The whole world, not one marketplace (gate 5, 5.12)

The owner, over the report of gate 4: "I asked that it be worldwide and not only AliExpress." Until gate 5
"not known yet" was one store's own answer and Google's suggestions from the US. From **gate 5** nothing
is written down as a pick, a call, a control, a launch or "before the first store", before the world was
read for its name (`radar-v3/lib/world.js`, `scripts/radar-v3/world.mjs`, `tests/v3World.test.mjs`).

- **What is read.** Google's and YouTube's public suggestions for the name from each of the 51 countries
  of the main radar's world gap (its own countries and its own rule, `src/lib/growth/worldGap.js`, read
  only; Israel is left out: a new thing has no Hebrew words yet). The suggestion host's own robots.txt
  is read first, once a run. No key, no account, nothing paid, and it is not YouTube's API: the radar's
  morning quota is never touched (a test pins that no file of the hunter's run names the API, its key
  or a page of youtube.com).
- **The world's stores, through the search box.** In those same completions: a store's name beside the
  name (Amazon, Temu, Shein, AliExpress, eBay, Etsy, Walmart, TikTok Shop, Rakuten, Mercari, Coupang,
  Daiso and the 100-yen shops, Mercado Libre, Shopee, Lazada, Flipkart, Allegro, Taobao, Costco…; only
  names that are no ordinary word) or the words of someone looking to buy it ("where to buy", "kaufen",
  "où acheter", "どこで売ってる", "파는곳"). When one country's box completes the name with one of them,
  people there already look for it in a store, whatever one marketplace's own search says. Those stores'
  own pages are never read (their terms forbid it); what people type about them is public.
- **🛒 The shopping box (5.12).** The same public host also completes Google's own shopping search
  (`ds=sh`): what people type when they already look for a thing in a store. It is asked for the name
  from the thirteen countries the main radar reads every morning (`SHOP.ids`, 13 questions a name). A
  store beside the name there (the list above, and "target", which is a store in the shopping box and
  an ordinary word in the search box) or "nearby" / "in store" (a shop near the shopper stocks it) is
  `SOLD_IN_WORLD`; shoppers completing the name in three countries and more is `SPREADING_WORLD`.
  **It can only hold a pick back, never make one:** its answers never count toward whether the world
  was read, and a shopping box that did not answer changes nothing. Each morning's log counts the names
  it alone held back (`worldVerdictBare`), so its own effect is measured, never assumed. It is what
  shoppers type, not sales: the hunter still has no sales or ads data of any company.
- **The place it was born.** A story from another country is also asked by its own name in its own
  language from the country of its door. A birthplace that searches it is one country more, the first
  sign; its own stores there are where it is sold first, never "the world".
- **The verdict** (`worldVerdict`): before the world only when at least twelve countries answered, at
  most two search it, no country's box names a store or a buying word beside it, and the shopping box
  names no store beside it and completes it in fewer than three countries. Otherwise
  `SOLD_IN_WORLD`, `KNOWN_WORLD` (half the countries, or the main radar's own echo words: TikTok, viral,
  trending, Amazon), `SPREADING_WORLD` (three countries or more) or `WORLD_UNREAD`. **Unread is never
  quiet:** a name whose world could not be read waits for the next morning. Calls and controls alike.
- **On the sheet and at the grade.** A pick's line says the world it was written in
  (`|world=WORLD_QUIET/0of51`). On the day of its grade the world is read again and kept beside the
  grade (`worldAt`), shown and never counted: did the world come after it.
- **What is kept.** Counts and country ids only, never a completion's text; 21 days.
- **It can only hold a pick back, never make one.** The first dry run (5.12, 47456978191: 204 questions,
  all answered, 18 seconds) read "quiet everywhere" for a name that was no name at all ("expert toys
  mark", three words out of a review's headline): nobody types nonsense, so nonsense is always quiet.
  A quiet world means something only for a name the store itself answered with things of its kind;
  that guard was added the same day (`storyVerdict`, `kinOwn`).
- **Its limits.** The name is asked in English from every country (and in the birthplace's language from
  the birthplace): a country that knows the thing only under its own word reads quiet. A search box
  shows what people already type, so a store that lists a thing nobody searches yet is not seen by it;
  the marketplace's own answer and the eye still stand beside it. Up to 16 names a run.

## 🐣 Where a cheap fun thing is designed: the makers' doors (5.12)

The owner, 5.12: "for every door that is closed there is another way… worldwide". The eye's first runs
showed where an impulse hit is born: the crab-shaped spoon holder the press called new was already sold
in thousands on the marketplace under other words, a copy of a design house's own product. So the
hunter reads the design houses, the makers and the small chains themselves, the morning they list a
new product, and asks the marketplace by name and picture whether the copies are there yet.

- **The door.** A shop's own products' feed (`/collections/all.atom`: each product's name, picture, day
  and price), after its own robots.txt. Probed from a runner on 5.12 (Actions run 47456978209,
  `scripts/radar-v3/doors-born.mjs`: 82 sites, each by what it publishes for robots and by its own
  terms of use, every sentence about automated reading quoted in the run's log).
- **Connected** (the feed open, the terms read, no sentence against automated reading): Monkey Business
  (Israel), Fred, Luckies, DOIY, Balvi, Archie McPhee, Fun in Motion, Flying Tiger, and (their terms
  read at a shop's standard address, run 47459445354) Mustard, Tangle and Kaiko Fidgets. Eleven shops.
  (BigMouth's feed answered the probe and then refused the hunter's own run twice, HTTP 403: a shop
  that refuses is not asked again.)
- **Taken out after the history test: the shop that prints names on plain goods** (Animi Causa, 5.12).
  All eleven of its products the two readings asked about were made-to-order gifts (candles, notebooks,
  cards, gift sets with the buyer's name), none passed the wow bar, and a plain lined notebook of its
  read "early". It is not a place a thing is born; a made-to-order thing from any door is refused by its
  words (`MADE_TO_ORDER`).
- **Taken out the day they were connected: the shops that resell** (Kawaii Pen Shop, Blippo, Stationery
  Pal). The owner, 5.12, over a keychain of a famous bear that one of them listed as new: "what is this,
  isn't the market saturated already?" It is. Those shops sell other makers' goods: their new products
  that morning were licensed characters, makers' brands and the factories' own goods (the one true match
  of the history test was theirs). A shop that resells is not a place a thing is born, so it is not a
  door, and what it left in the memory left with it. The keychain itself was never written: it was read
  on a dry run, and the world's reading (gate 5) held it back.
- **Never read, by their own words:** OTOTO, Peleg Design, Daiso US and Notebook Therapy publish the same
  feed, and their terms of use forbid robots, spiders, automated collection or "automated systems to
  extract data". A site whose terms forbid it is not a door, whatever its robots.txt says.
- **Open, its terms not found** (so nothing is asked): Kikkerland.
- **A maker's door is not a press door** (`kind: "maker"`, `mergeLaunches`). A shop lists everything it
  sells, so its **first reading only fills the memory**: a product is new that morning only when the
  shop's own feed says it was published in the last three days. From then on a product is new the
  morning the hunter first sees it, whatever date the shop gives it. The maker's own name is taken out
  of the product's name and is never part of a question. An original priced over ₪300 by the feed is
  not the kind of thing whose copy is an impulse buy.
- **What the hunter then says.** The same two keys and the same world reading as every story. A design
  nobody copies yet reads "before the first store" and is graded the same way: the day three stores
  sell it at an impulse price.
- **Also probed open, not connected yet** (a sitemap of product pages, no feed: each new page would be
  read once for its own picture and name): Qualia and Ken Elephant (capsule toys), Sonic and Kutsuwa
  (stationery), HEMA, Søstrene Grene, Daiso Korea, Uncommon Goods.
- **What the first real reading showed** (5.12, dry runs 47459445343 and 47460797332, read by eye; each
  fixed by a rule replayed on those real titles before anything was kept, `tests/v3Makers.test.mjs`):
  - A keychain of a famous bear read "early" by the store and the eye, and only the world's reading
    (gate 5: searched in 51 of 51 countries) held it back. The small-goods shops carry licensed
    characters and the stationery makers' own brands: both are now refused by their words, in English
    and in Japanese (`FAMOUS_MORE`).
  - A shop writes "Kind - Variant" ("Ballpoint pen - Bendable flower"). The dash's tail was dropped as a
    site's name, so three new products were asked about as "ballpoint pen" and "pencil sharpener". A
    maker's title is now read variant first, and a note about a pack, a size or a language is no part
    of the name (`makerTitle`).
  - The shops that resell (Kawaii Pen Shop, Blippo, Stationery Pal) listed 36 new products that morning,
    most of them licensed characters or goods the marketplace already knows by name. They were taken
    out the same day (above). Every door that stays carries its own record (`doorRecord`, by the name's
    own answers only): a door most of whose new products the marketplace already knows is asked last. (This file first said one of
    them was "already sold in 3,475 orders, by its picture, under other words". Read by eye the same
    day, that match was wrong: a white cat pen holder against a cat squishy. See the history test.)
  - A shop's feed is newest first on every shop read (15 of 15), with the same day's products in
    alphabetical order (Flying Tiger released 25 planners and pens in one day), and it has no second
    page (asked for one, every shop answers its first page again): a release of more than 25 products
    in one morning is cut at 25.
  - With those fixes in, the next dry run (47463194958) would have written one story, and it was wrong:
    a butterfly-topped pen was asked as "topper ballpoint pen" (the picture's choice of three words
    dropped the word that makes the product), forty listings held that name, and twelve of them looked
    a little like it. They were other pens with toppers. Two rules, each replayed on that run's real
    numbers (`tests/v3Makers.test.mjs`): a maker's own title is the product's name, asked first and
    whole (`questionsOf`, `product`); and of the read listings that hold a name, at least half must
    look like the story before the name counts as this product's own (`sameObject` `namedRead`,
    `STORY.nameShare`). A name most of whose listings show something else is a kind's name.
- **Its limit.** A shop's "published" day is the shop's own word. And a new design is not a hit: most
  are never copied. The record says how many were.

## ✨ Sparks at the first makers and unboxers, read from the search box (5.12)

The owner, 4.12: "early sparks at micro-creators… a video that suddenly jumps to five or ten times its
followers"; 5.12: "why are you looking for keys from me again… for every closed door find another way".

- **What is closed, by its owner's own rules** (read from a runner on 5.12, run 47454214900): YouTube's
  robots.txt closes its channels' feeds (`/feeds/videos.xml`) and its search pages; its terms allow
  automated reading to search engines only; its official API takes a key, and the radar's own key is
  never the hunter's (the owner, 3.12; a test). So the number itself, views over followers, is not read.
- **What is open and shows the same event.** A few days after makers and unboxers begin to show a thing,
  viewers begin to type it, and YouTube's own search box begins to complete it. The public suggestion
  host (its robots.txt: 404, no rule; no key, no quota) answers what the box completes after a maker's or
  an unboxer's opening words: "how to make a …", "diy …", "squishy …", "말랑이 …", "ガチャガチャ …",
  each first letter in turn, from the US, Korea and Japan (`radar-v3/lib/sparks.js` `SEEDS`). The first
  reading, by eye: 260 completions for "how to make a", among them a butter squishy, a dumpling squishy,
  a crunchy squishy, a paper dragon puppet, a fidget trading board; Korea's box completes "말랑이" with
  "the next trend after it"; Japan's "手作り" with a paper squeeze. It is the makers' own craze list.
  Asking the box to fill a blank before a word ("… asmr") does not work (tried three ways).
- **A spark** (`sparksOf`): a thing the box did not offer under a seed on any earlier morning, offered on
  two different mornings, after the seed itself had three mornings of memory. The memory keeps the things
  named and the days, never a completion's own text. A seed most of whose questions went unanswered is
  not remembered that morning. **So the reader says nothing on its first three mornings.**
- **What happens to a spark.** Its name is asked on the marketplace; the picture's key is the stores'
  own agreement (`namePass`: the best seller whose title holds the name stands where a story's picture
  stands). Inside the band, quiet, the photos agreeing, and before the world (gate 5): a launch pick,
  graded like every launch. A name no listing holds is shown and is never a pick. A spark in Japanese
  is named by the open naming model and is **shown, never picked**: it has no picture of its own to
  hold a translation against, and a wrong translation would ask about another, real product. A spark in
  Korean waits (no model was shown to name a product from Korean).
- **Read and not connected: Bluesky.** Its open search answered (709 posts of a week for twelve seed
  words, 317 with a picture, every writer's follower count read): 58 posts by small writers had 30
  likes or more, 2 had as many likes as their writer has followers, **none had five times**. The jump
  the owner described does not happen there for these things, so it is not a door.
- **Its limits.** The box shows what people already type: a spark here is days after the first video,
  not before it. It has been read for one morning; no spark exists yet, and none has been graded.

## 🕰️ The history test: what it showed, and what it could not (5.12)

The owner, 5.12: "the hunter still has no graded candidate… find the way". A pick is graded only on its
day (the first: 18.12). A maker's shop dates every product it ever released, so the hunter's own reading
(picture, words, wow gate, the store asked by name and by picture) was made of the makers' PAST products
and the marketplace's answer today was to be their grade (`scripts/radar-v3/history-eval.mjs`, Actions →
"Radar V3 probe", run 47465213904; `tests/v3History.test.mjs`). A look back, never a sealed result.

- **What was read.** 15 shops (the three that resell among them, before they were taken out), 375 products with their release day; 83 refused by the hunter's own gates
  of words and price; 292 pictures read; 78 products asked about on the marketplace (16 or 15 of every
  age band from "this fortnight" to "over a year"), 3,734 listing photos read.
- **What the eye said.** For 10 of the 78 it found at least one listing that "surely shows the same
  object" (the `same` line), for 5 of them three and more.
- **What a person's eye said of those ten** (each product's picture beside the store's three nearest
  photos, the same day): **one is the product** (a shop's sticky notes, the factory's own goods, a day
  old). Two are things of its kind that look like it (bear-shaped mugs, a series of bunny blind boxes). Seven are other things: a hair
  clip against a carabiner and an eyelash curler, one pen against other pens, a wall planner against a
  diary, a fidget ring against a watch strap.
- **So the copy clock is not measured yet.** The eye's lines were set on 216 pairs where half showed the
  same object. In the wild a true copy is rare (here 1 product in 78), a product is held against forty
  listings and more, and a line that is wrong 2.7 times in 100 pairs is then wrong most of the times it
  fires. **A picture alone is a doubt, never a fact**: it can hold a pick back (`LOOKS_SOLD`,
  `LOOKS_SELLING`, the "nothing looks like it" of a pick before the first store) and it never makes
  one; a pick by name and picture needs the name's own listings to look like the product
  (`STORY.nameShare`). A door's record no longer counts a picture-only match (`NAME_SOLD`).
- **What it did show.** Of 68 products of eleven design houses (the shops that resell and the print
  shop left out; an earlier count here said 69 of ten), from this week's to over a year old, the
  marketplace's top answers for their names and kinds held **no true copy** that a person could see. A
  maker's new product is a candidate, not a signal: most designs are never copied, and the hunter's
  pick is the morning the first copies appear, not the morning the design does.
- **The wow gate against the copies:** nothing to say (one true copy in the sample).
- **Its controls.** Each product's listings were also read against another door's product (a control
  that cannot be a copy): 0 of 78 matched. That control is too easy, since the eye's mistakes are
  between things of one kind; the second reading holds each product against its nearest look-alike and
  keeps a pair's two readings (whole, centre) apart, so a stricter rule can be chosen from pairs a
  person marked.
- **Two small readings of the same run.** Google's own shopping box answers on the same public host
  (`ds=sh`: 7 of 8 names completed, and for a known squishy half of its completions are the shopping
  box's own, a store's name and "nearby" among them): an open door for what people type when they shop,
  read by gate 5 from the same day, as a hold-back only (above). And sixteen countries' answers for one name are not one answer asked
  sixteen times (16, 5, 7 and 5 different lists for four names), though they are far from independent.

### The second reading, with the harder control (5.12, run 47471983631)

The next 55 products of the same order (`EVAL_SKIP=78`), 2,793 listing photos, each product also held
against its nearest look-alike among the makers' own products, and each pair's two readings kept apart.

- **What the eye said.** At least one listing that "surely shows the same object" for 9 of the 55 (three
  and more for 3). The look-alike held against the same listings: 3 of 55 (three and more: 1). Another
  door's product: 0.
- **What a person's eye said of those nine.** **One is a true copy**: a design house's spoon rest shaped
  like a piece of pasta, released 476 days ago, sold today under other words by eight stores the eye
  counted (the three nearest photos are the object; the best-selling copy 1,151 orders in 30 days, at
  about a seventh of the maker's price). The name alone found it in one store; the picture found it.
  One more may be the product (a reseller's correction tape; not sure by eye). Seven are other things:
  a bottle opener against carabiners, a branch-shaped cork board against cork tiles, a grey block kitten
  against a black-and-white block cat, a plain notebook, a planner pad, a jar candle and a tree ornament
  against other notebooks, planners, candles and ornaments.
- **The four products the eye called "may be the same" and no more:** none is the product.
- **Two readings together: 133 products, 19 the eye was sure of, 2 true by a person's eye** (and one
  not sure). Among 113 products of eleven design houses: one true copy.
- **No line over this model's own readings separates them.** The true pairs read 0.80–0.83 whole and
  0.82–0.84 by the centre; pairs of different things reach 0.83 and 0.85. A higher line would lose the
  true copy and keep the bottle opener's carabiners. A stricter rule needs a second, different model to
  agree, and that is not measured yet. Until it is, the rule above stands: a picture alone holds back
  and never makes a pick.
- **The hunter's own verdicts on the 55:** no product past the wow bar read as a pick (25 past the bar:
  14 unclear, 4 known, 3 few orders, and one each "looks sold", "looks selling", many stores, incomplete).
  Two products UNDER the bar, which a real morning never asks about, read as picks: a plain lined
  notebook "early" and a jar candle with a name printed on it "before the first store". Both came from
  one shop that prints names on plain goods. All eleven of its products in the two readings were of that
  kind and none passed the wow bar, so the shop is no longer a door, and a made-to-order thing
  (`MADE_TO_ORDER`: personalized, custom name, monogrammed, engraved) is refused by its words.
- **The store did not understand most questions.** For 73 of the 133 products the marketplace answered
  nothing for the maker's own name of the thing ("unclear"): a maker names a product the way it sells
  it, not the way a store lists it. That is the hunter's weakest step on the makers' doors today.
- **The wow gate against the copies:** still nothing to say (two true copies in 133; AUC 0.647 of 31
  products over 60 days old, by the eye's own count, which is mostly wrong).
- **So, honestly:** the history test gave **no grade** for the hunter, twice. It showed where the eye
  is wrong, took four shops out, and found one real case of the thing the hunter is for, long after the
  fact (the product is 476 days old; when its copies first appeared was not measured).

### A second picture model, agreeing (5.12, run 47477814094, `eval-3.enc`)

The eye's mistakes are between things of one kind, so the question was whether a model that sees
differently tells a true copy from a look-alike (`scripts/radar-v3/eye-eval.mjs`, third reading).

- **What was read.** 48 stories: 30 makers' products (three a shop, each held against a wide answer of
  the store: its name's and its kind's best sellers, 30 listings) and 18 named by hand. 1,045 pairs read
  by the eye's own model (CLIP ViT-B/16); the 8 nearest of each wide answer also by DINOv2 (small and
  base, trained on pictures alone) and SigLIP. 173 pairs marked by a person's eye: 15 the same object,
  25 a variant of it, 133 other things (5 left out as unsure).
- **What it showed.** Of the 28 pairs the eye calls "surely the same" (0.77), 15 are (54%). DINOv2-small
  agreeing (the whole pictures at 0.435 or more) kept 14 of the 15 and 2 of the 13 others (88%); the
  eye's own centre-against-centre reading alone (0.779) kept 14 and 5 (74%). The makers' 30 products
  held one true copy (the pasta spoon rest of the history test) and the eye called hair clips, key tags
  and plush dog toys "the same" as a fidget toy and a flamingo at 0.77–0.79, which DINOv2 read at 0.3–0.4.
- **What it does not show yet.** The 15 true pairs are two products only (the spoon rest and a wish
  stick), and the line was chosen on the same pairs. It is a lead, not a rule: nothing in the hunter
  changes by it until a fresh sample with more truly copied products, read the same way, confirms it.

## 🔁 The replay: the hunter's box on the radar's own past mornings (5.12, run 47500164200)

A pick is graded only on its day, so the question was asked of history (`radar-v3/lib/replay.js`,
`scripts/radar-v3/replay-eval.mjs`, `tests/v3Replay.test.mjs`): on every past morning the radar's state
still holds, which objects would the box have named, and did they take off by the hunter's rule 2 within
7 and 14 days, against the simple ranking (the fastest-growing objects of the same band) and chance? A
morning sees only the listings first seen by then and their readings up to then; a window past the newest
reading is open, never graded early.

- **What the history holds.** The pool keeps a listing 21 days after it was last seen, so its oldest
  listings start on 16.11: six mornings can be replayed (23–28.11) and only the 7-day window has its
  readings (every 14-day window ends after 5.12, so it is open).
- **What it showed.** Of about 1,600 objects a morning, two or three were inside the hunter's band
  (3–40 stores, 50–800 orders, every refusal passed): a casual shoulder bag, a zircon ring and a water-drop
  pendant, plain goods. The box named nothing on any morning (no object had two families, one from
  outside the marketplace). The simple ranking and chance therefore chose the same three objects; none
  took off (the bag 795 → 889 orders, the ring 590 → 582, the pendant 468 → 476): 0 of 3 for both.
- **So.** The replay gives no grade to the box and no lead to anyone. The radar's pool is the
  marketplace's best-selling new listings, so the small object several new stores start to sell is
  almost never in it: the hunter's evidence has to come from its own doors (the makers, the stories,
  the sparks), read forward and graded on their day. What a replay cannot read is said with it: the
  market's quiet check and the world's reading were never kept per day, the pool lost every listing
  unseen for 21 days, a listing's price and title are its latest, and only the radar's own title vectors
  are used.

## 📒 The cohort book: every unsold name, every morning, graded by the stores that came (5.12)

The hunter's own picks are one or none a morning, so their record would take months to say anything.
The radar's unsold listings hold the stage before the market every morning: names that 3–40 different
stores started to list while nobody had bought them. The book (`radar-v3/lib/cohort.js`,
`tests/v3Cohort.test.mjs`, a step of every morning run) writes down every such name with the doors outside
the marketplace that named it that morning (creators in haul videos, new shop domains), the simple
ranking's 20 (the most new stores in the last week) and chance's 20, and grades each at 7 and 14 days by
the stores the radar first saw list it after the morning: the hunter's line (25 stores, from under 25) and
stores doubled. A window whose due day the radar has not read stays open; a name the radar no longer
holds is unread, never zero. Look only, in the hunter's encrypted state; the log prints counts.

- **The first morning (5.12, run 47500976961).** 767 names inside the band; 9 of them named by a door
  outside the marketplace (creators 4, new shop domains 6).
- **Written backwards over the two past mornings the history allows (27–28.11, 912 names, run
  47500976913; a look back).** 7 days later: stores doubled for 73 (8%); the simple ranking's 40 reached
  25 stores 15 times against chance's 1 (they started with the most stores), and doubled 2 times against
  chance's 5. Only 3 of the 912 names were named by a door outside (shop domains; creators none), so the
  hunter's idea had nothing to be graded on.
- **So.** The doors outside the marketplace and the marketplace's own first listings almost never name
  the same thing (about one name in a hundred). The book keeps writing that overlap every morning, so
  whether it draws stores earlier than the rest gets its first answer only from enough mornings, read
  forward.

## 🧭 The edge lab: a listing's neighbours against the simple ranking (5.12, run 47519338064)

The question (the owner, 5.12: "find the way, check it a million times, and only then connect"): the lab of
26–28.11 reordered each listing by its own order counts in about twenty ways and none beat the simple
ranking; the sealed duel shows the same. Reordering the same numbers cannot add what they do not hold, so
this asked whether information the simple ranking never reads does: the pace of the listing's neighbours —
the other listings of the same store, and the other listings sold under the same two-word name — read from
the radar's own pool and readings (`radar-v3/lib/edgeLab.js`, `scripts/radar-v3/edge-eval.mjs`,
`tests/v3EdgeLab.test.mjs`, a step of "Radar V3 probe"). Ten rules, each chosen on the earlier half of the
mornings and checked on the later half against the simple ranking, morning by morning. A look back.

- **3 days, +10% (13 mornings 19.11–1.12, about 1,500 listings a morning, base rate 2.8%).** The simple
  ranking's 20 a morning: 55% on the later half. The rule chosen on the earlier half (the ranking plus the
  store's pace) 54.3%, mornings 1 won, 2 lost, 4 tied. Every other rule lost on most mornings (the store's
  or the name's pace alone 17% and 8%; the ranking plus the name's pace 40.7%, 0 won, 7 lost).
- **7 days, +25% (9 mornings, base rate 2%).** The ranking 49%, the ranking plus the store's pace 49% (1–2–2);
  the rest lower.
- **The takeoff (10–300 orders doubling in 5 or 7 days).** About one listing in a thousand; no rule, the
  ranking included, picked more than one in a hundred.
- **So.** The neighbours add nothing the simple ranking does not already have: within days, what keeps
  growing is what is growing now, and the ranking reads that best. The radar's claim is the other one —
  naming a thing before its orders move — and only a lead measured in days (the cohort book, the Google
  race, the hunter's own picks) can show it; none has shown one yet.

## 🏁 The lead lab: who named the products that took off first (5.12, runs 47520497513 and 47520621784)

The edge lab answered which rule picks what keeps growing; the radar's claim is naming a thing before its
orders move. `radar-v3/lib/leadLab.js` (`tests/v3LeadLab.test.mjs`, run beside the edge lab) reads the radar's
own state, read only: a winner is a listing first read under a line of orders in 30 days that later crossed a
higher one; the simple ranking noticed it the first morning it stood in its top 20; each door upstream of the
orders named it the first day it named its name (3+ different stores listing it unsold, haul videos, new web
shops' names). The line set first was 100 → 300; because it found two winners, 100 → 200 and 30 → 100 were
read beside it, all three printed. A look back.

- **100 → 300.** 2 winners of 6,000 listings (about three weeks). The simple ranking had one of them in its
  top 11 days before it crossed. The doors named neither.
- **100 → 200.** 5 winners. The ranking had 4 in its top, 3 of them before they crossed (median 6 days
  before). The doors named none.
- **30 → 100.** No winner.
- **The doors' reach.** Of the pool's 4,333 names the stores door named 167, the creators 93, the new shops
  42, and no name a door named belonged to a winner.
- **So.** In the radar's own history the products that took off from small were seen first by their own
  orders (the simple ranking, days ahead), and the doors upstream of the orders named none of them. Two to
  five winners cannot settle it, so the cohort book keeps the question open forward; nothing here shows the
  radar ahead of anyone.

## 🏁 The early race: early AND right, against the simple ranking and chance, forward (from 5.12)

The labs above answered what keeps growing (the simple ranking, which reads the orders as they move) and
found no lead for the radar looking back. But a hit on a product the whole world already searches, or that
thousands of sellers already list, is worth little to someone who wants to be early. The radar's promise is
the other thing: early AND right. `radar-v3/lib/race.js` (pure) and `scripts/radar-v3/race.mjs` (the
runner's network), a step of every hunter morning after the cohort book (`tests/v3Race.test.mjs`), measure
exactly that, forward, every morning, for all three sides alike:

- **Three sides, five picks each, from the radar's own pool** (listings with 10+ orders in 30 days and a
  measured pace; holiday listings left out): the **simple ranking** (the fastest weekly pace, no checks),
  **the radar's way** (the same order among NEW listings only, first read under 100 orders, each kept only
  when it reads early; at most 15 names read a morning to find five; a morning it keeps none is a quiet
  morning), and **chance** (five of the pool in the day's hash order).
- **Every pick of every side is read the same way on the day it is written**, by the same name (the title's
  most specific two-word phrase among the pool's titles, `distinctPhrase`): the market (the store's listings
  for that name and Google's US suggestions: the radar's own unknown check, ≤ 2,000 listings, no buzz) and
  the world (Google's search box from the main radar's 13 countries, `worldVerdict`). A pick is **early** at
  the seal when the market read open and the world before the world; unread is never early.
- **Graded by the store's own 30-day orders, read by the item number** (`productdetail.get`, 20 a call): at
  7 days a takeoff (doubled), at 14 days the new products' own line (+50%). Only a reading on or after the due
  day grades; a pick unread 3 days past due is left out, never counted as a miss.
- **The rule, written here before the first sheet:** the radar's way leads only when, over the graded
  mornings, its early hits beat the simple ranking's early hits on more mornings than they lose, with a
  two-sided sign test p ≤ 0.05; a quiet morning counts as its zero, never skipped in its favour. Its raw hits
  against the ranking's raw hits are printed beside it, and every loss with them.
- **Look only.** Kept in the hunter's own encrypted state (`race` in `hunter.json`, sheets 60 days) and the
  sealed view; the log prints counts only, never a name or an item number. Nothing is sealed, posted or
  shown on the site. First grades at 7 days (about 12.12) and 14 days (about 19.12).
- **The first sheet (5.12, run 47525384503).** Pool 2,203 listings, 1,091 new. The radar's way read 15
  names and kept 1 early; of the simple ranking's five, 0 were early (every one already known to the market
  or the world); of chance's five, 1. From the next sheet the log also counts why each name read was or was
  not early (the market's reason, the world's, or unread), so a reading fault shows as unread.
- **🌍 Worldwide, not only AliExpress (added 5.12, before any world grade and before the second sheet; the
  owner: "again: worldwide, not only AliExpress").** A fourth side, **the doors outside the marketplace**:
  the names of the hunter's own doors seen in the last 7 days (the makers' and design houses' new products
  around the world, the press's stories in Japan, the sparks of YouTube's search box in the US, Korea and
  Japan), newest first, read the same way and kept only early (≤ 15 read). It has no item number, so it is
  graded by the world only. And **the world's own grade** for every pick read early at the seal, any side:
  at 7, 14 and 28 days Google's search box is read again from the same 13 countries, and the name **reached
  the world** when it completes it in 3 or more of them (the world gap's SPREADING line) — no marketplace in
  it at all; a name the world already knew is never counted. **The world rule, written before the first
  world grade:** a side leads in the world only when its early picks that reached the world beat the simple
  ranking's on more graded mornings than they lose, two-sided sign test p ≤ 0.05, a quiet morning counted as
  its zero; chance printed beside. First world grades about 12.12 (7 days), 19.12 (14) and 2.1.2027 (28).
  `HUNTER_RACE=0` turns the race off; the hunter's other passes are unchanged by it.
- **🔭 Version 2, from the sheet of 6.12 (before any grade was read; the rules above unchanged; the owner:
  "think and upgrade it to number one in the world").** The first sheet read 15 names to keep one early pick,
  so a morning would rarely decide. The radar's way and the doors now read up to 60 names each a morning,
  within a 15-minute budget (a sheet that runs out says so and keeps what it read); the world's 13 countries
  are asked only for a name whose market reads open (a name the market already knows is not early whatever
  the world says), and the world's reading asks Google's shopping box in the same 13 countries too (a name
  the world's stores already sell is not early, the hunter's own SHOP rule; the world's grade reads the
  search box only); and beside the rule, never instead of it, a pooled reading: all the radar's way's early
  hits over its graded picks against the ranking's (Fisher's exact test, one-sided), and the timing: each
  early hit of the radar's way and the first sheet whose ranking five held the same listing (the same
  morning, so many days later, or never). The race lab prints the same timing for the past mornings.
- **🚀 The fifth side, the ranking gated early (added 5.12 evening, before v2's first sheet and before any
  grade was read; every rule above unchanged; the owner: "find a verified plan that works now, a
  breakthrough, without harming anything").** Every sealed duel so far says the same: over a few days what
  grows now keeps growing — the existing radar's 3-day duel (since 26.11): the simple ranking 22/80, the
  radar's pick 20/79; Radar V2's 3-day sheets of 30.11–2.12: the ranking 20/31, V2 9/30 — and the products
  the radars refused as saturated mostly kept growing (V2's traps held 7 of 20). So this side stops fighting
  that order and rides it: **the simple ranking's own order over the whole pool** (any age, not only new
  listings), each name read the same way, **kept only when it reads early** (the market open, the world
  quiet), the first five, on its own reading clock (≤ 6 minutes from its first name, so the other four
  sides read exactly what they read before; a test pins it). **Its rule, written before its first sheet,
  the strict one:** it leads only when its hits — every one of them early — beat **ALL** of the simple
  ranking's hits, early or not, on more graded mornings than they lose, two-sided sign test p ≤ 0.05, a
  morning it kept nothing counted as its zero. Against the ranking's early hits alone it would win by
  construction (the ranking's early picks come first in its own order), so that weaker comparison is not
  its rule. Beside it: the pooled reading (Fisher, one-sided) and its mornings against the radar's way.
  A sheet written before the side existed never counts for or against it. A working-branch commit that says
  `[race-practice]` makes today's whole sheet again on the real pool and logs only its counts, kept nowhere
  (`HUNTER_RACE_PRACTICE`). Tests: `tests/v3RaceGated.test.mjs`.
- **⏱️ The 3-day line, beside the rules (added 5.12 evening, before any grade).** The existing radar's own
  duel line (+10% of the 30-day orders in 3 days), where the simple ranking is strongest, is now read and
  graded for every side three days after a sheet, so the first evidence comes on the third day (the first
  gated sheet, 6.12, on 9.12). It is printed beside the rules and never read as a lead: the race's rules stay
  at 7 and 14 days as written before the first sheet (`RACE.ruled`).

- **🔭 The sixth side, the lens council (added 5.12 evening, before any grade; the owner: "check how all the
  giants work, unite them into one method nobody thought of").** A worldwide check of how the giants find
  products (`docs/research/giants-lens-council.md`, sources there) found each reading one or two lenses and
  weighing them by hand, out of sight, every one publishing an accuracy it measured itself, and no product-trend
  tool that lets each lens forecast apart, grades each lens in public and lets only the sealed record set the
  weights. `radar-v3/lib/lenses.js`: every name of the pool gets a vote (1, 0, or null when unread) from six
  lenses — momentum (Amazon Movers & Shakers, FastMoss, Kalodata), microtest (Shein, Zara: a new listing whose
  first small sales keep coming), creators (Black Swan, Spate: the radar's haul videos in 14 days and the hunter's
  doors), sellers (Temu, Alibaba TMIC: the radar's own doors this week, stores listing unsold and new shops),
  open (Jungle Scout: ≤ 500 similar listings), firstSigns (Heuritech's first panel, Google: searched in 1–2 of
  the 13 countries); ads (Minea) is unread without the owner's Meta token. The council reads names in the order
  of the fusion (the pace times every voting lens's lift; until 5.12 evening, before its first sheet, the summed
  votes), keeps the early ones (up to ten) and names the five with the highest fusion;
  each lens's weight is its graded lift on the race's own picks (every pick of every side carries its votes; 1
  until 10 grades with and without; 0–3), only grades known that morning. Its rule is the strict one (its hits
  against ALL the ranking's hits, sign test p ≤ 0.05, at 7 and 14 days), on its own 6-minute clock. Tests:
  `tests/v3RaceCouncil.test.mjs`. **The white space from memory** (the same evening, a second check of Google
  Trends, Exploding Topics, TikTok Creative Center, Amazon's Product Opportunity Explorer, Particl, Trend Hunter,
  Stylumia, Similarweb and EDITED; each weighs its inputs by hand or out of sight): the practice sheet of 5.12
  read 60 names for the council and 55 were saturated, so the council now asks the radar's own market memory first
  (`saturation.json` by item and the window clock's `window.json` by phrase, read only, 7 days): a name the radar
  measured saturated or buzzing is skipped (counted in the log), one measured with ≤ 500 similar listings gets the
  `open` vote before today's reading, which replaces it. The line is the radar's own 2,000. The radar's memory
  covered 3 of those 60 names, so the hunter also remembers every name its race read (`rememberReads`: the market
  as read, 7 days, ≤ 4,000 names, never an unread market, never today's own readings, nothing from a practice sheet);
  from the next morning the council skips those too. On 5.12's real pool (practice run 47559563815, kept nowhere) the
  council read 60 names and found 2 early; with that morning's readings as memory it skips 78, reads 60 others and
  finds 7 early (kept 5). That counts early names reached, never hits. Every other side reads what it read before.
- **🎥 The seventh side, the creators' side (added 8.12, before its first sheet and before any grade; the owner:
  "כן תתחיל עם הכל בלי לשקר"; `race.js` `creators`, `tests/v3RaceCreators.test.mjs`).** Only names a creator's haul
  video showed in the last two weeks, or a door outside the marketplace named (the creators lens votes 1), in the
  simple ranking's order, read the same way and kept only early, up to twenty a morning (`creatorsK`), on its own
  6-minute clock. The giants lab (5.12) found a haul video lifted the 3-day hit share 2.4× on the history; this side
  measures that forward. Its rule, written before its first sheet: since it picks more than the ranking's five, it is
  judged by its SHARE of hits against the simple ranking's share of all its hits — more graded mornings won than lost
  (a morning where either side has nothing graded is left out), two-sided sign test p ≤ 0.05, and a higher pooled
  share; beside it the pooled Fisher reading. Look only; its first sheet is the morning of 9.12, first 7-day grades on 16.12.
- **🧱 The eighth side, durable (added 15.12, before its first sheet and before any grade; the owner: "the weak point,
  fix it from now, without lying"; `race.js` `durable`, `tests/v3RaceDurable.test.mjs`).** The lens council read 15/27 at
  +10% in 3 days and 0/12 doubled in 7: a jump from a tiny base is not growth that lasts. The council's rule is NOT
  changed (that would be choosing a rule after its results). A new side beside it: a base of 50+ orders in 30 days,
  rising in both windows (the week's pace and the last three days' pace above zero), named outside the store's own
  order count (the creators or sellers lens votes 1), never a name the memory knows; in the ranking's order, read the
  same way, kept only early, five a morning, on its own 6-minute clock. Its strict rule is the gated side's: it leads
  only when its hits beat ALL the simple ranking's hits on more graded mornings than they lose, sign test p ≤ 0.05.
  First sheet 16.12; first 7-day grades about 23.12. No other side reads anything different.

## 🏛️ The giants lab: the lenses united, on the radar's real history (5.12 evening, run 47565028848)

`radar-v3/lib/giantsLab.js`, a step of "Radar V3 probe" (`scripts/radar-v3/edge-eval.mjs`), read only, totals
only, `tests/v3GiantsLab.test.mjs`. Every lens that the radar's dated memory can replay (momentum, microtest, creators,
sellers, open) is united two ways and run against the simple ranking:
- the council, which sums the weighted votes;
- the fusion, which multiplies the pace by every voting lens's lift.

An empirical-Bayes pace runs beside them. The lifts are learned only from outcomes known by each morning, and the
verdict is read on the later half only. It was written before its first run.

Later half, against the ranking (mornings won-lost-tied):
- **Whole pool, 3 days +10%:** ranking 58.6%; fusion 57.9% (2-2-3); council 55.7%.
- **Whole pool, 7 days +25%:** ranking 49%; fusion 54% (2-0-3); council 52%.
- **Early names, 3 days +10%:** ranking 71.4%; fusion 71.4%; council 57.1%.
- **Early names, 7 days doubled:** every contender 1/25.

No contender leads by the rule. The fusion is the strongest combination, so the race's council took the fusion's
order before its first sheet (`lenses.js fusionScore`). A creator's haul video lifted the 3-day hit share 2.4× on
the whole pool. A look back, never a proof.

**The fusion and the summed votes together** (5.12 night, run 47569440640). Three ways were written before their run:
- **stack:** a logistic model learned each morning only from outcomes known by then;
- **blend:** the two orders averaged;
- **agree:** both orders' top first.

The verdict chooses one contender on the earlier half and grades only it on the later half. No combination leads the ranking. The stack did worse: 48.6% against 58.6% on the whole pool at 3 days, 0-6-1, p 0.031; three weeks are too few to learn the weights without fitting noise. The fusion stays the council's order. On history, the fastest pace among early names grew +10% in 3 days in 71.4% of picks against a 5.1% base rate. That is a look back, never a proof.

**📜 The guarantee lab** (5.12 night, `radar-v3/lib/guaranteeLab.js`, `tests/v3GuaranteeLab.test.mjs`, a step of "Radar V3 probe", run 47571775691). It tests conformal selection (Jin & Candès 2023):
- From the last 21 days of graded outcomes known that morning, Benjamini–Hochberg names only the listings whose share of misses is at most α in expectation. On a weak morning it names nothing.
- The levels 0.1, 0.2 and 0.3 were fixed before the run.

On the later half the promise broke on the whole pool at 3 days:
- α 0.1: 53.8% hits against 90% promised, p 0.001.
- α 0.2: 46.7% against 80%, p 0.004.
- α 0.3: a mean miss share of 47.3% against 30%.

It held on the early names on 7 picks only. A blind list of the same size did better everywhere. At 7 days the calibration was never ready.

A promise drawn from the past broke when the market moved. So it is not used in the radar; the forward sealed record decides.

**🎪 The campaign study** (5.12 night, `radar-v3/lib/campaign.js`, `scripts/radar-v3/campaign.mjs`, a step of every hunter morning, `tests/v3Campaign.test.mjs`; the owner: "a door that knows before Meta"). AliExpress's official affiliate API lists its own campaigns (`featuredpromo.get`). The dated "1207-1213 Gift Season" was listed on 5.12, two days before its start (probe run 47575443697).

- **What it follows:** each dated Bestsellers/Big Save campaign starting within a week, its first 10 pages. Top Brands is never followed (the brand rule).
- **Readings:** the store's 30-day orders by item number, once a morning, taken only by the morning run. A push reads and keeps nothing.
- **Twins:** each product is paired with an item the radar measures that is in no campaign list. The twin's size is within half to twice the product's, and it has the closest pace over the same two base mornings.
- **Grading:** the duel's lines, +10% in 3 days and +25% in 7.
- **Verdict:** pairs won against pairs lost, sign test p ≤ 0.05.

Its products already sell or carry brands, so it is never a find. It asks only whether the platform's plan predicts growth beyond the pace. First grades: 10.12 and 14.12.

**🔥 The ignition lab** (5.12 night, `radar-v3/lib/ignitionLab.js`, a step of "Radar V3 probe", run 47579430293, `tests/v3IgnitionLab.test.mjs`). It tests the claim "a small product that jumps from 10 to 300 orders in 48–72 hours at few stores was just cracked by a marketer".

- **The rule, written before the run:** a listing at ≤ 30 orders three days before that reaches ×3 and +20, with ≤ 3 stores for its name, measured against the ranking's same-count picks.
- **Result:** over 15 mornings, 10,456 small readings and not one such jump. The best was ×7, from a tiny base.
- **So:** the store's counts rise gradually. The jump is not a signal the radar can stand on.

**💸 The promotion-money study** (5.12 night, `radar-v3/lib/money.js`, `scripts/radar-v3/money.mjs`, a step of every hunter morning, `tests/v3Money.test.mjs`; probe `scripts/radar-v3/money-probe.mjs`; the owner: "from everything I wrote, the way above everyone"). Her text: whoever puts money into promotion decides what scales, so be before that money becomes sales. On AliExpress a seller pays the affiliates who promote a product (creators, coupon and cashback sites); the owner's own affiliate API returns that rate for every item.

- **What the probe found** (run 47582221524, one morning, no outcome read): the ordinary rate is the category's, never the seller's: 7% or 9%, one rate in every one of the 52 categories with 10+ read items (2,199 read). The seller's own choice is the platform's hot programme: 208 of the 2,199 pay a hot rate, from 8% to 90%.
- **Two tests, written after the probe and before any outcome:** `joined` (this morning a hot rate above the ordinary rate, none at the last reading in the 3 days before: the seller has just decided to pay more) and `more` (a hot rate above the ordinary rate). An item enters once.
- **Twins:** the same top category, the same morning, orders within half to twice, the closest pace by the radar's own readings; the twin pays no hot rate (for `joined`, on both readings). Items take their turn in an order seeded by the day; at most 200 pairs a test a morning.
- **Readings:** the race's whole pool by item number each morning (111 calls), only the morning run keeps the file (`money.enc`); a push reads a 400-item practice sample and keeps nothing.
- **Grading and verdict:** the duel's lines, +10% in 3 days and +25% in 7; pairs won against pairs lost, sign test p ≤ 0.05, printed raw either way.

It can say only whether the seller's promotion money predicts growth beyond the pace. First grades: 9.12 (3 days) and 13.12 (7 days), from the first sheet of 6.12.

## 🎯 The race lab: aiming the early pick on the radar's past mornings (5.12, run 47528311890)

`radar-v3/lib/raceLab.js` (`tests/v3RaceLab.test.mjs`, a step of the probe beside the edge and lead labs)
asks the race's question of the past, read only: among the names nobody has heard of yet, which rule finds
the ones that take off? Everything was written in the file before the run and none of it moved after: an
early name is a new listing (first read under 100 orders, 10+ now, a pace, no holiday) whose name at most 3
different stores of the radar's pool list by that morning — a **proxy** for the market check, which was not
read for the past and cannot be replayed; six rules (pace, the race's own; z; confirmed; speeding; low; a
learner trained each morning only on outcomes known then) pick five a morning; each is chosen on the earlier
half of the mornings and graded on the later half only, against the early names' own base rate (binomial)
and against the race's rule (sign test), at the race's lines.

- **7 days doubled, 9 mornings (19–27.11).** Of 330–580 early names a morning, 2 of 1,976 took off on the
  earlier half and 3 of 2,871 on the later (0.1%). The race's rule (the fastest pace among them) had 2 of
  20 on the earlier half and **1 of 25 on the later half (4%, against the early base 0.1%, p 0.026)**: it
  aims, far above a random early name. Every other rule picked the same listings or fewer hits; the
  learner had too little history to say anything (0 of 10). The simple ranking had 2 of 20 and then 0 of 25.
- **14 days +50%, 2 mornings (19–20.11).** The race's rule 2 of 5 on each (40%, against the early base
  3.6% and 2.6%); "confirmed" and "speeding" 3 of 5 on the one later morning; the simple ranking 2 of 5 and
  3 of 5. Two mornings decide nothing.
- **The timing (run 47530640303, the same mornings).** Of the race's rule's 3 hits at 7 days, the simple
  ranking's five held 1 the same morning and 2 a day or two later (median 1–2 days), none never; of its 4
  hits at 14 days, all 4 the same morning. So in the store's own orders, picking only the names nobody knows
  yet gains at most a day or two over the simple ranking on the same hits: the radar's way is the ranking
  with a filter, and its value is which products it names (unknown ones), not an earlier day.
- **So.** Among the names nobody knows yet, the fastest pace finds the ones that take off far more often
  than chance, and no rule tested sharpens it: the race keeps its rule. It is not shown ahead of the simple
  ranking: one hit against none on five later mornings, and the ranking ahead at 14 days. The proxy is
  weak (by it most of the ranking's picks were "early", where the real check on 5.12 read none of them so),
  and nine mornings with five takeoffs are too few; the race read forward with the real check decides.
- **Four more rules, written before their first reading (run 47535329426).** cheap (under the morning's
  median price in the radar's own sealed price record, never a later price), rated (the store's satisfaction
  share), young (the newest first reading) and kind-rate (the category's past takeoff share, learned only from
  outcomes known that morning). At 7 days every one of them named the same hits as pace (2 of 20, then 1 of
  25). At 14 days none beat pace on the earlier half, so pace stays; on the one later morning "confirmed" and
  "speeding" had 3 of 5 and one of those hits never reached the simple ranking's five — one morning, said as
  one, never a result.

## 🔤 A name for a product written about in Japanese (5.12)

A story from Japan (capsule toys, stationery, small goods) needs English store words before the
marketplace can be asked. On 4.12 four translation models could not name a product. On 5.12 the question
was asked fairly (`scripts/radar-v3/names-eval.mjs`, run 47457586727: 49 real titles from seven doors, 42
of them carrying the product's own name in brackets, the name handed to every model first).

- **What the reading showed, by eye.** The small instruction models invent: a jellyfish marker charm came
  back "clam sticker charm", "shiny crab marker charm", "glowing sea slug marker charm"; a frog jewelry
  box came back "kaleidoscope box" and "shiny rabbit jewelry box". The larger ones are better and take
  20 seconds and more a title on the runner. A small model trained only to translate between Japanese
  and English (LFM2-350M-ENJP-MT, open, on the runner's CPU, about one second a name) stayed with the
  words it was given: "the beautiful jellyfish, the marker charm", "a variety of mushrooms and
  hamsters… marker charm", "the walk-around frog jewelry box", "the snake cat".
- **So** (`NAMER`, `scripts/radar-v3/namer.mjs`): the hunter translates the product's own name (the
  bracketed part of the title; a tag such as "new product" or "encore" is not a name) and reads the
  translation as it reads an English title: grammar and a transliterated trade name dropped
  (`tidyName`), then the picture chooses its words.
- **A translated name is only a question.** It may say "not sold yet" only when the store's own answer
  for it holds three things of the story's kind (`kinOwn`); otherwise the story reads "unclear".
- **Korean and Chinese wait.** No model was shown to name a product from them, so nothing is asked.
- **Its limit.** One reading of 49 titles, judged by eye, not a score. A name that is only a character's
  or a series' own word (a transliteration) names nothing; such a story stays unclear.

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
launches from Japan measured on the marketplace gave two inside the band. The history test of 5.12 gave
no grade either: read by eye, the picture model's "same object" was right for one product in ten. The
replay of the radar's six past mornings gave none: the box named nothing, and the three plain objects
inside the band grew for no one. The edge lab gave none: a listing's store and kind, read beside its own
pace, tied the simple ranking at best. The lead lab gave none: of the 2–5 listings that took off from
small, the doors named none, and the simple ranking saw most of them days ahead. Only a
record of marked candidates that later took off can show it; the first grades are due on 18.12, and the
early race's first grades (early and right, against the simple ranking and chance) about 12.12.
