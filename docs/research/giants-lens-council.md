# How the giants find products, and the lens council (checked 2026-12-05)

The owner asked, on 5.12: "first check worldwide how all the biggest giants work, then unite them into one method that combines them all, that nobody thought of, put it in the radar, then merge." This file records what the check found, from public sources only, and what was built from it. Every accuracy figure below is the company's own claim. None of them was audited from outside, and none comes with a public definition.

## What each giant reads

| Lens | Who works this way | How it works, in their own public words | Their own accuracy claim |
|---|---|---|---|
| Sales velocity | Amazon Movers & Shakers | The biggest percentage gain in sales rank over the last 24 hours, updated hourly. A big gain on a small item can be very few units. | none |
| Sales velocity | FastMoss, Kalodata (TikTok Shop) | GMV modelled from public signals rather than transaction records. One seller test found 25–40% gaps against reported figures on fast products. | none |
| The small test that sells | Shein | First runs of 100–200 units per design, reordered only when clicks, likes and sales show demand (company-described; restock in about five days). | none |
| The small test that sells | Zara / Inditex | Very small batches of a design tested in stores, scaled when sales show it takes off; daily store feedback and near-real-time sales data. | none |
| Sellers guided by demand | Temu (Next-Gen Manufacturing), Alibaba (Tmall Innovation Center) | Demand signals shared with makers so they can test the market. TMIC narrowed 20 flavours to two from behaviour data. | none |
| Demand against competition | Jungle Scout (Opportunity / Niche Score) | Units sold against the number of sellers, reviews and listing quality. The formula is proprietary. | none |
| Creators and talk before search | Black Swan Data (Trendscope, now Mintel) | Millions of public social conversations, each trend placed on an adoption curve with a prediction score. | 89–90% |
| Creators and talk before search | Spate | Google search plus TikTok and Instagram posts. Its own study: more than 50 TikTok posts make a Google trend more likely. | 72% |
| The first panel to adopt | Heuritech | Computer vision on social images, with panels running edgy → trendy → mainstream, and 2,000–3,000 attributes. | 92% at 24 months |
| Search | Google Trends, Glimpse, Exploding Topics, Pinterest Predicts | Search growth with volume thresholds, seasonality removed, and human curation. Pinterest publishes a scorecard of misses, but not the prediction list itself. | Glimpse 95% and 87% (in conflict); Pinterest 80% |
| Ads that keep running | Minea, PiPiADS | How many days an ad has run, plus engagement. Competitors say neither proves profit. | none |
| Weighting the inputs | WGSN | Five sets (Shows, Social, Shelf, Search, Sentiment), adjusted by their "correlation and lag" with the market; analysts in the loop. | 94% / "over 90%" |
| Weighting the forecasters | Good Judgment Project | Forecasters weighted by their scored record, the aggregate extremized. | (research) |

What none of them publishes is a graded record for each input. The weighting is done by hand, out of sight (WGSN), or not at all.

A public, sealed record with misses kept exists only in small projects, none of them a product-trend tool: Trackrecord.info for public figures' predictions, Tempora Research, and JYOTINT (SHA-256 plus Bitcoin). The worldmonitor roadmap states that no consumer intelligence product publishes a scored, auditable track record. Ensemble weighting by past accuracy exists in research papers on demand forecasting. We found it in no product-trend tool, with each lens graded in public.

## The second check, the same evening: everyone who could compete

The owner asked again: "did you check Exploding Topics, Google and every giant that could ever compete". The second round read how the rest work, again from public sources only.

| Who | How it works, from public sources | What the radar can read of it, legally and for free |
|---|---|---|
| Google Trends | A sample of searches, each point divided by the total searches of its place and time, scaled 0–100, low volumes shown as 0, a small random noise added; "Rising" lists exist but how the rise is computed is not published. Google says it is not a scientific poll. | Already read: Google's search box from 13 countries (the `firstSigns` lens) and the daily trending searches. The Trends API is an invite-only alpha, so it is not read. |
| Exploding Topics | Search growth with volume thresholds and human curation (its methodology page). | The same door as Google's box; nothing more is open. |
| TikTok Creative Center, Top Products | Ranks products featured in TikTok ads by region and category; desktop only, a TikTok Business sign-in; the ranking formula is not public. | Unread: it needs a business account and its terms. Its open neighbour is read instead: YouTube's own search box after makers' words (the hunter's sparks). |
| Amazon Product Opportunity Explorer | Niches as groups of searches and products, with the number of selling partners, their average age, new launches and successful launches; Professional sellers only; the formulas are not public. | Its question, how crowded is the niche, is the radar's own measurement: listings per name every morning. Now a lens (below). |
| Particl | Sales modelled from inventory depletion, review velocity and pricing cadence (a third-party description; Particl does not publish it), mostly brand web shops. | The radar records each item's store price every morning. A price-cut rule was tested in the radar's lab on 28.11 and gave no edge, so it is kept out. Stock and review counts are not sent by the store's API. |
| Trend Hunter, Treendly | Trend Hunter's Opportunity Score: Emergence, Stickiness, Institutional Commitment, Narrative, White Space. Treendly: six dimensions. Weighted by hand. | Emergence = `microtest`, Stickiness = the pace held over the 3-day and weekly readings, Institutional Commitment = `sellers`, White Space = the new memory lens. Narrative has no open door. |
| Stylumia (Apollo) | Images, text and transactions for new-product demand; claims a 20–40% better forecast than each client's own baseline (relative, not audited). | Pictures are read by the hunter's eye (CLIP) and the radar's kinds by look; neither votes here until it is graded. |
| Similarweb (Amazon IQ) | A clickstream panel of real shoppers (100M devices across its products) plus public product data; estimates. | Paid panel: not read. |
| EDITED and sell-out detection | No public method found for EDITED. The research on out-of-stock detection uses point-of-sale data (hidden Markov models). | The store's API sends no stock: not read. |

What the second round confirmed: every one of them weights its inputs by hand or keeps the weighting closed, and none publishes a graded record per input. The council's way, every lens graded in public and weighted only by its own sealed record, was found in none of them.

### The lens it added: the white space from memory

Amazon's explorer counts the sellers and launches in a niche, Jungle Scout sets units against sellers, and Trend Hunter scores white space. Each asks the same question: how crowded is the market already? The radar measures exactly that every morning: its saturation check by item (`saturation.json`) and its window clock by phrase (`window.json`). The hunter reads both, read only:

- **Skip:** a name the radar measured saturated or buzzing in the last 7 days is skipped by the council. It would read the same today, and the reading is better spent on the next name. On 5.12, 55 of the council's 60 readings were names that were already saturated.
- **Early vote:** a name the radar measured with at most 500 similar listings gets the `open` vote before today's reading, which then replaces it.
- **Line:** 2,000, the radar's own saturation line (a test keeps them equal).
- **The hunter's own memory:** on the practice sheet of 5.12 the radar's memory covered only 3 of the council's 60 names, so the hunter also remembers every name any side of its race read, with its market (SATURATED, BUZZ or UNKNOWN; an unread market is never remembered), for 7 days in its encrypted state, at most 4,000 names. From the next morning the council skips those too. A morning never uses its own readings as memory, and a practice sheet remembers nothing. Measured on the real pool of 5.12 (practice run 47559563815, kept nowhere): today the council read 60 names, 55 saturated, 2 early. With that morning's readings as its memory it skips 78 names, reads 60 others and finds 7 early, so it keeps 5 instead of 2. That is a measure of how many early names it reaches, not of hits. Hits are graded from 12.12.
- **Other sides:** every other side reads exactly what it read before.

## The lens council (radar-v3/lib/lenses.js, the sixth side of the hunter's early race)

Every lens votes on every name of the radar's pool:
- **1:** the lens points at the name.
- **0:** the lens read the name and does not point at it.
- **null:** the lens could not read the name. An unread lens is never counted as a 0.

The lenses:

- **momentum** (Amazon Movers & Shakers, FastMoss, Kalodata): the listing is in the fastest tenth of the pool's weekly paces.
- **microtest** (Shein, Zara): a new listing (first read under 100 orders) whose weekly pace and 3-day pace are both above zero. The first small batch sold, and it keeps selling.
- **creators** (Black Swan, Spate): a creator showed the name in the last 14 days (the radar's haul videos), or the hunter's doors named it.
- **sellers** (Temu, Alibaba TMIC): this week, stores first listed it unsold, or new web shops were named for it (the radar's own doors).
- **open** (Jungle Scout, Amazon Opportunity Explorer, Trend Hunter's white space): at most 500 similar listings. The gate itself allows 2,000. Before today's reading the vote comes from the radar's own memory of the week. A name the memory found saturated or buzzing is skipped by the council.
- **firstSigns** (Heuritech's first panel, Google Trends): Google's search box completes it in 1 or 2 of the 13 countries.
- **ads** (Minea, PiPiADS): not read. Meta's Ad Library needs the owner's own token.

How the council picks:
1. It orders names by the fusion: the weekly pace multiplied by the weight (graded lift) of every lens that voted for the name. Until 5.12 evening, before its first sheet, the order was the sum of the weighted votes; the giants lab below changed it.
2. It reads them the same way as every other side.
3. It keeps only the early ones, meaning the market reads open and the world is still quiet, up to ten.
4. It names the five with the highest fusion, once the two network lenses have voted too.

Each lens's weight is its lift on the race's own graded picks: every pick of every side carries its lenses' votes, and the lift is the hit share with the lens's vote against without it, Beta-smoothed. The weight stays 1 until the lens has 10 grades on both sides, and is clamped between 0 and 3. A morning's weights see only grades known that morning.

**Its rule, written before its first sheet, is the strict one** (the same as the gated ranking's): it leads only when its hits beat **all** of the simple ranking's hits on more graded mornings than they lose, two-sided sign test p ≤ 0.05, at 7 and 14 days. The 3-day line is printed beside the rule.

**Look only.** Nothing of Radar V1 or V2 changes. The council is sealed nowhere and posted nowhere. Whether combining the lenses beats the simple ranking is exactly what its record will show; until it does, nothing says it does.

## The giants lab: the lenses united, on the radar's real history (5.12 evening)

The owner asked not to wait for the grades: "check, combine, unite and find the method nobody found". `radar-v3/lib/giantsLab.js` replays the lenses on the radar's own past mornings, read only (a step of Actions → "Radar V3 probe", run 47565028848).

The setup was written before the first run:
- **Mornings:** 13 at 3 days and 9 at 7 days, 19.11–1.12.
- **Lift:** each lens's lift is learned only from outcomes known by that morning.
- **Verdict:** read on the later half of the mornings only.
- **Contenders:**
  - the simple ranking;
  - the council, which sums the weighted votes;
  - the fusion: the pace times every voting lens's lift;
  - an empirical-Bayes pace.

| Question (later half) | Simple ranking | Council (summed votes) | Fusion | Empirical-Bayes pace |
|---|---|---|---|---|
| Whole pool, 3 days +10%, 20 picks | 58.6% | 55.7% (1-4-2) | 57.9% (2-2-3) | 53.6% (1-5-1) |
| Whole pool, 7 days +25%, 20 picks | 49% | 52% (2-1-2) | 54% (2-0-3) | 47% (1-3-1) |
| Early names, 3 days +10%, 5 picks | 71.4% | 57.1% (0-3-4) | 71.4% (0-0-7) | 71.4% (2-2-3) |
| Early names, 7 days doubled, 5 picks | 4% | 4% | 4% | 4% |

The numbers in brackets are mornings won, lost and tied against the ranking.

**What it shows:**
- **No method leads.** No contender leads the simple ranking by the rule set before the run (more mornings won than lost, p ≤ 0.05, and more hits).
- **The fusion is the strongest combination:**
  - At 3 days it is level with the ranking.
  - At 7 days it is slightly ahead, but the gap is not significant.
  - The summed votes are weaker than the ranking among the early names (57.1% against 71.4%).
  - So the council's order changed to the fusion before its first sheet.
- **What each lens is worth:**
  - The learned lifts put momentum and the small test that keeps selling at the top (3, the maximum).
  - A creator's haul video naming the product lifted the 3-day hit share 2.4× on the whole pool.
  - Sellers' doors added nothing measurable.

**Limits:** a look back on three weeks of history is evidence, never a proof. The radar's memory files keep about three weeks, so older mornings read fewer creators and sellers. The sealed forward race decides.

### The fusion and the summed votes together (5.12 night, run 47569440640)

The owner asked to unite the fusion and the summed votes. Three ways were written before their first run, and each reads only what was known that morning:
- **stack:** stacked generalization. A logistic model is learned every morning from the outcomes known by then, on the pace, the three days' pace, the size and every lens's vote.
- **blend:** the two orders averaged.
- **agree:** the names both orders put in their top first, then the rest in the fusion's order.

Trying several contenders and picking the best one on the same mornings would flatter the winner. So the verdict chooses ONE contender on the earlier half and grades only that one on the later half.

| Question (later half) | Simple ranking | Fusion | Stack | Blend | Agree | Chosen on the earlier half → later half |
|---|---|---|---|---|---|---|
| Whole pool, 3 days +10% | 58.6% | 57.9% | 48.6% (0-6-1, p 0.031) | 58.6% (3-3-1) | 57.9% (3-3-1) | eb → 53.6%, behind |
| Whole pool, 7 days +25% | 49% | 54% (2-0-3) | 49% | 52% | 52% | fusion → 54%, not significant |
| Early names, 3 days +10% | 71.4% | 71.4% | 65.7% | 68.6% | 71.4% | council → 57.1%, behind |
| Early names, 7 days doubled | 4% | 4% | 4% | 4% | 4% | level |

**What it shows:**
- **No combination leads.** No combination of the fusion and the votes beats the simple ranking.
- **The learned combination did worse:**
  - It lost 6 of 7 mornings on the whole pool at 3 days (p 0.031).
  - Three weeks of history are too few for it to learn the votes' weights without fitting noise. So it is not used.
- **The fusion stays the council's order.** It is level with the ranking or slightly ahead, and nothing tested beat it.

**The one firm reading on history:** among the early names (new, at most three stores of the pool listing the name), the fastest pace grew +10% within 3 days in 71.4% of picks, against a base rate of 5.1%. That is about fourteen times what a random early name does. The early race measures that forward with the real market and world check, from 6.12.

### The guarantee lab: picks with a mathematical promise (5.12 night, run 47571775691)

The owner asked for a breakthrough that is real. So instead of another order, this tested a different promise: name only the products the radar can stand behind, with a share of misses that a theorem bounds.

**The method.** Conformal selection (Jin & Candès, JMLR 2023) with Benjamini–Hochberg. From the radar's graded past (the last 21 days, only outcomes known that morning), each listing gets a conformal p-value. The selected set's share of misses is at most α in expectation, provided the market behaves like its past. On a weak morning it names nothing.

**Novelty.** One web search that night found the method only in research papers; no product-trend or e-commerce tool used it. The levels 0.1, 0.2 and 0.3 were fixed before the run.

**Results on the later half (25.11–1.12):**

| Question | α 0.1 (90% promised) | α 0.2 (80%) | α 0.3 (70%) | The same number of picks without the guarantee |
|---|---|---|---|---|
| Whole pool, 3 days +10% | 7 of 13, 53.8% · **broken** (p 0.001) | 7 of 15, 46.7% · **broken** (p 0.004) | 15 of 27, 55.6% · mean miss share 47.3%, above the promise | 9 of 14 (64.3%), 17 of 28 (60.7%) |
| Early names, 3 days +10% | 3 of 3 · kept | 5 of 7 (71.4%) · mean miss share 17.9% a morning, kept | the same 7 · kept | 6 of 7 (85.7%) |
| 7 days (both questions) | quiet: the calibration was never ready, or named nothing | | | |

**What it shows:**
- **The promise broke where it had enough picks to be judged.** The market of late November did not behave like its past three weeks. The top of the ranking hit less than the calibration expected, so a promise drawn from the past broke.
- **Where it held, it held on 7 picks.** That is too few to stand on, and a blind list of the same size did better there.
- **Knowing when to stay quiet did not beat speaking every morning.** At every level the blind list of the same size scored higher.

So the guarantee is NOT used anywhere in the radar and nothing is said about it in public.

**The lesson, the one real finding.** An accuracy computed on a tool's own past can break as soon as the market moves. This is why every self-measured accuracy a trend company publishes says little, and why the radar seals its calls in advance and lets the forward record grade them.

### The platform's own plan: the campaign study (5.12 night, probe run 47575443697, hunter run 47576230007)

The owner asked for a door that knows before Meta.

**What the probe found.** Before a seller pays for an ad, AliExpress itself decides which products to push in its campaigns. Its official affiliate API lists them (`featuredpromo.get` / `featuredpromo.products.get`, the owner's own keys):
- 135 lists are open.
- The dated campaign "1207-1213 Gift Season" (about 8,400 products) was already listed on 5.12, two days before it starts.
- Its "Bestsellers" and "Big Save" lists hold products that already sell (a median of 1,190–1,932 orders in 30 days on the first pages).
- Its "Top Brands" lists hold brand goods.
- The radar measured almost none of them.

**What this study is not.** It is never a find and never "before everyone". It asks one question: does the platform's own plan predict growth beyond the pace?

**How the study runs** (`radar-v3/lib/campaign.js`, `scripts/radar-v3/campaign.mjs`, a step of every hunter morning, `tests/v3Campaign.test.mjs`). All of it was written before the first reading:
- **What it follows:** each dated Bestsellers/Big Save campaign starting within a week, its first 10 pages.
- **Readings:** the store's 30-day orders, read by item number once a morning.
- **Base days:** the first two mornings.
- **Twins:** every product is paired with one item the radar measures that is in no campaign list. The twin's orders are within half to twice the product's, and it has the closest pace over the same days.
- **Grading:** the duel's own lines, +10% in 3 days and +25% in 7.
- **The rule:** the plan predicts growth only when the pairs it wins outnumber the pairs it loses, sign test p ≤ 0.05.

The branch run followed 336 + 257 products. The first morning read is 6.12, the start is 7.12, the 3-day grade is 10.12 and the 7-day grade 14.12. It is look only and encrypted, and nothing of it is public.

### The ignition lab: the "10 → 300 in 48–72 hours" jump, without Meta (5.12 night, probe run 47579430293)

The owner pasted an analysis whose main signal without Meta is this: "a new or dormant product that suddenly jumps from 10 orders to 300 within 48–72 hours at few sellers is almost always a sign that one marketer just cracked it."

**How it was tested** (`radar-v3/lib/ignitionLab.js`, `tests/v3IgnitionLab.test.mjs`; the rule was written before the run):
- The radar's new-listings pool was read three days apart.
- A listing that was small then (≤ 30 orders in 30 days) counts as a jump when it grew to at least ×3 and +20, with at most 3 stores of the pool listing its name.
- The jumps are measured against the simple ranking's same-count picks of the same size.
- New listings and dormant listings are printed apart.

**Result.** Over 15 mornings:
- 28,436 readings had a reading three days before.
- 10,456 of them were small then.
- Not one jumped ×3 and +20. The best three-day ratio of a small listing was ×7, from a tiny base.

So the radar's own AliExpress records hold no 48–72-hour jump of that kind in three weeks. Growth in the store's 30-day counts comes gradually, which is why the steady pace (the simple ranking) leads. The jump cannot be the radar's engine. At most it could be a rare alarm, and nothing shows that it predicts anything.

**The learning loop from the owner's own sales.** It has 1 confirmed purchase in 30 days (`affiliate:earnings`, read 5.12), so there is nothing to learn from yet.

## Sources

- Shein: [Sacra, Shein's rapid experimentation](https://sacra.com/chat/h/94036632-61a1-4e92-8fa8-fac11596eb3c/), [Shein Group, on-demand model](https://www.sheingroup.com/?p=4322), [Fortune 2022](https://fortune.com/2022/05/31/shein-zara-dupes-china-usa-fast-fashion-startup-genz), [Modaes, 5-day restock](https://www.modaes.com/global/companies/shein-7500-suppliers-and-four-letters-to-create-ultra-fast-fashion)
- Zara: [Bain, faster fashion](https://media.bain.com/faster-fashion/firm-of-the-future/), [Harvard, Zara analytics](https://d3.harvard.edu/platform-digit/?p=5051)
- Alibaba TMIC: [PMI, Alibaba test kitchen](https://www.pmi.org/learning/library/alibaba-data-driven-product-development-hub-customers-first-11710), [Digiday](https://digiday.com/retail/alibaba-gets-brands-design-products-primed-tmall-customers)
- Temu: [Retail TouchPoints](https://www.retailtouchpoints.com/topics/supply-chain-sourcing/temu-aims-to-help-retailers-match-manufacturing-and-order-sizes-to-market-conditions), [Diconium on C2M](https://diconium.com/en/blog/customer-to-manufacturer-model)
- Amazon Movers & Shakers: [Reviewed](https://reviewed.com/home-outdoors/features/amazon-movers-shakers-page), [Amazon, best sellers rank](https://sell.amazon.com/blog/amazon-best-sellers-rank)
- FastMoss / Kalodata: [AdMapix comparison](https://www.admapix.com/blog/best-practices/kalodata-vs-fastmoss), [Sozee evaluation](https://sozee.ai/resources/kalodata-tiktok-analytics)
- Jungle Scout: [Support, Opportunity Score](https://support.junglescout.com/hc/en-us/articles/360015964774-Extension-Understanding-the-Opportunity-Score), [Opportunity Finder](https://junglescout.com/features/opportunity-finder)
- Black Swan: [Wikipedia](https://en.wikipedia.org/wiki/Black_Swan_Data), [WARC](https://warc.com/newsandopinion/news/how-black-swan-predicts-the-future-for-pepsico-unilever-and-danone/42985)
- Spate: [Spate, trend prediction](https://www.spate.nyc/features/accurate-trend-prediction), [Personal Care Insights, TikTok and Google](https://www.personalcareinsights.com/news/decoding-google-search-and-tiktok-beauty-trend-dynamics-for-long-term-success.html)
- Heuritech: [Heuritech, how it forecasts](https://heuritech.com/articles/how-heuritech-forecasts-fashion-trends-thanks-to-artificial-intelligence/), [Harvard D3](https://d3.harvard.edu/platform-digit/submission/heuritech-ai-for-fashion-trends)
- Exploding Topics: [Methodology](https://explodingtopics.com/methodology)
- Glimpse: [Accuracy](https://meetglimpse.com/google-trends/accuracy/), [Entity map](https://meetglimpse.com/entitymap.html)
- Pinterest Predicts: [The science behind our future trends](https://business.pinterest.com/blog/how-we-forecast-trends-pinterest-predicts)
- WGSN: [AI and data](https://www.wgsn.com/en/what-we-do/ai-data), [Methodology](https://www.wgsn.com/en/wgsn-methodology)
- Minea / PiPiADS: [WinningHunter comparison](https://winninghunter.com/insights/minea-vs-pipiads-vs-dropispy-vs-winninghunter/), [AdMapix](https://www.admapix.com/blog/best-practices/minea-vs-pipiads)
- Good Judgment: [AI Impacts, evidence from the Good Judgment Project](https://aiimpacts.org/evidence-on-good-forecasting-practices-from-the-good-judgment-project/)
- Public track records: [Trackrecord.info](https://trackrecord.info/), [Tempora tracker](https://www.tempora.ltd/tracker), [JYOTINT, sealed before the event](https://jyotishintelligence.com/essays/sealed-before-the-event-the-paper), [worldmonitor issue #4930](https://github.com/koala73/worldmonitor/issues/4930)
- Google Trends: [FAQ about Google Trends data](https://support.google.com/trends/answer/4365533), [Restoring the forecasting power of Google Trends (arXiv)](https://arxiv.org/html/2504.07032v1)
- TikTok Creative Center: [About Top Products](https://ads.tiktok.com/help/article/top-products?lang=en), [How to use Top Products](https://ads.tiktok.com/help/article/how-to-use-top-products)
- Amazon Product Opportunity Explorer: [Amazon](https://sell.amazon.com/tools/product-opportunity-explorer), [Feedvisor guide](https://feedvisor.com/resources/amazon-trends/how-to-use-amazons-product-opportunity-explorer/)
- Particl: [Particl](https://particl.com/), [Websites2know review](https://websites2know.com/particl-com-review/)
- Trend Hunter / Treendly: [Trend Hunter, Trend Intelligence Engine](https://www.trendhunter.com/trend-intelligence-engine), [Treendly, our process](https://treendly.com/tech)
- Stylumia: [Harvard D3](https://d3.harvard.edu/platform-digit/submission/stylumia-bringing-science-to-the-art-of-fashion/)
- Similarweb: [Ecommerce product dataset](https://developers.similarweb.com:443/docs/ecommerce-dataset), [Shopper insights](https://www.similarweb.com/corp/retail/shopper-insights/)
- Out-of-stock detection: [A hidden Markov model on point-of-sale data (MSOM 2019)](https://pubsonline.informs.org/doi/fpi/10.1287/msom.2018.0732)
- Weighted ensembles in research: [Regularized ensemble forecasting (arXiv)](https://arxiv.org/html/2602.11379v2), [Stacking for e-commerce demand (MDPI)](https://doi.org/10.3390/math13213436)
