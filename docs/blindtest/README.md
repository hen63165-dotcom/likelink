# The blind-test vote (`/blindtest`, `/en/blindtest`)

A side project of its own (the owner, 1.12.2026: a real, clean check of demand and interest in Hebrew and
English, without hype and without getting ahead of the proof). It touches nothing of the radar, Radar V2,
their data or the freeze dates (`docs/radar-v2/FREEZE.md`).

## What it is

- A static page in Hebrew (`public/blindtest.html`) and English (`public/en/blindtest.html`), one script
  (`public/blindtest.js`) and one sheet (`public/blindtest.css`), under the same strict security policy as
  `/v2` (`vercel.json`, rule `/(blindtest|en/blindtest)`).
- The question is the sealed blind test's own (`src/lib/growth/radarVersus.js` `VERSUS_PROTOCOL`: 30 mornings,
  29.11–28.12.2026, read once on 29.12): the radar's pick against the simple ranking, 20 picks a side every
  morning from one public sample of up to 400 listings, a hit at +10% in 3 days or +25% in 7.
- Three answers: the radar wins / the simple ranking wins / a tie. How the vote is settled on 29.12 (printed on
  the page): the radar wins with more mornings won than lost at both 3 and 7 days and a two-sided sign test
  p ≤ 0.05 in both (the sealed rule); the simple ranking wins by the same rule in its favour; anything else is a
  tie. This reads the published report; it changes nothing of the test.
- The vote is open through 28.12 (Israel day); from 29.12 the page shows the tally and the Telegram link.

## The server

`/api/store?mode=blindtest` (`api/_utils/blindTestHandler.mjs`, pure core `blindtest/core.js`), dispatched
from the existing `api/store.mjs` (no new function):

| op | what |
| --- | --- |
| `GET tally` | `{ open, total, counts, pct }`, counts only |
| `POST vote` | one vote per browser (a random 32-hex id kept in the browser; the server keeps 24 hex of its SHA-256), a 1.2 s human pause, a hidden honeypot field; answers the tally right away |
| `POST after` | the early-access tick and the optional next-round line, voters only; a line with a link, an e-mail, a phone number or over 12 words is refused |
| `POST event` | raw counters per Israel day: views (first visits apart, with the source and language), shares per network, Telegram clicks, clicks on the sealed rules |

Three server-only kv keys, nothing else: `blindtest:votes`, `blindtest:events`, `blindtest:notes`. Every write
is a compare-and-swap on the row's `updated_at`; a failed read never writes. Robots, scraping tools, foreign
pages and calls without a page are refused; the rate limit is in memory per IP (the IP is never stored).
Tests: `tests/blindTest.test.mjs`.

## Going live

The page goes live with the Vercel deploy of `main`. The server door goes live only after the `api` Edge loader
is re-pinned to the merge commit (`node scripts/edge/build.mjs` is already run on the branch; deploy the loader,
then probe `GET /api/store?mode=blindtest&op=tally` with `Origin: https://likelink2.vercel.app`).

## The owner's raw numbers

Read with SQL from the three keys and summed by `statsOf` (`blindtest/core.js`): visits, first visits, votes,
the split, votes per language, source and day, the vote rate (votes per first visit), early-access ticks, the
next-round lines, shares per network, Telegram clicks and clicks on the sealed rules. Raw counts, no target.

## Share pictures

`public/blindtest-og-he.png`, `public/blindtest-og-en.png` (1200×630), drawn by `node scripts/blindtest/og.mjs`.

## Three texts for groups and networks

The owner posts them herself, after reading each group's rules (many forbid self-promotion).

**Hebrew**

1. אני מריצה ניסוי פתוח: אלגוריתם שבוחר כל בוקר מוצרים שההזמנות שלהם צפויות לעלות, מול דירוג פשוט לפי קצב. 30 בקרים, החוקים נחתמו מראש בביטקוין, והדוח הגולמי יוצא ב־29.12, גם אם האלגוריתם מפסיד. מה את/ה צופה? https://likelink2.vercel.app/blindtest
2. שאלה לאנשי איקומרס: מה יזהה טוב יותר מוצרים שעומדים לזנק, אלגוריתם או דירוג פשוט לפי קצב ההזמנות? מבחן עיוור רץ עכשיו, 30 בקרים, ותוצאה גולמית ב־29.12. אפשר להמר ולבדוק אחר כך: https://likelink2.vercel.app/blindtest
3. בניתי כלי שמנסה לזהות מוצרים כשהם רק מתחילים לרוץ. במקום לספר כמה הוא טוב, נעלתי מראש את חוקי המבחן בחותמת זמן של ביטקוין, ואפרסם את התוצאה ב־29.12 כמו שהיא. מוזמנים להמר ולהציע נישה לבדיקה: https://likelink2.vercel.app/blindtest

**English**

1. I'm running an open experiment: an algorithm that picks, every morning, products whose orders are set to grow, against a simple ranking by pace. 30 mornings, the rules sealed in advance in Bitcoin, and the raw report on 29 December, a loss for the algorithm included. What's your call? https://likelink2.vercel.app/en/blindtest
2. A question for e-commerce people: which spots products about to take off better, an algorithm or a simple ranking by order pace? A blind test is running now, 30 mornings, with the raw result on 29 December. Place your bet and check it later: https://likelink2.vercel.app/en/blindtest
3. I built a tool that tries to spot products as they start to run. Instead of telling you how good it is, I locked the test's rules in advance with a Bitcoin timestamp, and I'll publish the result on 29 December exactly as it comes out. Place a bet and suggest a niche to test: https://likelink2.vercel.app/en/blindtest
