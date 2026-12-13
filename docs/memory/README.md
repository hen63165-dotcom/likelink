# The product memory (14.12.2026)

**The gap it closes.** The radar keeps each item's 30-day orders and its shekel price only for a window: its
engine prunes old readings, so a product's history was gone after weeks. Nothing held one long history per product.

**What it is.** Every morning's readings of every item the radar reads — the store's 30-day order count and the
shekel "from" price — appended to one private file a month and never pruned. `memory/lib/memory.js` (pure),
`memory/lib/vault.js` (the file format), `scripts/memory/run.mjs` (the guarded run), Actions → "Product memory"
(after the hunter's morning run on main, a daily fallback at 11:41 UTC, and by hand).

**Rules** (each tested, `tests/productMemory.test.mjs`):
- Read only on the radar's state; it writes only its own `product-memory` release; no radar loads it.
- Append only. A (day, item) value once written never changes; a late reading may be added; a differing later
  value is dropped and counted. An index of every day's count and SHA-256 is checked before every write.
- A file that exists is never treated as absent: an unreadable kept file stops the run, and the release must be
  as it was read before the upload.
- Private: gzip + AES-256-GCM, key stretched by scrypt (`MEMORY_KEY`, else the machine secret). Logs print counts.
- Identity is the store's item number. Nothing is merged across listings until Product DNA passes its gate.
- "First seen" is the radar's first reading, never the product's first day in the world.
- A missing reading stays missing; a measured zero is kept as zero.

**The passport.** `passportOf(shards, id)`: first and last day read, days read and unread, every order and price
reading, the low / high / usual price, the method version and the limits. Facts only: no score, no forecast.
`node scripts/memory/run.mjs passport <dir> <item>` writes it to a file and logs counts.

**Honest limits.**
- The memory starts with what the radar's state still held on its first run; earlier days are gone.
- "Over years" is a property of the rule (nothing is pruned), proven only as time passes. Today it holds weeks.
- AliExpress only. One listing, not one product across sellers and stores.
- Through the API it serves one listing at a time (below). It is on no page of the site.
- If the encryption key is lost the files cannot be opened. Rotating `AUTOPILOT_SECRET` without setting
  `MEMORY_KEY` to the old value first would do that.

## Through the API (14.12)

`GET /api/keys/passport?item=<AliExpress item number or item link>` with `Authorization: Bearer llf_…` (the free
check key of `/keys`; a passport counts toward the key's 50 a day and asks the store nothing).

How it gets there: after the files are kept, the morning run opens every month, makes one compact row per listing
(`memory/lib/serve.js`) and sends the 64 groups to the machine door `mode=keys&op=memory-put` (machine secret only;
anyone else gets the unknown-address answer). The server checks every row, writes each group to the server-only key
store (`memory:serve:00` … `63`, `memory:serve:index`), reads it back, and writes the index last.

What the answer carries: the first and last day THE RADAR read the listing, days read, the shekel price (low, high,
usual, last, with their count), and for demand only the state at the last reading (BUYERS / FEW / ZERO) and the
change between the first and last reading. Order counts never leave the server. Every field has its kind and
measurement status; `limitations` says what the passport is not. A listing the radar never read answers
`NOT_IN_MEMORY`, which says nothing about the product.

## What "connected" means today, exactly

- Connected: the radar's state → the memory (every morning, by itself) → the API (one listing, with a key).
- NOT connected, on purpose: the forecasting engines. Radar 1 and Radar 2 are frozen until 29.12.2026, and the
  hunter's sealed race must not change mid-test, so nothing of them reads the memory. Wiring it in is a decision
  for after 29.12, by the pinned upgrade rule.
- The numbers: on 14.12 the memory held 867,164 READINGS over 38 days. That is not 867,164 products; the count
  of distinct listings is printed by the serving step ("N listings in 64 groups").
