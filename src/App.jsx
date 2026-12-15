import React, { useState, useEffect, Suspense, lazy } from "react";
import { flushSync } from "react-dom";
import { MarketplaceProvider, useMarketplace } from "./context/MarketplaceContext";
import { ThemeProvider, useTheme } from "./context/ThemeContext";
import { LangProvider } from "./lib/LangContext";
import { CartProvider, useCart } from "./context/CartContext";
import { VideoProvider } from "./context/VideoContext";
import { parsePath } from "./utils/routing.js";
import { stripBase, withBase } from "./lib/basePath.js";
import { updatePageSEO, getDefaultSEO, setNoIndex } from "./lib/seo.js";
import { initReferral } from "./lib/referral.js";
import { trackLanding, trackPage } from "./lib/funnel.js";

// Modern Layout & UI
import { Toast, LoadingScreen } from "./components/ui";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Cart } from "./components/cart/Cart";
import { installGlobalErrorHealing } from "./lib/autoHeal.js";
import { startAutoPilotSwarm } from "./lib/autopilotTick.js";
import { capturePayPalCheckout } from "./lib/paymentFlow.js";
import { toHebrewError } from "./lib/errorMessages.js";
import PasswordRecovery from "./components/auth/PasswordRecovery.jsx";
import { previewRedirect } from "./lib/previewHost.js";

// The link a visitor last pressed, so navigate() can turn its picture into the
// next page's hero (View Transitions). Only an <a> whose own path is the route.
let lastPress = null;
if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => { lastPress = e.target?.closest?.("a[href]") || null; }, true);
}
function sameRoute(a, route) {
  try { return stripBase(new URL(a.href, window.location.origin).pathname) === route; } catch { return false; }
}

// View Components — lazy-loaded for faster first paint (code-splitting)
// The Studio is its own surface — public visitors never download it.
const StudioShell = lazy(() => import("./components/studio/StudioShell").then((m) => ({ default: m.StudioShell })));
// /admin is the command room's gate (a 404 to everyone but the owner; the room and the site's admin
// view load only after the V2 function confirmed her passkey session).
const AdminGate = lazy(() => import("./components/admin/AdminGate"));
const OwnerConsole = lazy(() => import("./components/admin/OwnerConsole"));
const MerchantAcquisition = lazy(() => import("./components/public/MerchantAcquisition"));
// The public LikeLink2 site (home, discover, products, creators, reels, trends,
// collections, deals, search, saved, product + creator pages) — one chunk. The radar, the
// magic button, the ledger, /join and /status are chunks of their own (pageChunks.js); on a
// first visit to one of them its chunk is asked for together with the site's, never after it.
const PublicSite = lazy(() => {
  if (typeof window !== "undefined") {
    const type = parsePath(stripBase(window.location.pathname)).type;
    import("./components/discover/pageChunks.js").then((m) => m.preloadRoute(type)).catch(() => {});
  }
  return import("./components/discover/PublicSite");
});
const PublicFrame = lazy(() => import("./components/discover/PublicSite").then((m) => ({ default: m.PublicFrame })));

// Route types served by the public discovery site.
const PUBLIC_TYPES = new Set(["landing", "discover", "products", "creators", "creator", "product", "reels", "trends", "collections", "deals", "shop", "guide", "sale", "size", "status", "join", "keys", "watch", "signin", "search", "saved", "wish", "magic", "radar", "radarPro", "ledger"]);

/**
 * Initial route. Legacy deep links (`/?product=<id>` from the Google Merchant
 * feed and older share links, `/u/<slug>?product=<id>`) open the product page.
 */
function initialRoute() {
  if (typeof window === "undefined") return { type: "landing" };
  try {
    const id = new URLSearchParams(window.location.search).get("product");
    const route = parsePath(stripBase(window.location.pathname));
    if (id && (route.type === "landing" || route.type === "creator" || (route.type === "app" && route.tab === "feed"))) {
      const path = `/p/${encodeURIComponent(id)}`;
      window.history.replaceState({}, "", withBase(path));
      return parsePath(path);
    }
    return route;
  } catch {
    return parsePath(stripBase(window.location.pathname));
  }
}

export default function AppRoot() {
  useEffect(() => {
    installGlobalErrorHealing();
    // Swarm scheduler: fires now + on every tab wake-up ("returning visitor"
    // is the strongest "a scheduled post is due now" signal). Throttled 5min
    // per device + jittered — hundreds of visitors = precise, distributed wakes.
    startAutoPilotSwarm();
  }, []);

  return (
    <LangProvider>
      <ThemeProvider>
        <MarketplaceProvider>
          <CartProvider>
            <VideoProvider>
              <ErrorBoundary>
                <App />
              </ErrorBoundary>
              <Cart />
              {/* Completes the forgot-password e-mail flow (sets a new password). */}
              <PasswordRecovery />
            </VideoProvider>
          </CartProvider>
        </MarketplaceProvider>
      </ThemeProvider>
    </LangProvider>
  );
}

function App() {
  // Canonicalize old immutable deployment URLs to production (the single
  // customer-facing surface). A branch preview address, or any preview opened
  // with ?preview=1, stays on its own host so the new version can be reviewed
  // (src/lib/previewHost.js).
  useEffect(() => {
    if (typeof window === "undefined") return;
    let store = null;
    try { store = window.sessionStorage; } catch { /* closed storage */ }
    const buildEnv = typeof __LL_DEPLOY_ENV__ === "string" ? __LL_DEPLOY_ENV__ : ""; // eslint-disable-line no-undef
    const target = previewRedirect(window.location, store, { buildEnv });
    if (target) window.location.replace(target);
  }, []);

  const { loading, toast, showToast } = useMarketplace();
  const { clearCart } = useCart();
  const { setTheme, storedTheme } = useTheme();
  const [stateTab, setTab] = useState("feed");
  const [route, setRoute] = useState(initialRoute);
  // Deep links decide the tab on the very first render (no flash of another
  // surface while the sync effect below catches up).
  const tab = route.type === "app" ? route.tab || stateTab : "public";

  useEffect(() => {
    initReferral();
    // A landing from a marketing-engine creative (cid mk_…) is measured once per session.
    trackLanding();
  }, []);

  // Every section a visit opens (the radar, the magic check, a product…), once per section per visit (15.12).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const t = setTimeout(() => trackPage(stripBase(window.location.pathname)), 0);
    return () => clearTimeout(t);
  }, [route]);

  // The seller Studio is a dark premium surface. The public site paints its own
  // light editorial canvas (.lx) on top of the dark root, which also keeps the
  // legacy cream overrides in luxury.css (scoped to non-dark) out of its way.
  useEffect(() => {
    const darkRoot = tab === "sell" || PUBLIC_TYPES.has(route.type) || route.type === "merchants" || tab === "feed";
    if (darkRoot) setTheme("dark", false);
    else setTheme(storedTheme, false);
  }, [tab, route.type, storedTheme, setTheme]);

  // SEO: public pages indexable; studio/admin noindex. Never fabricate product attribution.
  useEffect(() => {
    // Public pages set their own SEO (PublicSite / MerchantAcquisition).
    if (route.type !== "landing" && (PUBLIC_TYPES.has(route.type) || route.type === "merchants")) return;
    if (tab === "admin" || tab === "owner") {
      updatePageSEO(getDefaultSEO("admin"));
      setNoIndex("admin");
      return;
    }
    if (tab === "sell") {
      updatePageSEO(getDefaultSEO("studio"));
      setNoIndex("studio");
      return;
    }
    updatePageSEO(getDefaultSEO(route.type === "landing" ? "home" : tab === "feed" ? "feed" : "home"));
  }, [tab, route.type]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("token");
    if (params.get("paypal_return") !== "1" || !orderId) return;

    let pendingItems;
    try {
      pendingItems = JSON.parse(sessionStorage.getItem("likelink_pending_checkout") || "null");
    } catch {
      pendingItems = [];
    }
    if (!pendingItems || !Array.isArray(pendingItems.items) || pendingItems.items.length === 0) {
      showToast("לא נמצאו פריטי ההזמנה");
      return;
    }

    capturePayPalCheckout({ orderId })
      .then((result) => {
        if (!result.ok) throw new Error(result.error || "capture_failed");
        sessionStorage.removeItem("likelink_pending_checkout");
        clearCart();
        window.history.replaceState({}, "", withBase("/"));
        showToast(result.alreadyRecorded ? "ההזמנה כבר נקלטה" : "התשלום הצליח וההזמנה נקלטה");
      })
      // The exact reason: "not charged" and "charged but not recorded" are
      // very different situations for the buyer.
      .catch((e) => showToast(`${toHebrewError(e?.message, "קליטת התשלום נכשלה")} (הזמנה ${orderId})`));
  }, [clearCart, showToast]);

  useEffect(() => {
    const onPop = () => setRoute({ ...parsePath(stripBase(window.location.pathname)), nav: Date.now() });
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Support deep links to an app tab (e.g. /admin, /studio, /feed) even though
  // the tabs themselves are switched through the hidden nav.
  useEffect(() => {
    if (route.type === "app" && route.tab) setTab(route.tab);
  }, [route]);

  // Reset scroll to top on navigation (tab switch or creator route) for a clean
  // premium feel — never leave the user halfway down a long feed.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [tab, route]);

  function navigate(path) {
    // `path` is an app route ("/p/x"); the address bar also carries the base
    // path on the GitHub Pages copy ("/likelink/p/x").
    const url = new URL(path, window.location.origin);
    const route = stripBase(url.pathname);
    const go = () => {
      window.history.pushState({}, "", `${withBase(route)}${url.search}${url.hash}`);
      // `nav` makes every navigation a new route object, so a page that reads
      // its query string (search, filters) refreshes on same-path navigation.
      setRoute({ ...parsePath(route), nav: Date.now() });
    };
    // One calm cross-fade between pages where the browser has View Transitions
    // (public.css styles it; the header stays put). Reduced motion: no transition.
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const pressed = lastPress;
    lastPress = null;
    if (typeof document.startViewTransition === "function" && !still) {
      // Opening a product from its picture: that picture becomes the product
      // page's hero (one shared name, lx-pp-hero, see public.css).
      const morph = /^\/p\//.test(route) && pressed?.isConnected && sameRoute(pressed, route) ? pressed.querySelector("img, video") : null;
      if (morph) {
        document.querySelectorAll(".lx-pp-hero").forEach((el) => { el.style.viewTransitionName = "none"; });
        morph.style.viewTransitionName = "lx-pp-hero";
      }
      const t = document.startViewTransition(() => flushSync(go));
      t.finished.catch(() => {}).finally(() => { if (morph) morph.style.viewTransitionName = ""; });
    } else go();
  }

  if (loading) return <LoadingScreen />;

  // /feed (legacy shopper feed) is now the Discover experience.
  const publicRoute = route.type === "app" && route.tab === "feed" ? { type: "discover", category: null, nav: route.nav } : route;

  // Public LikeLink2 site — real catalog only (see src/lib/publicDiscovery.js).
  if (PUBLIC_TYPES.has(publicRoute.type)) {
    return (
      <>
        <Suspense fallback={<LoadingScreen />}>
          <PublicSite route={publicRoute} navigate={navigate} />
        </Suspense>
        <Toast message={toast?.msg} />
      </>
    );
  }

  if (route.type === "merchants") {
    return (
      <>
        <Suspense fallback={<LoadingScreen />}>
          <PublicFrame routeType="merchants" navigate={navigate}>
            <MerchantAcquisition category={route.category} navigate={navigate} />
          </PublicFrame>
        </Suspense>
        <Toast message={toast?.msg} />
      </>
    );
  }

  // Seller Studio — the dark premium LikeLink2 Studio shell, visually separate
  // from the public site.
  if (tab === "sell") {
    return (
      <>
        <Suspense fallback={<LoadingScreen />}>
          <StudioShell
            view={route.view}
            onNavigate={(v) => navigate(`/studio/${v}`)}
          />
        </Suspense>
        <Toast message={toast?.msg} />
      </>
    );
  }

  // The owner's private console: not linked publicly, noindex, rendered only
  // after the server confirms the owner (see OwnerConsole).
  if (tab === "owner") {
    return (
      <Suspense fallback={<LoadingScreen />}>
        <OwnerConsole />
      </Suspense>
    );
  }

  if (tab !== "admin") {
    return (
      <Suspense fallback={<LoadingScreen />}>
        <PublicSite route={{ type: "landing" }} navigate={navigate} />
      </Suspense>
    );
  }

  // The command room: the gate decides (the owner's passkey); everyone else sees the site's 404.
  return (
    <>
      <Suspense fallback={<LoadingScreen />}>
        <AdminGate navigate={navigate} />
      </Suspense>
      <Toast message={toast?.msg} />
    </>
  );
}
