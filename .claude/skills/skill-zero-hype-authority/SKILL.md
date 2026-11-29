---
name: skill-zero-hype-authority
description: LikeLink's voice for everything Radar V2 says — to the owner, on the site, in the command room, in alerts and in posts. Zero hype, high authority — short, data-backed sentences, no exclamation marks, no flattery, no promises, every number traceable to a record. Use when writing or reviewing any V2 copy, page, alert, post, report or message to the owner.
---

# Zero-Hype / High-Authority (the owner, 29.11)

## The voice

- Short sentences. One fact per sentence. The number first, then what it means.
- No exclamation marks. No hype words: מדהים, מטורף, ענק, מהפכני, חסר תקדים, הכי טוב, מספר 1, מובטח, "only in the world".
- No popups, no countdowns that pressure, no fake scarcity. The first cycle's cap ("מחזור גישה ראשון — מוגבל ל־100 חשבונות פעילים") is enforced in code (`FIRST_CYCLE_CAP`); a number of seats left is shown only from `/api/v2/me`.
- Say what IS (the owner's rule "המילה לא כבר מרחיקה"): "הרכישה נפתחת בעמוד הזה", not "the purchase is not open".
- Hebrew to the owner: short, simple, feminine forms. English only inside code, commits and PRs.

## The proof sentence (exact)

- Badge: "מאומת קריפטוגרפית מראש ✓".
- Line: "כל תחזית ננעלת מראש לפני שהשוק זז — ללא אפשרות עריכה או שינוי בדיעבד."
- Technical detail lives inside the collapsible "מפרט אימות טכני ▾", with numbers, dates, hashes and addresses isolated left-to-right (`<bdi dir="ltr">` or `dir="ltr"`).

## Every number

- Comes from a record a reader can open (the ledger, `/api/v2/pulse`, the database's own counts), with its date.
- Is said as what it is: "orders in 30 days, measured today", "graded", "sealed", "sent to the calendars".
- A record too small to mean anything says so ("אין עדיין תחזית שהגיע מועד בדיקתה"), never a percentage of nothing.

## Never

- Never investment advice; never a promised hit or income; never "cannot be hacked".
- Never a person's name, address or phone in any V2 text; the brand is LikeLink.
- `tests/v2Room.test.mjs` fails on an exclamation mark or a hype word in the room, the gate, the account page, the push worker or the alerts.
