---
name: viral-creative-engine
description: Radar V2's creative factory — the daily package (a 9:16 reel with a natural Hebrew voice and big RTL captions, a six-slide carousel, short posts per channel) made only from verified public records, its quality gate, the approval queue in /admin, approval-gated auto-publish, clean counted links, versioned templates that the bandit and the governed loop promote or roll back on the real funnel, and the audit of every older content path. Use before making or changing any reel, carousel, post, caption, hook, template, trigger word or link for LikeLink / Radar V2, when the owner asks for "תוכן", "ריל", "קרוסלה", "פוסט", "ויראלי", "UGC", "משפיענים", "תור אישור", or when a package fails its gate.
---

# Viral creative engine (Radar V2)

The factory never depends on a conversation, an old design or a seller's video: every day it can make a
package from the radar's own sealed records, which exist every day. Nothing it makes is published before
the owner approves it.

## The laws (binding, from CLAUDE.md)

- **Zero leakage.** A package says only commitments and graded results: the day's SHA-256 root (as
  `xxxxxxxx…xxxx`), the signature, the Bitcoin block, how many forecasts are open and when the first is graded,
  hits and misses. Never how a forecast is made, an open call's name, a weight, a threshold, a source, a key.
  The gate's `LEAK` words are the function's own `FORBIDDEN` (a test keeps them equal).
- **True only.** Every number and date in every text is traced to the facts (`factWhitelist`); a future date
  only when it is a scheduled grading day; the hash shown must be the root the renderer recomputed and the
  function re-reads on ingest (`subjectHolds`).
- **₪0.** Voice: the owner's own voice, cloned (the owner, 30.11: "she says Bitcoin wrong, it sounds unnatural;
  clone my voice"): Chatterbox Multilingual (MIT, open weights, its own inaudible watermark) on the runner with her
  sample as `--ref` (`scripts/media/voice/speak.py`: Dicta's Hebrew vowels, three takes a line, kept only when
  ivrit.ai's Hebrew speech recognition hears exactly the line). Her sample is never in the repository or public in
  the clear: `scripts/radar-v2/voice.mjs` encrypts it to an X25519 key (ECIES), and the sealed bytes live in Supabase
  Vault as `v2_owner_voice` (her private database; the owner, 30.11: "if it is encrypted and protected, I approve"),
  read only by the service role through `v2_owner_voice()` (`radar-v2/supabase/v2_voice.sql`) and the function's
  machine door `/api/v2/creative/voice` (cron auth, 404 otherwise); never in the repository or a public file, even
  sealed (a push of the sealed file was refused as a privacy leak, rightly). The private half is sealed with V2's
  machine key (`voice-key.enc` on the `v2-voice` pre-release, made once by Actions → "Radar V2 voice key", never
  replaced); only the creative runner opens the sample, into its temp folder, deleted after the voice step, and her
  voice is never cloned unchanged: `voice.json` style `disguised` moves pitch and formants together (`DISGUISE`,
  4–15%) before the model hears it; `model` is the open model's own voice. Her cloned lines never reach a release
  except inside the reel. "קריינות: קול ממוחשב" stays on a cloned voice.
  Without her sample, or when a line fails the read-back: edge-tts `he-IL-HilaNeural` at its natural pace (+0%, faster
  only to fit 20 s). Every voice reads `sayAs` of the line (dates as words, 2–10 in the noun's gender, "ביטקוין" with
  its vowels); the captions and posts never change. Frames: Chromium (Playwright) in RTL with the site's Heebo; the
  reel's text keeps out of a story's covered edges (top 250 px, bottom 340 px).
  Video: FFmpeg on a GitHub runner. A paid provider is never called (the `ugc` slot in /admin stays locked:
  `saved_locked`, see below).
- **No music made or added** (the owner, 27.11). The reel carries the voice only. Shorts: voice only. Reels and
  TikTok: the trending sound is picked in the app at posting time (the package's `sound` line says how).
- **Shabbat.** Nothing is rendered on a scheduled Saturday run and nothing is published on Saturday or on Friday
  from 15:00, Israel time (`quietIsrael`, equal to `feed.js quietNow`).
- **Her approval first.** Every package waits in /admin → "תור אישור". Approve publishes; reject ends it; a
  package nobody decided on expires after 3 days.

## The pieces

| Piece | File |
| --- | --- |
| Facts, templates, package, gate (pure) | `radar-v2/lib/creative.js` |
| Renderer (voice, frames, reel, slides, OCR, spelling, upload, ingest) | `scripts/radar-v2/creative.mjs` |
| Schedule | `.github/workflows/radar-v2-creative.yml` — 06:43 and 16:43 UTC on main (the second run refreshes a still-pending package when the day's seal lands later); a push to any other branch renders a preview to the `v2-creative-preview` release only |
| Queue, publish, clean links | `radar-v2/edge/creative.js`; table `v2_creative_queue` (`radar-v2/supabase/v2_creative.sql`, applied via MCP); pg_cron `v2-creative` at :27 |
| The room | `src/components/admin/CreativeTab.jsx` ("תור אישור") |
| Spelling allowlist | `words.txt` beside this file (a word is added only after a person checked it) |
| Tests | `tests/v2Creative.test.mjs` |

## Version 2 (29.11): the 80/20 order and three formats

- **80/20.** The first 80% says what is at stake for the viewer — the products and trends locked before the market moves,
  the day the envelope opens (misses included), a product that rose after it was locked, a hyped product marked as a trap.
  Only the last 20% lands the Bitcoin seal (the block, the SHA-256 prefix) as the proof nobody can fake. Never open on
  SHA-256, a block number or a count of books (`tests/v2Creative.test.mjs` pins the order).
- **Formats** (`FORMATS`, one per package, chosen by the bandit among the eligible ones): `live` — open sealed forecasts and
  the opening day ("הימור חי"); `receipt` — a graded V2 claim that hit, its measured rise ("הקבלה מהביטקוין"); `trap` — a graded
  trap warning that held ("אזהרת מלכודת"). `receipt` and `trap` use a claim only after its offline proof bundle verified on the
  runner (`v2GradedFacts` → `verifyBundle`). v1 templates are retired (`retired`), never deleted: their indices and records stay.
- **Visuals** drawn by Chromium (`visualHtml`): a sealed envelope, a blurred locked card with the countdown (days from the
  record), the verification stamp, a relative demand chart (no axis numbers), the trap sign.
- **The system is named** (`subject.name`: "הרדאר" for the existing radar, "רדאר V2" once V2 seals). A lock is never a "book".
- **The owner's four Hebrew rules** in the gate: `no_books_word` (never "ספרים" — "ימי נעילה" / "נעילות מאומתות"),
  `no_tviah_word` ("משנה את כל החתימה", never "הטביעה"), `date_line_alone` (a date never on one line with another number:
  "ב־28.11 ננעלו…", never "28.11: 13…"), `no_widow` (no caption line of one word) and, on the runner, `no_widow_rendered`
  (Chromium's own line boxes: no last line holding one word). Plus `no_lo_word` (the owner, 16.11, "המילה לא כבר מרחיקה":
  never "לא" / "אין" as a word, prefixed forms such as "שלא" included — a trap "נשאר מתחת לקו", the money line "הכסף נשאר
  בכיס", the hook "נועלים מראש ובודקים בפומבי"; 29.11 the first v2 carousel opened with "לא בדיעבד" and the gate now refuses it).
- **Today's gate on every stored package** (`gateNow` in `radar-v2/edge/creative.js`): approval, the publish step and the
  room's queue run the current gate again on the stored package and its facts; a package made before a rule joined the
  gate is held (29.11: the morning's PENDING reel said "13 ספרים"), never approved on its old "ok".
- **Word is word:** a reel rendered without its voice drops "קריינות: קול ממוחשב" from every text (`withoutVoiceLabel`); the
  gate refuses the label on a silent reel. `#ביטקוין` only with a verified anchor.

## Format D and the order of formats (29.11, release 2.3.0)

- `trapwarn` ("אזהרת מלכודת חתומה"): on Sundays and Wednesdays (Israel), the count of trap warnings V2 sealed on its newest
  day, the day it sealed them and the first check day (3 days later). Never a product's name before its reveal: the names
  stay in the envelope. Templates `reel.trapwarn@1`, `carousel.trapwarn@1`, `post.trapwarn@1` (appended; earlier indices kept).
- `forcedFormat` decides before the bandit: a hit graded in the last 2 days → `receipt` (a gold envelope's hit first,
  after its 14 days), else a trap that held in the last 2 days → `trap`, else a warning day → `trapwarn`, else the bandit.
- The workflow also runs right after "Radar V2 (shadow)" succeeds on main, so a receipt reaches the queue the morning its
  claim is graded; it replaces only a PENDING package of the same day, never an approved one. Never on Saturday.
- The gate refused two first drafts (a reel of 24.7 s, and "ההייפ" read as reversed Hebrew): keep reels at 4–5 short
  scenes and prefer plain words.

## The package

- **Reel (9:16, 9–20 s).** A new picture every 1–2 s: each scene shows its first caption line, then the whole
  caption (and the hash) with the voice. Opens on a verified number shown huge (or a question), then the proof
  (SHA-256 prefix, the Bitcoin block), the market line (open forecasts and the first grading day, or hits and
  misses), and ends with the trigger word and a share ask. "קריינות: קול ממוחשב" on every frame.
- **Carousel (6 slides, 1080×1350 PNG).** 1 a hook that stops the scroll (contrast or a costly mistake),
  2–5 the story with the sealed data (misses included), 6 the trigger word and a share ask.
- **Posts.** Telegram, Bluesky, Threads, Mastodon, Facebook groups, WhatsApp, Instagram, TikTok, YouTube.
  No link and no UTM in any body; each ends with `כתבו "רדאר" …`. The link lives only in a DM, a bio, a first
  comment (the reply on Bluesky, Mastodon and Threads) or Telegram's button.
- **Clean counted links.** `https://likelink2.vercel.app/l/cr-YYYYMMDD-{r|c|p}.{ig|tt|yt|tg|bs|ma|th|fb|wa}` —
  no query string. A person's click is counted for that post and channel (`v2_feed_step`), the first-party
  cookie carries the funnel to a passkey sign-up and a paid plan, and the visitor lands on the home page.

## The gate (nothing reaches the queue without it)

Text: `hash_verified`, `hash_matches`, `hebrew_direction` (a word that opens with a final letter or closes with a
non-final form is typed backwards), `hebrew_present`, `no_exclamation`, `no_hype`, `no_leak`, `no_link_in_body`,
`no_limit_line`, `dates_traceable`, `numbers_traceable`, `trigger_last`, `lengths` (Bluesky 300, Threads and
Mastodon 500, Telegram 1024, …), `captions_short`, `slides_count`, `voice_label`, `duration`.
Measured on the runner: `render_format` (1080×1920 H.264 + AAC), `ocr_hebrew` (tesseract heb reads every frame
and slide; it must read the meant letters forward, never closer to them reversed), `spelling` (hunspell he_IL),
`slides_rendered`. The function runs the gate again on ingest and refuses a package whose subject it cannot read.

## Approval → publish

- In the room: "אישור ופרסום" or "דחייה". In chat, when she writes "מאשרת": approve through the machine door
  with the feed's Vault token (SQL via MCP):
  `select net.http_post(url := 'https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2/api/v2/creative/approve', headers := jsonb_build_object('content-type','application/json','x-v2-cron',(select decrypted_secret from vault.decrypted_secrets where name='v2_feed_cron')), body := '{"id":"cr-YYYYMMDD"}'::jsonb);`
- Published by itself: Telegram (the reel with a "דף האימות" button, to @likelink_deals with the owner's own bot,
  read from Supabase Vault since 29.11 — `v2_telegram.sql`, `io.js telegramCreds`), Bluesky, Mastodon, Threads (the
  post, then the clean link as the first reply) — each only when connected; otherwise `<channel>_not_connected`.
- Ready by hand (her two taps, with a trending sound): Instagram, TikTok, Facebook groups, WhatsApp; YouTube is
  queued for the Shorts workflow once connected. In a session: Instagram through Windsor `create_video_post`
  with the reel's release URL and the caption, then the first comment, then the Upload-Post AutoDM on "רדאר".
- PUBLISHED only with each service's own id; the hourly beat retries what failed, at most 3 times.

## Versions and evolution

- Templates live in `REEL_TEMPLATES`, `CAROUSEL_TEMPLATES`, `POST_TEMPLATES`. A new version is **appended**
  (`reel.question@2`), never edited in place, so each keeps its own record.
- Each published package writes one `v2_growth_posts` row per kind (`cr_reel`, `cr_carousel`, `cr_post`, with
  its variant). The plan door chooses tomorrow's version by Thompson sampling on value per post (click 1,
  sign-up 25, each shekel 0.2); the governed loop (`evolve.js`, skill `skill-model-evolver`) promotes a version
  only at p ≤ 0.05 out of sample with the security checks green, and rolls it back on a clear fall.
- `wornTemplates`: a version whose last 10 posts bring under half of its earlier value per post is worn. The
  daily run writes the next version from that week's research (below) and the bandit tests it against the old.
- The market research is the daily run's job (WebSearch with sources), written into this file's "Formats"
  section; a format is never copied from another creator's footage, music, words or likeness.

## The external provider slot

/admin → "חיבורי ערוצים" → "ספק וידאו חיצוני (שמור לעתיד)": a provider name and an API key, sealed (AES-256-GCM)
like every channel. It is never checked against the provider (no paid call to test), and the plan door reports
`adapter: { active: "builtin", external: "saved_locked" }` until three things exist: her explicit approval of the
cost, `PAID_GENERATION=enabled`, and a reviewed integration for that provider.

## Formats (research 29.11)

- The first 1–3 seconds decide whether most viewers stay; full-screen 9:16; many watch muted, so captions
  carry the message; demo and problem→proof structures sell best; 8–30 s
  ([TikTok creative best practice](https://ads.tiktok.com/business/en-US/blog/tiktok-short-video-best-practice)).
- Instagram ranks Reels by watch time, likes per reach and sends per reach; sends weigh most for reaching
  non-followers, so every ending asks to send it to someone ([Buffer](https://buffer.com/resources//instagram-algorithms/),
  [Later](https://later.com/blog/instagram-reels-algorithm/)).

- 9.12 check: nothing dated this week was found; the guides still agree on a 1–3 s hook (a bold claim, a question,
  or the "after" first), POV and demo/proof structures, and testing two hooks a week by 24 h reach and completion.
  The format stays ([Opus](https://www.opus.pro/blog/instagram-reels-hook-formulas),
  [SocialPilot](https://www.socialpilot.co/instagram-marketing/instagram-reel-hooks),
  [Shopify](https://www.shopify.com/blog/tiktok-made-me-buy-it)).

## The audit of 29.11 (what was weak, and the fix)

1. **Links and UTM in post bodies** — the V2 feed's posts to Bluesky, Mastodon and Threads ended with the link;
   Telegram's carried an "אימות: <link>" line; the daily Facebook-group texts carried a UTM link. Fixed: the
   counted link is the first reply (`channels.js postThenLink`), Telegram gets a button (`feed.js telegramBody`),
   the gate refuses a link in any body, and the daily routine's group posts end with the trigger word.
2. **Cold posts that read like a user manual** ("במסלול החינמי עד 5 מוצרים") — the gate refuses limit lines;
   cold posts say what is proven, then the trigger word.
3. **Dead days from missing seller videos** — 29.11's two HOT+OPEN products had no store video. The factory
   makes a package every day from the radar's own records, so a day is never empty.
4. **Made-up music** — the hands-reel template still mixed a generated bed; removed (`HandsReel.tsx`). No music is
   made or added anywhere.
5. **Reversed Hebrew risk** — text drawn by FFmpeg can come out reversed; frames are drawn by Chromium and every
   frame is read back by OCR.
6. **Untraceable numbers** — every number and date in a package is traced to a verified record or the package
   does not leave the runner.

## Learned

The weekly distillation writes what the governed loop decided into `LEARNED.md` beside this file.
