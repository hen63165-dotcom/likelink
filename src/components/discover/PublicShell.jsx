// Public site chrome, on LTK's idea: a white header (the logo, a rounded
// search, "הרשמה" and "כניסה", a menu button), a white dropdown menu with
// every page in plain words, a quiet dock on mobile and a light footer. Light
// and carbon-dark themes follow the device until the visitor picks one. The
// Studio is a separate, dark surface — the header only links to it.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CirclePlus, CircleUserRound, Home, Menu, Moon, Radar, ScanSearch, Search, ShoppingBag, Sun, X, Languages } from "lucide-react";
import { Go, HoverTips, useL } from "./kit";
import { withBase } from "../../lib/basePath.js";
import { PREFERRED_SOURCE, preferredSourceLive } from "../../lib/growth/preferredSource.js";
import { socialProfiles } from "../../lib/growth/socialAccounts.js";
import { shopGroups, shopKinds, visibleMenu } from "../../lib/siteMap.js";
import { HeaderBag, HeaderSaved, SavedDrawer } from "./AuraDrawers.jsx";
import { editorialTitle } from "../../lib/v2/editorial.js";
import { isNewOnShelf, isRealDeal } from "../../lib/storeShelf.js";
import { dupeLooks } from "../../lib/dupeLooks.js";

const THEME_KEY = "ll_theme";
const PAPER = { light: "#fbfbfd", dark: "#09090b" }; // the editorial canvas (public.css --lx-paper)

// "הרשמה" and "כניסה" open the Studio's own form on the right tab
// (StudioEntrance reads ?auth=). Buying never needs an account.
export const STUDIO_SIGNUP = "/studio?auth=signup";
export const STUDIO_LOGIN = "/studio?auth=login";

function storedTheme() {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "";
  } catch {
    return "";
  }
}

function systemTheme() {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

/** The visitor's choice, else the device's. Kept on this device only. */
function useTheme() {
  const [choice, setChoice] = useState(storedTheme);
  const [system, setSystem] = useState(systemTheme);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setSystem(mq.matches ? "dark" : "light");
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  const theme = choice || system;
  // Overscroll, safe areas and the browser bar match the canvas.
  useEffect(() => {
    // index.html names one browser-bar colour per device scheme; the visitor's choice sets both.
    const metas = [...document.querySelectorAll('meta[name="theme-color"]')];
    const prev = { bg: document.body.style.background, metas: metas.map((m) => m.getAttribute("content")) };
    document.body.style.background = PAPER[theme];
    for (const m of metas) m.setAttribute("content", PAPER[theme]);
    return () => {
      document.body.style.background = prev.bg;
      metas.forEach((m, i) => prev.metas[i] && m.setAttribute("content", prev.metas[i]));
    };
  }, [theme]);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    setChoice(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* private mode: the choice lasts for this visit */
    }
  };
  return { theme, toggle };
}

export const PUBLIC_NAV = [
  { to: "/", type: "landing", he: "בית", en: "Home" },
  { to: "/discover", type: "discover", he: "גילוי", en: "Discover" },
  { to: "/products", type: "products", he: "מוצרים", en: "Products" },
  { to: "/creators", type: "creators", he: "יוצרים", en: "Creators" },
  { to: "/reels", type: "reels", he: "סרטונים", en: "Reels" },
  { to: "/trends", type: "trends", he: "טרנדים", en: "Trends" },
  { to: "/collections", type: "collections", he: "אוספים", en: "Collections" },
  { to: "/deals", type: "deals", he: "דילים", en: "Deals" },
];

// One primary navigation (the owner, 30.11: "the bottom bar and the top menu speak the same language, no confusing
// duplicates"): the same five places, in the same words and order, in the dock and at the top of the menu. Search
// stays in the header; videos, creators, deals and the tools stay in the menu under them. A static page (the account)
// is a full page load (`page`), never an in-app route.
const TABS = [
  { to: "/", type: "landing", icon: Home, he: "בית", en: "Home" },
  { to: "/products", type: "products", icon: ShoppingBag, he: "חנות", en: "Shop" },
  { to: "/magic", type: "magic", icon: ScanSearch, he: "בדיקה", en: "Check" },
  { to: "/radar", type: "radar", icon: Radar, he: "רדאר", en: "Radar" },
  { to: "/v2-account", type: "account", icon: CircleUserRound, he: "חשבון", en: "Account", page: true },
];

export function Logo() {
  return (
    // The wordmark (6.12, the owner's reference look): LIKELINK, wide and heavy, beside the black LL square.
    <Go to="/" className="flex shrink-0 items-center gap-2" aria-label="LikeLink">
      <span className="lx-logo-mark" aria-hidden="true">LL</span>
      <span className="lx-wordmark" dir="ltr">LIKELINK</span>
    </Go>
  );
}

function LangToggle() {
  const { lang, setLang } = useL();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === "he" ? "en" : "he")}
      className="lx-chip"
      aria-label={lang === "he" ? "Switch to English" : "מעבר לעברית"}
    >
      <Languages size={15} /> {lang === "he" ? "EN" : "עב"}
    </button>
  );
}

// Suggestions while typing (the owner, 7.12: "typing words and completing words, easy and clear"): the kinds of item
// the shop holds and its products' own names, offered by the browser's native list as the visitor types.
export function searchSuggestions(products = [], he = true, max = 120) {
  const out = new Set();
  for (const k of shopKinds(products)) out.add(he ? k.he : k.en);
  for (const g of shopGroups(products)) out.add(he ? g.he : g.en);
  for (const p of Array.isArray(products) ? products : []) {
    if (out.size >= max) break;
    let t = "";
    try { t = String(editorialTitle(p) || "").trim(); } catch { t = ""; }
    if (t && t.length <= 60) out.add(t);
  }
  return [...out].filter(Boolean);
}

function HeaderSearch({ navigate, graph }) {
  const { L, he } = useL();
  const [q, setQ] = useState("");
  const options = useMemo(() => searchSuggestions(graph?.products || [], he), [graph, he]);
  return (
    <form
      role="search"
      className="lx-top-search"
      onSubmit={(e) => {
        e.preventDefault();
        navigate(`/search${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
      }}
    >
      <Search size={17} aria-hidden="true" />
      <label className="lx-sr" htmlFor="lx-header-q">{L("חיפוש", "Search")}</label>
      <input id="lx-header-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("חיפוש מוצרים ויוצרים", "Search products and creators")} enterKeyHint="search" list="lx-header-q-list" autoComplete="off" data-tip={L("מקלידים שם של מוצר או סוג, ומופיעות השלמות מהחנות", "Type a product or a kind and the shop's completions appear")} />
      <datalist id="lx-header-q-list">{options.map((o) => <option key={o} value={o} />)}</datalist>
    </form>
  );
}

// The menu, like LTK's: a white panel under the header with every page in
// plain words, the deals in colour, sign-in and sign-up, and one clear
// button for creators. Esc, the ✕ or a tap outside closes it.
// The menu, like LTK's on a phone: a white sheet right under the header, big
// plain rows, the sections with their pages indented under them, the deals in
// red, then the Studio with round icons. Esc, the ✕ or a tap outside closes it.
const MENU = [
  // The shop first, split by the kinds of item the catalog really has
  // (src/lib/siteMap.js fills them); then only the sections with content.
  { to: "/products", type: "products", he: "חנות", en: "Shop", kinds: true, subs: [] },
  { to: "/reels", type: "reels", he: "סרטונים", en: "Videos" },
  { to: "/creators", type: "creators", he: "יוצרים", en: "Creators" },
  { to: "/collections", type: "collections", he: "אוספים", en: "Collections" },
  { to: "/trends", type: "trends", he: "טרנדים", en: "Trends" },
  { to: "/deals", type: "deals", he: "דילים", en: "Deals", sale: true },
  { to: "/size", type: "size", he: "מודד מידת טבעת וצמיד", en: "Ring & bracelet size meter" },
  { to: "/guide", type: "guide", he: "המדריך: 8 בדיקות לפני שקונים", en: "Guide: 8 checks before you buy" },
  { to: "/api-keys", type: "keys", he: "מפתח API ושרת MCP לסוכני AI", en: "API key and MCP server for AI agents" },
  { to: "/saved", type: "saved", he: "שמורים", en: "Saved" },
];

// The radar's newest sealed morning, read once when the menu first opens (/api/v2/pulse, ~1 KB). Nothing is shown
// until it answers; a failed read is asked again on the next opening.
let pulseOnce = null;
function usePulseWhen(open) {
  const [pulse, setPulse] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    pulseOnce ||= fetch(withBase("/api/v2/pulse"), { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    pulseOnce.then((j) => {
      if (!j) pulseOnce = null;
      if (live) setPulse(j);
    });
    return () => { live = false; };
  }, [open]);
  return pulse;
}

const israelDay = () => {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};
const dm = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");

/** The drawer's last line: the radar's book, sealed this morning (green) or on its last sealed day (grey), with the count. */
function RadarLine({ pulse, onClose }) {
  const { L } = useL();
  const d = pulse?.latest?.d;
  const n = Number(pulse?.latest?.claims);
  if (!dm(d) || !Number.isFinite(n) || n <= 0) return null;
  const today = d === israelDay() && pulse.latest.lock === "LOCK";
  const count = n.toLocaleString("he-IL");
  return (
    <Go to="/radar" onClick={onClose} className={`lx-dd-status${today ? " is-today" : ""}`}>
      <span className="lx-dd-live" aria-hidden="true" />
      {today
        ? L(`הבוקר ננעלו ${count} תחזיות בספר של הרדאר`, `${n.toLocaleString("en-US")} forecasts were sealed in the radar's book this morning`)
        : L(`הנעילה האחרונה של הרדאר: ${dm(d)} · ${count} תחזיות`, `The radar's last seal: ${d} · ${n.toLocaleString("en-US")} forecasts`)}
    </Go>
  );
}

function MenuPanel({ open, onClose, routeType, theme, onTheme, opener, graph }) {
  const { L, he, lang, setLang } = useL();
  const panel = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      onClose();
      opener.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    panel.current?.querySelector("a")?.focus();
    // On a phone the sheet is the screen: the page under it stays put.
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose, opener]);
  const pulse = usePulseWhen(open);
  if (!open) return null;
  const label = (n) => (he ? n.he : n.en);
  const Arrow = he ? ArrowLeft : ArrowRight;
  const close = () => {
    onClose();
    opener.current?.focus();
  };
  const shopSubs = visibleMenu(MENU, graph).find((n) => n.type === "products")?.subs || [];
  const row = (n, cls = "") => (
    <Go to={n.to} onClick={onClose} aria-current={routeType === n.type ? "page" : undefined} className={`lx-dd-link${cls}${n.sale ? " is-sale" : ""}`}>{label(n)}</Go>
  );
  return (
    <>
      {/* A tap outside closes the menu and lands nowhere else. */}
      <div className="lx-dd-scrim" onClick={onClose} aria-hidden="true" />
      {/* The menu as a side drawer (6.12, the owner's reference): the wordmark and a close button on top, the five
          places as big rows with an arrow (the current one in ink), the rest of the site under them, and the
          radar's newest seal at the foot. */}
      <div ref={panel} id="lx-menu" className="lx-dd" role="dialog" aria-modal="true" aria-label={L("תפריט", "Menu")}>
        <div className="lx-dd-head">
          <span className="lx-dd-brand" aria-hidden="true"><span className="lx-logo-mark">LL</span><span className="lx-wordmark" dir="ltr">LIKELINK</span></span>
          <button type="button" className="lx-dd-close" onClick={close} aria-label={L("סגירת התפריט", "Close menu")}><X size={24} strokeWidth={1.5} /></button>
        </div>
        <nav aria-label={L("ניווט ראשי", "Main navigation")}>
          {/* The same five places as the dock, then the rest of the site under "עוד באתר". */}
          <ul className="lx-dd-list lx-dd-primary">
            {TABS.map((n) => {
              const inner = <>{n.type === "radar" ? <span className="lx-dd-live" aria-hidden="true" /> : null}<span className="lx-dd-label">{label(n)}</span><Arrow size={18} strokeWidth={1.5} aria-hidden="true" className="lx-dd-arrow" /></>;
              return (
                <li key={n.to}>
                  {n.page
                    ? <a href={withBase(n.to)} onClick={onClose} className="lx-dd-link">{inner}</a>
                    : <Go to={n.to} onClick={onClose} aria-current={routeType === n.type ? "page" : undefined} className="lx-dd-link">{inner}</Go>}
                </li>
              );
            })}
          </ul>
          <p className="lx-dd-group">{L("עוד באתר", "More on the site")}</p>
          <ul className="lx-dd-list">
            {visibleMenu(MENU, graph).map((n) => (n.type === "products" ? null : (
              <li key={n.to}>
                {row(n)}
                {n.subs?.length ? (
                  <ul className="lx-dd-list">
                    {n.subs.map((c) => <li key={c.to}>{row(c, " lx-dd-child")}</li>)}
                  </ul>
                ) : null}
              </li>
            )))}
          </ul>
          {shopSubs.length ? (
            <>
              {/* The shop by place, each with its kinds under it: תכשיטים → טבעות · עגילים · צמידים · שרשראות. */}
              <p className="lx-dd-group">{L("החנות לפי קטגוריה", "The shop by category")}</p>
              <ul className="lx-dd-list">
                {shopSubs.map((c) => (
                  <li key={c.to}>
                    {row(c, " lx-dd-child lx-dd-place")}
                    {c.subs?.length ? (
                      <ul className="lx-dd-kinds" aria-label={label(c)}>
                        {c.subs.map((k) => <li key={k.to}><Go to={k.to} onClick={onClose} className="lx-dd-kind">{label(k)}</Go></li>)}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <ul className="lx-dd-list lx-dd-account">
            <li><Go to={STUDIO_LOGIN} onClick={onClose} className="lx-dd-link"><CircleUserRound size={26} strokeWidth={1.5} aria-hidden="true" /> {L("כניסה לסטודיו", "Log in")}</Go></li>
            <li><Go to={STUDIO_SIGNUP} onClick={onClose} className="lx-dd-link"><CirclePlus size={26} strokeWidth={1.5} aria-hidden="true" /> {L("פתיחת סטודיו בחינם", "Open a free Studio")}</Go></li>
            <li><Go to="/join" onClick={onClose} className="lx-dd-link">{L("הצטרפות כיוצר/ת", "Apply to be a creator")}</Go></li>
          </ul>
        </nav>
        <p className="lx-dd-note">{L("כדי לקנות לא צריך להירשם. הסטודיו הוא למי שממליץ על מוצרים.", "You can shop without an account. The Studio is for people who recommend products.")}</p>
        <div className="lx-dd-foot">
          <RadarLine pulse={pulse} onClose={onClose} />
          <div className="lx-dd-toggles">
            <button type="button" className="lx-dd-text" onClick={() => setLang(lang === "he" ? "en" : "he")} aria-label={lang === "he" ? "Switch to English" : "מעבר לעברית"}>
              <Languages size={16} aria-hidden="true" /> {lang === "he" ? "English" : "עברית"}
            </button>
            <button type="button" className="lx-dd-text" onClick={onTheme}>
              {theme === "dark" ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />} {theme === "dark" ? L("מצב בהיר", "Light mode") : L("מצב כהה", "Dark mode")}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// AURA phase 1: the pages where people shop get one quiet line above the header (it scrolls away; the header stays).
const SHOP_ROUTES = new Set(["shop", "products", "product", "deals", "discover", "collections", "creators", "creator", "saved", "search", "trends"]);

/** True once the page has scrolled past the header's own height (the header's hairline turns into a soft shadow). */
function useScrolled(limit = 8) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    let raf = 0;
    const read = () => { raf = 0; setScrolled(window.scrollY > limit); };
    const onScroll = () => { if (!raf) raf = window.requestAnimationFrame(read); };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); if (raf) window.cancelAnimationFrame(raf); };
  }, [limit]);
  return scrolled;
}

/** Ctrl+K / ⌘K: the header's search field where it shows (from 768px), else the search page. */
function useSearchShortcut(navigate) {
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || String(e.key).toLowerCase() !== "k") return;
      e.preventDefault();
      const field = document.querySelector(".lx-top-search input");
      if (field && field.offsetParent !== null) { field.focus(); field.select?.(); return; }
      if (typeof navigate === "function") navigate("/search");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);
}

/**
 * The store's categories in one row under the header, like a big fashion store's top menu (the owner, 6.12,
 * Terminal X: "JUST LANDED · ON SALE · women · men · kids…"). Desktop only (a phone has the side drawer). A link is
 * listed only when it opens products: "חדש באתר" with products added in the last 14 days, "מבצעים" with a real deal by
 * the radar's own price record, each category with the products it holds.
 */
function CategoryNav({ graph }) {
  const { L, he } = useL();
  const products = graph?.products || [];
  if (!products.length) return null;
  const here = typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : "";
  const items = [];
  if (products.some((p) => isNewOnShelf(p))) items.push({ to: "/products?only=new", he: "חדש באתר", en: "New in" });
  if (products.some((p) => isRealDeal(p))) items.push({ to: "/products?only=deal", he: "מבצעים", en: "On sale", sale: true });
  if (dupeLooks(products).length >= 3) items.push({ to: "/trends", he: "דיופים", en: "Dupes" });
  for (const g of shopGroups(products)) items.push({ to: g.to, he: g.he, en: g.en });
  items.push({ to: "/radar", he: "הרדאר", en: "The radar" });
  return (
    <nav className="tx-catnav" aria-label={L("קטגוריות החנות", "Shop categories")}>
      <ul>
        {items.map((it) => (
          <li key={it.to}><Go to={it.to} className={it.sale ? "is-sale" : undefined} aria-current={here.endsWith(it.to) ? "page" : undefined}>{he ? it.he : it.en}</Go></li>
        ))}
      </ul>
    </nav>
  );
}

export function PublicShell({ routeType, navigate, children, immersive = false, graph = null }) {
  const { L, he } = useL();
  const [menu, setMenu] = useState(false);
  const [saved, setSaved] = useState(false);
  const { theme, toggle } = useTheme();
  const opener = useRef(null);
  const savedOpener = useRef(null);
  const closeMenu = useCallback(() => setMenu(false), []);
  const closeSaved = useCallback(() => setSaved(false), []);
  useEffect(() => { setMenu(false); setSaved(false); }, [routeType]);
  const scrolled = useScrolled();
  useSearchShortcut(navigate);
  const authTip = L("כניסה או הרשמה: לסטודיו עם מייל, או למנוי הרדאר עם מפתח גישה. הקנייה פתוחה לכולם, גם בלי חשבון.", "Sign in or sign up: the Studio with e-mail, or the radar subscription with a passkey. Shopping is open to everyone, account or none.");

  return (
    <div className="lx" dir={he ? "rtl" : "ltr"} data-theme={theme} data-ll-page={routeType}>
      <a href="#lx-main" className="lx-sr lx-skip">{L("דילוג לתוכן", "Skip to content")}</a>
      {SHOP_ROUTES.has(routeType) ? (
        <p className="aura-topline">{L("כל מוצר נקנה ישירות בחנות המקורית שלו · הקנייה פתוחה לכולם", "Every product is bought straight from its original store · open to everyone")}</p>
      ) : null}
      <header className="lx-top" data-scrolled={scrolled ? "1" : undefined}>
        <div className="lx-top-bar">
          <Logo />
          <HeaderSearch navigate={navigate} graph={graph} />
          <div className="lx-top-actions">
            <Go to="/search" className="lx-top-round" aria-label={L("חיפוש", "Search")}><Search size={21} strokeWidth={1.75} /></Go>
            <Go to="/signin" className="lx-top-btn lx-top-btn-line lx-top-signin" data-tip={authTip}><CircleUserRound size={18} strokeWidth={1.75} aria-hidden="true" /><span>{L("כניסה", "Sign in")}</span><span className="lx-top-wide-txt">{L(" / הרשמה", " / up")}</span></Go>
            <HeaderSaved graph={graph} open={saved} opener={savedOpener} onToggle={() => { setMenu(false); setSaved((v) => !v); }} />
            <HeaderBag />
            <button ref={opener} type="button" className="lx-top-icon" data-notip onClick={() => { setSaved(false); setMenu((m) => !m); }} aria-label={menu ? L("סגירת התפריט", "Close menu") : L("תפריט", "Menu")} aria-expanded={menu} aria-controls="lx-menu">
              {menu ? <X size={26} strokeWidth={1.5} /> : <Menu size={26} strokeWidth={1.5} />}
            </button>
          </div>
        </div>
        {!immersive ? <CategoryNav graph={graph} /> : null}
        <MenuPanel open={menu} onClose={closeMenu} routeType={routeType} theme={theme} onTheme={toggle} opener={opener} graph={graph} />
      </header>

      <SavedDrawer open={saved} onClose={closeSaved} graph={graph} opener={savedOpener} />

      <main id="lx-main" className={immersive ? "" : "lx-main"}>{children}</main>

      {!immersive ? <Footer graph={graph} /> : null}
      <HoverTips />

      {/* Floating dock: the active tab fills with colour and bounces once. On a
          product page the buy bar takes the bottom instead (two stacked bars
          covered a fifth of a phone's first screen); the header keeps menu and search. */}
      {routeType === "product" ? null : <div className="lg:hidden">
        <nav className="lx-dock" aria-label={L("ניווט מהיר", "Quick navigation")}>
          <div className="lx-dock-bar lx-glass-strong">
            {TABS.map(({ to, type, icon: Icon, he: h, en, page }) => (page ? (
              <a key={to} href={withBase(to)} className="lx-dock-tab">
                <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
                {he ? h : en}
              </a>
            ) : (
              <Go key={to} to={to} className="lx-dock-tab" aria-current={routeType === type ? "page" : undefined}>
                <Icon size={21} strokeWidth={routeType === type ? 2.2 : 1.8} aria-hidden="true" />
                {he ? h : en}
              </Go>
            )))}
          </div>
        </nav>
      </div>}

    </div>
  );
}

function Footer({ graph = null }) {
  const { L, he } = useL();
  const year = new Date().getFullYear();
  const cols = [
    { title: L("לגלות", "Discover"), links: visibleMenu(PUBLIC_NAV.slice(1), graph) },
    {
      title: L("ליוצרים ולסוחרים", "Creators & merchants"),
      links: [
        { to: "/join", he: "דף יוצרת בחינם", en: "A free creator page" },
        { to: "/studio", he: "פתיחת חנות / כניסה לסטודיו", en: "Open a shop / Studio sign-in" },
        { to: "/creators", he: "קהילת היוצרים", en: "Creator community" },
        { to: "/merchants", he: "יש לך מוצרים?", en: "Have products?" },
        { to: "/magic", he: "כפתור הקסם: בדיקת מוצר מכל חנות", en: "Magic button: check a product from any store" },
        { to: "/magic#smart-link", he: "קישור חכם ליוצרים: העמלה נשארת שלך", en: "Smart link for creators: your commission stays yours" },
        { to: "/api-keys", he: "מפתח API חינמי ושרת MCP לסוכני AI", en: "Free API key and MCP server for AI agents" },
        { to: "/radar", he: "רדאר הטרנדים: מה מתחיל לעלות בעולם", en: "Trend radar: what is starting to rise abroad" },
        { to: "/guide", he: "המדריך החינמי של לונה", en: "Luna's free guide" },
        { to: "/size", he: "מודד מידת טבעת וצמיד", en: "Ring & bracelet size meter" },
      ],
    },
  ];
  return (
    <footer className="lx-footer mt-16 pb-32 pt-12 lg:pb-12">
      <div className="lx-wrap grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="lx-display mt-4 max-w-sm text-[22px] leading-snug">
            {L("ההמלצות של היוצרים, עם קישור ישיר לחנות.", "Creators' picks, with a direct store link.")}
          </p>
          <p className="lx-mute mt-3 max-w-sm text-[13px] leading-6">
            {L(
              "חלק מהקישורים באתר הם קישורי שותפים: היוצר/ת עשוי/ה לקבל עמלה על רכישה, בלי עלות נוספת לך. מחירים ומלאי נקבעים אצל החנות.",
              "Some links are affiliate links: the creator may earn a commission at no extra cost to you. Prices and stock are set by the store."
            )}
          </p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="mb-3 text-sm font-bold">{c.title}</p>
            <ul className="space-y-2.5 text-[14px]">
              {c.links.map((l) => (
                <li key={l.to}>
                  <Go to={l.to} className="lx-mute hover:underline">{he ? l.he : l.en}</Go>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {/* Legal pack + pricing are static pages (public/legal/*, public/pricing.html) —
          plain links (full page load), not SPA routes. */}
      <nav aria-label={L("מסמכים משפטיים", "Legal")} className="lx-wrap mt-8 flex flex-wrap gap-x-4 gap-y-2 text-[12px]">
        {[
          ["/pricing", "מסלולים ומחירים", "Plans & pricing"],
          ["/legal/terms", "תנאי שימוש", "Terms"],
          ["/legal/privacy", "פרטיות", "Privacy"],
          ["/legal/cancellation", "ביטולים והחזרים", "Cancellations"],
          ["/legal/affiliate-disclosure", "גילוי נאות", "Disclosure"],
          ["/legal/accessibility", "נגישות", "Accessibility"],
          ["/legal", "כל המסמכים", "All documents"],
        ].map(([href, heLabel, enLabel]) => (
          <a key={href} href={withBase(href)} className="lx-mute hover:underline">{he ? heLabel : enLabel}</a>
        ))}
      </nav>
      {/* Our own accounts, only once they exist (src/lib/growth/socialAccounts.js). */}
      {socialProfiles().length ? (
        <p className="lx-wrap mt-6 flex flex-wrap gap-x-4 gap-y-2 text-[13px]">
          <span className="font-bold">{L("עקבו אחרינו", "Follow us")}</span>
          {socialProfiles().map((a) => (
            <a key={a.network} href={a.url} target="_blank" rel="me noopener" className="lx-mute hover:underline">{he ? a.label.he : a.label.en} @{a.handle}</a>
          ))}
        </p>
      ) : null}
      {preferredSourceLive() ? (
        <p className="lx-wrap mt-6 text-[12.5px]">
          <a href={PREFERRED_SOURCE.url} target="_blank" rel="noopener" className="lx-mute hover:underline" data-tip={L("בגוגל אפשר לבחור אתרים מועדפים: התוכן שלהם יופיע לך יותר בחיפוש.", "In Google you can choose preferred sites: you will see more of them in Search.")}>
            {L("להוסיף את LikeLink כמקור מועדף בגוגל", "Add LikeLink as a preferred source on Google")}
          </a>
        </p>
      ) : null}
      <div className="lx-wrap mt-6 flex flex-wrap items-center justify-between gap-3 text-[12px]">
        <span className="lx-mute">© {year} LikeLink · {L("כל הזכויות שמורות", "All rights reserved")}</span>
        <LangToggle />
      </div>
    </footer>
  );
}
