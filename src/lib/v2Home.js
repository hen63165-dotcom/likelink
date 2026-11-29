// 🏠 The home page of LikeLink / Radar V2 (the owner, 29.11: "דף הבית החדש והמלא… חד שמובן תוך 3 שניות").
// Pure: the words, the plans in shekels and the first paint the build writes into the home's HTML. Every
// number the page shows comes from a record: the plans from the V2 function (/api/v2/plans; these
// constants are only the fallback, and tests/v2Home.test.mjs keeps them equal to the V2 function's plans),
// the sealed book from /api/v2/pulse and /api/v2/verify, the alerts from /api/v2/feed and the existing
// radar's public board. Voice: skill-zero-hype-authority (no exclamation marks, no hype, no promise).

export const HOME = Object.freeze({
  title: "תחזיות מוצר, נעולות מראש",
  lead: "כל בוקר רדאר V2 מסמן מוצרים שההזמנות שלהם מתחילות לעלות, לפני שהם הופכים לטרנד.",
  sentence: "כל תחזית ננעלת מראש לפני שהשוק זז — ללא אפשרות עריכה או שינוי בדיעבד.",
  graded: "הציון של כל תחזית מתפרסם ביום שנקבע לה, גם כשהיא מחטיאה.",
  badge: "מאומת קריפטוגרפית מראש ✓",
  firstSeal: "הנעילה הראשונה נכתבת בריצת הבוקר הקרובה",
  spec: "מפרט אימות טכני",
  cap: "מחזור גישה ראשון — מוגבל ל־100 חשבונות פעילים",
  seoTitle: "LikeLink · רדאר V2: תחזיות מוצר שננעלות מראש",
  seoDescription: "רדאר V2 של LikeLink מסמן כל בוקר מוצרים שההזמנות שלהם מתחילות לעלות. כל תחזית ננעלת מראש, נחתמת ומעוגנת בביטקוין, והציון שלה מתפרסם בפומבי ביום שנקבע לה. מסלולים בשקלים: Free, Pro ו־Business.",
});

/** The plans (₪, VAT included). The live answer of /api/v2/plans wins; these are its fallback only. */
export const HOME_PLANS = Object.freeze({
  free: { name: "Free", m: 0, y: 0, gets: ["התראות נבחרות", "ספר ההוכחות הפתוח: כל תחזית נעולה ואימות שלה בדפדפן"] },
  pro: { name: "Pro", m: 149, y: 1390, gets: ["כל מה שב־Free", "התחזיות הנעולות של היום, לפני שהן נחשפות לציבור ביום הציון שלהן"] },
  biz: { name: "Business", m: 399, y: 3790, gets: ["כל מה שב־Pro", "כל המתחרים הנעולים של היום, כולל הדירוג הפשוט וההגרלה", "קובץ יומי להורדה"] },
});

/** The plans from the function's answer ({ plans: { pro_m: { price }, … } }), else the fallback. */
export function plansFrom(answer) {
  const p = answer?.plans || {};
  const n = (k, d) => (Number.isFinite(Number(p[k]?.price)) && Number(p[k].price) > 0 ? Number(p[k].price) : d);
  return {
    free: HOME_PLANS.free,
    pro: { ...HOME_PLANS.pro, m: n("pro_m", HOME_PLANS.pro.m), y: n("pro_y", HOME_PLANS.pro.y) },
    biz: { ...HOME_PLANS.biz, m: n("biz_m", HOME_PLANS.biz.m), y: n("biz_y", HOME_PLANS.biz.y) },
  };
}

/** The yearly saving against 12 monthly payments, and the monthly equivalent, both computed from the prices. */
export function yearly(m, y) {
  if (!(m > 0) || !(y > 0)) return null;
  return { pct: Math.round((1 - y / (m * 12)) * 100), perMonth: Math.round(y / 12) };
}

const ils = (n) => `₪${new Intl.NumberFormat("he-IL").format(n)}`;

/** The words under a price, for one period. */
export function priceNote(plan, period) {
  if (!(plan.m > 0)) return "בלי תשלום ובלי כרטיס";
  if (period === "m") return "לחודש · מתחדש כל חודש עד ביטול";
  const s = yearly(plan.m, plan.y);
  return `לשנה · חיסכון של כ־${s.pct}% · כ־${ils(s.perMonth)} לחודש · תקופה אחת בלי חידוש אוטומטי`;
}

/** A 64-character hash in eight groups of eight (left to right); placeholders before the first seal. */
export function hashGroups(h) {
  return /^[0-9a-f]{64}$/.test(String(h || "")) ? h.match(/.{8}/g) : Array.from({ length: 8 }, () => null);
}

/** A day (YYYY-MM-DD) as d.m.yyyy. */
export const dmy = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}` : "");

/** The existing radar's sealed envelopes from its public board: what kind of call, when it was sealed, day N
 *  of 14, the measured change in orders since the seal, the day it opens. Never what is inside. */
const BOOK = { early: "קביעה לפני כולם", fresh: "מוצר חדש", kinds: "סוג חדש" };
export function envelopeLines(board, max = 4) {
  const day = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? d : null);
  const num = (x) => (Number.isFinite(Number(x)) && x !== null && x !== "" ? Number(x) : null);
  return (Array.isArray(board?.envelopes) ? board.envelopes : [])
    .filter((e) => e && BOOK[e.book] && day(e.sealed))
    .slice(0, max)
    .map((e) => ({ kind: BOOK[e.book], sealed: e.sealed, due: day(e.due), dayN: num(e.dayN), change: num(e.change), similar: num(e.similar), countries: num(e.countries), measured: num(e.measured) }));
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The home's first paint (written into dist/index.html by the build): the same words a person reads, for
 *  readers and AI engines that do not run the app. Never a number that is not in the constants above. */
export function homeStaticMain() {
  const plan = (p) => `<li><strong>${esc(p.name)}</strong> · ${p.m > 0 ? `${esc(ils(p.m))} לחודש או ${esc(ils(p.y))} לשנה` : esc(ils(0))} · ${esc(p.gets.join(" · "))}</li>`;
  return `<main>
          <h1>${esc(HOME.title)}</h1>
          <p>${esc(HOME.lead)} ${esc(HOME.sentence)} ${esc(HOME.graded)}</p>
          <ul>${[HOME_PLANS.free, HOME_PLANS.pro, HOME_PLANS.biz].map(plan).join("")}</ul>
          <p>${esc(HOME.cap)}. התשלום ב־PayPal, בשקלים. ביטול בקליק אחד.</p>
          <nav aria-label="ניווט ראשי">
            <a href="/v2-account">החשבון והמסלולים</a> · <a href="/v2">ספר החתימות ואימות בדפדפן</a> · <a href="/radar">הרדאר</a> · <a href="/shop">ההמלצות של היוצרים</a> · <a href="/magic">כפתור הקסם</a> · <a href="/join">פתיחת סטודיו</a>
          </nav>
          <noscript>
            <p>הפעילו JavaScript כדי לראות את ספר החתימות והמסלולים.</p>
          </noscript>
        </main>`;
}

/** The home's HTML: the shell with its <main> replaced by the home's own first paint. */
export const withHomeMain = (html) => String(html).replace(/<main>[\s\S]*?<\/main>/, homeStaticMain());
