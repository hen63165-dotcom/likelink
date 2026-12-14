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

## Integrity, the way back and the restore drill (14.12)

What every run now checks before it writes anything:
- **The input is whole.** `items.json` and `prices.json` must both be there and readable, and hold at least one
  day. One missing or cut file stops the run (`radar_state_partial:<file>`, `radar_state_empty`): a partial input
  is never kept as a day.
- **Every month the index promises**, also the months that left the radar's own window. A month is verified by
  GitHub's SHA-256 against the fingerprint the index recorded when the file was written (`index.files`), with no
  download; a month written before fingerprints were recorded is opened whole once and checked day by day
  (`brokenPromises`). Gone → `kept_month_missing`, another file under the same name → `kept_month_changed`.
- **The calendar.** `coverage().missingDays` lists every calendar day between the first and the last day kept
  that no file holds. A gap is said as a gap, never as a zero.
- **The way back.** The file a run replaces is uploaded first as `<month>.prev.enc` / `index.prev.enc`, then the
  new month, then the index. A run that stops midway leaves both copies.

**The serving copy is published whole or not at all** (`memory/lib/serve.js` `SLOTS`). The 64 groups live in two
slots (`memory:serve:a:NN`, `memory:serve:b:NN`). The morning run asks which slot is served (`op=memory-state`),
writes the new copy into the other one, and sends `activate` with a fingerprint per group; the server reads all 64
back, compares fingerprints and the total, and only then moves the index in one write. A failed publish leaves
readers on the previous copy with its own date; the slot served before stays whole as the previous version. A
group that cannot be read answers `memory_group_unavailable` (503), never NOT_IN_MEMORY.

**The restore drill** (`node scripts/memory/run.mjs drill <empty folder>`, a step of every "Product memory" run):
read only, in a separate folder, from nothing: the index, every month, every day's fingerprint, the reading
counts, the calendar, the serving rows and 25 sample passports. It uploads nothing and calls no API.

### Rolling back
Never delete the `product-memory` release, and never treat deleting it as a rollback. To go back one write: download
`<month>.prev.enc` and `index.prev.enc`, check them with the drill's steps, and upload them under the main names.
The serving copy goes back by publishing again from the release (the previous slot is still whole meanwhile).

### Changing the key later (a plan only; nothing is rotated today)
The files open with `MEMORY_KEY`, else `AUTOPILOT_SECRET`. A rotation is done only by the owner's decision:
1. Add the NEW secret under a new name (`MEMORY_KEY_NEXT`); the old one stays.
2. One hand-started run opens every file with the old key, runs the drill, re-seals every month and the index
   with the new key into a work folder, opens them again with the new key and compares each day's fingerprint.
3. The old files are uploaded as `.prev.enc` copies (they still open with the old key), then the new ones.
4. The drill runs with the new key. Only then `MEMORY_KEY` is set to the new value; `MEMORY_KEY_NEXT` is removed.
5. Way back at any step: the `.prev.enc` files and the old secret, which is not deleted for 30 days.
If `AUTOPILOT_SECRET` is ever changed without `MEMORY_KEY` being set first, the memory files stop opening: set
`MEMORY_KEY` to today's `AUTOPILOT_SECRET` value before any such change.

### Not done yet
A second, independent home for the memory files (the radars' three state files have one in the `ops-mirror`
bucket; the memory's own files are only on the GitHub release, with their `.prev` copies beside them).
