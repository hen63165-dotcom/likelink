import { brandIn, fashionBrand, fashionKind } from "../../lib/styleNames.js";
import { listingCards, searchWords } from "./listingCards.js";
import { headroom } from "./headroom.js";
// /magic — "כפתור הקסם" (src/lib/growth/magic.js; the server: api/_utils/magicHandler.mjs).
// One tap: paste an AliExpress link seen on TikTok, Instagram or in the app, and
// get the store's own price now, what to check before buying, a plain warning
// when the name carries a brand, and the buy button. A link from a creator stays
// hers. Nothing is stored; a check made here is one funnel step (magic_check)
// and the store button one exit (med "magic") in the owner's numbers. After a check, the trend
// radar's board (radarBoard.js radarForItem) says where the item's kind stands: rising or not, and
// whether Israelis already search it in Hebrew.
import { openReceipt, checkedTime } from "../../lib/growth/openReceipt.js";
import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, ClipboardPaste, Compass, ExternalLink, Info, Octagon, Search, Smartphone, Sparkles } from "lucide-react";
import { MAGIC_FAQ, MAGIC_PATH, RECENT_KEY, addRecent, catalogMatch, firstLink, isStoreLink, itemIdIn, priceMemory, shekel, shortDate } from "../../lib/growth/magic.js";
import { activeSeasons, seasonName } from "../../lib/saleSeason.js";
import { trackFunnel, BOT_UA } from "../../lib/funnel.js";
import { firstCheckThisSession } from "../../lib/growth/crowdSensor.js";
import { landingAttribution } from "../../lib/attribution.js";
import { storage } from "../../lib/storage.js";
import { Go, Img, ProductCard, ShareButton, Spinner, TelegramJoin, useL } from "./kit";
import { loadBoard } from "./radarLoad.js";
import { radarForItem, siteHotFor } from "../../lib/growth/radarBoard.js";
import { chanceOf } from "../../lib/growth/watchlist.js";
import { DealCompass } from "./DealCompass.jsx";
import { MerchantUnit } from "./MerchantUnit.jsx";
import { hypeShareText, HYPE_LEVELS, PROXY_NOTE, LIMITS } from "../../lib/growth/hypeMeter.js";
import { answerCard, historyView, proofRows } from "../../lib/growth/answerCard.js";
import { gateView } from "../../lib/decision/gateView.js";
import { PRICES_HOME, dealLines, dealShareText, dealVerdict, priceShard } from "../../lib/growth/realDeal.js";
import { LENS, firstKindThisSession, rankKinds } from "../../lib/growth/lens.js";
import { withBase } from "../../lib/basePath.js";
import { askAfterLink, inputOf as linkInputOf } from "../../lib/v2/trapCheck.js";
import { OpenList, useOpenList } from "./OpenList.jsx";
import { isFull, quickMargin } from "../../lib/growth/openListView.js";
import { SmartLink } from "./SmartLink.jsx";

const STEPS = [
  ["באפליקציה של אליאקספרס, בטיקטוק או באינסטגרם: „שיתוף” ← „העתקת קישור”", "In AliExpress, TikTok or Instagram: Share → Copy link"],
  ["כאן: לוחצים על כפתור הקסם", "Here: tap the magic button"],
  ["מקבלים מה לבדוק, את המחיר בחנות עכשיו וכפתור לחנות", "Get what to check, the store's price now and a store button"],
];

const ERRORS = {
  no_link: ["לא מצאנו קישור במה שהודבק. מעתיקים מהאפליקציה „שיתוף” ← „העתקת קישור” ומדביקים כאן.", "No link in what was pasted. In the app: Share → Copy link, then paste here."],
  not_aliexpress: ["בכתובת הזאת שם המוצר מוסתר. כתבי את שם המוצר בלשונית „חיפוש לפי שם המוצר”, והרדאר יבדוק אותו.", "This address keeps the product's name hidden. Type its name in \"Find it on AliExpress\", and the radar checks it."],
  social_link: ["זה קישור לסרטון או לפוסט. כתבי את שם המוצר שראית בו בלשונית „חיפוש לפי שם המוצר”, או העלי צילום מסך בלשונית „יש לי צילום מסך”.", "This is a link to a video or a post. Type the product's name in \"Find it on AliExpress\", or upload a screenshot in \"I have a screenshot\"."],
  no_item: ["לא הצלחנו לזהות לאיזה מוצר הקישור מוביל. נסי להעתיק אותו שוב מעמוד המוצר עצמו.", "We couldn't tell which product the link opens. Copy it again from the product page itself."],
  store_not_returned: ["החנות לא החזירה את המוצר הזה. אולי הקישור ישן, או שהמוצר לא נשלח לישראל.", "The store didn't return this product. The link may be old, or it doesn't ship to Israel."],
  rate_limited: ["הרבה בדיקות ברצף. נסי שוב בעוד דקה.", "Many checks in a row. Try again in a minute."],
  store_busy: ["החנות הגבילה כרגע את הגישה לנתונים. אפשר לנסות שוב בהמשך.", "Store data access is limited right now. Please try later."],
  no_words: ["כתבי מה את מחפשת, למשל „עגילי זהב עד 30 ש״ח”.", "Write what you're looking for, e.g. \"gold earrings up to ₪30\"."],
  unavailable: ["הבדיקה לא זמינה כרגע. נסי שוב בעוד כמה דקות.", "The check isn't available right now. Try again in a few minutes."],
};

const TONE = {
  stop: { Icon: Octagon, color: "#b42318" },
  warn: { Icon: AlertTriangle, color: "#b54708" },
  info: { Icon: Info, color: "var(--lx-ink)" },
};

const automated = () => {
  try { return navigator.webdriver === true || BOT_UA.test(String(navigator.userAgent || "")); } catch { return false; }
};

/** The exit to the store, as one click event (append-only; never blocks the buyer). */
function recordExit(itemId, via) {
  if (automated()) return Promise.resolve();
  let attr = {};
  try { attr = landingAttribution() || {}; } catch { attr = {}; }
  const ev = { id: `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`, productId: `ae-${itemId}`, ts: Date.now(), ...attr, med: "magic", camp: via };
  return storage.set("marketplace:clicks", JSON.stringify([ev]), true, { keepalive: true, anonymous: true }).catch(() => {});
}

const inApp = () => {
  try { return /Instagram|FBAN|FBAV|TikTok|musical_ly|Line\//i.test(navigator.userAgent || ""); } catch { return false; }
};

/** What the page was opened with: ?u= (a shared check), or what an app shared to the site (?text= / ?url= / ?title=). */
function openedWith() {
  try {
    const q = new URLSearchParams(window.location.search);
    return firstLink([q.get("u"), q.get("url"), q.get("text"), q.get("title")].filter(Boolean).join(" "));
  } catch {
    return "";
  }
}

const EXAMPLES = ["עגילי זהב עד 30 ש״ח", "מתנה לילדים עד 20", "כיסוי לטלפון ורוד", "שמלה לבנה לחתונה", "חנוכייה"];

const startQuery = () => {
  try { return String(new URLSearchParams(window.location.search).get("q") || "").slice(0, 80); } catch { return ""; }
};

/** "מצאי לי באלי": Hebrew words → the store's items that pass the site's rules (src/lib/growth/findOnAli.js). */
function FindOnAli() {
  const { L, lang } = useL();
  const he = lang === "he";
  const [q, setQ] = useState(startQuery);
  const [state, setState] = useState({ phase: "idle" });
  const searchSeq = useRef(0);
  const list = useRef(null);

  const initialCompare = () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("compare")==="1";
  async function run(words, compare=initialCompare()) {
    const seq = ++searchSeq.current;
    const w = String(words || "").trim();
    setQ(w);
    if (!w) { setState({ phase: "error", reason: "no_words" }); return; }
    setState({ phase: "loading" });
    try {
      const res = await fetch(`/api/store?mode=magic&q=${encodeURIComponent(searchWords(w))}${compare?"&compare=1":""}`, { headers: { accept: "application/json" } });
      const body = await res.json().catch(() => null);
      if (seq !== searchSeq.current) return;
      if (!body?.ok) { setState({ phase: "error", reason: body?.reason && ERRORS[body.reason] ? body.reason : "unavailable" }); return; }
      setState({ phase: "done", words: w, compare, items: listingCards(w, body.items, he).filter(it=>!brandIn(w) || brandIn(it.storeTitle)===brandIn(w)), query: body.query || {} });
      trackFunnel("magic_check", "find");
      try {
        const u = new URL(window.location.href);
        u.searchParams.delete("u");
        u.searchParams.set("q", w);
        window.history.replaceState(window.history.state, "", u.toString());
      } catch { /* the address stays as it was */ }
      setTimeout(() => list.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } catch {
      if (seq !== searchSeq.current) return;
      setState({ phase: "error", reason: "unavailable" });
    }
  }

  useEffect(() => {
    const first = startQuery();
    if (first) run(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className="mt-6 grid max-w-xl gap-3">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(q); }}>
          <label htmlFor="magic-find" className="sr-only">{L("מה מחפשים באליאקספרס", "What to find on AliExpress")}</label>
          <input
            id="magic-find"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={80}
            value={q}
            onChange={(e) => { searchSeq.current++; setQ(e.target.value); setState({ phase: "idle" }); }}
            placeholder={L("למשל: עגילי זהב עד 30 ש״ח", "e.g. gold earrings up to ₪30")}
            className="lx-input min-w-0 flex-1"
            style={{ minHeight: 56, borderRadius: 999, padding: "0 20px", border: "1px solid var(--lx-line)", background: "var(--lx-bg, #fff)", fontSize: 16 }}
          />
          <button type="submit" className="lx-btn lx-btn-ink" style={{ minHeight: 56 }} disabled={state.phase === "loading"}>
            {state.phase === "loading" ? <Spinner /> : <Search size={18} aria-hidden="true" />} {L("מצאי לי", "Find it")}
          </button>
        </form>
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((x) => (
            <button key={x} type="button" className="lx-chip !min-h-[34px] !text-[13px]" onClick={() => run(x)} disabled={state.phase === "loading"}>{x}</button>
          ))}
        </div>
        {state.phase === "error" ? <p role="alert" className="text-[14.5px] font-bold" style={{ color: "#b42318" }}>{(ERRORS[state.reason] || ERRORS.unavailable)[he ? 0 : 1]}</p> : null}
      </div>
      {state.phase === "done" ? (
        <div ref={list} className="mt-8" style={{ scrollMarginTop: 80 }}>
          <h2 dir="auto" className="mb-2 text-lg font-bold">{L("תוצאות עבור ", "Results for ")}<bdi>{state.words}</bdi></h2>
          <button type="button" className="lx-chip" onClick={()=>run(state.words,!state.compare)}>
            {state.compare ? L("לכל התוצאות","All matches") : L("השוואה לפי מחיר ודירוג","Compare prices and ratings")}
          </button>
          {state.compare && <p className="my-3">{L("מהמחיר הנמוך לגבוה, 95% משוב חיובי ומעלה ולפחות 50 הזמנות. ההתאמה לפי פרטי המוכר. בדקי את התמונות, המידות והמשלוח לפני ההזמנה.", "Lowest price first, at least 95% positive feedback and 50 orders. Matches use listing details. Check photos, size and shipping.")}</p>}
          {state.items.length ? (
            <>
              <p className="lx-mute max-w-[70ch] text-[13px] leading-6">
                {L("#פרסומת · קישורי שותפים: הכפתורים לחנות הם קישורים של LikeLink, ואם תקני דרכם נקבל עמלה קטנה מהחנות. המחיר שלך לא משתנה. התמונה והפרטים מהמודעה בחנות. המחיר התחלתי ועשוי להשתנות לפי הדגם והמשלוח.", "#ad · affiliate links: the store buttons are LikeLink's links, and if you buy through them we get a small commission. Your price does not change. Photos and details come from the listing. Starting prices may vary by option and delivery.")}
              </p>
              <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                {state.items.map((it) => (
                  <li key={it.id + ":" + it.image} className="lx-card overflow-hidden" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
                    <div style={{ aspectRatio: "1 / 1", background: "var(--lx-sky-50, #eef6fb)" }}>
                      <Img src={it.image} alt={it.title} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                    </div>
                    <div className="p-3">
                      <p dir="auto" className="text-[15px] font-bold leading-6" style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{he && fashionBrand(it.storeTitle) ? fashionKind(it.storeTitle) : it.title}</p>
                      {fashionBrand(it.storeTitle) && <p>{L("לפי המוכר", "Listed by seller")} · <bdi dir="ltr">{fashionBrand(it.storeTitle)}</bdi> · {L("המקוריות לא אומתה", "Authenticity unverified")}</p>}
                      {Number.isFinite(it.rating) && <p className="my-2 text-sm">{it.rating}% {L("משוב חיובי","positive feedback")} · {it.orders} {L("הזמנות","orders")}<br/>{it.reviews ? L(`${it.reviews} ביקורות`, `${it.reviews} reviews`) : L("מספר הביקורות לא נמסר","Review count unavailable")}</p>}
                      <details className="mt-2 text-sm leading-5">
                        <summary className="cursor-pointer py-2 underline">{L("פרטי המודעה", "Listing details")}</summary>
                        <p dir="auto" style={{overflowWrap:"anywhere"}}>{it.storeTitle}</p>
                        {Number.isFinite(Date.parse(it.checkedAt)) && <p>{L("נבדק בתאריך ", "Checked ")}{new Date(it.checkedAt).toLocaleDateString(he ? "he-IL" : "en-GB")}</p>}
                      </details>
                      <p className="mt-1 text-[16px] font-extrabold">{L(`מ־₪${shekel(it.price)}`, `from ₪${shekel(it.price)}`)}</p>
                      <div className="mt-2 grid gap-2">
                        <a
                          href={it.buy}
                          target={inApp() ? undefined : "_blank"}
                          rel="noopener noreferrer sponsored"
                          className="lx-btn lx-btn-ink lx-btn-sm"
                          style={{ justifyContent: "center" }}
                          onClick={(e) => {
                            const write = recordExit(it.id, "find");
                            if (!inApp()) return;
                            e.preventDefault();
                            const go = () => { window.location.href = it.buy; };
                            Promise.race([write, new Promise((r) => setTimeout(r, 400))]).then(go, go);
                          }}
                        >
                          {L("לחנות", "Shop")} <ExternalLink size={14} aria-hidden="true" />
                        </a>
                        <Go to={it.check} className="lx-btn lx-btn-ghost lx-btn-sm" style={{ justifyContent: "center" }}>
                          <Sparkles size={14} aria-hidden="true" /> {L("מה לבדוק", "What to check")}
                        </Go>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-[15px] font-bold">{L("לא נמצאה התאמה ברורה בתוצאות שקיבלנו. נסו שם מוצר קצר ומדויק.", "No clear match in the returned listings. Try a shorter product name.")}</p>
          )}
        </div>
      ) : null}
    </>
  );
}

const readRecent = () => {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
};
const writeRecent = (list) => {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); return true; } catch { /* private mode: the list lives for this visit only */ return false; }
};

/**
 * The price memory under the price: what she saw on an earlier check of the same
 * item, on this device (priceMemory), or, on a first check that was saved, when
 * to check again. Both are the store's own "from" prices read by the button.
 */
function PriceMemory({ memory, saved, price }) {
  const { L, lang } = useL();
  if (memory) {
    const date = shortDate(memory.at);
    const was = `₪${shekel(memory.was)}`, now = `₪${shekel(memory.now)}`, diff = `₪${shekel(memory.diff)}`;
    const line = memory.change === "down"
      ? L(`בבדיקה שלך ב־${date} המחיר היה ${was}. עכשיו ${now}: ירד ב־${diff}.`, `When you checked on ${date} it was ${was}. Now ${now}: down ${diff}.`)
      : memory.change === "up"
        ? L(`בבדיקה שלך ב־${date} המחיר היה ${was}. עכשיו ${now}: עלה ב־${diff}.`, `When you checked on ${date} it was ${was}. Now ${now}: up ${diff}.`)
        : L(`בבדיקה שלך ב־${date} המחיר היה ${was}, וגם עכשיו.`, `When you checked on ${date} it was ${was}, and it still is.`);
    const tone = memory.change === "down" ? { background: "#dcfae6", color: "#074d31" } : memory.change === "up" ? { background: "#fef0c7", color: "#7a2e0e" } : { background: "var(--lx-sky-50, #eef6fb)", color: "inherit" };
    return (
      <div className="mt-3 rounded-[16px] px-4 py-3" style={tone} data-price-memory={memory.change}>
        <p className="text-[15px] font-extrabold leading-6">{line}</p>
        <p className="mt-1 text-[12.5px] opacity-80">{L("כפתור הקסם זוכר את הבדיקות שלך בדפדפן הזה בלבד. שני המחירים הם „החל מ־” בחנות.", "The magic button remembers your checks in this browser only. Both are the store's \"from\" prices.")}</p>
      </div>
    );
  }
  if (!saved || !price) return null;
  const sale = activeSeasons().find((x) => x.id === "11-11" || x.id === "black-friday");
  const when = sale ? L(`בזמן ${seasonName(sale, "he")}`, `during ${seasonName(sale, "en")}`) : L("בעוד כמה ימים", "in a few days");
  return (
    <p className="mt-3 rounded-[16px] px-4 py-3 text-[14px] leading-6" style={{ background: "var(--lx-sky-50, #eef6fb)" }} data-price-memory="saved">
      {lang === "he"
        ? <>💾 <b>שמרנו בדפדפן שלך את המחיר של היום.</b> בדקי שוב את אותו מוצר {when}, ונראה לך אם המחיר באמת ירד.</>
        : <>💾 <b>We saved today's price in your browser.</b> Check the same item again {when} and we'll show you whether it really dropped.</>}
    </p>
  );
}

/** Keep the button one tap away: install on Android/desktop Chrome, the iPhone's own steps otherwise. */
function KeepIt() {
  const { L } = useL();
  const [hint, setHint] = useState(false);
  const standalone = (() => { try { return window.matchMedia?.("(display-mode: standalone)")?.matches || navigator.standalone === true; } catch { return false; } })();
  if (standalone) return null;
  const ios = (() => { try { return /iPhone|iPad|iPod/i.test(navigator.userAgent || ""); } catch { return false; } })();
  return (
    <div className="mt-4 max-w-xl">
      <button
        type="button"
        className="lx-btn lx-btn-ghost"
        onClick={async () => {
          const pwa = typeof window !== "undefined" ? window.__likelinkPwa : null;
          if (pwa?.canInstall && pwa.install) { const r = await pwa.install().catch(() => "unavailable"); if (r === "accepted") return; }
          setHint(true);
        }}
      >
        <Smartphone size={16} aria-hidden="true" /> {L("לשמור את כפתור הקסם במסך הבית", "Keep the magic button on your home screen")}
      </button>
      {hint ? (
        <p className="lx-mute mt-2 text-[13.5px] leading-6">
          {ios
            ? L("באייפון: בספארי לוחצים על „שיתוף” (הריבוע עם החץ) ← „הוספה למסך הבית”.", "On iPhone: in Safari tap Share → Add to Home Screen.")
            : L("בתפריט הדפדפן (שלוש הנקודות) ← „הוספה למסך הבית” או „התקנת אפליקציה”. אחרי זה, באנדרואיד, אפשר לשתף מוצר מאליאקספרס ישר לכאן.", "In the browser menu (⋮) → Add to Home screen / Install app. Then, on Android, you can share a product from AliExpress straight here.")}
        </p>
      ) : null}
    </div>
  );
}

/** Where the checked item sits on the trend radar: its kind's stage and the Israel gap. */
let boardOnce = null;
const dayMonth = (d) => (typeof d === "string" && d.length >= 10 ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");
function RadarHint({ item }) {
  const { L } = useL();
  const [hit, setHit] = useState(undefined);
  useEffect(() => {
    let live = true;
    setHit(undefined);
    boardOnce = boardOnce || loadBoard().catch(() => null);
    boardOnce.then((b) => {
      if (!live) return;
      const r = b ? radarForItem(b, { itemId: item?.id, title: item?.title }) : null;
      const site = b ? siteHotFor(b, item?.id) : null;
      setHit(r || site ? { ...(r || {}), site } : null);
    });
    return () => { live = false; };
  }, [item?.id, item?.title]);
  if (!hit) return null;
  if (!hit.id && hit.site) {
    return (
      <div className="mt-4 rounded-[14px] p-3 text-[14px] leading-6" style={{ background: "#ecfdf3" }}>
        <p className="font-extrabold">📡 {L("ברדאר הטרנדים:", "On the trend radar:")} {hit.site.he}</p>
        {Number.isFinite(hit.site.weekPct) ? <p>{L(`ההזמנות של הפריט באליאקספרס: ${hit.site.weekPct > 0 ? "+" : ""}${hit.site.weekPct}% בשבוע, מ־${dayMonth(hit.site.from)} עד ${dayMonth(hit.site.to)}.`, `The item's AliExpress orders: ${hit.site.weekPct > 0 ? "+" : ""}${hit.site.weekPct}% a week.`)}</p> : null}
        <Go to="/radar" className="underline font-bold" style={{ color: "inherit" }}>{L("לרדאר הטרנדים", "Open the trend radar")}</Go>
      </div>
    );
  }
  const rising = hit.stage === "EMERGING" || hit.stage === "RISING";
  return (
    <div className="mt-4 rounded-[14px] p-3 text-[14px] leading-6" style={{ background: hit.window === "OPEN" ? "#101828" : "var(--lx-sky-50, #eef6fb)", color: hit.window === "OPEN" ? "#fff" : undefined }}>
      <p className="font-extrabold">📡 {L("ברדאר הטרנדים:", "On the trend radar:")} <span dir={hit.auto ? "ltr" : undefined}>{hit.he}</span></p>
      <p>
        {hit.match === "item" ? L("המוצר הזה הוא אחד מ־20 המובילים בסוג הזה באליאקספרס. ", "This item is one of the top 20 of its kind on AliExpress. ") : L("נראה שזה מהסוג הזה. ", "Looks like this kind. ")}
        {hit.stage === "UNVERIFIED" ? L("הכיוון עוד נמדד. ", "The direction is still being measured. ") : L(`השלב: ${hit.stageHe}. `, `Stage: ${hit.stageHe}. `)}
        {hit.gap !== "UNKNOWN" ? L(`בישראל: ${hit.gapHe}${hit.confidenceHe ? ` (${hit.confidenceHe})` : ""}.`, `In Israel: ${hit.gapHe}.`) : ""}
        {rising && hit.window === "OPEN" ? L(" עולה בעולם ועוד לא מחפשים את זה כאן: חלון פתוח.", " Rising abroad and not searched here yet: an open window.") : ""}
      </p>
      {hit.item || hit.site ? <p className="font-bold">{L("הפריט הזה:", "This item:")} {(hit.item || hit.site).he}{Number.isFinite((hit.item || hit.site).weekPct) ? ` (${(hit.item || hit.site).weekPct > 0 ? "+" : ""}${(hit.item || hit.site).weekPct}% ${L("הזמנות בשבוע", "orders a week")})` : ""}</p> : null}
      {hit.opportunity ? <p>{L(`בדיקת הזדמנות: ${hit.opportunity.passed} מתוך ${hit.opportunity.measured} בדיקות שנמדדו עברו.`, `Opportunity check: ${hit.opportunity.passed} of ${hit.opportunity.measured} measured checks passed.`)}</p> : null}
      {hit.alpha ? <p>{L(`מדד אלפא ${hit.alpha.score ?? "—"}/100 · ${hit.alpha.confidenceHe}${hit.alpha.verified ? " · הזדמנות מאומתת" : " · לא מאומת עדיין"}`, `Alpha ${hit.alpha.score ?? "—"}/100`)}{hit.lifecycleHe ? L(` · שלב: ${hit.lifecycleHe}`, "") : ""}{hit.accelHe ? L(` · תאוצה: ${hit.accelHe}`, "") : ""}</p> : null}
      {hit.why ? <p>{L("למה:", "Why:")} {hit.why}</p> : null}
      {hit.risk ? <p>{L("סיכון:", "Risk:")} {hit.risk}</p> : null}
      {hit.actionHe ? <p className="font-extrabold">👉 {hit.actionHe}</p> : null}
      <Go to={`/radar#${hit.id}`} className="underline font-bold" style={{ color: "inherit" }}>{L("לרדאר הטרנדים", "Open the trend radar")}</Go>
    </div>
  );
}



/**
 * 🧭 The Deal Compass for the checked item (the owner, 3.12: the channel's button "to the deal compass" lands here).
 * When the radar reads the item's kind, the kind's own stage and measurements; otherwise the measurement of the
 * moment (the hype meter's listings for the item's own name), labelled as measured now. Hebrew only (fixed, reviewed
 * Hebrew guidance); a clean check only: a stopped kind or a brand-name item gets none. It opens by itself when the
 * visitor came from the channel's compass button (utm_campaign=compass), folded under one line otherwise.
 */
function MagicCompass({ item, hype, verdict }) {
  const { he } = useL();
  const [concept, setConcept] = useState(null);
  useEffect(() => {
    let live = true;
    setConcept(null);
    boardOnce = boardOnce || loadBoard().catch(() => null);
    boardOnce.then((b) => {
      if (!live || !b) return;
      const r = radarForItem(b, { itemId: item?.id, title: item?.title });
      setConcept((r && (b.concepts || []).find((c) => c?.id === r.id)) || null);
    });
    return () => { live = false; };
  }, [item?.id, item?.title]);
  const fromChannel = typeof window !== "undefined" && /[?&]utm_campaign=compass(?:&|$)/.test(window.location.search);
  if (!he || verdict !== "OK" || !item) return null;
  const listings = Number.isFinite(hype?.listings) ? hype.listings : null;
  const one = concept ? { ...concept, category: concept.kind || item.kind || null } : { similar: listings, category: item.kind || null };
  return (
    <details className="ll-cmp-fold mt-4" open={fromChannel || undefined} id="compass">
      <summary className="ll-cmp-fold-sum"><Compass size={17} aria-hidden="true" /> מצפן העסקה ומכונת התרחישים</summary>
      <DealCompass item={one} kind={concept ? "concept" : "find"} measuredNow={!concept} />
    </details>
  );
}

/**
 * 🎯 The calibrated chance for this very item, only when the radar's board carries it with a record that proved
 * its level (watchlist.js chanceOf: the board's new-product card, `rec` kept by the sanitizer only when proven).
 * Most items have none, and then nothing is shown: never a chance borrowed from another item or a kind.
 */
function ProvenChance({ item }) {
  const { L } = useL();
  const [c, setC] = useState(null);
  useEffect(() => {
    let live = true;
    setC(null);
    boardOnce = boardOnce || loadBoard().catch(() => null);
    boardOnce.then((b) => { if (live && b) setC(chanceOf(b, item?.id)); });
    return () => { live = false; };
  }, [item?.id]);
  if (!c) return null;
  return (
    <p className="mt-3 text-[14px] leading-6" data-proven-chance="">
      🎯 {L(`הסיכוי שההזמנות של הפריט יעלו ב־${c.line}% תוך ${c.h} ימים: ${c.p}%. הציון הזה עבר את הבדיקה על ${c.rec.n} מקרים שנבדקו.`, `The chance this item's orders grow ${c.line}% within ${c.h} days: ${c.p}%. This score passed its check on ${c.rec.n} graded cases.`)}
    </p>
  );
}

/** The item's own weekly order pace when the radar follows it (its board), else null. */
function useItemPace(item) {
  const [pace, setPace] = useState({ pace: null, radar: null, boardDay: null });
  useEffect(() => {
    let live = true;
    setPace({ pace: null, radar: null, boardDay: null });
    boardOnce = boardOnce || loadBoard().catch(() => null);
    boardOnce.then((b) => {
      if (!live || !b) return;
      const r = radarForItem(b, { itemId: item?.id, title: item?.title });
      const site = siteHotFor(b, item?.id);
      const own = r?.match === "item" ? r.item : null;
      const w = Number(own?.weekPct ?? site?.weekPct);
      // The kind's stage rides along (answerCard.js stageOf): only what the radar measured for this item's kind.
      setPace({ pace: Number.isFinite(w) ? w : null, radar: r || null, boardDay: b.at || null });
    });
    return () => { live = false; };
  }, [item?.id, item?.title]);
  return pace;
}

const ANSWER_TONE = Object.freeze({
  good: { bg: "#E3F1EE", fg: "#08493F", dot: "#0B6B5C" },
  warn: { bg: "#FBEBD9", fg: "#6B3300", dot: "#B45309" },
  fair: { bg: "#F2F4F7", fg: "#15161A", dot: "#475467" },
  pending: { bg: "#F2F4F7", fg: "#344054", dot: "#98A2B3" },
});

/**
 * ✨ One answer in one click (lib/growth/oneAnswer.js): the price against the radar's record, the market and the
 * item's direction in one sentence and three lights, for a buyer or a seller. Hebrew only (fixed Hebrew text).
 */
const BASIS_HE = Object.freeze({
  INFERENCE: "הערכה, מתוך המדידות שלמטה",
  OBSERVED_SIGNAL: "סימנים שנמדדו עכשיו, בלי תחזית",
  CONFLICTING_EVIDENCE: "המדידות מושכות לכיוונים שונים",
  INSUFFICIENT_DATA: "חסר מידע, ולכן הרדאר נמנע מהכרעה",
});
const measuredAtHe = (iso) => {
  const t = Date.parse(iso || "");
  return Number.isFinite(t) ? new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(t)) : "";
};
function OneAnswer({ report, deal, hype, link, role, setRole }) {
  const { he } = useL();
  const { pace, radar, boardDay } = useItemPace(report?.item);
  // The two panels under the answer: this listing's own history (the product memory) and this answer's own proofs.
  const [panel, setPanel] = useState(null);
  const [history, setHistory] = useState(undefined);
  const itemId = report?.item?.id || "";
  useEffect(() => { setPanel(null); setHistory(undefined); }, [itemId]);
  const openHistory = () => {
    setPanel((p) => (p === "history" ? null : "history"));
    if (history !== undefined || !itemId) return;
    setHistory(null);
    fetch(`/api/store?mode=keys&op=item-history&item=${encodeURIComponent(itemId)}`, { headers: { accept: "application/json" } })
      .then((r) => r.json()).then((p) => setHistory(historyView(p?.ok ? p : null))).catch(() => setHistory(historyView(null)));
  };
  if (!he || !report) return null;
  // The same card the data API sends for this item (answerCard.js): one conclusion, one place.
  const a = answerCard({ verdict: report.verdict, deal: deal ? deal.verdict : null, hype, weekPct: pace, role, radar });
  if (!a) return null;
  // The truth gate (decision/gateView.js): every way a "yes" could be wrong, read from the same measurements.
  const gate = gateView(role, { verdict: report.verdict, deal: deal ? deal.verdict : null, weekPct: pace, radar, checkedAt: report.item?.checkedAt, now: Date.now() });
  const t = ANSWER_TONE[a.tone] || ANSWER_TONE.pending;
  return (
    <div className="mt-3 rounded-2xl p-4" style={{ background: t.bg, color: t.fg }} aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] font-bold">התשובה של הרדאר</p>
        <div role="group" aria-label="בשביל מה בודקים" className="flex flex-wrap gap-1 rounded-2xl p-1" style={{ background: "rgba(255,255,255,0.7)" }}>
          {[["buy", "לקנייה"], ["sell", "למכירה"], ["create", "לסרטון"], ["import", "ליבוא"], ["agent", "לסוכן AI"]].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={role === id} onClick={() => setRole(id)} className="rounded-full px-3 text-[13px] font-bold" style={{ minHeight: 36, background: role === id ? "#15161A" : "transparent", color: role === id ? "#fff" : "#15161A" }}>{label}</button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-[13px] font-bold leading-6" data-answer="stage">{a.stage.he}</p>
      <p className="text-[24px] font-black leading-8">{a.title}</p>
      <p className="text-[14.5px] leading-6">{a.line}</p>
      {a.record ? <p className="mt-2 rounded-xl p-2 text-[13px] leading-6" style={{ background: "rgba(255,255,255,0.75)", color: "#15161A" }} data-answer="record"><strong>הרקורד של העצה הזאת:</strong> {a.record.he}</p> : null}
      <p className="mt-1 text-[13px] leading-6" data-answer="coverage"><strong>{a.coverage.he}</strong>{a.coverage.measured < a.coverage.of ? ` · בדרך למדידה: ${a.coverage.parts.filter((x) => !x.measured).map((x) => x.he).join(" · ")}` : ""}</p>
      <ul className="mt-2 grid gap-0.5 text-[13px] leading-6" data-answer="support" data-support={a.support.state}>
        {a.support.he.slice(1).map((line) => <li key={line}>{line}</li>)}
      </ul>
      <ul className="mt-3 grid gap-2">
        {a.lights.map((l) => {
          const lt = ANSWER_TONE[l.tone] || ANSWER_TONE.pending;
          return (
            <li key={l.id} className="flex items-start gap-2 rounded-xl p-2" style={{ background: "rgba(255,255,255,0.75)", color: "#15161A" }}>
              <span aria-hidden="true" className="mt-[7px] h-[10px] w-[10px] shrink-0 rounded-full" style={{ background: lt.dot }} />
              <span className="text-[13.5px] leading-6"><strong>{l.label}</strong> · {l.text}</span>
            </li>
          );
        })}
      </ul>
      {gate ? (
        <div className="mt-3 rounded-xl p-3 text-[13px] leading-6" style={{ background: "rgba(255,255,255,0.85)", color: "#15161A" }} data-answer="gate" data-gate={gate.status}>
          <p className="text-[13.5px] font-bold">בדיקת הספק: מה יכול לסתור את התשובה</p>
          <p>{gate.title}</p>
          <ul className="mt-1 grid gap-0.5">
            {gate.rows.map((r) => <li key={r.id} data-state={r.state}>• {r.he}: <strong>{r.stateHe}</strong></li>)}
          </ul>
          <p className="mt-1 text-[12px]">{gate.countHe} · {gate.recheckHe}</p>
        </div>
      ) : null}
      {a.missing?.length ? <p className="mt-2 text-[13px] leading-6" data-answer="missing"><strong>מה חסר:</strong> {a.missing.join(" · ")}</p> : null}
      {a.next ? <p className="text-[13px] leading-6" data-answer="next"><strong>מה כדאי לבדוק:</strong> {a.next}</p> : null}
      <details className="mt-2 text-[12.5px] leading-6" data-answer="evidence">
        <summary className="cursor-pointer font-bold" style={{ minHeight: 32 }}>מה נמדד, ומה המשמעות של כל מספר</summary>
        <ul className="mt-1 grid gap-1">
          {a.basis ? <li>• סוג התשובה: {BASIS_HE[a.basis] || BASIS_HE.OBSERVED_SIGNAL}</li> : null}
          <li>• תוצאות לשם: {LIMITS.listings.he}</li>
          <li>• חיפושי גוגל: {LIMITS.buzz.he}</li>
          <li>• הזמנות: {LIMITS.orders.he}</li>
          <li>• מחיר: המחיר שהחנות החזירה עכשיו, מול הרישום היומי של הרדאר.</li>
          {measuredAtHe(hype?.measuredAt) ? <li>• השוק נמדד: {measuredAtHe(hype.measuredAt)}</li> : null}
        </ul>
      </details>
      <div className="mt-3 flex flex-wrap gap-2" data-answer="actions">
        <button type="button" aria-expanded={panel === "history"} aria-controls="magic-answer-history" className="lx-btn lx-btn-ghost" style={{ minHeight: 44 }} onClick={openHistory}>היסטוריה</button>
        <button type="button" aria-expanded={panel === "proofs"} aria-controls="magic-answer-proofs" className="lx-btn lx-btn-ghost" style={{ minHeight: 44 }} onClick={() => setPanel((p) => (p === "proofs" ? null : "proofs"))}>הוכחות</button>
        {report.item?.id && link ? <Go to={`/watch?u=${encodeURIComponent(link)}`} className="lx-btn lx-btn-ghost" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>מעקב</Go> : null}
      </div>
      {panel === "history" ? (
        <div id="magic-answer-history" className="mt-3 rounded-xl p-3 text-[13.5px] leading-6" style={{ background: "rgba(255,255,255,0.85)", color: "#15161A" }} data-answer="history" aria-live="polite">
          <p className="font-bold">ההיסטוריה של המודעה הזאת בזיכרון של הרדאר</p>
          {!history ? <p>קוראת מזיכרון המוצרים…</p> : (
            <>
              <p>{history.he}</p>
              {history.rows.length ? <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">{history.rows.map((r) => <React.Fragment key={r.id}><dt>{r.he}</dt><dd className="font-bold" dir="ltr">{r.value}</dd></React.Fragment>)}</dl> : null}
              {history.lifecycle ? (
                <div className="mt-3" data-answer="lifecycle" data-stage={history.lifecycle.stage}>
                  <p className="font-bold">{history.lifecycle.he}{history.lifecycle.change ? <> <span dir="ltr">({history.lifecycle.change} ב־7 ימי הקריאות האחרונים)</span></> : null}</p>
                  {history.lifecycle.steps.length ? <ol className="mt-1 grid gap-0.5 text-[12.5px]">{history.lifecycle.steps.map((st, i) => <li key={`${st.stage}-${i}`}>{st.he} · <span dir="ltr">{st.day}</span></li>)}</ol> : null}
                  {history.lifecycle.caveats.map((c) => <p key={c} className="mt-1 text-[12px]">{c}</p>)}
                  <p className="mt-1 text-[12px]">{history.lifecycle.note}</p>
                </div>
              ) : null}
              <ul className="mt-2 grid gap-1 text-[12px]">{history.limits.map((l) => <li key={l}>• {l}</li>)}</ul>
            </>
          )}
          <button type="button" className="mt-2 text-[13px] font-bold underline" style={{ minHeight: 32 }} onClick={() => document.getElementById("magic-price-record")?.scrollIntoView({ behavior: "smooth", block: "center" })}>למחיר של היום מול הרישום היומי</button>
        </div>
      ) : null}
      {panel === "proofs" ? (
        <div id="magic-answer-proofs" className="mt-3 rounded-xl p-3 text-[13px] leading-6" style={{ background: "rgba(255,255,255,0.85)", color: "#15161A" }} data-answer="proofs">
          <p className="text-[13.5px] font-bold">ההוכחות של התשובה הזאת: מה נמדד, מאיפה, ואיך בודקים לבד</p>
          <ul className="mt-2 grid gap-2">
            {proofRows({ item: report.item, deal: deal ? deal.verdict : null, seal: deal ? deal.seal : null, hype, weekPct: pace, radar, boardDay, pricesHome: PRICES_HOME }).map((r) => (
              <li key={r.id}>
                <strong>{r.he}:</strong> {r.measured ? r.value : "בדרך למדידה"}
                <br /><span className="text-[12px]">מקור: {r.source}{r.at ? ` · ${String(r.at).length === 10 ? `${Number(r.at.slice(8, 10))}.${Number(r.at.slice(5, 7))}` : measuredAtHe(r.at)}` : ""}</span>
                <br /><span className="text-[12px]">בדיקה עצמאית: {r.check} {r.link ? <a className="underline" href={r.link} target="_blank" rel="noreferrer">הרשימה החתומה</a> : null}</span>
              </li>
            ))}
          </ul>
          <a className="mt-2 inline-block text-[13px] font-bold underline" href={withBase("/audit")}>כל הקביעות של הרדאר עם המספרים שלהן</a>
        </div>
      ) : null}
      <p className="mt-2 text-[11.5px]" style={{ color: t.fg }}>כל מספר כאן נמדד עכשיו או נרשם בבקרים של הרדאר, והפירוט המלא מופיע למטה. אותה תשובה זמינה כנתונים למחזיקי מפתח.</p>
    </div>
  );
}

/** 🏷️ המבצע האמיתי (realDeal.js): the price now against the radar's recorded, Bitcoin-sealed daily prices. */
/** The stages a check really goes through, said while it runs (the store, then the market, then the price record). */
const STAGES = [["קוראת את המוצר באליאקספרס…", "Reading the product on AliExpress…"], ["סופרת מוכרים דומים בכל אליאקספרס…", "Counting similar sellers on AliExpress…"], ["בודקת את החיפושים בגוגל…", "Checking Google's searches…"], ["משווה למחירים שהרדאר רשם כל בוקר…", "Comparing with the prices the radar recorded…"]];
function RadarReceipt({ id }) {
  const { L } = useL();
  const [entry, setEntry] = useState(null);
  useEffect(() => {
    if (!/^\d{6,20}$/.test(id)) return;
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    fetch("/early.json", { signal:controller.signal, credentials:"omit", referrerPolicy:"no-referrer" })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(book => openReceipt(book,id))
      .catch(() => ({state:"unavailable"}))
      .then(value => { if (active) setEntry({ id, ...value }); })
      .finally(() => clearTimeout(timer));
    return () => { active=false; clearTimeout(timer); controller.abort(); };
  }, [id]);
  if (!entry || entry.id !== id) return null;
  if (entry.state === "matched") return (
    <section className="lx-card mt-3 p-3 text-[14px] leading-6">
      <h3 className="font-extrabold">{L("היסטוריית הרדאר לפריט", "Radar history for listing")} <bdi>{id}</bdi></h3>
      <p>{L("הזמנות ב־30 יום לפי החנות", "Store orders over 30 days")}</p>
      <p><bdi>{entry.day}</bdi> · {entry.base} {L("ביום הבחירה", "at selection")}</p>
      {entry.readings.map(r => <p key={r.h}><bdi>{r.day}</bdi> · {r.orders} {L("בבדיקת ההמשך", "at follow-up")}</p>)}
      <p className="lx-mute">{L("פרטי הבחירה תואמים לטביעת האצבע שבקובץ. מדידות ההמשך נפרדות.", "Selection matches the file’s fingerprint. Follow-up readings are separate.")}</p>
      <p><a className="underline font-bold" href={`/deal-check?lang=${L("he","en")}&item=${id}`}>{L("חישוב כדאיות ושיתוף הפריט", "Estimate costs and share this listing")}</a></p>
      <a href={`/early#sheet-${entry.day}`} className="underline font-bold">{L("לגיליון המלא", "Full record (Hebrew)")}</a>
    </section>
  );
  return <p className="mt-2 text-[13px] lx-mute">
    {entry.state === "absent" ? L(`עד ${entry.asOf} הפריט טרם הופיע בבחירות הרדאר בגיליונות הפתוחים שבקובץ.`, `Through ${entry.asOf} this item is absent from the file’s open radar picks.`)
      : entry.state === "mismatch" ? L("פרטי הבחירה והחותם דורשים בדיקה.", "Selection and fingerprint need review.")
      : L("בדיקת הגיליון ההיסטורי ממתינה לנתונים.", "Historical check unavailable.")}{" "}
    <a className="underline" href="/early">{L("לתוצאות הרדאר", "Radar results (Hebrew)")}</a>
  </p>;
}

function LoadingStage() {
  const { L } = useL();
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => Math.min(x + 1, STAGES.length - 1)), 1800); return () => clearInterval(t); }, []);
  return <span aria-live="polite">{L(...STAGES[i])}</span>;
}

/** A full market is never a dead end: the morning's open list is one press away. */
function FullToOpen({ hype }) {
  const list = useOpenList();
  if (!isFull(hype) || !list || !list.open.length) return null;
  return (
    <a href="#open-list" className="lx-btn mt-3" style={{ display: "inline-flex", background: "#16a34a", color: "#fff", minHeight: 48 }}>
      {`המוצר הזה כבר עמוס במוכרים · ל־${list.open.length} המוצרים שהשוק שלהם עוד פתוח הבוקר`}
    </a>
  );
}

/** The gross margin at once, at a markup the visitor moves: before ads and shipping, said as such. */
function QuickMargin({ price }) {
  const { he } = useL();
  const [markup, setMarkup] = useState(2.5);
  const q = quickMargin(price, markup);
  if (!he || !q) return null;
  return (
    <div className="mt-3 rounded-2xl p-3" style={{ border: "1px solid var(--lx-line)" }}>
      <p className="text-[13px] font-bold">מרווח מהיר למוכרים</p>
      <p className="mt-1 text-[15px] font-extrabold">{`עלות ₪${q.cost} · מכירה ב־₪${q.sale} · מרווח לפני פרסום ומשלוח ₪${q.margin}`}</p>
      <label className="mt-2 flex items-center gap-2 text-[12.5px]" htmlFor="magic-markup">
        <span>{`מכפיל ×${q.markup}`}</span>
        <input id="magic-markup" type="range" min="1.5" max="4" step="0.5" value={markup} onChange={(e) => setMarkup(Number(e.target.value))} style={{ flex: 1 }} />
      </label>
    </div>
  );
}

function RealDeal({ deal, title, link }) {
  const { L } = useL();
  if (!deal) return null;
  const words = dealLines(deal.verdict);
  const bg = words.tone === "good" ? "#ecfdf3" : words.tone === "warn" ? "#fffaeb" : "#f8fafc";
  const border = words.tone === "good" ? "#16a34a" : words.tone === "warn" ? "#d97706" : "var(--lx-line)";
  const share = dealShareText(deal.verdict, title);
  return (
    <div id="magic-price-record" className="mt-3 rounded-2xl p-3" style={{ background: bg, border: `2px solid ${border}`, scrollMarginTop: 90 }}>
      <p className="text-[12px] font-bold" style={{ color: "var(--lx-muted)" }}>{L("🏷️ המבצע האמיתי · מחירים שהרדאר רשם כל בוקר", "🏷️ The real deal · prices the radar recorded every morning")}</p>
      <p className="mt-1 text-[18px] font-black">{words.title}</p>
      <p className="text-[13.5px] leading-6">{words.text}</p>
      {deal.seal ? <p className="mt-1 text-[11px]" style={{ color: "var(--lx-muted)" }}>{L(`רשימת המחירים של ${deal.seal.d.split("-").reverse().slice(0, 2).map(Number).join(".")} חתומה בביטקוין`, `The ${deal.seal.d} price list is sealed in Bitcoin`)} · <span dir="ltr">SHA-256 {deal.seal.sha256.slice(0, 16)}…</span></p> : null}
      {share ? <div className="mt-2"><ShareButton path={`${MAGIC_PATH}?u=${encodeURIComponent(link || "")}`} title={share} variant="button" /></div> : null}
    </div>
  );
}

/** מד ההייפ (hypeMeter.js): what the world says about this item today, every signal printed. */
function HypeMeter({ hype, title, link }) {
  const { L } = useL();
  if (!hype) return <p className="lx-mute mt-3 text-[13px]">{L("🔥 מד ההייפ נמדד עכשיו…", "🔥 Measuring the hype…")}</p>;
  if (hype.level === "MEASURING") return null;
  // The words come from this page's own code by the measured level, so they say what the signal is
  // (an indirect sign from Google's US suggestions) whatever wording the server answered with.
  const words = HYPE_LEVELS[hype.level] || { he: hype.he, en: hype.en, hint: hype.hint };
  const proxy = Array.isArray(hype.buzz) && hype.buzz.length > 0;
  return (
    <div className="mt-3 rounded-2xl p-3" style={{ background: "#0b0b0b", color: "#fff" }}>
      <p className="text-[12px] font-bold" style={{ color: "#93c5fd" }}>{L("מד ההייפ · נמדד עכשיו", "Hype meter · measured now")}</p>
      <p className="mt-1 text-[19px] font-black">{L(words.he, words.en)}</p>
      <p className="text-[13.5px]" style={{ color: "#e2e8f0" }}>{words.hint}</p>
      <ul className="mt-2 grid gap-1 text-[12.5px] leading-5" style={{ color: "#cbd5e1" }}>
        {(hype.lines || []).map((l) => <li key={l}>• {l}</li>)}
        {proxy ? <li data-evidence="SEARCH_PROXY">• {L(PROXY_NOTE.he, PROXY_NOTE.en)}</li> : null}
      </ul>
      <div className="mt-2">
        <ShareButton path={`${MAGIC_PATH}?u=${encodeURIComponent(link || "")}`} title={hypeShareText({ ...hype, ...words }, title)} variant="button" />
      </div>
    </div>
  );
}

/**
 * 📸 The lens (src/lib/growth/lens.js): a screenshot of a product seen in a reel → the kinds it looks
 * like. MobileCLIP-S0 runs in this browser (transformers.js from the CDN, loaded only when a picture is
 * chosen), so the picture stays on the phone; only the kind's id is recorded, once per session, for
 * the crowd sensor. The answer says how sure the model is and never more; the radar's own
 * measurements for the kind come from its board.
 */
let lensOnce = null;
function loadLens() {
  lensOnce = lensOnce || (async () => {
    const [doc, lib] = await Promise.all([
      fetch(withBase(LENS.labels)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`labels ${r.status}`)))),
      import(/* @vite-ignore */ LENS.lib),
    ]);
    lib.env.allowLocalModels = false;
    const gpu = typeof navigator !== "undefined" && navigator.gpu;
    const plain = () => lib.CLIPVisionModelWithProjection.from_pretrained(LENS.model, { dtype: LENS.visionDtype });
    const [processor, vision] = await Promise.all([
      lib.AutoProcessor.from_pretrained(LENS.model),
      gpu ? lib.CLIPVisionModelWithProjection.from_pretrained(LENS.model, { device: "webgpu", dtype: LENS.webgpuDtype }).catch(plain) : plain(),
    ]);
    return { labels: doc.labels || [], lib, processor, vision };
  })();
  lensOnce.catch(() => { lensOnce = null; });
  return lensOnce;
}

function MagicLens() {
  const { L } = useL();
  const [st, setSt] = useState({ phase: "idle" });
  const [concept, setConcept] = useState(null);
  const input = useRef(null);
  useEffect(() => () => { if (st.preview) URL.revokeObjectURL(st.preview); }, [st.preview]);
  async function onFile(file) {
    if (!file || !/^image\//.test(file.type || "")) return;
    const preview = URL.createObjectURL(file);
    setConcept(null);
    setSt({ phase: "loading", preview });
    try {
      const { labels, lib, processor, vision } = await loadLens();
      setSt({ phase: "reading", preview });
      const image = await lib.RawImage.fromBlob(file);
      const { image_embeds } = await vision(await processor(image));
      const r = rankKinds(image_embeds.normalize().tolist()[0], labels);
      setSt({ phase: "done", preview, r });
      const top = r.kinds[0];
      if (top && r.verdict !== "UNSURE") {
        if (firstKindThisSession(top.id)) trackFunnel("magic_check", "lens", { kind: top.id });
        if (!top.id.startsWith("category-")) {
          boardOnce = boardOnce || loadBoard().catch(() => null);
          boardOnce.then((b) => setConcept((b?.concepts || []).find((c) => c.id === top.id) || null));
        }
      }
    } catch {
      setSt({ phase: "error", preview });
    }
  }
  const r = st.r;
  const top = r?.kinds?.[0];
  const searchFor = (k) => (k.id.startsWith("category-") ? `/magic?q=${encodeURIComponent(k.he)}` : `/radar#${k.id}`);
  return (
    <div className="mt-6 grid max-w-xl gap-3">
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      <button type="button" onClick={() => input.current?.click()} className="lx-btn lx-btn-ink" style={{ minHeight: 60, fontSize: 18, justifyContent: "center" }} disabled={st.phase === "loading" || st.phase === "reading"}>
        {st.phase === "loading" || st.phase === "reading" ? <Spinner /> : "📸"} {L("בחירת צילום מסך", "Choose a screenshot")}
      </button>
      <p className="lx-mute text-[13.5px]">{L("התמונה נבדקת רק בטלפון שלך ונשארת אצלך. לרדאר נרשם רק סוג המוצר, פעם אחת, בלי שום פרט עלייך. בפעם הראשונה הבינה המלאכותית נטענת לטלפון (עד 45 מגה, עדיף ב־Wi‑Fi), ואחר כך זה מהיר.", "The picture is checked only on your phone and stays there. The radar records only the kind of product, once, nothing about you. The first time, the AI loads onto your phone (up to 45 MB, Wi‑Fi is best); after that it is fast.")}</p>
      {st.preview ? <div style={{ width: 120, height: 160, borderRadius: 14, overflow: "hidden", border: "1px solid var(--lx-line)" }}><Img src={st.preview} alt={L("צילום המסך שבחרת", "Your screenshot")} style={{ width: 120, height: 160, objectFit: "cover" }} /></div> : null}
      {st.phase === "loading" ? <p className="text-[14px] font-bold">{L("טוענת את הבינה המלאכותית לטלפון…", "Loading the AI onto your phone…")}</p> : null}
      {st.phase === "reading" ? <p className="text-[14px] font-bold">{L("מסתכלת על התמונה…", "Looking at the picture…")}</p> : null}
      {st.phase === "error" ? <p className="text-[14px] font-bold" style={{ color: "#b91c1c" }}>{L("הבדיקה נעצרה באמצע. נסי שוב, או כתבי במילים מה המוצר בלשונית ״חיפוש לפי שם המוצר״.", "The check stopped halfway. Try again, or describe the product in the “Search by name” tab.")}</p> : null}
      {st.phase === "done" && top ? (
        <div className="rounded-[14px] p-4 text-[15px] leading-7" style={{ background: "var(--lx-sky-50, #eef6fb)" }}>
          {r.verdict === "UNSURE" ? (
            <>
              <p className="font-extrabold">{L("הבינה המלאכותית עוד מתלבטת.", "The AI is still unsure.")}</p>
              <p>{L(`הכי קרוב: ${r.kinds.map((k) => k.he).join(" / ")}. אפשר לכתוב במילים מה המוצר:`, `Closest: ${r.kinds.map((k) => k.he).join(" / ")}. Describe it in words:`)} <Go to="/magic?q=" className="underline font-bold">{L("חיפוש לפי שם המוצר", "Search by name")}</Go></p>
            </>
          ) : (
            <>
              <p className="font-extrabold">{r.verdict === "SURE" ? L(`📸 נראה כמו: ${top.he}`, `📸 Looks like: ${top.he}`) : L(`📸 אולי: ${r.kinds.slice(0, 2).map((k) => k.he).join(" או ")}`, `📸 Maybe: ${r.kinds.slice(0, 2).map((k) => k.he).join(" or ")}`)}</p>
              <p className="text-[13px]" style={{ color: "var(--lx-muted)" }}>{L(`הבינה המלאכותית בטוחה ב־${Math.round(top.p * 100)}%. כדאי לוודא שזה באמת המוצר מהסרטון.`, `The AI is ${Math.round(top.p * 100)}% sure. Make sure it's really the product from the video.`)}</p>
              {concept ? <p className="mt-1">📡 {L(`ברדאר: ${concept.stageHe || ""}${concept.gap?.he ? ` · בישראל: ${concept.gap.he}` : ""}`, `On the radar: ${concept.stageHe || ""}${concept.gap?.he ? ` · in Israel: ${concept.gap.he}` : ""}`)}</p> : null}
              <div className="mt-2 flex flex-wrap gap-2">
                {r.kinds.slice(0, r.verdict === "SURE" ? 1 : 2).map((k) => (
                  <Go key={k.id} to={searchFor(k)} className="lx-btn lx-btn-ghost" style={{ minHeight: 40 }}>{k.id.startsWith("category-") ? L(`🔎 ${k.he} באלי`, `🔎 ${k.he} on AliExpress`) : L(`📡 ${k.he} ברדאר`, `📡 ${k.he} on the radar`)}</Go>
                ))}
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** 📡 For creators and channels, visible on arrival (/magic#smart-link): their own store link → a short link that
 *  forwards to exactly what they pasted, so the commission stays theirs. Hebrew page only, like SmartLink itself. */
function CreatorsSmartLink() {
  const { he } = useL();
  const [link, setLink] = useState("");
  if (!he) return null;
  return (
    <section id="smart-link" className="lx-wrap mt-8" aria-labelledby="smart-link-h" style={{ scrollMarginTop: 80 }}>
      <div className="lx-card p-4 md:p-6" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
        <h2 id="smart-link-h" className="text-[19px] font-extrabold">ליוצרים ולערוצים: קישור חכם, והעמלה נשארת שלכם</h2>
        <p className="mt-2 max-w-[62ch] text-[14.5px] leading-7">מדביקים את קישור השותפים שלכם מאליאקספרס, אמזון, טמו או שיין, ומקבלים קישור קצר של LikeLink עם השורה "נבדק בראדאר". מי שלוחץ מגיע בדיוק לקישור שלכם, עם קוד השותף שלכם. אצלנו נשמרת רק ספירה אנונימית של לחיצות.</p>
        <label htmlFor="smart-link-in" className="mt-3 block text-[13px] font-bold">הקישור שלכם לחנות</label>
        <input id="smart-link-in" dir="ltr" inputMode="url" className="lx-input mt-1 w-full" style={{ minHeight: 48, borderRadius: 12, padding: "0 14px", border: "1px solid var(--lx-line)", background: "var(--lx-bg, #fff)", fontSize: 16 }} placeholder="https://s.click.aliexpress.com/e/..." value={link} onChange={(e) => setLink(e.target.value.trim())} />
        <div className="mt-3"><SmartLink link={link} /></div>
        <p className="lx-mute mt-3 text-[13px]">למפתחים ולסוכני AI: <a href="/api-keys" className="underline">מפתח API חינמי ושרת MCP</a>.</p>
      </div>
    </section>
  );
}

function DecisionGuide({ role, setRole }) {
  const { L } = useL();
  const [values, setValues] = useState(["", "", ""]);
  useEffect(() => { setValues(["", "", ""]); }, [role]);
  const [unit, setUnit] = useState("ILS");
  const goals = [
    ["buy", L("לקנות", "Buy"), L("בדקו את העלות עד הבית מול התקציב. להשוואת מחירים בחרו אותו דגם וגודל.", "Compare the delivered cost with your budget. Match the model and size first.")],
    ["sell", L("למכור", "Sell"), L("כמה נשאר מכל מכירה אחרי עלות המוצר, עמלות, פרסום ומשלוח?", "What remains per sale after the item, fees, ads and shipping?")],
    ["create", L("ליצור תוכן", "Create"), L("לפני שממליצים, בדקו מה נמדד ומתי. חיפושים לבדם לא מוכיחים רכישות.", "Check what was measured and when. Searches alone do not prove purchases.")],
    ["import", L("לייבא", "Import"), L("חשבו ליחידה אחת, כולל הובלה ומסים. בדקו בנפרד אם קצב ההזמנות נשמר.", "Include freight and taxes per unit. Check separately whether order growth holds.")],
    ["agent", L("לחבר סוכן", "Integrate"), L("בדקו את תאריך המדידה, המטבע והמקור לפני פעולה אוטומטית. מידע חסר אינו אפס.", "Check date, currency and source before automation. Missing data is not zero.")]
  ];
  const result = headroom(...values);
  const money = n => (n / 100).toFixed(2) + " " + unit;
  const reset = () => setValues(["", "", ""]);
  return (
    <section className="mt-4 rounded-2xl p-4" style={{background:"#f0f5f2",color:"#142b25",maxWidth:680}}>
      <h2 className="text-lg font-bold">{L("מה תרצו להחליט?", "What are you deciding?")}</h2>
      <div className="my-2 flex flex-wrap gap-2" role="group" aria-label={L("מטרה", "Goal")}>
        {goals.map(([id,label]) => <button key={id} type="button" aria-pressed={role === id}
          onClick={() => { if (id !== role) { reset(); setRole(id); } }}
          className="rounded-full px-3 text-sm font-bold" style={{minHeight:44,background:role === id ? "#143d32" : "white",color:role === id ? "white" : "#143d32"}}>{label}</button>)}
      </div>
      <p aria-live="polite" className="text-sm leading-6">{goals.find(([id]) => id === role)?.[2]}</p>
      {["buy","sell","import"].includes(role) && <details key={role} className="mt-2">
        <summary className="cursor-pointer py-2 font-bold">{role === "sell" ? L("כמה נשאר ליחידה?", "What remains per unit?") : L("אני בתקציב?", "Am I within budget?")}</summary>
        <p className="text-sm">{L("תרחיש ידני ליחידה אחת. הזינו הכול באותו מטבע, עד שתי ספרות אחרי הנקודה. רק אם אין תוספות הזינו 0.", "Manual estimate per unit. Use one currency and up to two decimals. Enter 0 only if there are no extra costs.")}</p>
        <label>{L("מטבע ", "Currency ")}<select className="my-2 rounded-lg p-2" value={unit} onChange={e => { reset(); setUnit(e.target.value); }}>
          {["ILS","USD","EUR","GBP"].map(c => <option key={c}>{c}</option>)}</select></label>
        <div className="grid gap-2 sm:grid-cols-3">
          {[role === "sell" ? L("מחיר מכירה", "Sale price") : L("תקציב", "Budget"), L("עלות מוצר", "Item cost"), L("כל התוספות", "All extra costs")].map((label,i) =>
            <label key={i} className="min-w-0 text-sm">{label}<input type="text" inputMode="decimal" dir="ltr" autoComplete="off" className="block w-full rounded-lg border p-2 text-base" value={values[i]} onChange={e => setValues(values.map((v,j) => i === j ? e.target.value : v))}/></label>)}
        </div>
        <p className="mt-2 font-bold" role="status">{result ? <>
          {L("עלות לפי ההזנה ", "Entered cost ")}<bdi>{money(result.total)}</bdi> · {result.left < 0 ? L("חסר ", "Shortfall ") : L("נותר ", "Remaining ")}<bdi>{money(Math.abs(result.left))}</bdi>
        </> : L("השלימו שלושה סכומים תקינים. התקציב או מחיר המכירה ועלות המוצר חייבים להיות חיוביים.", "Enter three valid amounts. Budget or sale price and item cost must be positive.")}</p>
        <button type="button" onClick={reset} className="py-3 underline">{L("ניקוי סכומים", "Clear amounts")}</button>
      </details>}
    </section>
  );
}

export function MagicPage({ graph }) {
  const [role, setRole] = useState("buy");
  const { L, lang } = useL();
  const he = lang === "he";
  const [tab, setTab] = useState(() => (startQuery() ? "find" : "link"));
  const [text, setText] = useState("");
  const [state, setState] = useState({ phase: "idle" });
  const [pasteHint, setPasteHint] = useState(false);
  const [recent, setRecent] = useState(readRecent);
  const input = useRef(null);
  const result = useRef(null);

  const pendingLink = useRef(null);
  const checkNumber = useRef(0);
  async function check(raw) {
    const link = firstLink(raw);
    if (link && pendingLink.current === link) return;
    const request = ++checkNumber.current;
    pendingLink.current = null;
    setText(link || String(raw || ""));
    if (!link) {
      // One box for everything (the owner, 7.12): words without a link are a product's name, searched and measured.
      const words = String(raw || "").trim();
      if (/[\p{L}]{2}/u.test(words)) {
        try {
          const u = new URL(window.location.href);
          u.searchParams.delete("u");
          u.searchParams.set("q", words.slice(0, 80));
          window.history.replaceState(window.history.state, "", u.toString());
        } catch { /* the address stays as it was */ }
        setState({ phase: "idle" });
        setTab("find");
        return;
      }
      setState({ phase: "error", reason: "no_link" });
      return;
    }
    if (!isStoreLink(link) || /aliexpress\.[a-z.]+\/(?:w|wholesale|af|category|gcp|ssr)\//i.test(link)) {
      // Every link, from anywhere (the owner, 1.12): another store's address names the product, so the radar finds
      // the same kind on AliExpress and measures it ("מצאי לי באלי" with those words); a short link is read by the
      // server (its redirect's address only); a video or a post asks for the product's name.
      let ask = linkInputOf(String(raw || ""));
      if (ask.kind === "short_link") {
        pendingLink.current = link;
        setState({ phase: "loading", link });
        const answer = await fetch(ask.url, { headers: { accept: "application/json" } }).then((r) => r.json()).catch(() => null);
        if (checkNumber.current !== request) return;
        pendingLink.current = null;
        ask = askAfterLink(answer) || ask;
      }
      if (ask.kind === "link") { check(decodeURIComponent(ask.url.split("u=")[1] || "")); return; }
      if (ask.kind === "words") {
        const words = decodeURIComponent(ask.url.split("q=")[1] || "");
        try {
          const u = new URL(window.location.href);
          u.searchParams.delete("u");
          u.searchParams.set("q", words);
          window.history.replaceState(window.history.state, "", u.toString());
        } catch { /* the address stays as it was */ }
        setState({ phase: "idle" });
        setTab("find");
        return;
      }
      setState({ phase: "error", reason: ask.social ? "social_link" : "not_aliexpress" });
      return;
    }
    pendingLink.current = link;
    setState({ phase: "loading", link });
    try {
      const res = await fetch(`/api/store?mode=magic&u=${encodeURIComponent(link)}`, { headers: { accept: "application/json" } });
      const body = await res.json().catch(() => null);
      if (checkNumber.current !== request) return;
      if (!body?.ok || !body.report) { setState({ phase: "error", link, reason: body?.reason && ERRORS[body.reason] ? body.reason : "unavailable" }); return; }
      const item = body.report.item || {};
      const memory = priceMemory(recent, item);
      const next = addRecent(recent, { link, title: item.title, image: item.image, itemId: item.id, price: item.currency === "ILS" ? item.price : null });
      const saved = writeRecent(next);
      setRecent(next);
      setState({ phase: "done", link, report: body.report, memory, saved, hype: null });
      // 🏷️ המבצע האמיתי (realDeal.js): the item's recorded daily prices from the public ledger.
      if (item.id) {
        Promise.all([
          fetch(`${PRICES_HOME}/${priceShard(item.id)}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
          fetch(`${PRICES_HOME}/index.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]).then(([shard, index]) => {
          const series = Array.isArray(shard?.[item.id]) ? shard[item.id] : [];
          const price = item.currency === "ILS" ? item.price : null;
          const verdict = dealVerdict(series, { price, today: new Date().toISOString().slice(0, 10) });
          const lastDay = series.at(-1)?.[0] || null;
          const seal = lastDay && index?.seals?.[lastDay] ? { d: lastDay, sha256: index.seals[lastDay].sha256 } : null;
          setState((st) => (st.report?.item?.id === item.id ? { ...st, deal: { verdict, seal } } : st));
        });
      }
      // מד ההייפ (hypeMeter.js): measured by the server right after the report, so the check stays fast.
      if (item.id) {
        fetch(`/api/store?mode=magic&hype=${encodeURIComponent(item.id)}`, { headers: { accept: "application/json" } })
          .then((r) => r.json()).then((h) => { if (h?.ok && h.hype) setState((st) => (st.report?.item?.id === item.id ? { ...st, hype: h.hype } : st)); })
          // An unread measurement is said as one (the hype meter's own MEASURING), never left as "measuring now".
          .catch(() => setState((st) => (st.report?.item?.id === item.id && !st.hype ? { ...st, hype: { level: "MEASURING", lines: [] } } : st)));
      }
      trackFunnel("magic_check", body.report.buy?.via || "", firstCheckThisSession(item.id) ? { item: item.id } : {});
      try {
        const u = new URL(window.location.href);
        if (u.searchParams.get("u") !== link || u.searchParams.has("q")) { u.searchParams.delete("q"); u.searchParams.set("u", link); window.history.replaceState(window.history.state, "", u.toString()); }
      } catch { /* the address stays as it was */ }
      setTimeout(() => result.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } catch {
      if (checkNumber.current === request) setState({ phase: "error", link, reason: "unavailable" });
    } finally {
      if (checkNumber.current === request) pendingLink.current = null;
    }
  }

  async function pasteAndCheck() {
    try {
      const clip = await navigator.clipboard?.readText?.();
      if (clip && firstLink(clip)) { check(clip); return; }
    } catch { /* the browser asked and was refused, or has no clipboard access */ }
    setPasteHint(true);
    input.current?.focus();
  }

  useEffect(() => {
    const link = openedWith();
    if (link) check(link);
    // Only once, with what the page was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const report = state.phase === "done" ? state.report : null;
  const historicalId = !report && isStoreLink(state.link) && /^\/item\/\d{10,20}\.html$/.test(new URL(state.link).pathname)
    ? itemIdIn(state.link) : "";
  const listed = report ? catalogMatch(graph?.products || [], report.item.id) : null;
  const listedCreator = listed ? (graph?.creators || []).find((c) => c.id === listed.marketerId) || null : null;

  return (
    <>
      <section className="lx-profile">
        <div className="lx-wrap py-10 md:py-16">
          <p className="lx-kicker mb-3"><Sparkles size={14} aria-hidden="true" /> {L("חדש ב־LikeLink · בחינם, בלי הרשמה", "New on LikeLink · free, no sign-up")}</p>
          <h1 className="lx-profile-name">{L("כפתור הקסם ✨", "The magic button ✨")}</h1>
          <DecisionGuide role={role} setRole={setRole} />
          <div role="tablist" aria-label={L("מה עושים", "What to do")} className="mt-4 flex flex-wrap gap-2">
            {[["link", L("🔗 קישור מכל חנות בעולם", "🔗 A link from any store")], ["find", L("🔎 חיפוש לפי שם המוצר", "🔎 Search by name")], ["lens", L("📸 צילום מסך", "📸 A screenshot")]].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`lx-btn ${tab === id ? "lx-btn-ink" : "lx-btn-ghost"}`} style={{ minHeight: 44 }}>{label}</button>
            ))}
          </div>
          <a className="mt-3 inline-block py-2 text-sm font-bold underline" href={he?"/world-check?lang=he":"/world-check?lang=en"}>{L("השוואת מחירים, ברקוד או בדיקת עניין בקהל", "Compare prices, check a barcode or explore audience interest")}</a>
          {tab === "lens" ? (
            <>
              <p className="lx-profile-bio mt-4" style={{ fontSize: 16, maxWidth: "56ch" }}>
                {L("ראית מוצר ברילס ואין לך קישור? צלמי מסך והעלי כאן. בינה מלאכותית שרצה בטלפון שלך תזהה איזה סוג מוצר זה, ותראה מה הרדאר מודד עליו.", "Saw a product in a reel with no link? Take a screenshot and upload it here. An AI running on your phone recognizes the kind of product and shows what the radar measures about it.")}
              </p>
              <MagicLens />
            </>
          ) : tab === "find" ? (
            <>
              <p className="lx-profile-bio mt-4" style={{ fontSize: 16, maxWidth: "56ch" }}>
                {L("כתבו את שם המוצר בעברית או באנגלית, ואפשר גם תקציב. הרדאר מחפש אותו בחנות שהוא מודד כל בוקר, ומראה רק מוצרים שעוברים את הכללים: הזמנות ושביעות רצון. שמות המותגים מבוססים על פרטי המוכר.", "Write the product's name in Hebrew or English, with a budget if you like. The radar searches the store it measures every morning and shows only items that pass the rules: orders and satisfaction. Brand labels come from sellers.")}
              </p>
              <FindOnAli />
            </>
          ) : (<>
          <p className="lx-profile-bio mt-4" style={{ fontSize: 16, maxWidth: "56ch" }}>
            {L("ראיתם מוצר באמזון, בטמו, בשיין, באטסי, באיביי, באליאקספרס, בטיקטוק או בכל חנות ואפליקציה בעולם? הדביקו כאן את הקישור, או כתבו את שם המוצר. בקישור מאליאקספרס נבדוק מחיר ופרטים בחנות לפי זמינות הנתונים. קישור מכל חנות אחרת: הרדאר קורא את שם המוצר מהכתובת, מוצא את אותו סוג מוצר ומודד אותו.", "Saw a product on AliExpress, Amazon, Temu, Shein or any other store or app? Paste the link here. For AliExpress, we check price and product details when available. A link from any other store: the radar reads the product's name in the address, finds the same kind and measures it.")}
          </p>

          <div className="mt-6 grid max-w-xl gap-3">
            <button type="button" onClick={pasteAndCheck} className="lx-btn lx-btn-ink" style={{ minHeight: 60, fontSize: 18, justifyContent: "center" }} disabled={state.phase === "loading"}>
              {state.phase === "loading" ? <Spinner /> : <ClipboardPaste size={20} aria-hidden="true" />}
              {state.phase === "loading" ? <LoadingStage /> : L("הדבקה ובדיקה", "Paste and check")}
            </button>
            <form
              className="flex gap-2"
              onSubmit={(e) => { e.preventDefault(); check(text); }}
            >
              <label htmlFor="magic-link" className="sr-only">{L("קישור מכל חנות, או שם של מוצר", "A link from any store, or a product's name")}</label>
              <input
                id="magic-link"
                ref={input}
                dir="auto"
                inputMode="text"
                autoComplete="off"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onPaste={(e) => { const v = e.clipboardData?.getData("text"); if (v && firstLink(v)) { e.preventDefault(); check(v); } }}
                placeholder={L("קישור מכל חנות, או שם של מוצר", "A link from any store, or a product's name")}
                className="lx-input min-w-0 flex-1"
                style={{ minHeight: 48, borderRadius: 999, padding: "0 18px", border: "1px solid var(--lx-line)", background: "var(--lx-bg, #fff)" }}
              />
              <button type="submit" className="lx-btn lx-btn-ghost" disabled={state.phase === "loading"} aria-label={L("בדיקה", "Check")}>
                <Search size={18} aria-hidden="true" /> {L("בדיקה", "Check")}
              </button>
            </form>
            {recent.length && state.phase !== "loading" ? (
              <div>
                <p className="lx-mute mb-2 text-[13px] font-bold">{L("הבדיקות האחרונות שלך (נשמרות רק במכשיר הזה). לרדאר נספר רק מספר המוצר, והפרטים שלך נשארים שלך.", "Your recent checks (kept on this device only). The radar counts only the item number, nothing about you.")}</p>
                <div className="flex flex-wrap gap-2">
                  {recent.map((r) => (
                    <button key={r.link} type="button" className="lx-chip !min-h-[36px] !text-[12.5px]" onClick={() => check(r.link)} style={{ maxWidth: "100%" }}>
                      {/* .lx img is always 100% of its box (public.css), so the box sets the size. */}
                      {r.image ? <span aria-hidden="true" style={{ display: "inline-block", flex: "0 0 22px", width: 22, height: 22, borderRadius: 6, overflow: "hidden" }}><Img src={r.image} alt="" /></span> : null}
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 180 }}>{r.title || r.link}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {pasteHint ? <p className="lx-mute text-[13.5px]">{L("הדפדפן לא נתן לקרוא את ההעתקה. לחיצה ארוכה בתיבה ← „הדבקה”.", "The browser didn't allow reading the clipboard. Long-press the box → Paste.")}</p> : null}
            {state.phase === "error" ? <p role="alert" className="text-[14.5px] font-bold" style={{ color: "#b42318" }}>{(ERRORS[state.reason] || ERRORS.unavailable)[he ? 0 : 1]}</p> : null}
            {historicalId && <RadarReceipt key={historicalId} id={historicalId} />}
          </div>
          </>)}
          <KeepIt />
        </div>
      </section>

      <CreatorsSmartLink />

      {tab === "link" && report ? (
        <section ref={result} className="lx-wrap mt-8 md:mt-12" aria-labelledby="magic-result" style={{ scrollMarginTop: 80 }}>
          <div className="lx-card grid gap-5 p-4 md:grid-cols-[minmax(0,300px)_1fr] md:p-6" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
            <div className="overflow-hidden rounded-[20px]" style={{ aspectRatio: "1 / 1", background: "var(--lx-sky-50, #eef6fb)" }}>
              <Img src={report.item.image} alt={report.item.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
            <div className="min-w-0">
              <p className="lx-kicker">{L("תמונת המוכר · הנתונים מהחנות, עכשיו", "The seller's photo · the store's own data, now")}</p>
              <h2 id="magic-result" className="mt-2 text-[18px] font-extrabold leading-7 md:text-[21px]">{report.item.title || L("המוצר מהקישור", "The linked product")}</h2>
              {report.item.price ? (
                <p className="mt-2 text-[22px] font-extrabold">{L(`מ־₪${shekel(report.item.price)}`, `from ₪${shekel(report.item.price)}`)} <span className="lx-mute text-[13px] font-normal">{L("מחיר פתיחה לפי AliExpress", "Starting price from AliExpress")} <bdi>{checkedTime(report.item, he ? "he-IL" : "en-US")}</bdi></span></p>
              ) : <p className="lx-mute mt-2 text-[14px]">{L("המחיר המעודכן בחנות", "See the price in the store")}</p>}
              <OneAnswer role={role} setRole={setRole} report={report} deal={state.deal} hype={state.hype} link={state.link} />
              {report.verdict === "OK" ? <ProvenChance item={report.item} /> : null}
              {report.item.id && <RadarReceipt key={report.item.id} id={String(report.item.id)} />}
              <PriceMemory memory={state.memory} saved={state.saved} price={report.item.price} />
              <RealDeal deal={state.deal} title={report.item.title} link={state.link} />
              {state.deal?.verdict?.state === "UNTRACKED" ? <p className="mt-2 text-[13.5px] font-bold leading-6">{L("את הראשונה שבודקת את המוצר הזה. הוספה למעקב מתחילה לרשום את המחיר שלו מהיום, ותקבלי הודעה כשהוא יורד באמת.", "You're the first to check this product. Following it starts its price record today, with an alert when it really drops.")}</p> : null}
              {report.item.id ? <Go to={`/watch?u=${encodeURIComponent(state.link)}`} className="lx-btn lx-btn-ghost mt-3" style={{ display: "inline-flex" }}>{L("👀 הוספה למעקב מחיר: הודעה לטלפון כשהמחיר יורד באמת", "👀 Follow the price: a phone alert when it really drops")}</Go> : null}
              <HypeMeter hype={state.hype} title={report.item.title} link={state.link} />
              {report.verdict !== "STOP" ? <SmartLink link={state.link} verdict={state.deal?.verdict?.state || null} /> : null}
              <FullToOpen hype={state.hype} />
              {report.item.currency === "ILS" ? <QuickMargin price={report.item.price} /> : null}

              {report.verdict === "LOOK" ? <p className="mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13.5px] font-extrabold" style={{ background: "#fef0c7", color: "#7a2e0e" }}><AlertTriangle size={15} aria-hidden="true" /> {L("כדאי לשים לב", "Worth a closer look")}</p> : null}
              {report.verdict === "STOP" ? <p className="mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13.5px] font-extrabold" style={{ background: "#fee4e2", color: "#7a271a" }}><Octagon size={15} aria-hidden="true" /> {L("לא ממליצים", "Not recommended")}</p> : null}

              <ul className="mt-4 grid gap-3">
                {report.notes.map((n) => {
                  const { Icon, color } = TONE[n.tone] || TONE.info;
                  return (
                    <li key={n.id} className="flex items-start gap-2 text-[14.5px] leading-7">
                      <Icon size={17} className="mt-1 shrink-0" style={{ color }} aria-hidden="true" />
                      <span>
                        {n.title ? <strong>{he ? n.title.he : n.title.en}. </strong> : null}
                        {he ? n.text.he : n.text.en}
                        {n.to ? <> <Go to={n.to} className="underline">{L("עוד", "More")}</Go></> : null}
                      </span>
                    </li>
                  );
                })}
              </ul>

              <RadarHint item={report.item} />
              <MagicCompass item={report.item} hype={state.hype} verdict={report.verdict} />
              {/* 🧮 The merchant unit for a clean check only (a brand name or a stopped kind never goes into a store file). */}
              {report.verdict === "OK" && report.item?.id && report.item.currency === "ILS" && report.item.price > 0 ? (
                <div className="mt-4"><MerchantUnit product={{ id: String(report.item.id), title: report.item.title, cost: Number(report.item.price), image: report.item.image, images: report.item.images }} signal={null} deal={state.deal?.verdict || null} confirmed /></div>
              ) : null}

              {listed ? (
                <p className="mt-4 rounded-[14px] p-3 text-[14px] font-bold" style={{ background: "var(--lx-sky-50, #eef6fb)" }}>
                  {L("המוצר הזה כבר באתר, עם סרטון ובחירה של יוצרת:", "This product is already on the site, picked by a creator:")} <Go to={`/p/${listed.id}`} className="underline">{L("לעמוד המוצר", "Open it")}</Go>
                </p>
              ) : null}

              {report.buy?.url ? (
                <div className="mt-5">
                  <a
                    href={report.buy.url}
                    target={inApp() ? undefined : "_blank"}
                    rel="noopener noreferrer sponsored"
                    className="lx-btn lx-btn-ink"
                    style={{ minHeight: 52 }}
                    onClick={(e) => {
                      const write = recordExit(report.item.id, report.buy.via);
                      if (!inApp()) return;
                      e.preventDefault();
                      const go = () => { window.location.href = report.buy.url; };
                      Promise.race([write, new Promise((r) => setTimeout(r, 400))]).then(go, go);
                    }}
                  >
                    {L("לעמוד המוצר באליאקספרס", "Open it on AliExpress")} <ExternalLink size={16} aria-hidden="true" />
                  </a>
                  {report.buy.disclosure ? <p className="lx-mute mt-2 max-w-[60ch] text-[12.5px] leading-6">{he ? report.buy.disclosure.he : report.buy.disclosure.en}</p> : null}
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-2">
                <ShareButton path={`${MAGIC_PATH}?u=${encodeURIComponent(state.link)}`} title={L("בדקתי את זה בכפתור הקסם של LikeLink", "I checked this with LikeLink's magic button")} image={report.item.image || ""} variant="button" />
                <button type="button" className="lx-btn lx-btn-ghost" onClick={() => { setState({ phase: "idle" }); setText(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                  {L("בדיקה של מוצר אחר", "Check another product")}
                </button>
              </div>
              <TelegramJoin className="mt-3" />
            </div>
          </div>
          {listed && listedCreator ? (
            <div className="mt-6 max-w-[300px]"><ProductCard product={listed} creator={listedCreator} /></div>
          ) : null}
        </section>
      ) : null}

      {tab === "link" ? <OpenList /> : null}

      <section className="lx-wrap mt-12 md:mt-16" aria-labelledby="magic-how">
        <h2 id="magic-how" className="lx-display text-[28px] md:text-[38px]">{L("איך זה עובד", "How it works")}</h2>
        <ol className="mt-5 grid gap-3 md:grid-cols-3">
          {STEPS.map(([h, e], i) => (
            <li key={h} className="lx-card flex items-start gap-3 p-5" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
              <span className="lx-chip shrink-0 font-extrabold" aria-hidden="true">{i + 1}</span>
              <span className="text-[15px] font-bold leading-7">{he ? h : e}</span>
            </li>
          ))}
        </ol>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {[
            ["בלי מספרים מומצאים", "לא מציגים דירוגים, כמות הזמנות או „הנחות” שהמוכר כתב. רק את מה שהחנות החזירה עכשיו."],
            ["קישור של יוצרת נשאר שלה", "קיבלת קישור ממשפיענית? הכפתור משאיר אותו כמו שהוא, כדי שהעמלה תגיע אליה."],
            ["כתוב מתי יש עמלה", "כשהכפתור הוא הקישור של LikeLink, כתוב מתחתיו #פרסומת. המחיר שלך לא משתנה."],
          ].map(([t, b]) => (
            <div key={t} className="lx-card p-5" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
              <p className="text-[16px] font-extrabold">{t}</p>
              <p className="lx-mute mt-2 text-[14.5px] leading-7">{b}</p>
            </div>
          ))}
        </div>
        <p className="lx-mute mt-4 text-[13.5px]">
          {L("עוד לפני שקונים:", "Before you buy:")} <Go to="/guide" className="underline">{L("8 הבדיקות של לונה", "Luna's 8 checks")}</Go> · <Go to="/size" className="underline">{L("המודד של לונה למידת טבעת וצמיד", "Luna's ring and bracelet size meter")}</Go>
        </p>
      </section>

      <section className="lx-wrap mt-12 mb-4 md:mt-16" aria-labelledby="magic-faq">
        <h2 id="magic-faq" className="lx-display text-[28px] md:text-[38px]">{L("שאלות ותשובות", "Questions and answers")}</h2>
        <div className="mt-5 grid gap-3">
          {MAGIC_FAQ.map((f) => (
            <details key={f.q} className="lx-card p-5" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
              <summary className="cursor-pointer text-[16px] font-extrabold">{f.q}</summary>
              <p className="lx-mute mt-2 text-[14.5px] leading-7">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
