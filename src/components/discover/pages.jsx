import { sellerLabel, styleTitle } from "../../lib/styleNames.js";
// LikeLink public pages. All data comes from the public graph
// (src/lib/publicDiscovery.js); every section that lacks real evidence shows
// an honest state instead of a filler.
import { dealLine } from "../../lib/growth/dealTruth.js";
import { priceAnswer } from "../../lib/growth/priceAnswer.js";
import { CATEGORY_GROUPS, groupOf } from "../../lib/v2/editorial.js";
import { rankTrending, seasonOf, showcaseReady, wavesOn } from "../../lib/v2/trendRank.js";
import { SHELF_FILTERS, joinedAt, keepsFilter, shelfCounts } from "../../lib/storeShelf.js";
import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpLeft,
  BookOpen,
  Clapperboard,
  Compass,
  Flame,
  Heart,
  LayoutGrid,
  Package,
  Play,
  Printer,
  Ruler,
  Search,
  SlidersHorizontal,
  Sparkles,
  Gift,
  Tag,
  TrendingUp,
  Users,
} from "lucide-react";
import { useMarketplace } from "../../context/MarketplaceContext";
import { MAGIC_PATH, firstLink } from "../../lib/growth/magic.js";
import {
  collectionsFor,
  findCollection,
  findCreator,
  lunaPicks,
  productInsights,
  relatedProducts,
  offersOf,
  evidenceOf,
  searchGraph,
  enCount,
  hasStorePrices,
  heCount,
  TREND_MIN_EVENTS,
  TREND_WINDOW_DAYS,
} from "../../lib/publicDiscovery.js";
import { creatorPath, productPath } from "../../lib/acquisition.js";
import { GUIDE, GUIDE_PATH, guideCheck, guideCheckPath, guideExamples } from "../../lib/guide.js";
import { saleChecks, salePath, salePicks, saleSeason, seasonName } from "../../lib/saleSeason.js";
import { saleReport, saleReportLines } from "../../lib/growth/saleReport.js";
import { PRICES_HOME } from "../../lib/growth/realDeal.js";
import { GIFT_BUDGETS, finderQuery, giftGroups, giftMatches, parseFinder } from "../../lib/giftFinder.js";
import { NAME_MAX, WISH_MAX, parseWish, whatsappShare, wishMessage, wishUrl } from "../../lib/wishlist.js";
import { braceletFromWrist, CARD_MM, CARD_PX, pxPerMm, RING_DIAMETER_MM, ringFromCircumference, ringFromDiameter, SIZE_PAGE, SIZE_PATH, sizeProducts } from "../../lib/sizeTool.js";
import { trackAcquisition, trackSiteEvent } from "../../lib/acquisitionTrack.js";
import { trackReferralClick } from "../../lib/referral.js";
import { trackLanding } from "../../lib/funnel.js";
import { enginePicksFrom } from "../../lib/growth/enginePicks.js";
import { imageHandoff, SearchBox } from "./hero";
import { LuxeHome } from "./luxe";
import { RadarHome } from "./radarHome";
import { TrendsFront } from "./StoreFront.jsx";
import { StyleEdit } from "./StyleEdit.jsx";
import { EditorialProductImage } from "./EditorialImage.jsx";
import { picturesOf } from "../../lib/v2/storeHome.js";
import { IMAGE_PROVENANCE, imageProvenance } from "../../lib/discovery/catalogIntegrity.js";
import { dupeLook, lookOfProduct } from "../../lib/dupeLooks.js";
import { STORE_GALLERY_PICKS, lookLabel, lookOf } from "../../lib/looks.js";
import { rankProducts } from "../../lib/skills/catalogRules.js";
import { SELLER_REVIEWED } from "../../lib/reelsFeed.js";
import { storefrontPosts, reelsFeedOrder } from "../../lib/homeShowcase.js";
import { groupOfKind, productKind, shopGroups, shopKinds } from "../../lib/siteMap.js";
import {
  categoryName,
  CollectionCard,
  CreatorAvatar,
  CreatorCard,
  DealCard,
  Disclosure,
  EmptyState,
  FollowButton,
  formatPrice,
  Go,
  Img,
  LunaInsight,
  Media,
  MediaBadge,
  PriceLine,
  priceCheckedAt,
  ProductCard,
  Rail,
  ReelCard,
  SaveButton,
  SectionHead,
  ShareButton,
  ShopButton,
  sized,
  StyleBadge,
  TelegramJoin,
  TrendCard,
  TrustBadge,
  useL,
  NavCtx,
} from "./kit";

/* ----------------------------------------------------------------- helpers */

function viewedIds() {
  try {
    const v = JSON.parse(sessionStorage.getItem("ll_viewed") || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function useQueryParam(name) {
  const [value, setValue] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get(name) || "";
    } catch {
      return "";
    }
  });
  const set = (v) => {
    setValue(v);
    try {
      const u = new URL(window.location.href);
      if (v) u.searchParams.set(name, v);
      else u.searchParams.delete(name);
      window.history.replaceState(window.history.state, "", `${u.pathname}${u.search}`);
    } catch {
      /* ignore */
    }
  };
  return [value, set];
}

const PRICE_BANDS = [
  { id: "under50", he: "עד ₪50", en: "Under ₪50", test: (p) => p > 0 && p < 50 },
  { id: "under100", he: "עד ₪100", en: "Under ₪100", test: (p) => p > 0 && p < 100 },
  { id: "100-250", he: "₪100–250", en: "₪100–250", test: (p) => p >= 100 && p <= 250 },
  { id: "250plus", he: "₪250 ומעלה", en: "₪250+", test: (p) => p > 250 },
];

/** Pinterest-like masonry with a varied rhythm of card heights. */
function Masonry({ products, graph, eagerFirst = false }) {
  const ratios = ["4 / 5", "3 / 4", "1 / 1", "4 / 5", "2 / 3", "1 / 1"];
  return (
    <div className="columns-2 gap-3 md:columns-3 md:gap-4 xl:columns-4">
      {products.map((p, i) => (
        <div key={p.id} className="mb-3 break-inside-avoid md:mb-4">
          <ProductCard product={p} creator={graph.creatorById.get(p.marketerId)} ratio={ratios[i % ratios.length]} eager={eagerFirst && i < 4} />
        </div>
      ))}
    </div>
  );
}

function Grid({ products, graph, cols = "grid-cols-2 md:grid-cols-3 xl:grid-cols-4", why = null, showCreator = true }) {
  return (
    <div className={`grid ${cols} gap-3 md:gap-4`}>
      {products.map((p) => (
        <ProductCard key={p.id} product={p} creator={graph.creatorById.get(p.marketerId)} why={why ? why.get(p.id) : null} showCreator={showCreator} />
      ))}
    </div>
  );
}

/**
 * What the marketing engine published to LikeLink's own feed. Only posts whose
 * product is in the public graph (or a LikeLink page) are shown. Each link
 * keeps its creative id (cid), so a visit from here is measured.
 */
function EnginePicks({ graph }) {
  const { L, lang } = useL();
  const [posts, setPosts] = useState([]);
  useEffect(() => {
    let alive = true;
    fetch("/api/store?mode=brand-pulse")
      .then((r) => r.json())
      .then((d) => { if (alive && d?.ok) setPosts(enginePicksFrom(d.posts, graph)); })
      .catch(() => {});
    return () => { alive = false; };
  }, [graph]);
  if (!posts.length) return null;
  return (
    <Section labelledBy="h-engine">
      <SectionHead id="h-engine" kicker={<><Sparkles size={14} /> {L("לונה מקדמת עכשיו", "Luna is promoting")}</>} title={L("מה עלה עכשיו בפיד של LikeLink", "Fresh on the LikeLink feed")} sub={L("פוסטים שמנוע השיווק פרסם כאן. כל לינק נמדד, וסרטון מסומן אם הוא אנימציה", "Posts the marketing engine published here. Every link is measured; animation is labelled")} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {posts.map((x) => (
          <Go key={x.id} to={x.to} onClick={() => setTimeout(trackLanding, 0)} className="lx-card block overflow-hidden" style={{ borderRadius: 18 }}>
            {x.image ? <Media src={x.image} alt={x.title} ratio="4 / 3" width={480} /> : null}
            <div className="p-4">
              <p className="text-[15px] font-bold leading-snug">{x.hook}</p>
              <p className="lx-mute mt-1 text-[13px]">{x.title}{x.price ? ` · ${formatPrice(x.price, lang)}` : ""}</p>
              {x.animated ? <p className="lx-mute mt-2 text-[12px]">{L("כולל סרטון · אנימציה ממוחשבת, לא צולם", "Includes a computer-animated video")}</p> : null}
              {x.affiliate ? <p className="lx-mute mt-1 text-[11px]">{L("#פרסומת · קישור שותפים", "Ad · affiliate link")}</p> : null}
            </div>
          </Go>
        ))}
      </div>
    </Section>
  );
}

function Section({ children, className = "", id, labelledBy }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={`lx-wrap mt-14 md:mt-20 ${className}`}>
      {children}
    </section>
  );
}

function PageHero({ kicker, title, sub, children }) {
  return (
    <div className="lx-wrap ll-page-hero pt-8 md:pt-12">
      {kicker ? <p className="lx-kicker mb-2">{kicker}</p> : null}
      <h1 className="lx-display text-[36px] md:text-[56px]">{title}</h1>
      {sub ? <p className="lx-mute mt-3 max-w-2xl text-[15px] leading-7 md:text-[17px]">{sub}</p> : null}
      {children}
    </div>
  );
}

function CategoryChips({ graph, active, base = "/discover", allLabel }) {
  const { L, lang } = useL();
  return (
    <div className="-mx-4 mt-6 overflow-x-auto px-4 md:mx-0 md:px-0" style={{ scrollbarWidth: "none" }}>
      <div className="flex w-max gap-2">
        <Go to={base} className="lx-chip" aria-current={!active ? "page" : undefined}>{allLabel || L("הכל", "All")}</Go>
        {graph.categories.map((c) => (
          <Go key={c.id} to={`${base}/${encodeURIComponent(c.id)}`} className="lx-chip" aria-current={active === c.id ? "page" : undefined}>
            {categoryName(c.id, lang)} <span className="opacity-60">{c.count}</span>
          </Go>
        ))}
      </div>
    </div>
  );
}

const MATCH_LABEL_HE = { same_photo: "נראה כמו אותה תמונה", similar: "התאמה דומה" };
const MATCH_LABEL_EN = { same_photo: "Looks like the same photo", similar: "Similar match" };
/* --------------------------------------------------------------------- home */

export function HomePage() {
  useEffect(() => {
    trackSiteEvent("landing_view", { page: "/" });
  }, []);
  // The home is Radar V2 (the owner, 29.11): product forecasts locked before the market moves
  // (radarHome.jsx). The creators' home moved to /shop, as it was.
  return <RadarHome />;
}

/** The creators' home (/shop): one promise, real footage, clean imagery (luxe.jsx). The engine's own
 *  published picks join only when it has some. */
export function ShopHomePage({ graph }) {
  useEffect(() => {
    trackSiteEvent("landing_view", { page: "/shop" });
  }, []);
  return <LuxeHome graph={graph} feature={<StyleEdit graph={graph} id="style-edit-shop" />} extra={<EnginePicks graph={graph} />} />;
}

function pickReason(reason, L) {
  if (!reason) return "";
  if (reason.kind === "saved") return L(`כי שמרת את „${reason.productTitle}”`, `Because you saved “${reason.productTitle}”`);
  if (reason.kind === "viewed") return L(`כי צפית ב„${reason.productTitle}”`, `Because you viewed “${reason.productTitle}”`);
  return L(`כי את/ה עוקב/ת אחרי ${reason.creatorName}`, `Because you follow ${reason.creatorName}`);
}

/* ----------------------------------------------------------------- discover */

export function DiscoverPage({ graph, category }) {
  const { L, lang } = useL();
  const { favorites, following } = useMarketplace();
  const picks = useMemo(() => lunaPicks(graph, { favorites, following, viewed: viewedIds() }), [graph, favorites, following]);
  const inCat = category ? graph.products.filter((p) => p.category === category) : null;

  useEffect(() => {
    trackSiteEvent("landing_view", { page: category ? `/discover/${category}` : "/discover" });
  }, [category]);

  if (category) {
    const creators = graph.creators.filter((c) => c.categories.includes(category));
    const boards = graph.collections.filter((c) => c.category === category || c.productIds.some((id) => graph.byId.get(id)?.category === category && c.kind === "curated"));
    return (
      <>
        <PageHero kicker={<><Compass size={14} /> {L("גילוי", "Discover")}</>} title={categoryName(category, lang)} sub={inCat.length ? L(`${inCat.length === 1 ? "מוצר מאושר אחד" : `${inCat.length} מוצרים מאושרים`} בקטגוריה`, `${inCat.length} approved ${inCat.length === 1 ? "product" : "products"} in this category`) : L("אין כרגע מוצרים מאושרים בקטגוריה הזו.", "No approved products in this category yet.")}>
          <CategoryChips graph={graph} active={category} />
        </PageHero>
        <section className="lx-wrap mt-8">
          {inCat.length ? <Masonry products={inCat} graph={graph} eagerFirst /> : <EmptyState icon={Package} title={L("עוד אין כאן מוצרים", "Nothing here yet")} body={L("נסו קטגוריה אחרת או חפשו.", "Try another category or search.")}><Go to="/discover" className="lx-btn lx-btn-primary lx-btn-sm">{L("לכל הגילוי", "All discovery")}</Go></EmptyState>}
        </section>
        {creators.length ? (
          <Section>
            <SectionHead title={L(`יוצרים ב${categoryName(category, lang)}`, `${categoryName(category, lang)} creators`)} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{creators.map((c) => <CreatorCard key={c.id} creator={c} graph={graph} />)}</div>
          </Section>
        ) : null}
        {boards.length ? (
          <Section>
            <SectionHead title={L("אוספים קשורים", "Related collections")} />
            <Rail item="minmax(260px, 320px)">{boards.map((c) => <CollectionCard key={c.id} collection={c} />)}</Rail>
          </Section>
        ) : null}
      </>
    );
  }

  return (
    <>
      <PageHero kicker={<><Compass size={14} /> {L("גילוי", "Discover")}</>} title={L("מה תגלו היום?", "What will you find today?")} sub={L("פיד ויזואלי של כל מה שבקטלוג — לפי קטגוריה, תקציב, יוצר/ת ואוסף.", "A visual feed of the whole catalog — by category, budget, creator and collection.")}>
        <CategoryChips graph={graph} active={null} />
      </PageHero>

      {picks.products.length ? (
        <Section className="!mt-10">
          <SectionHead kicker={<><Sparkles size={14} /> Luna</>} title={L("בשבילך", "For you")} sub={pickReason(picks.reason, L)} />
          <Rail item="minmax(176px, 210px)">{picks.products.map((p) => <ProductCard key={p.id} product={p} creator={graph.creatorById.get(p.marketerId)} />)}</Rail>
        </Section>
      ) : null}

      {graph.trends.length ? (
        <Section>
          <SectionHead kicker={<><Flame size={14} /> {L("עכשיו חם", "Trending")}</>} title={L("טרנדים עם ראיות", "Trends with evidence")} to="/trends" />
          <Rail item="minmax(230px, 280px)">{graph.trends.map((t) => <TrendCard key={t.category} trend={t} graph={graph} />)}</Rail>
        </Section>
      ) : null}

      {graph.attention.length ? (
        <Section>
          <SectionHead kicker={<><TrendingUp size={14} /> {L("תשומת לב", "Attention")}</>} title={L("מוצרים שמקבלים תשומת לב", "Products getting attention")} sub={L(`לפי צפיות וקליקים שנרשמו ב־${TREND_WINDOW_DAYS} ימים`, `By views and clicks recorded in ${TREND_WINDOW_DAYS} days`)} />
          <Rail item="minmax(176px, 210px)">{graph.attention.slice(0, 10).map((p) => <ProductCard key={p.id} product={p} creator={graph.creatorById.get(p.marketerId)} />)}</Rail>
        </Section>
      ) : null}

      {graph.creators.length ? (
        <Section>
          <SectionHead kicker={<><Users size={14} /> {L("יוצרים", "Creators")}</>} title={L("יוצרים שכדאי להכיר", "Creators worth knowing")} to="/creators" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{graph.creators.slice(0, 3).map((c) => <CreatorCard key={c.id} creator={c} graph={graph} />)}</div>
        </Section>
      ) : null}

      {hasStorePrices(graph.products) ? (
        <Section>
          <SectionHead kicker={<><Tag size={14} /> {L("לפי צורך", "By need")}</>} title={L("לפי תקציב", "By budget")} />
          <div className="flex flex-wrap gap-2">
            {PRICE_BANDS.map((b) => {
              const n = graph.products.filter((p) => b.test(Number(p.price))).length;
              return n ? <Go key={b.id} to={`/products?price=${b.id}`} className="lx-chip">{lang === "he" ? b.he : b.en} <span className="opacity-60">{n}</span></Go> : null;
            })}
          </div>
        </Section>
      ) : null}

      {graph.categories.map((c) => (
        <Section key={c.id}>
          <SectionHead title={categoryName(c.id, lang)} sub={L(heCount(c.count, "products"), enCount(c.count, "products"))} to={`/discover/${encodeURIComponent(c.id)}`} />
          <Rail item="minmax(176px, 210px)">{c.productIds.slice(0, 10).map((id) => { const p = graph.byId.get(id); return <ProductCard key={id} product={p} creator={graph.creatorById.get(p.marketerId)} />; })}</Rail>
        </Section>
      ))}

      {graph.collections.length ? (
        <Section>
          <SectionHead kicker={L("אוספים", "Collections")} title={L("לדפדף לפי לוח", "Browse by board")} to="/collections" />
          <Rail item="minmax(260px, 320px)">{graph.collections.map((c) => <CollectionCard key={c.id} collection={c} />)}</Rail>
        </Section>
      ) : null}
    </>
  );
}

/* ----------------------------------------------------------------- products */

export function ProductsPage({ graph, category }) {
  const { L, lang } = useL();
  const { loading } = useMarketplace();
  const [price, setPrice] = useQueryParam("price");
  const [sort, setSort] = useQueryParam("sort");
  const [only, setOnly] = useQueryParam("only");
  const [kind, setKind] = useQueryParam("kind");
  const [group, setGroup] = useQueryParam("group");
  // A dupe's look (/products?look=tennis-bracelet, from the dupes tiles): the products that carry it (dupeLooks.js).
  const [look, setLook] = useQueryParam("look");
  const lookNow = dupeLook(look);
  // The place first (תכשיטים, אופנה ונעליים…), then the kinds under it (6.12, the owner: "a category, jewellery, and
  // under it ring, earrings"). A kind's address (/products?kind=rings, from the menu) opens inside its own place.
  const groupNow = CATEGORY_GROUPS.find((g) => g.id !== "all" && g.id === (group || groupOfKind(kind))) || null;
  const priced = hasStorePrices(graph.products);
  // The places that hold products (every place while the catalog is still loading).
  const places = useMemo(() => {
    const held = new Set(shopGroups(graph.products).map((g) => g.id));
    return CATEGORY_GROUPS.filter((g) => g.id === "all" || !graph.products.length || held.has(g.id));
  }, [graph.products]);
  // The kinds of item this place really has (rings, earrings…); a chip row only inside a place, with two or more.
  // What the shelf really shows (the store order leaves out pictures a person rejected): every count is of these.
  const shelf = useMemo(() => graph.products.filter(showcaseReady), [graph.products]);
  const inCategory = shelf.filter((p) => (!category || p.category === category) && (!groupNow || groupOf(p) === groupNow.id));
  const kinds = groupNow ? shopKinds(inCategory).sort((a, b) => groupNow.kinds.findIndex((k) => k.toLowerCase() === a.id) - groupNow.kinds.findIndex((k) => k.toLowerCase() === b.id)) : [];
  const kindNow = kinds.find((k) => k.id === kind) || null;
  const band = priced ? PRICE_BANDS.find((b) => b.id === price) : null;
  // Products with a playable, labelled video (graph.reels holds only playable media).
  const withVideo = useMemo(() => new Set(graph.reels.flatMap((r) => r.productIds)), [graph.reels]);
  // The default order is the discovery-ranking skill's (src/lib/skills/catalogRules.js): own store link,
  // a video a person checked, a clean image, a checked price. Never popularity.
  const order = useMemo(() => {
    const checked = new Set(graph.reels.filter((r) => (r.style === "seller_video" && SELLER_REVIEWED[r.productIds[0]]) || r.style === "real_ugc" || ((r.style === "seller_lookbook" || r.style === "seller_photo_reel") && STORE_GALLERY_PICKS[r.productIds[0]])).map((r) => r.productIds[0]));
    return new Map(rankProducts(graph.products, { verifiedVideoIds: checked }).map((r, i) => [r.id, i]));
  }, [graph.products, graph.reels]);
  const videoOnly = only === "video";
  // The shelf's quick filters (storeShelf.js): real deals by the radar's price record, new on the site, with video.
  const quick = SHELF_FILTERS.some((f) => f.id === only) ? only : "";
  const inKind = inCategory.filter((p) => (!kindNow || productKind(p) === kindNow.id) && (!lookNow || lookOfProduct(p) === lookNow.id));
  const counts = shelfCounts(inKind, { withVideo });
  let list = inKind.filter((p) => (!band || band.test(Number(p.price))) && keepsFilter(quick, p, { withVideo }));
  const videoCount = counts.video;
  // The evergreen order (src/lib/v2/trendRank.js): fresh finds and real attention first, the season and the year's
  // waves lifted, what lingers rotates down, variety across kinds, pictures rejected by eye out; the catalog's own
  // quality order (rankProducts) is one of its inputs.
  list = rankTrending([...list].sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9)), { qualityOrder: order });
  if (priced && sort === "price-asc") list = [...list].sort((a, b) => (Number(a.price) || Infinity) - (Number(b.price) || Infinity));
  if (priced && sort === "price-desc") list = [...list].sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
  if (sort === "new") list = [...list].sort((a, b) => (joinedAt(b) || 0) - (joinedAt(a) || 0));
  // The filter column opens as a full sheet on a phone (the button "סינון"), and sits at the side on a computer.
  const [sheet, setSheet] = useState(false);
  const filtered = !!(groupNow || kindNow || band || quick || lookNow);
  const clearAll = () => { setPrice(""); setOnly(""); setKind(""); setGroup(""); setLook(""); };
  const groupCount = (g) => (g.id === "all" ? shelf.length : shelf.filter((p) => groupOf(p) === g.id).length);
  const bandCount = (b) => inKind.filter((p) => b.test(Number(p.price)) && keepsFilter(quick, p, { withVideo })).length;
  const where = lookNow ? (lang === "he" ? lookNow.he : lookNow.en) : kindNow ? (lang === "he" ? kindNow.he : kindNow.en) : groupNow ? (lang === "he" ? groupNow.he : groupNow.en) : category ? categoryName(category, lang) : null;
  const quickNow = SHELF_FILTERS.find((f) => f.id === quick) || null;

  return (
    <>
      <PageHero
        kicker={<><Go to="/" className="hover:underline">{L("דף הבית", "Home")}</Go> / <Go to="/products" className="hover:underline">{L("חנות", "Shop")}</Go>{lookNow ? <> / <Go to="/trends" className="hover:underline">{L("דיופים", "Dupes")}</Go></> : groupNow && kindNow ? <> / {lang === "he" ? groupNow.he : groupNow.en}</> : null}</>}
        title={quickNow && !where ? L(quickNow.he, quickNow.en) : where || L("כל המוצרים", "All products")}
        sub={lookNow ? L("דיופ: הלוק של פריט מוכר מעולם המותגים, במחיר של החנות", "A dupe: the look of a well-known item from the brands, at the shop's price") : quickNow ? L(quickNow.tip.he, quickNow.tip.en) : null}
      />
      <section className="lx-wrap tx-catalog">
        <aside className={`tx-filters${sheet ? " is-open" : ""}`} aria-label={L("סינון", "Filters")} id="tx-filters">
          <div className="tx-filters-head">
            <span className="tx-filters-title">{L("סינון לפי", "Filter by")}</span>
            {filtered ? <button type="button" className="tx-clear" onClick={clearAll}>{L("ניקוי הכל", "Clear all")}</button> : null}
          </div>
          <details className="tx-facet" open>
            <summary>{L("קטגוריה", "Category")}</summary>
            {/* The store's five places (30.11), each with how many products it holds. */}
            <div className="tx-facet-list"><div className="ll-groups" role="group" aria-label={L("קטגוריות", "Categories")}>
              {places.map((g) => {
                const on = g.id === "all" ? !groupNow : groupNow?.id === g.id;
                return <button key={g.id} type="button" className="ll-group" aria-pressed={on} onClick={() => { setGroup(g.id === "all" ? "" : g.id); setKind(""); }}>{lang === "he" ? g.he : g.en} <span className="tx-n">{groupCount(g)}</span></button>;
              })}
            </div></div>
          </details>
          {/* Under the chosen place, its kinds: "כל התכשיטים", then טבעות, עגילים… */}
          {kinds.length >= 2 ? (
            <details className="tx-facet" open>
              <summary>{L("סוג מוצר", "Kind of item")}</summary>
              <div className="tx-facet-list" role="group" aria-label={L("סוג מוצר", "Kind of item")}>
                <button type="button" className="tx-opt" aria-pressed={!kindNow} onClick={() => { setGroup(groupNow.id); setKind(""); }}>{L(groupNow.allHe, groupNow.allEn)}</button>
                {kinds.map((k) => (
                  <button key={k.id} type="button" className="tx-opt" aria-pressed={kindNow?.id === k.id} onClick={() => { setGroup(groupNow.id); setKind(kindNow?.id === k.id ? "" : k.id); }}>
                    {lang === "he" ? k.he : k.en} <span className="tx-n">{k.count}</span>
                  </button>
                ))}
              </div>
            </details>
          ) : null}
          <details className="tx-facet" open>
            <summary>{L("מבצעים וחדש", "Deals & new")}</summary>
            <div className="tx-facet-list" role="group" aria-label={L("מבצעים וחדש", "Deals & new")}>
              {SHELF_FILTERS.map((f) => {
                const n = counts[f.id];
                const button = (
                  <button key={f.id} type="button" className="tx-opt" aria-pressed={quick === f.id} data-tip={L(f.tip.he, f.tip.en)} onClick={() => setOnly(quick === f.id ? "" : f.id)}>
                    {f.id === "video" ? <Play size={13} aria-hidden="true" /> : null}{L(f.he, f.en)} <span className="tx-n">{n}</span>
                  </button>
                );
                // A filter never offers an empty shelf: a 'with video' choice never says 0.
                if (f.id === "video") return videoCount > 0 || videoOnly ? button : null;
                return n || quick === f.id ? button : null;
              })}
            </div>
          </details>
          {priced ? (
            <details className="tx-facet" open>
              <summary>{L("מחיר", "Price")}</summary>
              <div className="tx-facet-list" role="group" aria-label={L("מחיר", "Price")}>
                <button type="button" className="tx-opt" aria-pressed={!price} onClick={() => setPrice("")}>{L("כל המחירים", "Any price")}</button>
                {PRICE_BANDS.map((b) => {
                  const n = bandCount(b);
                  return n || price === b.id ? <button key={b.id} type="button" className="tx-opt" aria-pressed={price === b.id} onClick={() => setPrice(price === b.id ? "" : b.id)}>{lang === "he" ? b.he : b.en} <span className="tx-n">{n}</span></button> : null;
                })}
              </div>
            </details>
          ) : (
            <p className="mt-3 text-[13px] opacity-70">{L("המחירים מתעדכנים מהחנות: המחיר העדכני מופיע בעמוד המוצר בחנות.", "Prices come from the store: the current price is on the store's product page.")}</p>
          )}
          <p className="lx-mute mt-4 text-[12px] leading-5">
            {L("הסדר המומלץ: קודם מוצרים עם קישור משלהם לחנות, סרטון שנבדק ותמונה נקייה.", "The recommended order: products with their own store link, a checked video and a clean image come first.")}{" "}
            <Go to="/status" className="underline underline-offset-2">{L("מה נבדק", "What was checked")}</Go>
          </p>
          <button type="button" className="tx-close" onClick={() => setSheet(false)}>{L(`הצגת ${heCount(list.length, "products")}`, `Show ${enCount(list.length, "products")}`)}</button>
        </aside>
        <div className="tx-results">
          <div className="tx-results-bar">
            <button type="button" className="tx-open-filters" aria-controls="tx-filters" aria-expanded={sheet} onClick={() => setSheet(true)}>
              <SlidersHorizontal size={15} aria-hidden="true" /> {L("סינון", "Filter")}{filtered ? " ·" : ""}
            </button>
            <span className="tx-count">{L(heCount(list.length, "products"), enCount(list.length, "products"))}</span>
            <label className="tx-sort">
              <span>{L("מיון", "Sort")}</span>
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label={L("מיון", "Sort")}>
                <option value="">{L("מומלצים", "Recommended")}</option>
                <option value="new">{L("החדשים באתר", "Newest on the site")}</option>
                {priced ? <option value="price-asc">{L("מחיר: מהנמוך", "Price: low to high")}</option> : null}
                {priced ? <option value="price-desc">{L("מחיר: מהגבוה", "Price: high to low")}</option> : null}
              </select>
            </label>
          </div>
          {list.length ? (
            <Grid products={list} graph={graph} cols="" showCreator={graph.creators.length > 1} />
          ) : filtered ? (
            <EmptyState icon={Search} title={L("עוד שקט בסינון הזה: כל המוצרים מחכים בקטגוריה הכללית", "This filter is quiet for now: every product waits under All")}><button type="button" className="lx-btn lx-btn-primary lx-btn-sm" onClick={clearAll}>{L("לכל המוצרים", "See all products")}</button></EmptyState>
          ) : (
            <EmptyState icon={Package} title={loading ? L("המוצרים נטענים…", "Loading the products…") : category ? L("עוד שקט בקטגוריה הזאת: המוצרים הבאים בדרך", "This category is quiet for now: the next products are on their way") : L("המדף מתמלא: המוצרים הראשונים בדרך", "The shelf is filling: the first products are on their way")}>
              {category && !loading ? <Go to="/products" className="lx-btn lx-btn-primary lx-btn-sm">{L("לכל המוצרים", "All products")}</Go> : null}
            </EmptyState>
          )}
        </div>
      </section>
      <p className="lx-wrap ll-store-wrap ll-store-note">{L(`#פרסומת · כל כפתור לחנות כאן הוא קישור שותפים: על קנייה דרכו היוצר/ת מקבל/ת עמלה מהחנות, במחיר זהה בשבילך. העונה עכשיו: ${seasonOf().he}${wavesOn().length ? ` · ${wavesOn().map((w) => w.he).join(" · ")}` : ""}.`, `#ad · every store button here is an affiliate link: the creator earns a commission from the store at the same price for you. The season now: ${seasonOf().id}.`)}</p>
    </>
  );
}

/* ----------------------------------------------------------------- creators */

export function CreatorsPage({ graph, category, navigate }) {
  const { L, lang } = useL();
  const list = category ? graph.creators.filter((c) => c.categories.includes(category)) : graph.creators;
  useEffect(() => {
    trackSiteEvent("creator_landing_view", { page: category ? `/creators/${category}` : "/creators" });
  }, [category]);
  const openStudio = () => {
    trackAcquisition("creator_cta_click", "פתחת Studio מעמוד היוצרים", { page: "/creators" });
    trackSiteEvent("studio_opened", { page: "/creators" });
    navigate("/studio");
  };
  return (
    <>
      <PageHero kicker={<><Users size={14} /> {L("יוצרים", "Creators")}</>} title={L("יוצרים שכדאי להכיר", "Creators worth knowing")} sub={L("כל יוצר/ת כאן מחזיק/ה חנות אמיתית עם מוצרים מאושרים.", "Every creator here runs a real shop with approved products.")}>
        <CategoryChips graph={graph} active={category} base="/creators" />
      </PageHero>
      <section className="lx-wrap mt-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((c) => <CreatorCard key={c.id} creator={c} graph={graph} />)}
          <div className="flex h-full flex-col justify-between rounded-[20px] p-6 text-white" style={{ background: "linear-gradient(150deg,#17131f,#3b2160 60%,#d22f5d)" }}>
            <div>
              <p className="lx-display text-[26px] leading-tight">{L("יש לך קהל? הפכו אותו לחנות.", "Have an audience? Turn it into a shop.")}</p>
              <p className="mt-2 text-[14px] leading-6 opacity-85">{L("גלו, צרו, פרסמו ומדדו לפי כללי התוכנית האמיתיים. כל מוצר וקליק מקבלים ייחוס ברור.", "Discover, create, publish and measure under the real program rules. Every product and click keeps attribution.")}</p>
            </div>
            <button type="button" onClick={openStudio} data-testid="creator-cta" className="lx-btn mt-6 self-start bg-white" style={{ color: "#17131f" }}>{L("פתיחת חנות חינם", "Open a free shop")}</button>
          </div>
        </div>
        {!list.length ? <p className="lx-mute mt-6 text-sm">{L("אין עדיין יוצרים בקטגוריה הזו.", "No creators in this category yet.")}</p> : null}
      </section>
    </>
  );
}

function CreatorCoverPhoto({ product, images }) {
  const [gone, setGone] = useState(false);
  if (gone) return null;
  const title = product.displayTitle || product.title;
  return <Go to={productPath(product.id)} className="ll-creator-cover-photo" aria-label={title}>
    <EditorialProductImage candidates={images} alt={title} ratio="4 / 5" minWidth={180} cover="plain" onGiveUp={() => setGone(true)} />
  </Go>;
}

export function CreatorPage({ graph, slug, navigate }) {
  const { L, lang } = useL();
  const creator = findCreator(graph, slug);
  const [cat, setCat] = useState("");
  const [tab, setTab] = useQueryParam("tab");
  // Posts whose video did not load: off the page and out of the counts.
  const [failed, setFailed] = useState(() => new Set());
  const dropReel = (id) => setFailed((s) => (s.has(id) ? s : new Set(s).add(id)));

  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get("ref");
      if (ref) trackReferralClick(ref);
    } catch {
      /* ignore */
    }
  }, []);

  if (!creator) return <NotFound navigate={navigate} what="creator" />;
  const products = creator.productIds.map((id) => graph.byId.get(id));
  const shop = cat ? products.filter((p) => p.category === cat) : products;
  // One post per product: its best video, footage of the real product first
  // (a person's own clip, then the seller's), then Luna's labelled reels.
  // A failed video leaves before the choice, so the product's next video takes its place.
  const reels = storefrontPosts(graph.reels.filter((r) => r.creatorId === creator.id && !failed.has(r.id)), creator.productIds);
  const boards = graph.collections.filter((c) => c.creatorIds.includes(creator.id) && c.kind !== "creator");
  // LTK's storefront: the creator's posts first (each video with its product
  // under it), then the products, then the collections. Only real counts of
  // what is on the page; no followers, views or clicks.
  const tabs = [
    reels.length ? { id: "videos", he: "סרטונים", en: "Videos", n: reels.length } : null,
    { id: "products", he: "מוצרים", en: "Products", n: products.length },
    boards.length ? { id: "collections", he: "אוספים", en: "Collections", n: boards.length } : null,
  ].filter(Boolean);
  const active = tabs.some((t) => t.id === tab) ? tab : tabs[0].id;
  const current = tabs.find((t) => t.id === active);
  // The creator's own catalog photography, never a generated campaign or an
  // assertion that the pictured products passed the Daily Edit today.
  const coverProducts = products.filter(p => p?.status === "approved" && showcaseReady(p)).map(p => ({
    product: p,
    images: picturesOf(p).filter(u => [p.image, ...(Array.isArray(p.images) ? p.images : [])].includes(u)
      && [IMAGE_PROVENANCE.MERCHANT, IMAGE_PROVENANCE.OWN].includes(imageProvenance(u))),
  })).filter(p => p.images.length).slice(0, 3);

  return (
    <>
      <section className="lx-profile ll-creator-profile" aria-labelledby="h-creator">
        <div className="lx-wrap lx-profile-in ll-creator-profile-in">
          <div className="min-w-0">
            <div className="lx-profile-who">
              <CreatorAvatar creator={creator} size={84} ring />
              <div className="min-w-0">
                <h1 id="h-creator" className="lx-profile-name">{creator.name}</h1>
                <p className="lx-profile-facts">
                  {[L(heCount(products.length, "products"), enCount(products.length, "products")), reels.length ? L(heCount(reels.length, "reels"), enCount(reels.length, "reels")) : "", boards.length ? L(heCount(boards.length, "collections"), enCount(boards.length, "collections")) : ""].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>
            {creator.bio ? <p className="lx-profile-bio">{creator.bio}</p> : null}
            {Array.isArray(creator.socials) && creator.socials.length ? (
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={L("רשתות חברתיות", "Social links")}>
                {creator.socials.map((s) => (
                  <li key={s.key}>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="me nofollow noopener noreferrer"
                      className="lx-chip"
                    >
                      {s.key}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {creator.verified ? <TrustBadge kind="verified" /> : null}
              <TrustBadge kind="attributed" />
            </div>
          </div>
          <div className="ll-creator-cover-area">
            {coverProducts.length ? <div className="ll-creator-cover" aria-label={L("תמונות מוצרים מהחנות", "Product photos from the shop")}>
              {coverProducts.map(({product, images}) => <CreatorCoverPhoto key={product.id} product={product} images={images} />)}
            </div> : null}
            <div className="lx-profile-actions ll-creator-profile-actions">
              <FollowButton creatorId={creator.id} />
              <ShareButton variant="button" path={creatorPath(creator.slug)} title={`${creator.name} | LikeLink`} marketerId={creator.id} />
            </div>
          </div>
        </div>
      </section>

      <nav className="lx-tabs" aria-label={L(`התוכן של ${creator.name}`, `${creator.name}'s content`)}>
        <div className="lx-wrap lx-tabs-in" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={active === t.id} aria-controls="creator-panel" className="lx-tab" onClick={() => setTab(t.id === tabs[0].id ? "" : t.id)}>
              {lang === "he" ? t.he : t.en} <span className="opacity-60">{t.n}</span>
            </button>
          ))}
        </div>
      </nav>

      <section id="creator-panel" role="tabpanel" aria-labelledby={`tab-${active}`} className="lx-wrap mt-6 md:mt-8">
        <h2 className="lx-sr">{lang === "he" ? current.he : current.en}</h2>
        {active === "videos" ? (
          <>
            <p className="lx-mute mb-5 text-[13px]">{L(`המוצרים ש־${creator.name} בחר/ה, בסרטונים. מתחת לכל סרטון כתוב של מי הוא, ומה המוצר.`, `The products ${creator.name} picked, on video. Under each one: whose video it is, and the product.`)}</p>
            <div className="lx-posts">
              {reels.map((r) => <ReelCard key={r.id} reel={r} graph={graph} showCreator={false} shoppable ratio="4 / 5" attribution={{ src: "likelink_creator", camp: r.id }} onBroken={dropReel} />)}
            </div>
          </>
        ) : null}
        {active === "products" ? (
          <>
            {creator.categories.length > 1 ? (
              <div className="-mx-4 mb-5 overflow-x-auto px-4 md:mx-0 md:px-0" style={{ scrollbarWidth: "none" }}>
                <div className="flex w-max gap-2">
                  <button type="button" className="lx-chip" aria-pressed={!cat} onClick={() => setCat("")}>{L("הכל", "All")}</button>
                  {creator.categories.map((c) => <button key={c} type="button" className="lx-chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{categoryName(c, lang)}</button>)}
                </div>
              </div>
            ) : null}
            <Grid products={shop} graph={graph} />
          </>
        ) : null}
        {active === "collections" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{boards.map((c) => <CollectionCard key={c.id} collection={c} />)}</div>
        ) : null}
      </section>
    </>
  );
}

/* ------------------------------------------------------------------ product */

/** At the buy button: is this price good today by the radar's own record, and the alert for the morning it drops. */
function PriceAnswer({ product }) {
  const { L, lang } = useL();
  const a = priceAnswer(product, lang);
  if (!a) return null;
  return (
    <div className={`lx-price-answer is-${a.tone}`} role="note">
      <p className="lx-price-answer-head">{a.head}</p>
      <p className="lx-price-answer-line">{a.line}</p>
      <div className="lx-price-answer-acts">
        <Go to={a.watchTo} className="lx-btn lx-btn-primary lx-btn-sm">🔔 {L("התראה כשהמחיר יורד", "Alert me when it drops")}</Go>
        <Go to={a.checkTo} className="lx-btn lx-btn-ghost lx-btn-sm">{L("בדיקה מלאה של המוצר", "Full product check")}</Go>
      </div>
    </div>
  );
}

export function ProductPage({ graph, id, navigate }) {
  const { L, lang } = useL();
  const { recordProductView, marketers } = useMarketplace();
  const product = graph.byId.get(id);
  const creator = product ? graph.creatorById.get(product.marketerId) : null;

  useEffect(() => {
    if (product && recordProductView) recordProductView(product);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  if (!product || !creator) return <NotFound navigate={navigate} what="product" />;
  const owner = (marketers || []).find((m) => m.id === product.marketerId);
  const insights = productInsights(graph, product).map((i) => (lang === "he" ? i.he : i.en));
  const related = relatedProducts(graph, product, 10);
  const offers = offersOf(product, graph);
  const more = graph.products.filter((p) => p.marketerId === creator.id && p.id !== product.id).slice(0, 10);
  const boards = collectionsFor(graph, product.id);
  const reels = graph.reels.filter((r) => r.productIds.includes(product.id));
  const tags = (Array.isArray(product.tags) ? product.tags : []).filter((t) => typeof t === "string").slice(0, 6);
  const heroVideo = product.media.video && (product.media.state === "REAL_VIDEO" || !product.media.image) ? product.media.video : null;
  // The same clean image the home page and the cards show (a frame of the
  // seller's video that ships with the site), named as the seller's.
  const look = heroVideo ? null : lookOf(product.id);

  return (
    <>
      <div className="lx-wrap pt-5 md:pt-8">
        <nav aria-label={L("פירורי לחם", "Breadcrumb")} className="lx-mute flex flex-wrap items-center gap-1.5 text-[13px]">
          <Go to="/" className="hover:underline">{L("בית", "Home")}</Go> <span aria-hidden="true">/</span>
          <Go to={`/discover/${encodeURIComponent(product.category || "Other")}`} className="hover:underline">{categoryName(product.category, lang)}</Go>
        </nav>
        <div className="mt-4 grid gap-6 md:grid-cols-2 md:gap-10 lg:grid-cols-[1.15fr_1fr]">
          {/* MEDIA — the buyer sees the real product photo first; an animated
              (synthetic) reel opens the page only when there is no photo. The
              reels stay one scroll below, in "בסרטונים". */}
          <div className="md:sticky md:top-24 md:self-start">
            <div className="lx-card lx-pp-hero" style={heroVideo ? { maxWidth: "min(100%, calc(80vh * 9 / 16))", marginInline: "auto" } : undefined}>
              <Media src={look?.src || product.media.image} video={heroVideo} poster={product.media.poster} alt={product.displayTitle} ratio={heroVideo ? "9 / 16" : "4 / 5"} width={1000} eager label={product.displayTitle} controls={Boolean(heroVideo)} engageId={heroVideo ? product.id : ""}>
                {heroVideo ? null : (
                  <div className="absolute start-3 top-3 flex flex-wrap gap-1.5">
                    {look ? <span className="lx-badge lx-badge-glass">{lookLabel(look.source, lang)}</span> : <MediaBadge state={product.media.state} showImage />}
                    {product.deal ? <span className="lx-badge lx-badge-rose" data-tip={dealLine(product.deal, lang)}>−{product.deal.discountPct}%</span> : null}
                  </div>
                )}
              </Media>
              <SaveButton productId={product.id} className="absolute end-3 top-3" />
            </div>
            {heroVideo ? (
              <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                <MediaBadge state={product.media.state} showImage />
                <StyleBadge style={product.media.style} />
              </div>
            ) : null}
          </div>

          {/* DETAILS */}
          <div>
            <p className="lx-kicker">{categoryName(product.category, lang)}{product.merchant ? ` · ${product.merchant}` : ""}</p>
            <h1 className="lx-display mt-2 text-[30px] leading-tight md:text-[40px]">{product.displayTitle}</h1>
            {sellerLabel(product) && <p className="lx-mute mt-2 text-[15px]">{L("שם המותג לפי המוכר", "Brand listed by seller")} · <bdi dir="ltr">{sellerLabel(product)}</bdi> · {L("המקוריות לא אומתה", "Authenticity unverified")}</p>}
            {!styleTitle(product) && product.marketingTitle && product.marketingTitle !== product.displayTitle ? <p className="lx-mute mt-2 text-[16px]">{product.marketingTitle}</p> : null}

            <Go to={creatorPath(creator.slug)} className="lx-card mt-5 flex items-center gap-3 p-3" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
              <CreatorAvatar creator={creator} size={44} />
              <span className="min-w-0 flex-1">
                <span className="lx-mute block text-[12px]">{L("נבחר על ידי", "Picked by")}</span>
                <span className="block truncate font-bold">{creator.name}</span>
              </span>
              <span className="lx-btn lx-btn-ghost lx-btn-sm">{L("לחנות", "View shop")}</span>
            </Go>

            <div className="mt-5 flex items-center justify-between gap-3">
              <PriceLine product={product} large />
              {product.merchant ? <span className="lx-mute text-[13px]">{L(`נמכר ב־${product.merchant}`, `Sold at ${product.merchant}`)}</span> : null}
            </div>
            <p className="lx-mute mt-1 text-[12px]" data-tip={L("המחיר נקרא מ־AliExpress דרך הממשק הרשמי, בשקלים ועם משלוח לישראל. הוא משתנה לפי האפשרות שבוחרים (מידה, צבע) ולפי מבצעי החנות, והמחיר הקובע הוא המחיר בקופה.", "Read from AliExpress through its official API, in ILS, shipping to Israel. It depends on the option you pick and on store sales; the checkout price is final.")}>
              {priceCheckedAt(product)
                ? L(`נבדק מול החנות ב־${new Date(priceCheckedAt(product)).toLocaleDateString("he-IL", { day: "numeric", month: "numeric" })} · המחיר והמלאי הסופיים בקופה של החנות.`, `Checked with the store on ${new Date(priceCheckedAt(product)).toLocaleDateString("en-GB", { day: "numeric", month: "numeric" })} · final price and stock at the store's checkout.`)
                : L("את המחיר, המשלוח והמלאי המעודכנים מציגה החנות. לחיצה על הכפתור פותחת את המוצר עצמו.", "The store shows the current price, shipping and stock. The button opens the product itself.")}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              <ShopButton product={product} className="flex-1" />
              <SaveButton productId={product.id} className="!h-11 !w-11" />
              <ShareButton path={productPath(product.id)} title={`${product.displayTitle} | LikeLink`} image={product.media?.image || ""} productId={product.id} marketerId={creator.id} className="!h-11 !w-11" />
            </div>
            <PriceAnswer product={product} />
            <div className="mt-3"><Disclosure product={product} /></div>
            {sizeProducts([product], "ring").length || sizeProducts([product], "bracelet").length ? (
              <Go to={SIZE_PATH} className="lx-chip mt-3 inline-flex items-center gap-1.5">
                <Ruler size={14} aria-hidden="true" /> {sizeProducts([product], "ring").length ? L("לא בטוחה במידה? מודדים מהמסך תוך דקה", "Not sure of the size? Measure it on your screen") : L("איזה אורך צמיד לבחור? מודדים בדקה", "Which bracelet length? Measure in a minute")}
              </Go>
            ) : null}
            <p className="mt-3 text-[13px]">
              <Go to={MAGIC_PATH} className="underline" data-tip={L("מדביקים קישור או כותבים בעברית מה מחפשים", "Paste a link or write in Hebrew what you want")}>
                ✨ {L("ראית מוצר בחנות אחרת? בדקי אותו בכפתור הקסם", "Saw a product in another store? Check it with the magic button")}
              </Go>
            </p>
            <TelegramJoin className="mt-3" />

            <div className="mt-4 flex flex-wrap gap-1.5">
              <TrustBadge kind="approved" />
              <TrustBadge kind="attributed" />
              {owner?.verified === true ? <TrustBadge kind="verified" /> : null}
            </div>

            {insights.length ? (
              <div className="mt-6">
                <LunaInsight title={L("למה המוצר הזה מוצג לך", "Why you're seeing this")} lines={insights} compact />
              </div>
            ) : null}

            {product.description ? (
              <div className="mt-6">
                <h2 className="text-[15px] font-bold">{L("על המוצר", "About this product")}</h2>
                <p className="mt-2 whitespace-pre-line text-[15px] leading-7" style={{ color: "var(--lx-ink-2)" }}>{product.description}</p>
              </div>
            ) : null}
            {tags.length ? (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {tags.map((t) => <Go key={t} to={`/search?q=${encodeURIComponent(t)}`} className="lx-chip !min-h-[32px] !text-[12px]">#{t}</Go>)}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {reels.length ? (
        <Section>
          <SectionHead title={L("בסרטונים", "In reels")} />
          <Rail item="minmax(160px, 200px)">{reels.map((r) => <ReelCard key={r.id} reel={r} graph={graph} showCreator={false} />)}</Rail>
        </Section>
      ) : null}
      {more.length ? (
        <Section>
          <SectionHead title={L(`עוד מ־${creator.name}`, `More from ${creator.name}`)} to={creatorPath(creator.slug)} />
          <Rail item="minmax(176px, 210px)">{more.map((p) => <ProductCard key={p.id} product={p} creator={creator} showCreator={false} />)}</Rail>
        </Section>
      ) : null}
      {offers.length ? (
        <Section>
          <SectionHead title={L(`עוד ${offers.length} המלצות לאותו מוצר`, `${offers.length} more offers for this product`)} sub={L("אותו פריט בחנות, מיוצרים אחרים — מסודר לפי ראיות אמיתיות. אתם בוחרים.", "The same store item from other creators — ordered by real evidence. You choose.")} />
          <Rail item="minmax(176px, 210px)">{offers.map(({ product: o, evidence }) => <ProductCard key={o.id} product={o} creator={graph.creatorById.get(o.marketerId)} why={evidence} />)}</Rail>
        </Section>
      ) : null}
      {related.length ? (
        <Section>
          <SectionHead title={L("אולי יעניין אותך גם", "You might also like")} />
          <Rail item="minmax(176px, 210px)">{related.map((p) => <ProductCard key={p.id} product={p} creator={graph.creatorById.get(p.marketerId)} />)}</Rail>
        </Section>
      ) : null}
      {boards.length ? (
        <Section>
          <SectionHead title={L("מופיע באוספים", "Featured in collections")} />
          <Rail item="minmax(260px, 320px)">{boards.map((c) => <CollectionCard key={c.id} collection={c} />)}</Rail>
        </Section>
      ) : null}

      {/* Mobile floating commerce bar (above the dock) */}
      {/* Not wrapped: index.css gives every "main > div" will-change: transform, which would trap a fixed child. */}
      <div className="lx-buybar lx-glass-strong md:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold">{product.displayTitle}</p>
            <PriceLine product={product} />
          </div>
          <ShopButton product={product} className="lx-btn-sm">{L("לחנות", "Shop")}</ShopButton>
        </div>
      </div>
      <div className="h-20 md:hidden" aria-hidden="true" />
    </>
  );
}

/* -------------------------------------------------------------------- reels */

export function ReelsPage({ graph }) {
  const { L, lang } = useL();
  const { recordProductView } = useMarketplace();
  const [target] = useQueryParam("r");
  // Videos whose file did not load leave the feed (no empty grey frames).
  const [failed, setFailed] = useState(() => new Set());
  const dropReel = (id) => setFailed((s) => (s.has(id) ? s : new Set(s).add(id)));
  const playable = reelsFeedOrder(graph.reels.filter((r) => !failed.has(r.id)), graph.products.map((p) => p.id));
  const hasReels = playable.length > 0;
  // Without published reels, the same immersive pager shows product stories
  // built from real product photos — clearly labelled as photos, never as video.
  const items = hasReels
    ? playable.map((r) => ({ key: r.id, kind: "reel", reel: r, product: r.productIds.length ? graph.byId.get(r.productIds[0]) : null, creator: graph.creatorById.get(r.creatorId) }))
    : graph.products.filter((p) => p.media.image).map((p) => ({ key: p.id, kind: "story", product: p, creator: graph.creatorById.get(p.marketerId) }));
  const scroller = useRef(null);
  const touched = useRef(false);
  const firstKey = items[0]?.key;

  // The reels feed arrives after the first paint and leads with real footage.
  // Scroll snapping keeps the video that was first in view (a cloud file that
  // then fails), so the feed opened mid-way, on Luna. Until the visitor
  // scrolls, the page returns to the top whenever the lead changes.
  useEffect(() => {
    if (target || touched.current) return;
    scroller.current?.scrollTo?.({ top: 0 });
  }, [firstKey, target]);

  useEffect(() => {
    if (!target) return;
    const el = scroller.current?.querySelector(`[data-key="${CSS.escape(target)}"]`);
    el?.scrollIntoView({ block: "start" });
    // Again once the reels feed arrives (a shared /reels?r=… link opens before it loads).
  }, [target, items.length]);

  if (!items.length) {
    return (
      <div className="lx-wrap py-16">
        <EmptyState icon={Clapperboard} title={L("אין עדיין תוכן להצגה", "Nothing to show yet")} body={L("כשיוצרים יפרסמו סרטונים או מוצרים — הם יופיעו כאן.", "When creators publish reels or products, they appear here.")} />
      </div>
    );
  }

  return (
    <div className="relative">
      <h1 className="lx-sr">{hasReels ? "LikeLink Reels" : L("סיפורי מוצר", "Product stories")}</h1>
      <div className="absolute inset-x-0 top-0 z-10 flex justify-center px-4 pt-3" style={{ pointerEvents: "none" }}>
        {hasReels ? null : (
          <span className="lx-badge lx-badge-glass" style={{ pointerEvents: "auto" }}>
            {L("סיפורי מוצר בתמונות · עדיין אין סרטונים שפורסמו", "Product stories in photos · no reels published yet")}
          </span>
        )}
      </div>
      <div ref={scroller} className="lx-reels" aria-label={L("סרטונים", "Reels")} onWheel={() => { touched.current = true; }} onTouchStart={() => { touched.current = true; }} onKeyDown={() => { touched.current = true; }}>
        {items.map(({ key, kind, reel, product, creator }) => (
          <article key={key} data-key={key} className="lx-reel">
            <div className="lx-reel-frame">
              <Media
                src={kind === "story" ? product?.media.image : reel.poster}
                video={kind === "reel" ? reel.url : ""}
                poster={kind === "reel" ? reel.poster : ""}
                alt={product?.displayTitle || reel?.title || ""}
                ratio="auto"
                width={900}
                style={{ position: "absolute", inset: 0, height: "100%" }}
                controls={kind === "reel"}
                controlsAt="side"
                onFirstPlay={() => { if (product && recordProductView) recordProductView(product); }}
                engageId={kind === "reel" && product ? product.id : ""}
                onVideoError={kind === "reel" ? () => dropReel(reel.id) : undefined}
              />
              <div className="lx-reel-shade" />
              {kind === "story" ? (
                <div className="absolute start-3 top-12">
                  <MediaBadge state={product?.media.state} showImage />
                </div>
              ) : null}
              {/* Side actions */}
              <div className="absolute bottom-40 end-3 flex flex-col items-center gap-3">
                {product ? <SaveButton productId={product.id} /> : null}
                {product ? <ShareButton path={productPath(product.id)} title={product.displayTitle} image={product.media?.image || ""} productId={product.id} marketerId={creator?.id} /> : null}
                {creator ? (
                  <Go to={creatorPath(creator.slug)} aria-label={creator.name}><CreatorAvatar creator={creator} size={40} ring /></Go>
                ) : null}
              </div>
              {/* Caption + product tag */}
              <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                {/* pe-14 keeps the labels clear of the side buttons. */}
                <div className="pe-14">
                  {kind === "reel" ? (
                    <div className="mb-2 flex flex-wrap gap-1">
                      <MediaBadge state={reel.state} style={reel.style} showImage />
                      <StyleBadge style={reel.style} />
                    </div>
                  ) : null}
                  {/* The creator picked the product; the person in a seller's video is not the creator. */}
                  {creator ? (
                    <Go to={creatorPath(creator.slug)} className="text-[14px]">
                      <span className="opacity-80">{L("בחירה של", "Picked by")} </span><span className="font-bold">{creator.name}</span>
                    </Go>
                  ) : null}
                  {/* A LikeLink render already carries its title on-frame. */}
                  {reel?.title && !reel.style ? <p className="mt-1 text-[14px] opacity-90">{reel.title}</p> : null}
                </div>
                {product ? (
                  <div className="mt-3 flex items-center gap-3 rounded-2xl p-2.5" style={{ background: "rgba(12,11,18,.6)", color: "#fff", border: "1px solid rgba(255,255,255,.14)", WebkitBackdropFilter: "blur(14px)", backdropFilter: "blur(14px)" }}>
                    <Go to={productPath(product.id)} className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="relative block h-12 w-12 shrink-0 overflow-hidden rounded-xl" style={{ background: "var(--lx-sunk)" }}>
                        <Img src={lookOf(product.id)?.src || sized(product.media.image, 120)} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold">{product.displayTitle}</span>
                        {formatPrice(product.price, lang) ? <span className="text-[13px] font-bold">{formatPrice(product.price, lang)}</span> : <span className="text-[12px] opacity-75">{L("המחיר המעודכן בחנות", "Current price at the store")}</span>}
                      </span>
                    </Go>
                    <ShopButton product={product} className="lx-btn-sm" attribution={kind === "reel" ? { src: "likelink_reels", camp: reel.id } : null}>{L("לחנות", "Shop")}</ShopButton>
                  </div>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- trends */

export function TrendsPage({ graph }) {
  const { L } = useL();
  // The trends page in the store's line (the owner, 6.12: "look at the trends page"; 7.12: "you didn't do it"): the
  // dupes, the products that carry them, what just landed and the real deals (StoreFront.jsx TrendsFront). The products
  // visitors really opened this fortnight stay as their own row, from recorded views and clicks only.
  return (
    <TrendsFront>
      {graph.attention.length ? (
        <section className="txh-sec" aria-labelledby="txh-attention">
          <div className="txh-head"><div><h2 id="txh-attention" className="txh-title">{L("מה שהגולשים פתחו לאחרונה", "What visitors opened lately")}</h2><p className="txh-sub">{L(`לפי צפיות וקליקים שנרשמו באתר ב־${TREND_WINDOW_DAYS} הימים האחרונים`, `By views and clicks recorded on the site in the last ${TREND_WINDOW_DAYS} days`)}</p></div></div>
          <ul className="txh-row">{graph.attention.slice(0, 10).map((p) => <li key={p.id}><ProductCard product={p} creator={graph.creatorById.get(p.marketerId)} showCreator={false} /></li>)}</ul>
        </section>
      ) : null}
    </TrendsFront>
  );
}

/* -------------------------------------------------------------- collections */

export function CollectionsPage({ graph, id, navigate }) {
  const { L, lang } = useL();
  if (id) {
    const col = findCollection(graph, id);
    if (!col) return <NotFound navigate={navigate} what="collection" />;
    const products = col.productIds.map((pid) => graph.byId.get(pid)).filter(Boolean);
    const creators = col.creatorIds.map((cid) => graph.creatorById.get(cid)).filter(Boolean);
    const others = graph.collections.filter((c) => c.id !== col.id).slice(0, 8);
    return (
      <>
        <PageHero kicker={col.kind === "curated" ? L("אוסף של יוצר/ת", "Creator collection") : col.kind === "creator" ? L("בחירות יוצר/ת", "Creator picks") : L("אוסף LikeLink", "LikeLink collection")} title={col.title[lang]} sub={col.description[lang]}>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {creators.map((c) => (
              <Go key={c.id} to={creatorPath(c.slug)} className="lx-chip"><CreatorAvatar creator={c} size={22} /> {c.name}</Go>
            ))}
            <ShareButton variant="button" path={`/collections/${encodeURIComponent(col.id)}`} title={`${col.title[lang]} | LikeLink`} className="lx-btn-sm" />
          </div>
        </PageHero>
        <section className="lx-wrap mt-8"><Masonry products={products} graph={graph} eagerFirst /></section>
        {others.length ? (
          <Section>
            <SectionHead title={L("עוד אוספים", "More collections")} to="/collections" />
            <Rail item="minmax(260px, 320px)">{others.map((c) => <CollectionCard key={c.id} collection={c} />)}</Rail>
          </Section>
        ) : null}
      </>
    );
  }
  return (
    <>
      <PageHero kicker={L("אוספים", "Collections")} title={L("לוחות לדפדוף", "Boards to browse")} sub={L("לוחות עריכה מהקטלוג ואוספים שיוצרים שמרו — כל לוח מסביר מה נכנס אליו.", "Editorial boards from the catalog and creator-saved collections — each one states what goes in it.")} />
      <section className="lx-wrap mt-8">
        {graph.collections.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{graph.collections.map((c) => <CollectionCard key={c.id} collection={c} />)}</div>
        ) : (
          <EmptyState icon={LayoutGrid} title={L("עוד אין אוספים", "No collections yet")} body={L("אוספים נבנים מהמוצרים בקטלוג.", "Collections are built from catalog products.")} />
        )}
      </section>
    </>
  );
}

/* -------------------------------------------------------------------- deals */

export function DealsPage({ graph }) {
  const { L, lang } = useL();
  return (
    <>
      <PageHero kicker={<><Tag size={14} /> {L("דילים", "Deals")}</>} title={L("דילים אמיתיים בלבד", "Real deals only")} sub={L("מבצע מוצג רק כשהמחיר היום נמוך לפחות ב־5% מהמחיר הרגיל שהרדאר רושם בעצמו כל בוקר, או הנמוך ביותר שרשם. ההשוואה היא תמיד לרישום של הרדאר, והאחוז מחושב משני המחירים.", "A deal shows only when today's price is at least 5% under the usual price the radar records itself every morning, or the lowest it recorded. The comparison is always with the radar's own record, and the percentage comes from both prices.")} />
      <section className="lx-wrap mt-8">
        {graph.deals.length ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">{graph.deals.map((p) => <DealCard key={p.id} product={p} creator={graph.creatorById.get(p.marketerId)} />)}</div>
        ) : (
          <EmptyState icon={Tag} title={L("עוד שקט במחירים", "Prices are steady right now")} body={hasStorePrices(graph.products) ? L("המחירים בקטלוג ברמה הרגילה שהרדאר רשם. ברגע שמחיר יהיה באמת מתחת לרגיל, הוא יופיע כאן. בינתיים, לפי תקציב:", "Catalog prices sit at the usual level the radar recorded. When a price truly drops under its usual, it shows here. Meanwhile, by budget:") : L("ברגע שמחיר יהיה באמת מתחת למחיר הרגיל שהרדאר רשם, הוא יופיע כאן.", "When a price truly drops under the usual price the radar recorded, it shows here.")}>
            <Go to="/products" className="lx-btn lx-btn-primary lx-btn-sm">{L("לכל המוצרים", "All products")}</Go>
          </EmptyState>
        )}
      </section>
      {PRICE_BANDS.slice(0, 3).map((b) => {
        const list = graph.products.filter((p) => b.test(Number(p.price)));
        if (!list.length) return null;
        return (
          <Section key={b.id}>
            <SectionHead title={lang === "he" ? b.he : b.en} sub={L(`${heCount(list.length, "products")} לפי המחיר הרשום`, `${enCount(list.length, "products")} by listed price`)} to={`/products?price=${b.id}`} />
            <Rail item="minmax(176px, 210px)">{list.slice(0, 12).map((p) => <ProductCard key={p.id} product={p} creator={graph.creatorById.get(p.marketerId)} ratio="1 / 1" />)}</Rail>
          </Section>
        );
      })}
    </>
  );
}

/* -------------------------------------------------------------------- guide */

/** Luna's free shopping guide (/guide): the page the "comment מדריך" reels lead to. */
export function GuidePage({ graph }) {
  const { L, lang } = useL();
  const t = (x) => (lang === "he" ? x.he : x.en);
  return (
    <>
      <PageHero kicker={<><BookOpen size={14} /> {t(GUIDE.kicker)}</>} title={t(GUIDE.title)} sub={t(GUIDE.intro)}>
        <div className="mt-6 flex flex-wrap gap-2 print:hidden">
          <ShareButton path={GUIDE_PATH} title={`${t(GUIDE.title)} | LikeLink`} variant="button" />
          <button type="button" className="lx-btn lx-btn-ghost" onClick={() => window.print()} data-tip={L("שמירה כ־PDF או הדפסה, מתפריט ההדפסה של הדפדפן", "Save as PDF or print, from the browser's print menu")}>
            <Printer size={16} aria-hidden="true" /> {L("שמירה כ־PDF", "Save as PDF")}
          </button>
          <Go to={MAGIC_PATH} className="lx-btn lx-btn-ink">✨ {L("כל 8 הבדיקות על מוצר אחד: כפתור הקסם", "All 8 checks on one product: the magic button")}</Go>
        </div>
      </PageHero>
      <ol className="lx-wrap mt-10 grid gap-4 md:grid-cols-2" aria-label={t(GUIDE.title)}>
        {GUIDE.checks.map((c, i) => {
          const examples = guideExamples(c, graph.products, 3);
          return (
            <li key={c.id} id={c.id} className="lx-card p-5 md:p-6" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
              <div className="flex items-start gap-3">
                <span className="lx-chip shrink-0 font-extrabold" aria-hidden="true">{i + 1}</span>
                <div className="min-w-0">
                  <h2 className="text-[19px] font-extrabold leading-7"><Go to={guideCheckPath(c.id)} className="hover:underline">{t(c.title)}</Go></h2>
                  <p className="lx-mute mt-2 text-[15px] leading-7">{t(c.body)}</p>
                </div>
              </div>
              {examples.length ? (
                <div className="mt-4 print:hidden">
                  <p className="lx-mute mb-2 text-[12.5px]">{L("לתרגול, מהקטלוג (לפי מה שהמוכר מציין):", "To practice, from the catalog (as the seller states):")}</p>
                  <div className="flex flex-wrap gap-2">
                    {examples.map((p) => <Go key={p.id} to={productPath(p.id)} className="lx-chip max-w-full truncate">{p.displayTitle}</Go>)}
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      <Section className="print:hidden">
        <div className="lx-card p-6 md:p-8" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
          <h2 className="text-[22px] font-extrabold">{L("רוצה להמליץ על מוצרים משלך?", "Want to recommend products of your own?")}</h2>
          <p className="lx-mute mt-2 max-w-2xl text-[15px] leading-7">{L("בסטודיו של לייקלינק בונים עמוד המלצות עם קישור לכל מוצר, ורואים כמה קליקים הגיעו מכל רשת. הפתיחה בחינם.", "In the LikeLink Studio you build a recommendations page with a link per product and see the clicks from each network. Opening it is free.")}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Go to="/studio" className="lx-btn lx-btn-rose">{L("פתיחת סטודיו חינם", "Open a free studio")}</Go>
            <Go to="/products" className="lx-btn lx-btn-ghost">{L("לכל המוצרים", "All products")}</Go>
          </div>
          <p className="lx-mute mt-4 text-[12px]">{L("קישורי המוצרים באתר הם קישורי שותפים (#פרסומת): קנייה דרכם יכולה להעניק עמלה, בלי עלות נוספת לך.", "Product links on the site are affiliate links (#ad): buying through them may earn a commission, at no extra cost to you.")}</p>
        </div>
      </Section>
    </>
  );
}

/** One guide check as its own answer page (/guide/<id>): the question people
 *  search, the check's answer, catalog products to practice on, the other checks. */
export function GuideCheckPage({ graph, id }) {
  const { L, lang } = useL();
  const t = (x) => (lang === "he" ? x.he : x.en);
  const c = guideCheck(id);
  if (!c) return <GuidePage graph={graph} />;
  const n = GUIDE.checks.indexOf(c) + 1;
  const examples = guideExamples(c, graph.products, 8);
  const sizeTool = c.id === "ring-size" || c.id === "wrist";
  return (
    <>
      <PageHero kicker={<><BookOpen size={14} /> {t(GUIDE.kicker)} · {L(`בדיקה ${n} מתוך ${GUIDE.checks.length}`, `Check ${n} of ${GUIDE.checks.length}`)}</>} title={t(c.q)} sub={t(c.body)}>
        <div className="mt-6 flex flex-wrap gap-2 print:hidden">
          {sizeTool ? <Go to={SIZE_PATH} className="lx-btn lx-btn-rose">{L("למודד החינמי", "Open the free size meter")}</Go> : null}
          <Go to={GUIDE_PATH} className="lx-btn lx-btn-ghost">{L(`כל ${GUIDE.checks.length} הבדיקות`, `All ${GUIDE.checks.length} checks`)}</Go>
          <ShareButton path={guideCheckPath(c.id)} title={`${t(c.q)} | LikeLink`} variant="button" />
        </div>
      </PageHero>
      {examples.length ? (
        <Section>
          <h2 className="text-[22px] font-extrabold">{L("לתרגול, מהקטלוג", "To practice, from the catalog")}</h2>
          <p className="lx-mute mt-1 text-[13px]">{L("לפי מה שהמוכר מציין בעמוד המוצר. קישורי שותפים (#פרסומת).", "As the seller states on the product page. Affiliate links (#ad).")}</p>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {examples.map((p) => <ProductCard key={p.id} product={p} creator={graph.creatorById.get(p.marketerId)} />)}
          </div>
        </Section>
      ) : null}
      <Section className="print:hidden">
        <h2 className="text-[22px] font-extrabold">{L("עוד שאלות לפני שקונים", "More questions before you buy")}</h2>
        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {GUIDE.checks.filter((x) => x.id !== c.id).map((x) => (
            <li key={x.id}><Go to={guideCheckPath(x.id)} className="lx-chip max-w-full truncate">{t(x.q)}</Go></li>
          ))}
        </ul>
      </Section>
    </>
  );
}

/* --------------------------------------------------------------- sale season */

// /11-11: what to check before filling the cart, in the guide's own words, and
// a few of the site's listed picks (each card carries its own disclosure).
/** Who it is for + a budget → the listed products that fit (src/lib/giftFinder.js). The choice stays in the address. */
function GiftFinder({ graph, path }) {
  const { L, lang } = useL();
  const [choice, setChoice] = useState(() => parseFinder(typeof window === "undefined" ? "" : window.location.search));
  const groups = useMemo(() => giftGroups(graph.products), [graph.products]);
  const list = useMemo(() => giftMatches(graph.products, choice), [graph.products, choice]);
  const pick = (next) => {
    const merged = { ...choice, ...next };
    setChoice(merged);
    try { window.history.replaceState(window.history.state, "", `${window.location.pathname}${finderQuery(merged)}${window.location.hash}`); } catch { /* address only */ }
  };
  if (!groups.length) return null;
  const t = (x) => (lang === "he" ? x.he : x.en);
  return (
    <Section>
      <div id="finder" className="lx-card p-5" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
        <h2 className="flex items-center gap-2 text-[22px] font-extrabold"><Gift size={20} aria-hidden="true" /> {L("מצאי מתנה בשנייה", "Find a gift in a second")}</h2>
        <p className="lx-mute mt-1 text-[13.5px]">{L("בוחרים למי ובאיזה תקציב. המחיר הוא המחיר ההתחלתי בחנות כשנבדק.", "Pick who it is for and a budget. The price is the store's starting price when it was checked.")}</p>
        <p className="mt-1 text-[13.5px] font-semibold">{L("אהבת משהו? לחצי ♡ ושלחי את הרשימה למשפחה מ", "Like something? Tap ♡ and send the list to family from ")}<Go to="/saved" className="underline">{L("השמורים", "Saved")}</Go>.</p>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={L("למי המתנה", "Who it is for")}>
          <button type="button" className="lx-chip" aria-pressed={!choice.forId} onClick={() => pick({ forId: "" })}>{L("לכולם", "Everyone")}</button>
          {groups.map((g) => (
            <button key={g.id} type="button" className="lx-chip" aria-pressed={choice.forId === g.id} onClick={() => pick({ forId: g.id })}>{t(g)}</button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={L("תקציב", "Budget")}>
          {GIFT_BUDGETS.map((b) => (
            <button key={b.max} type="button" className="lx-chip" aria-pressed={choice.max === b.max} onClick={() => pick({ max: b.max })}>{t(b)}</button>
          ))}
        </div>
      </div>
      {list.length ? (
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {list.slice(0, 24).map((p) => <ProductCard key={p.id} product={p} creator={graph.creatorById.get(p.marketerId)} />)}
        </div>
      ) : (
        <p className="lx-mute mt-4 text-[14px]">{L("אין כרגע מוצר שמתאים לבחירה הזאת. נסי תקציב אחר.", "No product fits this choice right now. Try another budget.")}</p>
      )}
      <div className="mt-3 print:hidden">
        <ShareButton path={`${path}${finderQuery(choice)}`} title={L("מצאתי מתנות לחנוכה לפי תקציב | LikeLink", "Hanukkah gifts by budget | LikeLink")} variant="button" />
      </div>
    </Section>
  );
}

/** The radar's morning report of real and fake sales (saleReport.js), read from its public price index. */
function SaleReport() {
  const [r, setR] = useState(undefined);
  useEffect(() => {
    let live = true;
    fetch(`${PRICES_HOME}/index.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null).then((j) => { if (live) setR(saleReport(j)); });
    return () => { live = false; };
  }, []);
  if (!r) return null;
  const lines = saleReportLines(r);
  return (
    <Section>
      <div className="lx-card p-5" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }} dir="rtl">
        <h2 className="text-[22px] font-extrabold">הדוח של הבוקר: מבצע אמיתי או מזויף</h2>
        <p className="mt-3 text-[15px] leading-7">{lines[0]}</p>
        <ul className="mt-2 grid gap-1 text-[15px] leading-7">{lines.slice(1, -1).map((l) => <li key={l}>{l}</li>)}</ul>
        <p className="lx-mute mt-3 text-[13px] leading-6">{lines[lines.length - 1]}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Go to="/watch" className="lx-btn lx-btn-ink">👀 מעקב מחיר עם התראה לטלפון</Go>
          <Go to={MAGIC_PATH} className="lx-btn lx-btn-ghost">בדיקת מוצר אחד עכשיו</Go>
        </div>
      </div>
    </Section>
  );
}

export function SalePage({ graph, id }) {
  const { L, lang } = useL();
  const t = (x) => (lang === "he" ? x.he : x.en);
  const season = saleSeason(id);
  if (!season) return <GuidePage graph={graph} />;
  const checks = saleChecks(season);
  const picks = salePicks(season, graph.byId);
  return (
    <>
      <PageHero kicker={<><BookOpen size={14} /> {t(season.kicker)}</>} title={t(season.title)} sub={t(season.intro)}>
        <div className="mt-6 flex flex-wrap gap-2 print:hidden">
          {season.priceMemory ? <Go to={MAGIC_PATH} className="lx-btn lx-btn-ink">✨ {L("בודקים מחיר עכשיו, ושוב במבצע: כפתור הקסם", "Check a price now and again in the sale: the magic button")}</Go> : null}
          <Go to={GUIDE_PATH} className="lx-btn lx-btn-rose">{L(`המדריך המלא: ${GUIDE.checks.length} בדיקות`, `The full guide: ${GUIDE.checks.length} checks`)}</Go>
          <Go to={SIZE_PATH} className="lx-btn lx-btn-ghost">{L("מודד מידות חינמי", "Free size meter")}</Go>
          <ShareButton path={salePath(season.id)} title={`${t(season.title)} | LikeLink`} variant="button" />
        </div>
      </PageHero>
      {season.priceMemory ? <SaleReport /> : null}
      {season.finder ? <GiftFinder graph={graph} path={salePath(season.id)} /> : null}
      <Section>
        <ol className="grid gap-3 md:grid-cols-2">
          {checks.map((c, i) => (
            <li key={c.id} className="lx-card p-5" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
              <p className="lx-mute text-[12.5px]">{L(`בדיקה ${i + 1} מתוך ${checks.length}`, `Check ${i + 1} of ${checks.length}`)}</p>
              <h2 className="mt-1 text-[19px] font-extrabold"><Go to={c.path}>{t(c.q)}</Go></h2>
              <p className="mt-2 text-[14.5px] leading-7">{t(c.body)}</p>
            </li>
          ))}
        </ol>
      </Section>
      {picks.length ? (
        <Section>
          <h2 className="text-[22px] font-extrabold">{L(`בחירות של LikeLink לקראת ${seasonName(season, "he")}`, `LikeLink picks for ${seasonName(season, "en")}`)}</h2>
          <p className="lx-mute mt-1 text-[13px]">{L("תמונות המוכרים. החומרים והמידות לפי תיאור המוכר. קישורי שותפים (#פרסומת).", "The sellers' photos. Materials and sizes as the seller states. Affiliate links (#ad).")}{season.note ? ` ${t(season.note)}` : ""}</p>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {picks.map((p) => <ProductCard key={p.id} product={p} creator={graph.creatorById.get(p.marketerId)} />)}
          </div>
        </Section>
      ) : null}
    </>
  );
}

/* --------------------------------------------------------------------- size */

const CAL_KEY = "lx:size:card-height-px";
function readCalibration() {
  try {
    const v = Number(localStorage.getItem(CAL_KEY));
    return Number.isFinite(v) && v >= CARD_PX.min && v <= CARD_PX.max ? v : 0;
  } catch {
    return 0;
  }
}

function SizeNumber({ label, value, hint }) {
  return (
    <div className="lx-card p-4 text-center" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
      <p className="lx-mute text-[12.5px]">{label}</p>
      <p className="lx-display mt-1 text-[40px] leading-none">{value}</p>
      {hint ? <p className="lx-mute mt-2 text-[12px]">{hint}</p> : null}
    </div>
  );
}

function Stepper({ value, onChange, min, max, step, unit, label }) {
  const { L } = useL();
  const set = (v) => onChange(Math.min(max, Math.max(min, Math.round(v / step) * step)));
  return (
    <div className="mt-3 flex items-center gap-2">
      <button type="button" className="lx-icon-btn" onClick={() => set(value - step)} aria-label={L(`פחות (${label})`, `Less (${label})`)}>−</button>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} aria-label={label} className="min-w-0 flex-1" style={{ accentColor: "var(--lx-rose)" }} />
      <button type="button" className="lx-icon-btn" onClick={() => set(value + step)} aria-label={L(`יותר (${label})`, `More (${label})`)}>+</button>
      <span className="w-[72px] shrink-0 text-center text-sm font-bold tabular-nums" dir="ltr">{unit(value)}</span>
    </div>
  );
}

function NumberField({ label, value, onChange, suffix, placeholder }) {
  return (
    <label className="mt-3 block max-w-xs">
      <span className="text-sm font-bold">{label}</span>
      <span className="mt-1 flex items-center gap-2 rounded-2xl border px-3 py-2" style={{ borderColor: "var(--lx-line-strong)", background: "var(--lx-surface)" }}>
        <input type="number" inputMode="decimal" min="0" step="0.1" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="min-w-0 flex-1 bg-transparent text-[18px] font-bold outline-none" dir="ltr" />
        <span className="lx-mute text-sm">{suffix}</span>
      </span>
    </label>
  );
}

function RingResult({ ring }) {
  const { L } = useL();
  if (!ring) return null;
  return (
    <div className="mt-5" role="status" aria-live="polite">
      <div className="grid grid-cols-2 gap-3">
        <SizeNumber label={L("מידה אמריקאית (רוב המוכרים באליאקספרס)", "US size (most AliExpress sellers)")} value={ring.us} />
        <SizeNumber label={L("מידה אירופאית / ישראלית", "EU / Israel size")} value={ring.eu} />
      </div>
      <p className="lx-mute mt-2 text-[12.5px]" dir="rtl">{L(`קוטר פנימי ${ring.diameter.toFixed(1)} מ״מ · היקף ${ring.circumference.toFixed(1)} מ״מ. בין שתי מידות? בוחרים את הגדולה.`, `Inner diameter ${ring.diameter.toFixed(1)} mm · circumference ${ring.circumference.toFixed(1)} mm. Between two sizes? Take the larger.`)}</p>
    </div>
  );
}

export function SizePage({ graph }) {
  const { L, lang } = useL();
  const t = (x) => (lang === "he" ? x.he : x.en);
  const [mode, setMode] = useState("screen");
  const [cardPx, setCardPx] = useState(() => readCalibration() || CARD_PX.start);
  const [calibrated, setCalibrated] = useState(() => readCalibration() > 0);
  const [diameter, setDiameter] = useState(17.3);
  const [strip, setStrip] = useState("");
  const [wrist, setWrist] = useState("");
  const ppm = pxPerMm(cardPx);
  const screenRing = calibrated ? ringFromDiameter(diameter) : null;
  const stripRing = strip ? ringFromCircumference(strip) : null;
  const bracelet = wrist ? braceletFromWrist(wrist) : null;
  const rings = useMemo(() => sizeProducts(graph.products, "ring"), [graph.products]);
  const bracelets = useMemo(() => sizeProducts(graph.products, "bracelet"), [graph.products]);
  const kind = mode === "bracelet" ? "bracelet" : "ring";
  const matches = kind === "bracelet" ? bracelets : rings;

  function confirmCard() {
    setCalibrated(true);
    try {
      localStorage.setItem(CAL_KEY, String(cardPx));
    } catch {
      /* the measurement still works for this visit */
    }
  }

  const modes = [
    { id: "screen", he: "טבעת שיש לך · מהמסך", en: "A ring you own · on screen" },
    { id: "strip", he: "פס נייר סביב האצבע", en: "Paper strip around the finger" },
    { id: "bracelet", he: "אורך צמיד", en: "Bracelet length" },
  ];
  const card = { boxShadow: "none", border: "1px solid var(--lx-line)" };

  return (
    <>
      <PageHero kicker={<><Ruler size={14} /> {t(SIZE_PAGE.kicker)}</>} title={t(SIZE_PAGE.title)} sub={t(SIZE_PAGE.intro)}>
        <div className="mt-6 flex flex-wrap gap-2">
          <ShareButton path={SIZE_PATH} title={L("מה מידת הטבעת שלך? מודדים מהמסך תוך דקה | LikeLink", "What's your ring size? Measure it on your screen | LikeLink")} variant="button" />
          <Go to={GUIDE_PATH} className="lx-btn lx-btn-ghost"><BookOpen size={16} aria-hidden="true" /> {L("המדריך החינמי", "The free guide")}</Go>
        </div>
      </PageHero>

      <div className="lx-wrap mt-8">
        <div className="flex flex-wrap gap-2" role="group" aria-label={L("שיטת מדידה", "Measuring method")}>
          {modes.map((m) => (
            <button key={m.id} type="button" className="lx-chip" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{lang === "he" ? m.he : m.en}</button>
          ))}
        </div>

        {mode === "screen" ? (
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <section className="lx-card p-5 md:p-6" style={card} aria-labelledby="size-step1">
              <h2 id="size-step1" className="text-[19px] font-extrabold">{L("1. מכיילים את המסך עם כרטיס", "1. Calibrate the screen with a card")}</h2>
              <p className="lx-mute mt-2 text-[14.5px] leading-7">{L("מניחים כרטיס אשראי, תעודת זהות חכמה או כרטיס מועדון על המסגרת, לאורך. מזיזים עד שהגובה של המסגרת בדיוק כמו הכרטיס, מלמעלה עד למטה.", "Place a credit card, smart ID or club card on the frame, upright. Adjust until the frame's height matches the card exactly, top to bottom.")}</p>
              <div className="mt-4 flex justify-center">
                <div aria-hidden="true" style={{ width: cardPx * (CARD_MM.short / CARD_MM.long), height: cardPx, border: "2px dashed var(--lx-rose)", borderRadius: Math.max(6, cardPx * 0.04), background: "var(--lx-rose-soft)", maxWidth: "100%" }} />
              </div>
              <Stepper value={cardPx} onChange={(v) => { setCardPx(v); setCalibrated(false); }} min={CARD_PX.min} max={CARD_PX.max} step={0.5} label={L("גובה הכרטיס על המסך", "Card height on screen")} unit={(v) => `${Math.round(v)}px`} />
              <button type="button" className={`lx-btn mt-4 ${calibrated ? "lx-btn-ghost" : "lx-btn-rose"}`} onClick={confirmCard} aria-pressed={calibrated}>
                {calibrated ? L("✓ המסך מכויל", "✓ Screen calibrated") : L("זה בדיוק בגודל של הכרטיס", "It matches the card exactly")}
              </button>
            </section>
            <section className="lx-card p-5 md:p-6" style={{ ...card, opacity: calibrated ? 1 : 0.55 }} aria-labelledby="size-step2">
              <h2 id="size-step2" className="text-[19px] font-extrabold">{L("2. מניחים טבעת על העיגול", "2. Put a ring on the circle")}</h2>
              <p className="lx-mute mt-2 text-[14.5px] leading-7">{calibrated ? L("טבעת שיושבת עליך טוב. מזיזים עד שהעיגול נוגע בדיוק בשפה הפנימית שלה.", "A ring that fits you. Adjust until the circle exactly touches its inner edge.") : L("קודם מכיילים את המסך בשלב 1.", "Calibrate the screen in step 1 first.")}</p>
              <div className="mt-4 flex min-h-[170px] items-center justify-center">
                <div aria-hidden="true" style={{ width: diameter * ppm, height: diameter * ppm, borderRadius: "50%", border: "2px solid var(--lx-rose)", boxShadow: "0 0 0 6px var(--lx-rose-soft)" }} />
              </div>
              {calibrated ? (
                <>
                  <Stepper value={diameter} onChange={setDiameter} min={RING_DIAMETER_MM.min} max={RING_DIAMETER_MM.max} step={0.1} label={L("קוטר פנימי", "Inner diameter")} unit={(v) => `${v.toFixed(1)} mm`} />
                  <RingResult ring={screenRing} />
                </>
              ) : null}
            </section>
          </div>
        ) : null}

        {mode === "strip" ? (
          <section className="lx-card mt-5 p-5 md:p-6" style={card} aria-labelledby="size-strip">
            <h2 id="size-strip" className="text-[19px] font-extrabold">{L("פס נייר או חוט סביב האצבע", "A paper strip or string around the finger")}</h2>
            <p className="lx-mute mt-2 text-[14.5px] leading-7">{L("כורכים פס נייר סביב הבסיס של האצבע, לא חזק מדי, ומסמנים איפה הוא נפגש. מודדים בסרגל את האורך עד הסימון וכותבים כאן במילימטרים.", "Wrap a paper strip around the base of the finger, not too tight, and mark where it meets. Measure the length to the mark with a ruler and enter it in millimeters.")}</p>
            <NumberField label={L("אורך הפס", "Strip length")} value={strip} onChange={setStrip} suffix={L("מ״מ", "mm")} placeholder="54" />
            {strip && !stripRing ? <p className="mt-3 text-sm" role="status">{L("זה לא נראה כמו היקף של אצבע (בדרך כלל 44–75 מ״מ). כדאי למדוד שוב.", "That doesn't look like a finger circumference (usually 44–75 mm). Measure again.")}</p> : null}
            <RingResult ring={stripRing} />
          </section>
        ) : null}

        {mode === "bracelet" ? (
          <section className="lx-card mt-5 p-5 md:p-6" style={card} aria-labelledby="size-wrist">
            <h2 id="size-wrist" className="text-[19px] font-extrabold">{L("אורך צמיד לפי פרק היד", "Bracelet length from your wrist")}</h2>
            <p className="lx-mute mt-2 text-[14.5px] leading-7">{L("כורכים פס נייר סביב פרק היד, מסמנים ומודדים בסרגל. כותבים כאן בסנטימטרים.", "Wrap a paper strip around your wrist, mark it and measure. Enter it in centimeters.")}</p>
            <NumberField label={L("היקף פרק היד", "Wrist circumference")} value={wrist} onChange={setWrist} suffix={L("ס״מ", "cm")} placeholder="15.5" />
            {wrist && !bracelet ? <p className="mt-3 text-sm" role="status">{L("זה לא נראה כמו היקף של פרק יד (בדרך כלל 11–25 ס״מ). כדאי למדוד שוב.", "That doesn't look like a wrist (usually 11–25 cm). Measure again.")}</p> : null}
            {bracelet ? (
              <div className="mt-5" role="status" aria-live="polite">
                <SizeNumber label={L("אורך צמיד מומלץ", "Suggested bracelet length")} value={<span dir="ltr">{bracelet.min}–{bracelet.max}</span>} hint={L("ס״מ. עצה כללית: מוסיפים 1.5–2 ס״מ לפרק היד, לפי כמה רפוי את אוהבת. בצמיד מתכוונן בודקים בעמוד המוצר מה הטווח שלו.", "cm. General advice: add 1.5–2 cm to the wrist, depending on how loose you like it. For an adjustable bracelet, check its range on the product page.")} />
              </div>
            ) : null}
          </section>
        ) : null}
      </div>

      {matches.length ? (
        <Section labelledBy="size-matches">
          <SectionHead id="size-matches" title={kind === "bracelet" ? L("צמידים בקטלוג", "Bracelets in the catalog") : L("טבעות בקטלוג", "Rings in the catalog")} sub={L("את המידה בוחרים בעמוד המוצר, לפי טבלת המידות של המוכר.", "Pick the size on the product page, by the seller's size table.")} />
          <Grid products={matches} graph={graph} />
        </Section>
      ) : null}

      <Section labelledBy="size-faq">
        <h2 id="size-faq" className="text-[22px] font-extrabold">{L("שאלות נפוצות", "Questions")}</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {SIZE_PAGE.faq.map((f) => (
            <details key={f.q.he} className="lx-card p-5" style={card}>
              <summary className="cursor-pointer text-[16px] font-bold">{t(f.q)}</summary>
              <p className="lx-mute mt-2 text-[14.5px] leading-7">{t(f.a)}</p>
            </details>
          ))}
        </div>
        <p className="lx-mute mt-6 text-[12px]">{L("המדידה נעשית אצלך במכשיר ולא נשמרת אצלנו (רק כיול המסך נשמר בדפדפן שלך, לפעם הבאה). קישורי המוצרים באתר הם קישורי שותפים (#פרסומת): קנייה דרכם יכולה להעניק עמלה, בלי עלות נוספת לך.", "Measuring happens on your device and is not stored by us (only the screen calibration is kept in your browser for next time). Product links on the site are affiliate links (#ad): buying through them may earn a commission, at no extra cost to you.")}</p>
      </Section>
    </>
  );
}

/* ------------------------------------------------------------------- search */

export function SearchPage({ graph }) {
  const { L, lang } = useL();
  const [q, setQParam] = useQueryParam("q");
  const [draft, setDraft] = useState(q);
  // A link pasted into search, from any store or app (the owner, 1.12), is a check, not a search: the magic button answers it.
  const navigate = useContext(NavCtx);
  useEffect(() => {
    const link = firstLink(q);
    if (link) navigate(`${MAGIC_PATH}?u=${encodeURIComponent(link)}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  useEffect(() => {
    const t = setTimeout(() => {
      if (draft !== q) setQParam(draft.trim());
    }, 220);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);
  const res = useMemo(() => searchGraph(graph, q), [graph, q]);
  const [visual, setVisual] = useState({ state: "idle", matches: [], preview: "" });
  async function searchByImage(file) {
    setVisual({ state: "working", matches: [], preview: URL.createObjectURL(file) });
    try {
      const { fileSignature, visualMatches } = await import("../../lib/visualSearch.js");
      const sig = await fileSignature(file);
      // Image + words/price: compare only within what the words and price already allow.
      const pool = q.trim() && res.products.length ? res.products : graph.products.filter((p) => {
        const v = Number(p.price); const it = res.intent || {};
        return (it.maxPrice == null || (v > 0 && v <= it.maxPrice)) && (it.minPrice == null || v >= it.minPrice);
      });
      const matches = await visualMatches(sig, pool, { limit: 12 });
      setVisual((v) => ({ ...v, state: "done", matches }));
    } catch {
      setVisual((v) => ({ ...v, state: "failed", matches: [] }));
    }
  }
  // A photo picked in the home search arrives here in memory.
  useEffect(() => {
    if (!imageHandoff.file) return;
    const file = imageHandoff.file;
    imageHandoff.file = null;
    searchByImage(file);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const suggestions = useMemo(() => {
    const counts = new Map();
    for (const p of graph.products) for (const t of Array.isArray(p.tags) ? p.tags : []) if (typeof t === "string") counts.set(t, (counts.get(t) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t]) => t);
  }, [graph]);

  return (
    <>
      <div className="lx-wrap pt-8 md:pt-12">
        <h1 className="lx-display text-[34px] md:text-[48px]">{L("מה מחפשים?", "What are you looking for?")}</h1>
        <p className="lx-mute mt-2 text-[15px]">{L("מוצרים, יוצרים, אוספים וקטגוריות — במקום אחד.", "Products, creators, collections and categories — in one place.")}</p>
        <div className="mt-5 max-w-3xl">
          <SearchBox value={draft} onChange={setDraft} onSubmit={(v) => setQParam(v.trim())} autoFocus big onImage={searchByImage} />
          <p className="lx-mute mt-2 text-[12.5px]">
            {hasStorePrices(graph.products)
              ? L("כתבו, דברו 🎙️, צלמו או הדביקו קישור — אפשר גם „סט יוגה עד 150 שקל”.", "Type, speak, snap or paste a link — e.g. “yoga set under 150”.")
              : L("כתבו, דברו 🎙️, צלמו או הדביקו קישור — למשל „צמיד מואסניט”.", "Type, speak, snap or paste a link — e.g. “moissanite bracelet”.")}
          </p>
        </div>
      </div>
      {visual.state !== "idle" ? (
        <div className="lx-wrap mt-6">
          <div className="flex items-center gap-3">
            {visual.preview ? <img src={visual.preview} alt={L("התמונה שלכם", "Your photo")} style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 12 }} /> : null}
            <div>
              <p className="text-sm font-bold">{L("חיפוש לפי תמונה", "Search by image")}</p>
              <p className="lx-mute text-[12px]">{L("התמונה נבדקת אצלכם במכשיר ומושווית לתמונות המוצרים בקטלוג. זו התאמה חזותית — לא זיהוי מוצר.", "Your photo is compared on your device with the catalog's product photos. A visual match — not product recognition.")}</p>
            </div>
            <button type="button" className="lx-chip ms-auto" onClick={() => setVisual({ state: "idle", matches: [], preview: "" })}>{L("ניקוי", "Clear")}</button>
          </div>
          {visual.state === "working" ? <p className="lx-mute mt-3 text-sm" role="status">{L("משווים לתמונות בקטלוג…", "Comparing with catalog photos…")}</p> : null}
          {visual.state === "failed" ? <p className="mt-3 text-sm" role="status">{L("לא הצלחנו לקרוא את התמונה. נסו תמונה אחרת.", "We couldn't read that image. Try another one.")}</p> : null}
          {visual.state === "done" && !visual.matches.length ? <p className="mt-3 text-sm" role="status">{L("לא מצאנו מוצר שנראה דומה בקטלוג. נסו לכתוב מה מחפשים.", "Nothing in the catalog looks similar. Try describing it.")}</p> : null}
          {visual.matches.length ? (
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
              {visual.matches.map((m) => (
                <div key={m.product.id}>
                  <span className="lx-badge mb-1.5 inline-block text-[11px]">{lang === "he" ? MATCH_LABEL_HE[m.label] : MATCH_LABEL_EN[m.label]} · {Math.round(m.similarity * 100)}%</span>
                  <ProductCard product={m.product} creator={graph.creatorById.get(m.product.marketerId)} why={evidenceOf(m.product, graph)} />
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {!q ? (
        <div className="lx-wrap mt-8 space-y-8">
          <div>
            <p className="mb-3 text-sm font-bold">{L("קטגוריות", "Categories")}</p>
            <div className="flex flex-wrap gap-2">{graph.categories.map((c) => <button key={c.id} type="button" className="lx-chip" onClick={() => setDraft(categoryName(c.id, lang))}>{categoryName(c.id, lang)}</button>)}</div>
          </div>
          {suggestions.length ? (
            <div>
              <p className="mb-3 text-sm font-bold">{L("נושאים מהקטלוג", "Topics from the catalog")}</p>
              <div className="flex flex-wrap gap-2">{suggestions.map((t) => <button key={t} type="button" className="lx-chip" onClick={() => setDraft(t)}>#{t}</button>)}</div>
            </div>
          ) : null}
          {graph.creators.length ? (
            <div>
              <p className="mb-3 text-sm font-bold">{L("יוצרים", "Creators")}</p>
              <div className="flex flex-wrap gap-2">{graph.creators.map((c) => <Go key={c.id} to={creatorPath(c.slug)} className="lx-chip"><CreatorAvatar creator={c} size={22} /> {c.name}</Go>)}</div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="lx-wrap mt-8">
          <p className="lx-mute text-sm" role="status" aria-live="polite">{res.total ? L(`${heCount(res.total, "results")} עבור „${q}”`, `${enCount(res.total, "results")} for “${q}”`) : ""}</p>
          {res.link ? (
            <p className="mt-2 text-[13px]" role="status">{res.link.products.length
              ? L("זיהינו את הקישור — זה המוצר שהוא מוביל אליו" + (res.link.products.length > 1 ? `, עם ${res.link.products.length} המלצות.` : "."), "We recognised the link — this is the product it leads to.")
              : L("הקישור הזה לא מוביל למוצר שנמצא כרגע ב-LikeLink. נסו לכתוב את שם המוצר.", "This link doesn't lead to a product on LikeLink yet. Try its name.")}</p>
          ) : null}
          {res.intent && (res.intent.maxPrice != null || res.intent.minPrice != null) ? (
            <div className="mt-2 flex flex-wrap gap-2" aria-label={L("הבנו מהחיפוש", "Understood from your search")}>
              <span className="lx-mute text-[12.5px]">{L("הבנו:", "Understood:")}</span>
              {res.intent.maxPrice != null ? <span className="lx-chip">{L(`עד ₪${res.intent.maxPrice}`, `Up to ₪${res.intent.maxPrice}`)}</span> : null}
              {res.intent.minPrice != null ? <span className="lx-chip">{L(`מ־₪${res.intent.minPrice}`, `From ₪${res.intent.minPrice}`)}</span> : null}
              {res.intent.text ? <span className="lx-chip">„{res.intent.text}”</span> : null}
            </div>
          ) : null}
          {!res.link ? (
            <p className="mt-3">
              <Go to={`${MAGIC_PATH}?q=${encodeURIComponent(q)}`} className="lx-chip" data-tip={L("נחפש בחנות לפי הכללים שלנו: הרבה הזמנות, שביעות רצון גבוהה, בלי חיקויים", "We'll search the store by our rules: many orders, high satisfaction, no imitations")}>
                🔎 {L(`לא מצאת? לחפש „${q}” באליאקספרס`, `Not here? Search “${q}” on AliExpress`)}
              </Go>
            </p>
          ) : null}
          {!res.total ? (
            <div className="mt-4">
              <EmptyState icon={Search} title={L(`לא מצאנו תוצאות עבור „${q}”`, `No results for “${q}”`)} body={L("נסו מילה אחרת, קטגוריה, או שם של יוצר/ת.", "Try another word, a category, or a creator's name.")}>
                {graph.categories.slice(0, 5).map((c) => <button key={c.id} type="button" className="lx-chip" onClick={() => setDraft(categoryName(c.id, lang))}>{categoryName(c.id, lang)}</button>)}
              </EmptyState>
            </div>
          ) : null}
          {res.creators.length ? (
            <div className="mt-6">
              <SectionHead title={L("יוצרים", "Creators")} />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{res.creators.map((c) => <CreatorCard key={c.id} creator={c} graph={graph} />)}</div>
            </div>
          ) : null}
          {res.categories.length || res.collections.length ? (
            <div className="mt-10">
              <SectionHead title={L("אוספים וקטגוריות", "Collections & categories")} />
              <div className="mb-4 flex flex-wrap gap-2">{res.categories.map((c) => <Go key={c.id} to={`/discover/${encodeURIComponent(c.id)}`} className="lx-chip">{categoryName(c.id, lang)} <span className="opacity-60">{c.count}</span></Go>)}</div>
              {res.collections.length ? <Rail item="minmax(260px, 320px)">{res.collections.map((c) => <CollectionCard key={c.id} collection={c} />)}</Rail> : null}
            </div>
          ) : null}
          {res.products.length ? (
            <div className="mt-10">
              <SectionHead title={L("מוצרים", "Products")} sub={L(`${heCount(res.products.length, "products")} · מסודרים לפי התאמה לחיפוש ואז לפי ראיות אמיתיות`, `${enCount(res.products.length, "products")} · ordered by match, then by real evidence`)} />
              <p className="lx-mute mb-4 text-[12.5px]">{L("לכל מוצר מוצג למה הוא כאן — רק סימנים שקיימים בנתונים. אין כאן דירוגי כוכבים או ביקורות מומצאים.", "Each product shows why it is here — only signals that exist in the data. No invented stars or reviews.")}</p>
              <Grid products={res.products} graph={graph} why={res.why} />
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}

/* -------------------------------------------------------------------- saved */

/** The saved products as one link for WhatsApp (src/lib/wishlist.js): nothing is stored on a server. */
function WishShare({ ids }) {
  const { L } = useL();
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);
  const list = ids.slice(0, WISH_MAX);
  const url = wishUrl({ ids: list, name, source: "whatsapp" });
  const copy = async () => {
    try { await navigator.clipboard.writeText(wishUrl({ ids: list, name, source: "copy" })); setCopied(true); } catch { setCopied(false); }
  };
  return (
    <div className="lx-card mb-6 p-5" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
      <h2 className="flex items-center gap-2 text-[21px] font-extrabold"><Gift size={20} aria-hidden="true" /> {L("רשימת משאלות לחנוכה", "A Hanukkah wish list")}</h2>
      <p className="lx-mute mt-1 text-[13.5px]">{L("שולחים את מה ששמרת למשפחה או לחברה. מי שתפתח את הקישור תראה את המתנות עם הכפתורים לחנות. שום דבר לא נשמר אצלנו.", "Send what you saved to family or a friend. Whoever opens the link sees the gifts with their store buttons. Nothing is stored on our side.")}</p>
      {ids.length > WISH_MAX ? <p className="lx-mute mt-1 text-[12.5px]">{L(`הרשימה תכלול את ${WISH_MAX} הראשונים.`, `The list carries the first ${WISH_MAX}.`)}</p> : null}
      <label className="mt-3 block text-[13.5px] font-semibold">
        {L("השם שלך (לא חובה)", "Your name (optional)")}
        <input type="text" value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} className="mt-1 block w-full rounded-xl px-3 py-2 text-[16px]" style={{ border: "1px solid var(--lx-line)", background: "var(--lx-bg, #fff)", color: "inherit" }} />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={whatsappShare(wishMessage({ name, url }))} target="_blank" rel="noopener noreferrer" className="lx-btn lx-btn-rose">{L("שליחה בוואטסאפ", "Send on WhatsApp")}</a>
        <button type="button" className="lx-btn lx-btn-ghost" onClick={copy}>{copied ? L("הקישור הועתק", "Link copied") : L("העתקת הקישור", "Copy the link")}</button>
      </div>
    </div>
  );
}

/** /wish?i=a,b,c&n=name: a wish list someone sent. Only products the site lists are shown. */
export function WishPage({ graph }) {
  const { L } = useL();
  const { ids, name } = parseWish(typeof window === "undefined" ? "" : window.location.search);
  const items = ids.map((id) => graph.byId.get(id)).filter(Boolean);
  const title = name ? L(`רשימת המשאלות של ${name}`, `${name}'s wish list`) : L("רשימת משאלות לחנוכה", "A Hanukkah wish list");
  return (
    <>
      <PageHero kicker={<><Gift size={14} /> {L("רשימת משאלות", "Wish list")}</>} title={title} sub={L("המתנות שנבחרו, כל אחת עם הכפתור לחנות. התמונות של המוכרים, והקישורים הם קישורי שותפים (#פרסומת).", "The chosen gifts, each with its store button. The sellers' photos; the links are affiliate links (#ad).")} />
      <section className="lx-wrap mt-8">
        {items.length ? <Grid products={items} graph={graph} /> : <EmptyState icon={Gift} title={L("הרשימה ריקה או שהמוצרים כבר לא באתר", "The list is empty, or the products are no longer listed")} body={L("אפשר לבחור מתנות חדשות במחשבון.", "You can pick new gifts in the gift finder.")}><Go to="/hanukkah-gifts#finder" className="lx-btn lx-btn-primary lx-btn-sm">{L("למחשבון המתנות", "Gift finder")}</Go></EmptyState>}
      </section>
      <Section>
        <div className="lx-card p-5 text-center" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
          <p className="text-[18px] font-extrabold">{L("גם את רוצה לשלוח רשימה משלך?", "Want to send a list of your own?")}</p>
          <p className="lx-mute mt-1 text-[13.5px]">{L("בוחרים מתנות לפי תקציב, לוחצים ♡ ושולחים.", "Pick gifts by budget, tap ♡ and send.")}</p>
          <div className="mt-3 flex justify-center"><Go to="/hanukkah-gifts#finder" className="lx-btn lx-btn-rose">{L("למחשבון המתנות", "To the gift finder")}</Go></div>
        </div>
      </Section>
    </>
  );
}

export function SavedPage({ graph }) {
  const { L } = useL();
  const { favorites, following } = useMarketplace();
  const saved = (favorites || []).map((id) => graph.byId.get(id)).filter(Boolean);
  const followed = (following || []).map((id) => graph.creatorById.get(id)).filter(Boolean);
  return (
    <>
      <PageHero kicker={<><Heart size={14} /> {L("שמורים", "Saved")}</>} title={L("מה ששמרת", "Your saved finds")} sub={L("נשמר במכשיר הזה.", "Saved on this device.")} />
      <section className="lx-wrap mt-8">
        {saved.length ? <WishShare ids={saved.map((p) => p.id)} /> : null}
        {saved.length ? <Grid products={saved} graph={graph} /> : <EmptyState icon={Heart} title={L("עוד לא שמרת כלום", "Nothing saved yet")} body={L("לחצו על ♡ בכל מוצר כדי לשמור אותו כאן.", "Tap ♡ on any product to keep it here.")}><Go to="/discover" className="lx-btn lx-btn-primary lx-btn-sm">{L("לגילוי", "Discover")}</Go></EmptyState>}
      </section>
      {followed.length ? (
        <Section>
          <SectionHead title={L("יוצרים שאת/ה עוקב/ת אחריהם", "Creators you follow")} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{followed.map((c) => <CreatorCard key={c.id} creator={c} graph={graph} />)}</div>
        </Section>
      ) : null}
    </>
  );
}

/* ---------------------------------------------------------------- not found */

export function NotFound({ what = "page" }) {
  const { L } = useL();
  const copy = {
    product: [L("המוצר לא נמצא", "Product not found"), L("ייתכן שהקישור שגוי, שהמוצר הוסר, או שעדיין לא אושר.", "The link may be wrong, the product removed, or not yet approved.")],
    creator: [L("היוצר/ת לא נמצא/ה", "Creator not found"), L("ייתכן שהקישור שגוי או שעדיין אין לחנות מוצרים מאושרים.", "The link may be wrong, or the shop has no approved products yet.")],
    collection: [L("האוסף לא נמצא", "Collection not found"), L("ייתכן שהאוסף השתנה או הוסר.", "The collection may have changed or been removed.")],
    page: [L("העמוד לא נמצא", "Page not found"), L("אבל יש הרבה מה לגלות.", "But there's plenty to discover.")],
  }[what];
  return (
    <div className="lx-wrap py-16">
      <EmptyState icon={ArrowUpLeft} title={copy[0]} body={copy[1]} heading="h1">
        <Go to="/discover" className="lx-btn lx-btn-primary lx-btn-sm">{L("לגילוי", "Discover")}</Go>
        <Go to="/search" className="lx-btn lx-btn-ghost lx-btn-sm">{L("חיפוש", "Search")}</Go>
      </EmptyState>
    </div>
  );
}
