---
name: growth-distributor
description: Radar V2's ₪0 distribution and its closed-loop measurement — the feed's posts to the site, Atom/WebSub, Telegram, the brand webhook, Bluesky, Mastodon, Threads and YouTube Shorts; IndexNow and the proof pages for search and answer engines (GEO); the per-post, per-channel funnel (click → passkey sign-up → paid plan in shekels); and the bandit that learns wording from that funnel. Use before adding a channel, changing a post's wording or its link, touching robots.txt / llms.txt / the sitemaps / JSON-LD for V2, or when the owner asks for traffic, "GEO", "AI search", Shorts or "which channel brings subscribers".
---

# Growth distributor (Radar V2)

## What goes out (and nothing else)

- Only V2's own records: a sealed day (claims count, the SHA-256 root, signature, Bitcoin timestamps) and a graded horizon (hits per contender, misses included). Never a pick before its reveal, never a source, a weight, a threshold or how a pick is made (`radar-v2/edge/public.js` `FORBIDDEN`).
- Voice: `skill-zero-hype-authority`. No exclamation mark, no promise, every number traceable to a proof page.
- Never on Saturday or on Friday from 15:00, Israel time (`feed.js` `quietNow`; the Shorts workflow asks the same).

## The channels

| Channel | How it publishes | Needs |
| --- | --- | --- |
| Site feed, Atom | `/api/v2/feed`, `/api/v2/feed.xml` (+ WebSub hub ping) | nothing |
| Telegram | brand bot (`BRAND_TELEGRAM_BOT`, `BRAND_TELEGRAM_CHAT`) | the two secrets |
| Webhook | `BRAND_WEBHOOK_URL` | the secret |
| Bluesky / Mastodon / Threads | `radar-v2/edge/channels.js` `sendTo` | her details in /admin → "חיבורי ערוצים" (checked read-only, sealed AES-256-GCM in `v2_config` `channels`) |
| External UGC provider (slot) | none: the key is kept sealed and locked (`saved_locked`) until her approval of the cost, `PAID_GENERATION=enabled` and a reviewed integration | her key in /admin |
| YouTube Shorts | `scripts/radar-v2/shorts.mjs` on Actions (render 1080×1920 12 s, `videos.insert`) | OAuth client + refresh token in /admin, in a Google Cloud project separate from V1's `YOUTUBE_API_KEY` (V1's daily quota must stay V1's) |

- **No link in a post's body** (the owner, 29.11: a link or a UTM in the body costs reach and gets posts removed). Bluesky, Mastodon and Threads get the post without it and the counted link as the first reply (`channels.js postThenLink`); Telegram gets a button under the post (`feed.js telegramBody`); the site feed and Atom keep the link (they are the site's own pages). Every cold post ends with a trigger word for the comments, never a limit or a user manual.
- The daily creative package (reel, carousel, posts) and its approval queue: skill `viral-creative-engine`. Its clean counted links are `https://likelink2.vercel.app/l/<post>.<code>` (no query string), counted like the feed's.
- Every channel gets its own counted link: `/api/v2/f/<post>?c=<channel>` → a person's click is recorded (`v2_feed_step`), the first-party cookie `ll2_src=<post>.<channel>` (Path=/api/v2, 30 days, no person) is set, and the visitor lands on `/proof/<post>`.
- A channel without details is recorded as `<channel>_not_connected`, never as sent. PUBLISHED only with the service's own id.
- YouTube facts: `videos.insert` costs 1,600 of the free 10,000 daily units (about 6 uploads a day, not 100), and a project that has not passed YouTube's API audit uploads as private until the audit is approved.

## Search and answer engines (GEO)

- `/proof/seal-YYYYMMDD`, `/proof/grade-YYYYMMDD-hN`: rendered by `radar-v2/edge/geo.js` from commitments and results (the answer, the verified number and the SHA-256 in the first screen; Dataset + FAQPage JSON-LD that repeats only the visible words), then saved as the site's own static files. Supabase answers a function's HTML (and XML) as `text/plain`, so the function is never the page's host: Actions → "Radar V2 pages" (after every V2 run and every six hours, main only; `scripts/radar-v2/pages.mjs`) reads and checks every page, keeps them on the branch `ops/proof` (a normal commit, only on a change) and dispatches the GitHub Pages deploy, which copies them into the mirror; `vercel.json` serves `/proof/:id` and `/sitemap-v2.xml` from there as `text/html` and XML. A failed read writes nothing (`tests/v2Pages.test.mjs`).
- English: `/en` (static, LTR) and `/en/proof/<id>` (the same proofs in English, saved as `proof/en/<id>.html`, served from
  github.io by `vercel.json`); both languages are in `/sitemap-v2.xml` with `hreflang` alternates.
- Machines: `/.well-known/likelink-proof.json` (the manifest), `/.well-known/likelink-proof.openapi.json` (OpenAPI 3.1 of the
  public verification routes), `/api/v2/release`; all linked from `llms.txt` and open in `robots.txt`.
- `/sitemap-v2.xml` (the function's sitemap, saved with the pages), IndexNow (key file `public/1caa053a0d899c42b9c92e13e7a7cc2c.txt`) pinged by the feed for every new seal or grade, WebSub for the Atom feed.
- `public/robots.txt` opens `/`, `/v2`, `/proof/`, `/api/v2/feed.xml`, `/api/v2/verify/` to every search and AI crawler (OAI-SearchBot, ChatGPT-User, Googlebot, PerplexityBot, ClaudeBot, …) and keeps `/admin` and the rest of `/api/` closed. `public/llms.txt` carries V2's facts, no mechanism.

## The funnel and the bandit

- `v2_growth_events` (append only): click / signup / paid per post and channel; `v2_growth_posts` keeps the counters and `revenue` (₪).
- A post's value: click 1, sign-up 25, each shekel 0.2 (`feed.js` `POST_VALUE`). Thompson sampling chooses wording by value per post; a wording promoted by the governed loop (`skill-model-evolver`) is used 4 times in 5.
- Channels are free, so every connected channel gets every post; the per-channel funnel in /admin says which channels bring paying subscribers.

## Never

- Never a post built from anything but V2's own records; never a product named before its reveal; never an amount of money in a public file or a commit.
- Never a new top-level `api/` file (Vercel's 12 functions); never V1's 86 pinned files; never a token in a log.

## Learned

The weekly workflow writes what the governed loop decided into `LEARNED.md` beside this file.
