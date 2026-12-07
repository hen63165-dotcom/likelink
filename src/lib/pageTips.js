// One short explanation for every place the site's links lead (the owner, 7.12: "the cursor reaches something and it
// already shows what it is, without a click, like everywhere"). HoverTips shows it on hover or keyboard focus for any
// link to these paths that carries no data-tip of its own. Words say what the page IS, never a promise.
export const PAGE_TIPS = {
  "/": { he: "דף הבית: החנות, מה חדש והמבצעים", en: "Home: the shop, what's new and the deals" },
  "/products": { he: "כל המוצרים באתר, לפי קטגוריה", en: "Every product on the site, by category" },
  "/products?only=new": { he: "מוצרים שנוספו לאתר ב־14 הימים האחרונים", en: "Products added in the last 14 days" },
  "/products?only=deal": { he: "מבצע אמיתי לפי רישום המחירים היומי של הרדאר", en: "A real deal by the radar's daily price record" },
  "/magic": { he: "מדביקים קישור או שם של מוצר, והרדאר בודק אותו עכשיו", en: "Paste a link or a product name and the radar checks it now" },
  "/radar": { he: "הרדאר: מה מתחיל לרוץ בחנויות, כל תחזית חתומה מראש", en: "The radar: what starts to run in stores, every forecast sealed in advance" },
  "/v2-account": { he: "החשבון שלך: מנוי הרדאר וכניסה עם מפתח גישה", en: "Your account: the radar subscription and passkey sign-in" },
  "/signin": { he: "כניסה או הרשמה: לסטודיו או למנוי הרדאר", en: "Sign in or sign up: the Studio or the radar subscription" },
  "/reels": { he: "סרטוני מוצרים, כל אחד עם הקישור לחנות", en: "Product videos, each with its store link" },
  "/creators": { he: "היוצרים שממליצים על המוצרים באתר", en: "The creators who recommend the products" },
  "/collections": { he: "אוספים של מוצרים שהיוצרים בחרו", en: "Product collections the creators picked" },
  "/trends": { he: "דיופים ללוקים שכולן רוצות, ומה שמבקרים פתחו", en: "Dupes for the looks everyone wants, and what visitors opened" },
  "/deals": { he: "מבצעים אמיתיים לפי רישום המחירים של הרדאר", en: "Real deals by the radar's price record" },
  "/size": { he: "מודדים מידת טבעת וצמיד על המסך", en: "Measure a ring or bracelet size on the screen" },
  "/guide": { he: "8 בדיקות פשוטות לפני שקונים באינטרנט", en: "8 simple checks before you buy online" },
  "/saved": { he: "המוצרים ששמרת בלב", en: "The products you saved" },
  "/search": { he: "חיפוש מוצרים ויוצרים", en: "Search products and creators" },
  "/join": { he: "פתיחת סטודיו בחינם למי שממליץ על מוצרים", en: "Open a free Studio if you recommend products" },
  "/ledger": { he: "ספר ההוכחות: כל תחזית וציון, לבדיקה בעצמך", en: "The proof ledger: every forecast and grade, to check yourself" },
  "/keys": { he: "מפתח בדיקה חינמי למערכת שלכם", en: "A free check key for your own system" },
  "/studio?auth=login": { he: "כניסה לסטודיו עם מייל וסיסמה", en: "Sign in to the Studio with e-mail and password" },
  "/studio?auth=signup": { he: "פתיחת סטודיו חדש בחינם", en: "Open a new Studio for free" },
};

/** The tip for a link (an anchor element or an href), in the page's language; null when none is written. */
export function tipForHref(href, lang = "he") {
  if (!href) return null;
  let u;
  try { u = new URL(href, "https://likelink.ai"); } catch { return null; }
  const path = u.pathname.replace(/^\/likelink(?=\/|$)/, "") || "/";
  const t = PAGE_TIPS[`${path}${u.search}`] || PAGE_TIPS[path] || (path.startsWith("/products/") || path.startsWith("/products?") ? PAGE_TIPS["/products"] : null);
  if (!t) return null;
  return lang === "en" ? t.en : t.he;
}
