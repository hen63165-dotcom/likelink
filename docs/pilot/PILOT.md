# The pilot: 20 creators and merchants (prepared 17.12.2026, nothing sent)

The commercial track the owner asked for beside the proof track. Measures and bar are in
`src/lib/growth/pilot.js`, written before the first participant; they are never moved afterwards.

## How it works

1. `node scripts/pilot/codes.mjs 20` prints 20 codes and links (`https://likelink.ai/?cid=pl_…&utm_source=pilot`).
2. The owner gives each participant one link. Who holds which code is kept by her, outside this repository.
3. The code stays on the participant's device (`src/lib/attribution.js`, `ll_pilot`). Every later visit, product
   check, exit to the store, share or save carries it through the existing write policy: no new field and no new
   server door.
4. The report: `node scripts/pilot/report.mjs <export.json>` over an export of `marketplace:funnel`,
   `marketplace:clicks`, `marketplace:engagement` and `affiliate:earnings`.

## What is measured, and what is not

| Measure | Source | Note |
|---|---|---|
| Active codes | a visit, check or exit with the code | |
| Repeat use | active on 2+ different Israel days | the pilot's first question |
| Decisions | product checks and exits to the store | an exit is a click to the store, never a purchase |
| Shares and saves | engagement events | |
| Purchases and commission | AliExpress order report | `NOT_PER_PARTICIPANT`: AliExpress does not report which link led to an order; only the account total over the pilot's days |

Bar (written in advance): at least 8 of the 20 codes return on a second day, and at least one product check per
active code on average, within 28 days of the first visit. Below it the report says MISSED, with its numbers.

## The invitation (a draft for the owner's approval; nothing is sent without her yes)

> היי, אני בונה את LikeLink: כלי שבודק מוצר לפני שקונים או מוכרים אותו, אם השוק כבר רווי ואם המחיר באמת נמוך מהרגיל. אני מחפשת 20 יוצרות וסוחרים שינסו אותו חודש, בחינם, ויגידו לי מה עובד ומה לא. זה הקישור האישי שלך: <קישור>. אין התחייבות ואין תשלום.

## Limits

- 20 participants measure use, not significance; nothing here proves the radar's forecasts.
- The privacy page names the pilot code (cookies, browser storage). Legal version 2026-12-18 carries it, bumped
  together with the server's update so acceptance on the live server stays in step.
