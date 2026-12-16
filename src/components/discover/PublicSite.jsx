// LikeLink2 public site — one lazy chunk for every public discovery surface.
// App.jsx mounts this for the public route types; the Studio and Admin keep
// their own shells.
import React, { Suspense, lazy, useEffect } from "react";
import { NavCtx, Spinner, useGraph, useL } from "./kit";
import { PublicShell } from "./PublicShell";
import { LAZY_PAGE_TYPES, pageExport, preloadRoute, savesData } from "./pageChunks.js";
import { parsePath } from "../../utils/routing.js";
import { stripBase } from "../../lib/basePath.js";
import { KeysPage } from "./keys";
import { WatchPage } from "./watch";
import { SignInPage } from "./signin";
// 📖 The open proof ledger (/ledger): its own chunk, loaded only on that page.
const LedgerPage = lazy(() => import("./openLedger.jsx"));
// AURA phase 1: the heavy pages are their own chunks too (pageChunks.js), so the home, the shop
// and a product page open without their code. Each keeps its own route and its own head.
const StatusPage = lazy(pageExport("status", "StatusPage"));
const JoinPage = lazy(pageExport("join", "JoinPage"));
const MagicPage = lazy(pageExport("magic", "MagicPage"));
const RadarPage = lazy(pageExport("radar", "RadarPage"));
const RadarProPage = lazy(pageExport("radarPro", "RadarProPage"));
import {
  CollectionsPage,
  CreatorPage,
  CreatorsPage,
  DealsPage,
  GuidePage,
  GuideCheckPage,
  SalePage,
  SizePage,
  DiscoverPage,
  HomePage,
  ShopHomePage,
  NotFound,
  ProductPage,
  ProductsPage,
  ReelsPage,
  SavedPage,
  WishPage,
  SearchPage,
  TrendsPage,
} from "./pages";
import { categoryName, findCollection, findCreator } from "../../lib/publicDiscovery.js";
import { getCreatorSEO, getDefaultSEO, updatePageSEO, PUBLIC_ORIGIN } from "../../lib/seo.js";
import { guideCheckSeo, saleSeo, sectionSeo } from "../../lib/publicSeo.js";
import { homeJsonLd } from "../../lib/v2Home.js";
import { buildProductSeo, canonicalProduct } from "../../lib/discovery/surfaces.js";
import { publicUrl } from "../../lib/acquisition.js";
import { INDEX_ROBOTS } from "../../constants/seo.js";

export const PUBLIC_ROUTE_TYPES = Object.freeze([
  "landing",
  "discover",
  "products",
  "creators",
  "creator",
  "product",
  "reels",
  "trends",
  "collections",
  "deals",
  "shop",
  "search",
  "saved",
]);

function pageSEO(route, graph, lang) {
  const he = lang === "he";
  const base = getDefaultSEO("home");
  const page = (path, title, description, extra = {}) => ({ ...base, title: `${title} | LikeLink2`, description, url: publicUrl(path), robots: INDEX_ROBOTS, ...extra });
  // A whole section: the same head the build writes into its static HTML (publicSeo.js).
  const section = (type) => {
    const s = sectionSeo(type, { lang: he ? "he" : "en" });
    return { ...base, title: s.title, description: s.description, url: s.canonical, robots: INDEX_ROBOTS, jsonLd: s.jsonLd };
  };
  switch (route.type) {
    case "landing":
      // The home is Radar V2: its structured data is the one the build writes into dist/index.html.
      return { ...base, jsonLd: homeJsonLd() };
    case "product": {
      const p = graph.byId.get(route.id);
      const owner = p ? graph.creatorById.get(p.marketerId) : null;
      if (!p || !owner) return { ...base, title: "מוצר לא נמצא | LikeLink2", robots: "noindex,follow" };
      // The one builder the static page, /p/:id on the server and the engine's
      // audit use: no price without a store source, no stock claim, the
      // recommending creator is never the brand.
      const seo = buildProductSeo(canonicalProduct(p, owner, PUBLIC_ORIGIN));
      return { title: seo.title, description: seo.description, image: seo.og.image, url: seo.canonical, type: "product", robots: seo.robots, jsonLd: seo.jsonLd };
    }
    case "creator": {
      const c = findCreator(graph, route.slug);
      return c ? getCreatorSEO(c, c.productIds.map((id) => graph.byId.get(id))) : { ...base, title: "יוצר/ת לא נמצא/ה | LikeLink2", robots: "noindex,follow" };
    }
    case "discover":
      return route.category
        ? page(`/discover/${encodeURIComponent(route.category)}`, `${categoryName(route.category, lang)} — גילוי`, `מוצרים מאושרים בקטגוריית ${categoryName(route.category, "he")}, שנבחרו על ידי יוצרים.`)
        : section("discover");
    case "products":
      return route.category
        ? page(`/products/${encodeURIComponent(route.category)}`, `${categoryName(route.category, lang)} — ${he ? "מוצרים" : "Products"}`, `מוצרים בקטגוריית ${categoryName(route.category, "he")} שיוצרים בחרו בלייקלינק, עם קישור ישיר לחנות.`)
        : section("products");
    case "creators":
      return section("creators");
    case "reels":
      return section("reels");
    case "trends":
      return section("trends");
    case "collections": {
      const col = route.id ? findCollection(graph, route.id) : null;
      return col
        ? page(`/collections/${encodeURIComponent(col.id)}`, col.title[he ? "he" : "en"], col.description.he)
        : section("collections");
    }
    case "deals":
      return section("deals");
    case "shop":
      return section("shop");
    case "guide": {
      // An answer page (/guide/<id>): the same head the build writes into guide/<id>.html.
      const g = route.check ? guideCheckSeo(route.check, { lang: he ? "he" : "en" }) : null;
      return g ? { ...base, title: g.title, description: g.description, url: g.canonical, robots: INDEX_ROBOTS, jsonLd: g.jsonLd } : section("guide");
    }
    case "sale": {
      // A sale-season page (/11-11): the same head the build writes into 11-11.html.
      const g = saleSeo(route.id, { lang: he ? "he" : "en" });
      return g ? { ...base, title: g.title, description: g.description, url: g.canonical, robots: INDEX_ROBOTS, jsonLd: g.jsonLd } : section("guide");
    }
    case "size":
      return section("size");
    case "status":
      return { ...page("/status", he ? "מצב האתר ומה כל תווית אומרת" : "Site status and what each label means", "מה נבדק בקטלוג, מתי, ומה עוד חסר: קישורים, מחירים, התאמת תמונות וסרטונים למוצרים."), robots: "noindex,follow" };
    case "join":
      return section("join");
    case "keys":
      return route.instant ? section("apiKeys") : section("keys");
    case "watch":
      return section("watch");
    case "signin":
      return { ...page("/signin", he ? "כניסה או הרשמה" : "Sign in or sign up", "כניסה לסטודיו של היוצרים עם מייל, או למנוי הרדאר עם מפתח גישה."), robots: "noindex,follow" };
    case "magic":
      return section("magic");
    case "radar":
      return route.lang === "en" ? section("radarEn") : section("radar");
    case "radarPro":
      return section("radarPro");
    case "ledger":
      return section("ledger");
    case "search":
      return { ...page("/search", he ? "חיפוש" : "Search", "חיפוש מוצרים, יוצרים, אוספים וקטגוריות."), robots: "noindex,follow" };
    case "saved":
      return { ...page("/saved", he ? "שמורים" : "Saved", "המוצרים שנשמרו במכשיר הזה."), robots: "noindex,follow" };
    case "wish":
      // A private list someone sent (src/lib/wishlist.js): never a search page.
      return { ...page("/wish", he ? "רשימת משאלות לחנוכה" : "A Hanukkah wish list", "המתנות שמישהו בחר ושלח לך, כל אחת עם הכפתור לחנות."), robots: "noindex,follow" };
    default:
      return base;
  }
}

/** While a page's own chunk loads: the shell stays, the page's place holds its height. */
function PageLoading() {
  const { L } = useL();
  return (
    <div className="aura-page-loading" role="status" aria-live="polite" aria-busy="true">
      <Spinner />
      <span className="lx-sr">{L("טוען את העמוד", "Loading the page")}</span>
    </div>
  );
}

/** The route type a link leads to, or null for a link off the site. */
function linkRouteType(a) {
  try {
    const url = new URL(a.getAttribute("href") || "", window.location.href);
    if (url.origin !== window.location.origin) return null;
    return parsePath(stripBase(url.pathname)).type;
  } catch {
    return null;
  }
}

/** Start a page's chunk on the visitor's intent (hover, touch, keyboard focus) and, once the
 *  browser is idle, the two pages most visits reach (the radar, the magic button). Never on a
 *  connection that asks to save data. */
function usePrefetchPages() {
  useEffect(() => {
    if (typeof document === "undefined" || savesData()) return undefined;
    const lazyTypes = new Set(LAZY_PAGE_TYPES);
    const onIntent = (e) => {
      const a = e.target && typeof e.target.closest === "function" ? e.target.closest("a[href]") : null;
      if (!a) return;
      const type = linkRouteType(a);
      if (type && lazyTypes.has(type)) preloadRoute(type);
    };
    const opts = { passive: true, capture: true };
    document.addEventListener("pointerover", onIntent, opts);
    document.addEventListener("touchstart", onIntent, opts);
    document.addEventListener("focusin", onIntent, opts);
    const idle = typeof window.requestIdleCallback === "function"
      ? window.requestIdleCallback(() => { preloadRoute("radar"); preloadRoute("magic"); }, { timeout: 8000 })
      : window.setTimeout(() => { preloadRoute("radar"); preloadRoute("magic"); }, 4000);
    return () => {
      document.removeEventListener("pointerover", onIntent, opts);
      document.removeEventListener("touchstart", onIntent, opts);
      document.removeEventListener("focusin", onIntent, opts);
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, []);
}

/** The public chrome around a page that is not part of the graph (e.g. /merchants). */
export function PublicFrame({ routeType, navigate, children }) {
  return (
    <NavCtx.Provider value={navigate}>
      <PublicShell routeType={routeType} navigate={navigate}>
        {children}
      </PublicShell>
    </NavCtx.Provider>
  );
}

export default function PublicSite({ route, navigate }) {
  const graph = useGraph();
  const { lang } = useL();
  usePrefetchPages();

  // (The shell keeps the overscroll / safe-area background on the theme's canvas.)
  useEffect(() => {
    updatePageSEO(pageSEO(route, graph, lang));
    // route identity is what matters; graph changes only refresh copy
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, lang, graph.products.length]);

  let page;
  switch (route.type) {
    case "landing":
      page = <HomePage graph={graph} navigate={navigate} />;
      break;
    case "discover":
      page = <DiscoverPage graph={graph} category={route.category} />;
      break;
    case "products":
      page = <ProductsPage key={`${route.category || ""}-${route.nav || ""}`} graph={graph} category={route.category} />;
      break;
    case "creators":
      page = <CreatorsPage graph={graph} category={route.category} navigate={navigate} />;
      break;
    case "creator":
      page = <CreatorPage key={route.slug} graph={graph} slug={route.slug} navigate={navigate} />;
      break;
    case "product":
      page = <ProductPage key={route.id} graph={graph} id={route.id} navigate={navigate} />;
      break;
    case "reels":
      page = <ReelsPage key={route.nav || "reels"} graph={graph} />;
      break;
    case "trends":
      page = <TrendsPage graph={graph} />;
      break;
    case "collections":
      page = <CollectionsPage key={route.id || "all"} graph={graph} id={route.id} navigate={navigate} />;
      break;
    case "deals":
      page = <DealsPage graph={graph} />;
      break;
    case "shop":
      page = <ShopHomePage graph={graph} />;
      break;
    case "guide":
      page = route.check ? <GuideCheckPage key={route.check} graph={graph} id={route.check} /> : <GuidePage graph={graph} />;
      break;
    case "sale":
      page = <SalePage key={route.id} graph={graph} id={route.id} />;
      break;
    case "size":
      page = <SizePage graph={graph} />;
      break;
    case "status":
      page = <StatusPage graph={graph} />;
      break;
    case "join":
      page = <JoinPage graph={graph} />;
      break;
    case "keys":
      page = <KeysPage instant={Boolean(route.instant)} />;
      break;
    case "watch":
      page = <WatchPage />;
      break;
    case "signin":
      page = <SignInPage />;
      break;
    case "search":
      page = <SearchPage key={route.nav || "search"} graph={graph} />;
      break;
    case "saved":
      page = <SavedPage graph={graph} />;
      break;
    case "wish":
      page = <WishPage graph={graph} />;
      break;
    case "magic":
      page = <MagicPage key={route.nav || "magic"} graph={graph} />;
      break;
    case "radar":
      page = <RadarPage key={route.nav || "radar"} routeLang={route.lang === "en" ? "en" : "he"} />;
      break;
    case "radarPro":
      page = <RadarProPage />;
      break;
    case "ledger":
      page = <LedgerPage />;
      break;
    default:
      page = <NotFound />;
  }

  return (
    <NavCtx.Provider value={navigate}>
      <PublicShell routeType={route.type} navigate={navigate} immersive={route.type === "reels"} graph={graph}>
        <Suspense fallback={<PageLoading />}>{page}</Suspense>
      </PublicShell>
    </NavCtx.Provider>
  );
}
