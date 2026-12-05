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
- **open** (Jungle Scout, Amazon Opportunity Explorer): at most 500 similar listings. The gate itself allows 2,000.
- **firstSigns** (Heuritech's first panel, Google Trends): Google's search box completes it in 1 or 2 of the 13 countries.
- **ads** (Minea, PiPiADS): not read. Meta's Ad Library needs the owner's own token.

How the council picks:
1. It orders names by their weighted votes.
2. It reads them the same way as every other side.
3. It keeps only the early ones, meaning the market reads open and the world is still quiet, up to ten.
4. It names the five with the most weighted votes, once the two network lenses have voted too.

Each lens's weight is its lift on the race's own graded picks: every pick of every side carries its lenses' votes, and the lift is the hit share with the lens's vote against without it, Beta-smoothed. The weight stays 1 until the lens has 10 grades on both sides, and is clamped between 0 and 3. A morning's weights see only grades known that morning.

**Its rule, written before its first sheet, is the strict one** (the same as the gated ranking's): it leads only when its hits beat **all** of the simple ranking's hits on more graded mornings than they lose, two-sided sign test p ≤ 0.05, at 7 and 14 days. The 3-day line is printed beside the rule.

**Look only.** Nothing of Radar V1 or V2 changes. The council is sealed nowhere and posted nowhere. Whether combining the lenses beats the simple ranking is exactly what its record will show; until it does, nothing says it does.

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
- Weighted ensembles in research: [Regularized ensemble forecasting (arXiv)](https://arxiv.org/html/2602.11379v2), [Stacking for e-commerce demand (MDPI)](https://doi.org/10.3390/math13213436)
