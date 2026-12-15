# The two weaknesses: a plan written before the results (15.12.2026)

The owner, 15.12: "two central weaknesses: dependence on sources that are not always available, and no proof of
the forecasting edge … the day we can show consistently that the radar spots opportunities earlier than the simple
ranking, with high reliability and independent measurement, matters more than twenty new features."

This file is a proposal. It changes nothing before 29.12.2026 (the freeze, `docs/radar-v2/FREEZE.md`) and nothing
after it without her yes. It is written before the blind test's result so the bars below cannot be chosen after
seeing it. It adds to the pinned upgrade rule (`docs/radar/UPGRADE-RULE.md`) and never replaces it.

## Where it stands, read 15.12 08:30 UTC from the live board (`kv radar:board`)

Sealed daily duel, the same pool and the same lines for every side:

| Horizon | Protocol's leader | "Growth beyond the noise" | Simple ranking | Random | Leader vs ranking (won-lost-tied) |
|---|---|---|---|---|---|
| 3 days (+10%) | 20.9% (48/230) | 25.3% (63/249) | 24.6% (71/289) | 2.4% | 0-2-10 |
| 7 days (+25%) | 22.8% (29/127) | 22.9% (33/144) | 23.4% (43/184) | 0.5% | 0-0-7 |

Every rule is about ten times better than chance. None is ahead of the simple ranking. Nothing here proves an edge.

Source health over the last 30 runs (`board.sourceHealth`): 14 of 15 sources answer validly at 97% or more, 7
runs a week. The news door (GDELT) answers 16.5%. The store's API is the one source of order counts.

## Weakness 1: the forecasting edge

Reordering the store's own counts has reached its ceiling (the lab, 26–28.11; the giants lab, 5.12; the money
duel, 7.12). An edge can only come from information the simple ranking lacks. So, after 29.12 and her yes:

1. The pinned upgrade rule runs once on the board of 29.12. Its answer is a proposal she approves or not.
2. A new contender enters only as a **shadow side** of the sealed duel: sealed every morning beside the others,
   chosen by a rule written in its own commit before its first sheet, never tuned on its grades.
3. It is **proven** only when, against the simple ranking, BOTH at 3 and 7 days: more mornings won than lost,
   two-sided sign test p ≤ 0.05, a higher hit share, and a one-sided Fisher test over all picks p ≤ 0.05.
   An unread pick is listed, never dropped. A failed contender is published as failed.
4. At most two shadow contenders at a time, so the record is not a search over many rules.
5. Size, said in advance: at a 24% base rate a 3-point edge needs hundreds of mornings to show; only an edge of
   about 8 points or more can be proven within 60 mornings. A small edge is reported as "in test", never as a lead.
6. Candidates (each needs its own written rule first): the promotion money a seller commits (`money.js`, sealed
   since 8.12), the platform's dated campaigns (`campaign.js`), and the early race's sides (`race.js`). Their own
   records decide which one enters; none enters on its idea alone.

## Weakness 2: the sources

1. **Reliable** is defined in advance: ≥ 95% valid answers over the last 14 runs, and a valid answer in the last
   30 hours. Below it, the source is named on the control centre as degraded, never silently counted.
2. **News**: the hunter already reads 18 trade-press feeds (`launch.js PRESS_FEEDS`, 18 of 24 answered on
   9.12). After 29.12, propose them as the second news door of the main radar, read beside GDELT, each phrase's
   first day taken from whichever door named it first. Shown per door, never blended.
3. **Order counts**: a second official door needs her free sign-up (eBay's Marketing API, beta; Google's Trends
   API, by application). Nothing is built until she signs up. Until then the dependence is said plainly: one
   marketplace, shipped to Israel.
4. **Running place**: the radars run on GitHub's runners and their memory is copied hourly to a second place
   (`ops-mirror`). A second place to run them (her Google Cloud project `likelink-radar`) waits for after 29.12
   and her yes.

## What this plan never does

Change a sealed sheet, a grade, a line or a date; move the blind test; call a contender ahead before its rule
says so; add a paid source without her yes; read a source against its terms or robots.txt.
