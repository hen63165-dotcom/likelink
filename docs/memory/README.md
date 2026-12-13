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
- It is not served by any API or page yet; the passport is a function and a command.
- If the encryption key is lost the files cannot be opened. Rotating `AUTOPILOT_SECRET` without setting
  `MEMORY_KEY` to the old value first would do that.
