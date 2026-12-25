// 🏠 The home page of LikeLink / Radar V2 (the owner, 29.11: "דף הבית החדש והמלא… חד שמובן תוך 3 שניות").
// Pure: the words, the plans in shekels and the first paint the build writes into the home's HTML. Every
// number the page shows comes from a record: the plans from the V2 function (/api/v2/plans; these
// constants are only the fallback, and tests/v2Home.test.mjs keeps them equal to the V2 function's plans),
// the sealed book from /api/v2/pulse and /api/v2/verify, the alerts from /api/v2/feed and the existing
// radar's public board. Voice: skill-zero-hype-authority (no exclamation marks, no hype, no promise).

export const HOME = Object.freeze({
  // The headline (the owner, 30.11: "short and sharp, plain words, up to 7 words").
  title: "בודקים מוצר לפני שקונים או מוכרים",
  titleEn: "Check a product before you buy or sell",
  how: "איך הרדאר עובד?",
  lead: "כל בוקר רדאר V2 מסמן מוצרים שההזמנות שלהם מתחילות לעלות, ונועל את התחזית מראש.",
  sentence: "כל תחזית ננעלת מראש, ונשארת בדיוק כפי שנכתבה, בלי שום שינוי בדיעבד.",
  graded: "הציון של כל תחזית מתפרסם ביום שנקבע לה, גם כשהיא מחטיאה.",
  badge: "מאומת קריפטוגרפית מראש",
  firstSeal: "הנעילה הראשונה נכתבת בריצת הבוקר הקרובה",
  runNote: "הנעילה נעשית כל בוקר אחרי הסריקה של הרדאר (בסביבות 07:37 שעון ישראל, ולפעמים מאוחר יותר).",
  spec: "מפרט אימות טכני",
  cap: "מחזור גישה ראשון — מוגבל ל־100 חשבונות פעילים",
  seoTitle: "LikeLink · רדאר V2: תחזיות מוצר שננעלות מראש",
  seoDescription: "רדאר V2 של LikeLink מסמן כל בוקר מוצרים שההזמנות שלהם מתחילות לעלות. כל תחזית ננעלת מראש, נחתמת ומקבלת חותמת זמן של ביטקוין (OpenTimestamps), והציון שלה מתפרסם בפומבי ביום שנקבע לה. מסלולים בשקלים: Free, Pro ו־Business.",
});

const SITE = "https://likelink.ai"; // src/lib/siteHosts.js CANONICAL_ORIGIN (a test keeps them equal; 16.12, the owner)

// 🧭 The three paths (the owner, 30.11: "a smart path router, three clean cards, one click").
export const ROUTES = Object.freeze([
  Object.freeze({ id: "buyers", to: "/magic", icon: "bag", he: "קונים חכם", en: "Buy smart", lineHe: "בודקים תוך שניות אם המחיר אמיתי ואם המוצר שווה קנייה", lineEn: "Check in seconds whether the price is real and the product is worth buying" }),
  Object.freeze({ id: "sellers", to: "/radar", icon: "store", he: "סוחרים וחנויות", en: "Sellers and shops", lineHe: "מוצרים שמתחילים לרוץ, מעטפת הזהב וייצוא בקליק לחנות", lineEn: "Products starting to run, the gold envelope and a one-click export to your shop" }),
  Object.freeze({ id: "proof", to: "/v2", page: true, icon: "shield", he: "ספר ההוכחות", en: "The proof book", lineHe: "כל התחזיות החתומות מראש והתוצאות שלהן, מתעדכן כל בוקר", lineEn: "Every forecast sealed in advance and its results, updated every morning" }),
]);

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const daysAgo = (d, now) => Math.floor((Date.parse(`${israelDayOf(now)}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 86_400_000);
const israelDayOf = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now));

/**
 * The verification badge at the top (the owner, 30.11: "a bank-grade pill: verified daily in Bitcoin · 8,000+ products
 * tracked"), every part backed by a record and said only while it is fresh: the Bitcoin anchoring of the existing
 * radar's daily root (a block verified within 4 days) and how many products its last run measured (the run receipt's
 * kept count, rounded down to the thousand, within 3 days). Without either, the badge names the live check only.
 */
export function trustLine(board, now = Date.now()) {
  const items = [];
  const a = Array.isArray(board?.anchors?.list) ? board.anchors.list.find((x) => ISO.test(String(x?.d)) && Number(x?.height) > 0) : null;
  if (a && daysAgo(a.d, now) <= 4) items.push({ id: "bitcoin", he: "מאומת יומית בביטקוין", en: "Verified daily in Bitcoin" });
  const kept = Number(board?.receipt?.sources?.aliexpress?.kept);
  const d = String(board?.receipt?.finished || board?.at || "").slice(0, 10);
  if (Number.isFinite(kept) && kept >= 1000 && ISO.test(d) && daysAgo(d, now) <= 3) {
    const n = new Intl.NumberFormat("en-US").format(Math.floor(kept / 1000) * 1000);
    items.push({ id: "tracked", he: `\u2066${n}+\u2069 קריאות מוצרים בסריקה האחרונה`, en: `${n}+ product readings in the latest scan` });
  }
  if (!items.length) items.push({ id: "live", he: "בדיקה חיה, תוך שניות", en: "A live check, in seconds" });
  return items;
}

/**
 * The products running now, for the home's "live today" box. With the full board (a member or the open trial): the
 * radar's own exit signal on each earlier find (still running / slowing / time to exit), with its title. With the
 * public board: the sealed envelopes only — the kind of call, day N of 14, the change since the seal and the day it
 * opens, never what is inside.
 */
// The words a first-time shopper reads in half a second (the owner, 30.11): one badge per product, one colour.
// An exit because the listings crossed the line (or soon will) says that, never "demand is falling".
export const STATUS_BADGES = Object.freeze({
  RUNNING: Object.freeze({ tone: "green", he: "מזנק עכשיו", en: "Surging now" }),
  SLOWING: Object.freeze({ tone: "amber", he: "בשיא שלו", en: "At its peak" }),
  COOLING: Object.freeze({ tone: "red", he: "יורד בביקוש", en: "Demand falling" }),
  CROWDED: Object.freeze({ tone: "red", he: "השוק צפוף", en: "The market is crowded" }),
  FILLING: Object.freeze({ tone: "red", he: "השוק מתמלא", en: "The market is filling up" }),
  MEASURING: Object.freeze({ tone: "grey", he: "בבדיקה", en: "Checking" }),
});
/** The badge for the radar's exit signal (radarCore.js exitSignal: state + why). */
export function statusBadge(state, why = null) {
  if (state === "EXIT") return STATUS_BADGES[why === "window" ? "CROWDED" : why === "closing" ? "FILLING" : "COOLING"];
  return STATUS_BADGES[state] || STATUS_BADGES.MEASURING;
}
const WATCH_TAGS = { RUNNING: 1, SLOWING: 1, EXIT: 1, MEASURING: 1 };
export function runningList(board, max = 4) {
  const watch = Array.isArray(board?.fresh?.watch) ? board.fresh.watch : [];
  if (watch.length) {
    return {
      mode: "watch",
      items: watch.filter((w) => w && WATCH_TAGS[w.exit] && w.title).slice(0, max).map((w) => ({ key: String(w.id || w.title), id: /^\d{6,20}$/.test(String(w.id || "")) ? String(w.id) : null, title: String(w.title).slice(0, 70), image: /^https:\/\/[a-z0-9.-]*(?:alicdn\.com|aliexpress-media\.com)\//.test(String(w.image || "")) ? String(w.image) : null, badge: statusBadge(w.exit, w.why), tag: [statusBadge(w.exit, w.why).he, statusBadge(w.exit, w.why).en], state: w.exit, change: Number.isFinite(Number(w.progress)) && w.progress !== null ? Number(w.progress) : null, dayN: Number.isFinite(Number(w.dayN)) ? Number(w.dayN) : null })),
    };
  }
  return { mode: "envelopes", items: envelopeLines(board, max).map((e, i) => ({ key: `${e.sealed}-${i}`, kind: e.kind, sealed: e.sealed, due: e.due, dayN: e.dayN, change: e.change })) };
}

/** The plans (₪, VAT included). The live answer of /api/v2/plans wins; these are its fallback only. */
export const HOME_PLANS = Object.freeze({
  free: { name: "Free", m: 0, y: 0, gets: ["בדיקת מוצר: השוק מוצף או פתוח, לפי מדידה של הרגע", "מבצע אמיתי או מזויף, לפי היסטוריית המחירים של הרדאר", "מעקב מחיר עם התראה לטלפון", "המעטפות החתומות נפתחות לכולם ביום הפתיחה, גם ההחטאות"] },
  pro: { name: "Pro", m: 149, y: 1390, tag: "מומלץ", tagEn: "Recommended", gets: ["כל מה שב־Free", "התחזיות הנעולות של היום, לפני שהן נחשפות לציבור ביום הציון שלהן"] },
  biz: { name: "Business", m: 399, y: 3790, gets: ["כל מה שב־Pro", "כל המוצרים והמועמדים הנעולים של היום, כולל הדירוג המלא וייצוא קובץ CSV יומי"] },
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

// Cancel any time, in one click (the owner, 1.12: "like Claude: whoever pays can cancel whenever they want; add it
// to the site"). The real terms, exactly as the V2 function's cancelTerms (edge/paypal.js) applies them: the next charge stops at
// PayPal at once; within 14 days of payment a refund less 5% or ₪100 (whichever is lower); after 14 days the monthly
// plan keeps access to the end of the paid month, the yearly one to the end of the current month with the months left
// refunded. Shown next to every price (the home's plans, /v2-account, /en); a test keeps the copies equal.
export const CANCEL = Object.freeze({
  badge: "ביטול בכל רגע, בלחיצה אחת",
  badgeEn: "Cancel any time, in one click",
  line: "מבטלים מאזור החשבון, והחיוב הבא נעצר מיד ב־PayPal. ביטול תוך 14 יום מהתשלום: החזר בניכוי 5% או ₪100, הנמוך מביניהם. אחרי 14 יום: במסלול החודשי הגישה נשארת עד סוף החודש ששולם, ובשנתי עד סוף החודש הנוכחי, והחודשים שנותרו מוחזרים.",
  lineEn: "Cancel from your account and the next charge stops at PayPal at once. Within 14 days of payment: a refund less 5% or ₪100, whichever is lower. After 14 days: monthly keeps access to the end of the paid month; yearly keeps it to the end of the current month and refunds the months left.",
});

/** The words under a price, for one period. */
export function priceNote(plan, period) {
  if (!(plan.m > 0)) return "בלי תשלום ובלי כרטיס";
  if (period === "m") return "לחודש · מתחדש כל חודש עד ביטול";
  const s = yearly(plan.m, plan.y);
  return `לשנה · חיסכון של כ־${s.pct}% · כ־${ils(s.perMonth)} לחודש · תקופה אחת בלי חידוש אוטומטי`;
}

// ── The no-fixture guard (the owner, 29.11: "האתר החי יציג אך ורק נעילות אמת חתומות"). The server's own
// tables refuse a future day and a placeholder hash (the ledger guard trigger, applied 29.11); the page checks
// again, so a test value can never read as a seal: a day after today (Israel), a hash that is not 64 hex
// characters, or one made of a single repeated character (aaaa…, eeee…) is dropped, and the page says it waits.
export const V2_START_DAY = "2026-11-30";
export const israelDay = (now = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now));
const HEX64 = /^[0-9a-f]{64}$/;
const ZEROS = "0".repeat(64);
/** A hash that reads as a real SHA-256: 64 hex characters, never one character repeated. */
export const realHash = (h, { genesis = false } = {}) => HEX64.test(String(h || "")) && (!/^(.)\1{63}$/.test(h) || (genesis && h === ZEROS));
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The pulse as the page may show it: a sealed day only when it is a real day that has already come. */
export function trustedPulse(p, now = Date.now()) {
  if (!p || typeof p !== "object") return null;
  const today = israelDay(now);
  const n = Number(p.sealedDays);
  const l = p.latest;
  const ok = n > 0 && l && DAY.test(String(l.d)) && l.d <= today && l.d >= V2_START_DAY && realHash(l.chain) && (!p.first || (DAY.test(p.first) && p.first <= l.d));
  return ok ? p : { ...p, sealedDays: 0, latest: null, chainOk: null, guarded: n > 0 };
}

/** The proof of one day as the page may show it: real hashes for that very day, else nothing. */
export function trustedVerify(v, day) {
  if (!v || !day || v.d !== day) return null;
  if (!realHash(v.root) || !realHash(v.chain) || !realHash(v.prev, { genesis: true })) return null;
  return v;
}

/**
 * The newest sealed day proven inside a Bitcoin block (the pulse's `anchor`, written by the hourly anchor run only after
 * the block's own Merkle root matched; the owner, 1.12): the block number, when it was mined (Israel time) and the
 * explorer's page for it. Null unless the day is a real sealed day, the height a block number and the hash real.
 */
export function anchorLine(p) {
  const a = p?.anchor;
  const latest = p?.latest?.d;
  if (!a || !DAY.test(String(a.d)) || !latest || a.d > latest || a.d < V2_START_DAY) return null;
  const height = Number(a.height);
  if (!Number.isInteger(height) || height <= 0 || !realHash(a.block)) return null;
  const t = Date.parse(a.time || "");
  const when = Number.isFinite(t) ? new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(t).replace(",", "") : null;
  const h = new Intl.NumberFormat("en-US").format(height);
  const same = a.d === latest;
  return {
    d: a.d,
    height,
    href: `https://mempool.space/block/${a.block}`,
    he: `${same ? "היום הזה" : `היום ${dmy(a.d)}`} נמצא בתוך בלוק ביטקוין ${h}${when ? ` (נכרה ב־${when})` : ""}, נבדק מול הבלוק עצמו`,
    en: `${same ? "This day is" : `${a.d} is`} inside Bitcoin block ${h}${Number.isFinite(t) ? ` (mined ${new Date(t).toISOString().slice(0, 16).replace("T", " ")} UTC)` : ""}, checked against the block itself`,
  };
}

/**
 * What the seal card may say about the book right now (1.12, an audit of the live home: for the second before the
 * pulse arrived the card said "waiting for the first daily seal" on a day two were sealed):
 * `loading` (the pulse is on its way: undefined), `unread` (the server's answer failed: null), `checking` (the server
 * reported sealed days the page refused as untrusted), `sealed`, else `before` (before the first day) / `waiting`.
 */
export function sealState(p, now = Date.now()) {
  if (p === undefined) return "loading";
  if (!p) return "unread";
  if (Number(p.sealedDays) > 0 && p.latest) return "sealed";
  if (p.guarded) return "checking";
  return israelDay(now) < V2_START_DAY ? "before" : "waiting";
}

/** The line for a state with nothing sealed to show; null for the states that use `waitingLine`. */
export function sealStateLine(state) {
  if (state === "loading") return { he: "קורא את ספר החתימות מהשרת…", en: "Reading the sealed book from the server…" };
  if (state === "unread") return { he: "ספר החתימות פתוח לבדיקה בדף האימות ובספר ההוכחות הפתוח.", en: "The sealed book is open to check on the verification page and in the open proof ledger." };
  if (state === "checking") return { he: "הרשומה האחרונה בבדיקה חוזרת. הפרטים בדף האימות.", en: "The latest record is being checked again. The details are on the verification page." };
  return null;
}

/** What the page says while it waits for a seal: before the first day, the first day; after it, today's run. */
export function waitingLine(p, now = Date.now()) {
  const today = israelDay(now);
  if (today < V2_START_DAY) return { he: `ממתין לנעילה היומית הראשונה · ${dmy(V2_START_DAY)}`, en: `Waiting for the first daily seal · ${dmy(V2_START_DAY)}` };
  if (p?.latest?.d && p.latest.d < today) return { he: `נעילת היום (${dmy(today)}) ממתינה לריצת הבוקר`, en: `Today's seal (${dmy(today)}) waits for the morning run` };
  return { he: "ממתין לנעילה היומית הראשונה", en: "Waiting for the first daily seal" };
}

// ── The Genesis Lock (the owner, 29.11): before the first sealed day the seal card is the genesis card — the hourly
// sentinel's live word, how many records failed the server's recomputation (0 on an empty book, and a NO_LOCK day
// counts as sealed, never as edited), the countdown to the morning run that writes the next seal, and a one-shot
// browser alert. After the first seal and until the first grade, the card says when the first envelope opens.
export const GENESIS = Object.freeze({
  title: "נעילת בראשית",
  tag: "Genesis Lock",
  next: "הריצה שכותבת את הנעילה הקרובה מתוזמנת בעוד",
  late: "GitHub מתחיל אותה לעיתים באיחור של כמה שעות, והנעילה נכתבת כשהיא מסתיימת.",
  due: "ריצת הבוקר מתוזמנת ל־07:37 ועדיין לא הסתיימה. GitHub מתחיל אותה לעיתים באיחור של כמה שעות, והנעילה נכתבת כשהיא מסתיימת.",
  facts: ["כל יום נקשר ליום שלפניו; שינוי בדיעבד שובר את השרשרת", "השורש, החתימה והעיגון בביטקוין מופיעים כאן ברגע שהנעילה נכתבת"],
  notifySeal: "התראה ברגע שספר ההוכחות ננעל",
  notifyGrade: "התראה ברגע שהמעטפה הראשונה נפתחת",
  notifyNote: "נשמרת רק כתובת ההתראה של הדפדפן, בלי שם, מייל או מספר. היא משמשת פעם אחת ונמחקת.",
});
// The existing radar's morning run is scheduled at 05:37 UTC (.github/workflows/trend-radar.yml) and V2 seals right after it.
export const RUN_UTC = "05:37";
const nextDay = (d) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const runAt = (d) => Date.parse(`${d}T${RUN_UTC}:00Z`);
/** When the next seal is written: { state: "countdown", at, d } before the scheduled run, or { state: "due", at, d }
 *  once today's run time passed with no seal for today yet. Never before V2's first day. */
export function nextLock(now = Date.now(), latestDay = null) {
  const today = israelDay(now);
  let d = today < V2_START_DAY ? V2_START_DAY : today;
  if (latestDay && latestDay >= d) d = nextDay(latestDay);
  if (d === today && now >= runAt(d)) return { state: "due", at: runAt(d), d };
  while (now >= runAt(d)) d = nextDay(d);
  return { state: "countdown", at: runAt(d), d };
}
/** h:mm:ss until `at` (null once it passed). */
export function countdown(at, now = Date.now()) {
  const s = Math.floor((at - now) / 1000);
  if (!(s >= 0)) return null;
  const pad = (n) => String(n).padStart(2, "0");
  const days = Math.floor(s / 86_400);
  const hms = `${pad(Math.floor((s % 86_400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return days ? `${days}d ${hms}` : hms;
}
/** The time of an instant in Israel (HH:MM). */
export const ilTime = (at) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(at));
/** The card's live line from the pulse: the sentinel's last word (fresh within 2 hours) and the tampered count. */
export function liveLine(p, now = Date.now()) {
  const w = p?.watch;
  const at = Date.parse(String(w?.at || ""));
  const fresh = Number.isFinite(at) && now - at <= 2 * 3_600_000;
  const tampered = Number.isFinite(Number(p?.tampered)) ? Number(p.tampered) : null;
  if (fresh && w.ok === true && tampered === 0) return { ok: true, he: "מערכת חיה · 0 רשומות ערוכות בדיעבד", en: "System live · 0 records edited after the fact", at };
  if (Number.isFinite(at)) return { ok: false, he: `השומר השעתי: הבדיקה האחרונה ב־${ilTime(at)}${w.ok === true ? "" : ", עם ממצא שנבדק"}`, en: `Hourly sentinel: last check at ${ilTime(at)}`, at };
  return { ok: false, he: "השומר השעתי עוד לא דיווח", en: "The hourly sentinel has not reported yet", at: null };
}
/** Which genesis card to show: "seal" before the first sealed day, "grade" after it and before the first grade. */
export function genesisOf(p) {
  if (!p || typeof p !== "object") return null;
  if (!(Number(p.sealedDays) > 0)) return "seal";
  return p.graded === true ? null : "grade";
}
/** A NO_LOCK day said plainly. */
export const noLockText = (code) => (code === "stale_input" ? "NO-LOCK (קלט לא עדכני)" : "NO-LOCK (קלט חלקי)");

/** A 64-character hash in eight groups of eight (left to right); placeholders before the first seal. */
export function hashGroups(h) {
  return /^[0-9a-f]{64}$/.test(String(h || "")) ? h.match(/.{8}/g) : Array.from({ length: 8 }, () => null);
}

/** A day (YYYY-MM-DD) as d.m.yyyy. */
export const dmy = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}` : "");

/** The existing radar's sealed envelopes from its public board: what kind of call, when it was sealed, day N
 *  of 14, the measured change in orders since the seal, the day it opens. Never what is inside. */
const BOOK = { early: "קביעה מוקדמת", fresh: "מוצר חדש", kinds: "סוג חדש" };
export function envelopeLines(board, max = 4) {
  const day = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? d : null);
  const num = (x) => (Number.isFinite(Number(x)) && x !== null && x !== "" ? Number(x) : null);
  return (Array.isArray(board?.envelopes) ? board.envelopes : [])
    .filter((e) => e && BOOK[e.book] && day(e.sealed))
    .slice(0, max)
    .map((e) => ({ kind: BOOK[e.book], sealed: e.sealed, due: day(e.due), dayN: num(e.dayN), change: num(e.change), similar: num(e.similar), countries: num(e.countries), measured: num(e.measured) }));
}

/** The envelope with the biggest measured change since its seal (the home's frosted card), or null. */
export function hottestEnvelope(board) {
  const all = envelopeLines(board, 60).filter((e) => e.change !== null && e.dayN !== null);
  return all.length ? all.reduce((a, b) => (b.change > a.change ? b : a)) : null;
}

/** Every open envelope with a measured change, counted, with the median change (the hottest is one of them; the
 *  card shows the whole picture beside it — 1.12, an outside audit: "the home shows only the best of six"). */
export function envelopeSummary(board) {
  const xs = envelopeLines(board, 60).filter((e) => e.change !== null && e.dayN !== null).map((e) => e.change).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2;
  return { count: xs.length, median: Math.round(mid * 10) / 10, below: xs.filter((x) => x < 0).length };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The home's first paint (written into dist/index.html by the build): the same words a person reads, for
 *  readers and AI engines that do not run the app. Never a number that is not in the constants above. */
export function homeStaticMain() {
  const plan = (p) => `<li><strong>${esc(p.name)}</strong> · ${p.m > 0 ? `${esc(ils(p.m))} לחודש או ${esc(ils(p.y))} לשנה` : esc(ils(0))} · ${esc(p.gets.join(" · "))}</li>`;
  return `<main>
          <h1>${esc(HOME.title)}</h1>
          <p>כתבו שם של מוצר או הדביקו קישור מכל חנות ומכל אפליקציה, וקבלו תוך שניות סימון ירוק, צהוב או אדום: כמה מוכרים כבר מוכרים אותו.</p>
          <ul>${ROUTES.map((r) => `<li><a href="${esc(r.to)}">${esc(r.he)}</a> · ${esc(r.lineHe)}</li>`).join("")}</ul>
          <h2>${esc(HOME.how)}</h2>
          <p>${esc(HOME.lead)} ${esc(HOME.sentence)} ${esc(HOME.graded)}</p>
          <ul>
            <li><a href="/magic">בדיקת שוק ומחיר אמת</a>: כמה מוכרים כבר יש, והאם המבצע אמיתי לפי רישום המחירים של הרדאר.</li>
            <li><a href="/magic#smart-link">קישור חכם ליוצרים</a>: קישור קצר likelink.ai/k/… שמעביר בדיוק לקישור השותפים שלכם.</li>
            <li><a href="/api-keys">API &amp; MCP Keys</a>: מפתח חינמי מיידי, 50 בקשות ביום, ושרת MCP לסוכני AI.</li>
          </ul>
          <nav aria-label="ניווט ראשי">
            <a href="/v2-account">החשבון והמסלולים</a> · <a href="/v2">ספר החתימות ואימות בדפדפן</a> · <a href="/radar">הרדאר</a> · <a href="/shop">ההמלצות של היוצרים</a> · <a href="/magic">כפתור הקסם</a> · <a href="/api-keys">מפתח API ושרת MCP לסוכני AI</a> · <a href="/join">פתיחת סטודיו</a>
          </nav>
          <noscript>
            <p>ספר החתימות המלא, עם האימות בדפדפן, בכתובת <a href="/v2">/v2</a>; הקובץ הקריא למכונות: <a href="/.well-known/likelink-proof.json">/.well-known/likelink-proof.json</a>.</p>
          </noscript>
        </main>`;
}

/** The home's structured data (schema.org): the radar as an application with its plans in shekels, and the sealed
 *  ledger as a dataset. Facts only: what it does, how it is checked, where the graded results are; never how a
 *  pick is made, never a number a graded proof page does not carry. */
export function homeJsonLd() {
  const org = { "@type": "Organization", "@id": `${SITE}/#org`, name: "LikeLink", url: `${SITE}/` };
  const offer = (name, price, period) => ({ "@type": "Offer", name, price: String(price), priceCurrency: "ILS", ...(period ? { priceSpecification: { "@type": "UnitPriceSpecification", price: String(price), priceCurrency: "ILS", billingDuration: period, unitText: period === "P1M" ? "חודש" : "שנה" } } : {}) });
  return {
    "@context": "https://schema.org",
    "@graph": [
      org,
      {
        "@type": "SoftwareApplication", "@id": `${SITE}/#radar`, name: "LikeLink Radar V2", applicationCategory: "BusinessApplication", operatingSystem: "Web", url: `${SITE}/`, inLanguage: ["he", "en"], publisher: { "@id": `${SITE}/#org` },
        description: `${HOME.lead} ${HOME.sentence} ${HOME.graded}`,
        // The paid plans are open (the owner, 25.12: "תפתח לי את התשלומים באתר עכשיו"), so the data names their prices.
        offers: [offer("Free", 0), offer("Pro · חודשי", HOME_PLANS.pro.m, "P1M"), offer("Pro · שנתי", HOME_PLANS.pro.y, "P1Y"), offer("Business · חודשי", HOME_PLANS.biz.m, "P1M"), offer("Business · שנתי", HOME_PLANS.biz.y, "P1Y")],
      },
      {
        "@type": "Dataset", "@id": `${SITE}/#ledger`, name: "LikeLink Radar V2 · ספר התחזיות החתום", url: `${SITE}/v2`, creator: { "@id": `${SITE}/#org` }, isAccessibleForFree: true, inLanguage: "he", temporalCoverage: `${V2_START_DAY}/..`,
        description: "כל יום: טביעת אצבע SHA-256 של כל גיליון תחזיות, שורש יומי שנקשר ליום שלפניו, חתימה דיגיטלית Ed25519 ועיגון בביטקוין דרך OpenTimestamps. הציונים של כל תחזית (7, 14 ו־30 ימים) מתפרסמים בדפי ההוכחה, גם ההחטאות, מול דירוג פשוט והגרלה.",
        measurementTechnique: ["SHA-256 hash chain", "Ed25519 signature", "OpenTimestamps (Bitcoin)"],
        distribution: [
          { "@type": "DataDownload", encodingFormat: "application/atom+xml", contentUrl: `${SITE}/api/v2/feed.xml` },
          { "@type": "DataDownload", encodingFormat: "application/xml", contentUrl: `${SITE}/sitemap-v2.xml` },
        ],
      },
    ],
  };
}

const ldTag = () => `<script type="application/ld+json" id="likelink-jsonld">${JSON.stringify(homeJsonLd()).replace(/</g, "\\u003c")}</script>`;
/** The home's HTML: the shell with its <main> replaced by the home's own first paint and its structured data. */
export const withHomeMain = (html) => {
  const s = String(html).replace(/<main>[\s\S]*?<\/main>/, homeStaticMain());
  return s.includes('id="likelink-jsonld"') ? s.replace(/<script type="application\/ld\+json" id="likelink-jsonld">[\s\S]*?<\/script>/, ldTag()) : s.replace("</head>", `${ldTag()}\n</head>`);
};
