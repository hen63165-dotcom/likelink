# Product DNA Engine — stage 0 audit (read only)

Date: 2026-12-13. Scope: the owner's Strategic Engineering Directive, first execution = AUDIT only.
Nothing was changed by this audit: no code, data, setting, workflow, table or deployment. This file is
the only thing added, and it is a report.

How it was done: the repository was read (file and function names below are exact), the newest public
run log of Radar 2 on main was read (run 48941158633, 12.12), and the database's table list was read
(names, columns, approximate row counts). What could NOT be read from here: the three encrypted state
files (`radar/state.enc`, `radar-v2/state-v2.enc`, `radar-v3/hunter.enc`), so every statement about
their contents comes from the code that writes them and from run logs, and is marked "from code".

## 1. What exists today (product identification, every mechanism found)

### A. Exact identity by the store's item number (reliable, narrow)

| Where | Function | What it decides |
|---|---|---|
| `src/lib/publicDiscovery.js` | `identityOf`, `offersOf` | `ae:<item id>` from a stored item id or item URL; "No fuzzy title matching: a wrong merge would mislead the buyer". |
| `src/lib/growth/channelEngine.js` (frozen) | `itemIdOf`, `titleKey`, `identityKeys` | One identity per channel candidate: item id + photo file + normalised title. Stops a repeat post; not a cross-seller identity. |
| `src/lib/growth/productTelemetry.js` | `itemIdOf` | Joins site events to a store item. |
| price record (`scripts/catalog/price-ledger.mjs`, `src/lib/growth/realDeal.js`) | by item id | One price series per item number. |

Limit: the same physical product listed by another seller has another item number. None of these join it.

### B. Names of a KIND (phrases) — not a product identity

`freshPhrase`, `distinctPhrase` (`src/lib/growth/freshRisers.js`), `marketPhrase` (`storeGate.js`),
`hypePhrase` (`hypeMeter.js`), `namePhrase` (`api/_utils/magicHandler.mjs`), `phrasesFor`
(`listingWave.js`), `keyOf` (`beforeNoise.js`), `birthName` (`radar-v3/lib/sparks.js`), `dupePhrase`
(`radar-v3/lib/launch.js`), `pickMatches` (`trendRadar.js`), `skeleton` (`israelGap.js`), the look
rules of `src/lib/dupeLooks.js`. Each turns a title into two or three words and measures the market for
those words. They answer "how crowded is this kind", never "is this the same product".

### C. Grouping by vectors — kinds, not identities

`groupByMeaning` (titles, all-MiniLM-L6-v2, cosine ≥ 0.8) and `lookCandidates` (photos, MobileCLIP-S0,
cosine ≥ 0.9) in `src/lib/growth/newKinds.js`; vectors made by `scripts/catalog/radar-embed.mjs`, kept
in `embeds.json` and `look-embeds.json` inside V1's encrypted state (from code). Photo vectors exist only
for fast new listings (≤ 1,500 a run). `src/lib/growth/lens.js` names a kind from a screenshot.

### D. Radar 2's entity registry — the one existing "same product" engine

`radar-v2/lib/entities.js`: `resolveEntities`, `entityId` (`lk_…`, stable), `RESOLVE` (samePhoto 0.95,
titlePhoto 0.86 + photoTitle 0.88, sameTitle 0.95 with price within ×3, photoVeto 0.75, same shop area
only), `entityPhrases`, `registryStats`; an append-only event log for splits. State `v2-entities.json`
(encrypted, from code). Tables: `v2_entities` (≈583 rows: canonical_id, category, founder, first_seen),
`v2_entity_members` (≈0 rows), `v2_entity_events` (≈0 rows). Test: `tests/v2Entities.test.mjs`.

Measured on main, 12.12 (run 48941158633, the run's own log):

- 15,637 entities over 16,985 listings; 1,008 entities hold more than one listing (2,356 listings).
- That morning: founded 155; joined by photo 0, by title+photo 0, by title 0, by exact title 6.
- Its own check: title joins where both photos were read: 0; across the whole registry: 4.

Findings: (1) in practice the joins are exact normalised titles; the photo rules almost never fire
because photo vectors rarely exist for both sides; (2) there is no labelled set, so its precision and
recall are not known; (3) it has two outcomes only (join / found a new entity): no VARIANT, no SIMILAR,
no UNKNOWN; (4) a match keeps `how` and `conf`, not the evidence itself or a ruleset version.

### E. The hunter's eye — picture match between an outside source and the store

`radar-v3/lib/eye.js`: `sameObject`, `nearness`, `EYE` (CLIP ViT-B/16, lines same 0.77 / near 0.74 /
confirm 0.70, set on 216 pairs marked by eye); `radar-v3/lib/hunter.js` `storyVerdict`, `kinOwn`;
`scripts/radar-v3/history-eval.mjs`, `eye-eval.mjs`. Already measured and written in
`radar-v3/README.md`: of 19 pairs the model called "surely the same object" 2 were; in the second
reading 15 of 28 (54%), and those 15 came from two products. The hunter's own conclusion stands: a
picture alone is a doubt, never a fact.

### F. Not identity (named so they are not mistaken for it)

`productFingerprint` in `src/lib/cloud/catalog.js` and `src/lib/growth/opportunity.js` (a record's
change hash), `canonicalProduct` (`discovery/surfaces.js`, one SEO shape), `catalogIntegrity.js` (a link
shared by several products), `identityRefusal` (`storeGate.js`: brand / maker / model refusal).

## 2. What is missing against the directive

| Directive item | Today | Gap |
|---|---|---|
| Same / variant / similar / unknown | join or new entity (V2); same/near/confirm lines (V3) | No four-way verdict; no VARIANT; no UNKNOWN anywhere. |
| Evidence, source, confidence, version per match | `how` + `conf` | The evidence values and a ruleset version are not stored. |
| Spec, size, material, model, pack evidence | not read | Titles are used as text only; attributes are not parsed. Whether the affiliate API returns structured attributes was not checked (it would cost store calls). |
| Same product across sources | AliExpress only | No identity between a maker's product, a press story and store listings except E. |
| Hand-labelled set with a blind part | 216 + 173 hunter pairs (not kept as a reusable set, not blind) | No labelled set for store-to-store identity at all. |
| Precision, recall, false merges, false splits | none | Never measured for D; measured once, badly, for E. |
| Quality gate before production | none | Not defined. |

## 3. Dependencies and risks of change

1. **Freeze pins.** `tests/v2Isolation.test.mjs` (86 V1 files), `tests/v2Freeze.test.mjs`,
   `tests/blindTestFreeze.test.mjs`, `tests/v2Contract.test.mjs` (every file under Radar 2 must be in
   `registry.js` `MODULES`, which is sealed every morning). A new file inside `radar-v2/` or an edit to
   `entities.js` breaks the freeze. So the engine cannot live in or change V1, V2 or V3.
2. **Import walls.** Tests require that nothing outside V2 loads V2 and nothing outside the hunter loads
   `radar-v3`. A new engine may import V1's pure helpers read only (as V2 does) and must copy no rule.
3. **One store account.** Radar, V2, hunter and shelf share the owner's AliExpress account and its call
   limit. A DNA step that asks the store would compete with the morning readings. Phase 1 must make zero
   store calls and reuse what the radars already read.
4. **Data access.** The inputs are inside encrypted states; they open only on a runner with the existing
   secrets. That needs a NEW workflow file (existing ones stay untouched) and the owner's yes.
5. **Sealed records.** V2's sealed sheets carry `lk_` ids. Re-clustering must never rewrite an id or a
   sealed line; the new engine keeps its own ids and only maps to `lk_` / item numbers.
6. **Public repository.** A labelled set holds seller titles and photo addresses (brand names appear).
   It must be stored encrypted, like the hunter's view; only counts go to logs.
7. **Photo coverage.** Photo vectors exist for a small part of the pool. Reading more photos costs
   runner minutes and CDN requests (no store API call); the size has to be bounded.
8. **Rare positives.** True same-product pairs were rare in the hunter's sample. A 99% gate needs
   several hundred true pairs in the blind part; it is not known yet whether the pool holds that many.

## 4. Proposed architecture (isolated, shadow only)

A new top-level folder `dna/` (own files, own tests `tests/dna*.test.mjs`, own encrypted state on its
own pre-release, own dispatch-only workflow). It reads V1's and V2's state read only, after both ended,
and writes nothing back. Removing the folder and the release undoes everything.

- `dna/lib/evidence.js` — per listing, families of evidence kept apart: item number; normalised title
  tokens; parsed attributes (numbers with units, pack count, model-like codes, material and colour
  words); photo readings (whole and centre, as the eye does); price; store id; shop area; source.
- `dna/lib/match.js` — a pair of listings → one verdict with its evidence:
  `SAME` (only when at least two independent families agree and none contradicts; a picture alone never),
  `VARIANT` (same design, a named difference: size, colour, pack), `SIMILAR` (same kind, not joined),
  `UNKNOWN` (evidence missing or in conflict; the default).
- `dna/lib/cluster.js` — identities from SAME edges only; a listing joins a group only when it is SAME
  with the group's founder and contradicts no member (no chains of look-alikes).
- `dna/lib/eval.js` — pairwise precision and recall, false merges, false splits, each with a 95% Wilson
  interval; UNKNOWN counted apart.
- Record `likelink-dna-match/1`: `{ a, b, verdict, confidence, evidence: [{family, value, weight}],
  sources, ruleset, day }`. Rulesets are versioned and appended, never edited.
- Labelled set: candidate pairs drawn by blocking (same area and a close title, a close photo or a
  shared distinct phrase) plus random pairs; labelled by a person's eye from contact sheets; split once
  into a development part and a blind part; the blind labels' SHA-256 printed in a public log before the
  engine is ever run on them; the blind part is read once per ruleset version.

**Quality gate, proposed for the owner's approval before any data is read:** on the blind part, SAME
precision's lower 95% bound ≥ 99% (with zero false merges that needs about 381 true SAME decisions, the
repository's own `hitsToProve`), recall reported beside it with a floor the owner sets (proposal: 50% of
the labelled true pairs), false splits and UNKNOWN share printed. Below the gate: shadow only.

## 5. Later stages (design only, nothing built)

- **Opportunity Passport.** A read-only view keyed by DNA id that links to what already exists: V1 book
  lines and the day's root, V2 claims with their Merkle proofs, the hunter's opened sheets, price record,
  world gap, grades. It cites the existing ledgers and adds no proof system of its own.
  The ten fields of the owner's Passport table, against what exists today:

  | Field | Today | State |
  |---|---|---|
  | Product ID | store item number; `lk_` id in Radar 2 | partial: no reliable cross-seller id (this audit) |
  | First Seen | first reading day per item; `v2_entities.first_seen`; the hunter's register stamps | exists, per system |
  | Evidence | `evidence-public.json`, the sealed books, run receipt | exists, scattered |
  | Market Coverage | world gap (52 countries), the global clock, Israel gap | exists |
  | Competition | matching listings count, saturation check, sellers against demand | exists |
  | Opportunity Score | Alpha, `opportunityOf`, Radar 2's score (its weights stay sealed) | exists, three scores, not one |
  | Confidence | calibrated chance with its record; source health per source | partial: no single data-reliability grade |
  | Forecast | sealed ranges, calibrated chance, calls, envelopes | exists |
  | Lead Time | finish lines, Google race (10 calls, 0 ahead), rivals race | measured, no lead shown yet |
  | Outcome | grades in every book, misses kept | exists |

  Missing is the one record that joins them under one id, with versions.
- **Lead-Time Intelligence.** Reuse the definitions already sealed (`FINISH_LINES`, the Google race, the
  world clock, the rivals race). A signal list is pinned by hash before any result is read; first-seen
  days are stamped once and never moved. Today's honest baseline: Google race 10 calls, 0 ahead.
- **Global Opportunity Graph.** Nodes and edges only over identities that passed the gate.
- **API.** The free check key (`mode=keys`) is the existing door to extend; partners only, after the
  data quality is proven; no new Vercel function (12-function limit).

## 6. Phased plan and success checks (each phase needs the owner's yes)

| Phase | What | Touches | Success check |
|---|---|---|---|
| 0 | This audit | one report file | The owner read it. |
| 1a | `dna/lib` pure code + unit tests, no data | new files only | Full test suite green; freeze tests untouched; no import of V2/V3. |
| 1b | Dispatch-only workflow: open the states read only, build candidate pairs and contact sheets, encrypted | one new workflow, one new pre-release | Log shows counts only; zero store calls; radars' files' SHA-256 unchanged before/after. |
| 1c | Labelling by eye; blind part sealed | the encrypted set | Blind labels' hash in a public log before step 1d. |
| 1d | Measure on development, then once on blind | none | Report with precision, recall, false merges, false splits, UNKNOWN, as they are. |
| Gate | Pass → propose a mapping to production after 29.12; fail → stay in shadow, next ruleset | none | The numbers decide. |

## 7. Open points for the owner

1. The recall floor of the gate (proposal 50%).
2. Who labels (a person's eye is required; the labelling can be done here from contact sheets, and a
   second pass by the owner on a sample would make it stronger).
3. Whether phase 1b may start before 29.12 (it reads only and asks the store nothing) or waits.

## 8. Built on 13.12 (phases 1a and 1b), and the first real numbers

The owner approved building. Added, new files only: `dna/lib/` (evidence, match, cluster, eval),
`scripts/dna/run.mjs`, `.github/workflows/product-dna.yml`, `tests/dna.test.mjs`. No existing file of
any radar, workflow, table or setting was edited.

Run 49048222747 (branch, read only, counts only), on the radar's 6,000 new listings:

- title vectors 6,000; photo vectors 516 before, 1,316 after reading 800 store photos (0 failed);
- 5,252 candidate pairs; verdicts: SAME 273, VARIANT 21, SIMILAR 536, UNKNOWN 1,630;
- UNKNOWN is mostly an unread picture (1,593); 32 "same picture, other words"; 5 "prices far apart";
- 228 identities over 471 listings (the biggest 5), 220 of them across different stores;
- pairs with the exact same title: 727 → SAME 248, VARIANT 9, "same words, another picture" 143,
  picture unread 327. Where both pictures were read, 36% of exact-title pairs show another picture.

Not measured yet: precision and recall (phase 1c, labels by eye, then 1d). The gate decides; until it
passes nothing of this engine is used by a radar or shown on the site.
