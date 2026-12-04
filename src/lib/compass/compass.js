// 🧭 The Deal Compass & Scenario Time Machine (מצפן העסקה ומכונת התרחישים) — the owner, 1.12: trend tools stop at
// *what* is trending; the radar adds timing, protection before entering, and the first move for the next 24 hours, in
// one click for each role. Pure: the page passes an item's own measured signals; nothing here is fetched or invented.
//
// Two things are kept apart, always: the LOCK (what the radar sealed in advance and Bitcoin timestamped: the day, the
// grading day, the measured change since) and the GUIDANCE (this module: a stage read from the item's measured signals,
// then fixed, reviewed playbooks per role and per kind of product). Every guidance line is framed as a possible scenario
// or a decision point, never as an outcome; the only numbers shown are the item's own measurements and the fixed time
// windows of the playbook (24 h, 48–72 h). Public copy follows the owner's rule: positive wording only.

export const PERSONAS = Object.freeze([
  Object.freeze({ id: "seller", he: "בעלי חנויות וסוחרים", short: "סוחרים", en: "Store owners & sellers" }),
  Object.freeze({ id: "creator", he: "משפיענים ויוצרי תוכן", short: "משפיענים", en: "Creators & influencers" }),
  Object.freeze({ id: "shopper", he: "קונים חכמים", short: "קונים", en: "Smart shoppers" }),
]);
export const PERSONA_KEY = "ll.compass.persona";
const IDS = new Set(PERSONAS.map((p) => p.id));

/** The saved role (localStorage-like store; a broken or blocked store reads as the first role). */
export function readPersona(store = null) {
  try { const v = store?.getItem?.(PERSONA_KEY); return IDS.has(v) ? v : PERSONAS[0].id; } catch { return PERSONAS[0].id; }
}
/** Save the role; returns the role kept (an unknown id keeps the first role). */
export function writePersona(store = null, id) {
  const v = IDS.has(id) ? id : PERSONAS[0].id;
  try { store?.setItem?.(PERSONA_KEY, v); } catch { /* a private window: the choice lives for this page */ }
  return v;
}

export const STAGES = Object.freeze({
  early: Object.freeze({ he: "הצתה מוקדמת", en: "Early ignition", step: 1 }),
  active: Object.freeze({ he: "תאוצה פעילה", en: "Active acceleration", step: 2 }),
  peak: Object.freeze({ he: "שיא ותחרות גבוהה", en: "Peak & high competition", step: 3 }),
  measuring: Object.freeze({ he: "המדידה בדרך", en: "Measuring", step: 0 }),
});

const num = (x) => (x === null || x === undefined || x === "" ? null : Number.isFinite(Number(x)) ? Number(x) : null);
// Signed numbers and ranges read left to right inside Hebrew (U+2066 … U+2069), like the radar's cards (radarCore.js).
const LTR = (x) => `\u2066${x}\u2069`;
const signed = (n) => LTR(`${n > 0 ? "+" : ""}${n}%`);
const heNum = (n) => Number(n).toLocaleString("he-IL");

/**
 * The item's own signals, from any radar item: a sealed envelope (radarGate.envelopesOf: pace, change, similar,
 * countries of measured, dayN, sealed, due, area), a concept card (stage, weekly growth, similar listings) or a new
 * product (weekPct, similar). Unknown fields stay null; nothing is filled in.
 */
export function signalsOf(item = {}, kind = "envelope") {
  if (kind === "concept") {
    return { kind, stage: item.stage || null, pace: num(item.weekPct ?? item.today?.weekPct), change: null, similar: num(item.market?.similar) ?? num(item.listings) ?? num(item.today?.listings), countries: num(item.worldGap?.searched), measured: num(item.worldGap?.answered), dayN: null, sealed: item.since || null, due: null, area: item.category || null };
  }
  if (kind === "find") {
    return { kind, stage: null, pace: num(item.weekPct), change: null, similar: num(item.check?.similar ?? item.similar), countries: num(item.world?.searched), measured: num(item.world?.answered), dayN: null, sealed: item.called || null, due: item.due || null, area: item.category || null };
  }
  return { kind: "envelope", stage: null, pace: num(item.pace), change: num(item.change), similar: num(item.similar), countries: num(item.countries), measured: num(item.measured), dayN: num(item.dayN), sealed: item.sealed || null, due: item.due || null, area: item.area || null, book: item.book || null };
}

/** The wave's stage from the measured signals only, with the measurements it rests on. */
export function waveStage(s = {}) {
  const basis = [];
  if (s.pace !== null && s.pace !== undefined) {
    // The pace an envelope carries is the one read on its seal day; a kind's or a checked item's is its latest week.
    basis.push(s.kind === "envelope"
      ? { k: "pace", he: `קצב ביום החתימה: ${signed(s.pace)} בשבוע`, en: `Pace on the seal day: ${signed(s.pace)} a week` }
      : { k: "pace", he: `קצב ההזמנות: ${signed(s.pace)} בשבוע`, en: `Order pace: ${signed(s.pace)} a week` });
  }
  if (s.change !== null && s.change !== undefined) basis.push({ k: "change", he: `ההזמנות מאז החתימה: ${signed(s.change)}`, en: `Orders since the seal: ${signed(s.change)}` });
  if (s.similar !== null && s.similar !== undefined) basis.push({ k: "similar", he: `${heNum(s.similar)} מודעות דומות בעולם`, en: `${Number(s.similar).toLocaleString("en-US")} similar listings worldwide` });
  if (s.countries !== null && s.countries !== undefined && s.measured) basis.push({ k: "countries", he: `מחפשים ב־${s.countries} מתוך ${s.measured} מדינות`, en: `Searched in ${s.countries} of ${s.measured} countries` });
  if (s.dayN) basis.push({ k: "age", he: `יום ${s.dayN} מתוך 14 מאז החתימה`, en: `Day ${s.dayN} of 14 since the seal` });
  let id;
  if (s.stage) {
    id = s.stage === "EMERGING" ? "early" : s.stage === "RISING" ? "active" : ["PEAK", "STEADY", "COOLING"].includes(s.stage) ? "peak" : "measuring";
  } else if (s.pace === null && s.change === null) {
    id = "measuring";
  } else if ((s.change !== null && s.change < 0) || (s.pace !== null && s.pace < 0) || (s.similar !== null && s.similar > 2000) || (s.countries !== null && s.measured && s.countries * 2 >= s.measured)) {
    id = "peak";
  } else if (s.pace !== null && s.pace >= 40 && (s.dayN === null || s.dayN <= 7) && (s.similar === null || s.similar <= 2000)) {
    id = "early";
  } else {
    id = "active";
  }
  return { id, ...STAGES[id], basis };
}

/** The product family a playbook speaks to, from the item's shop area (radarAreas.js keys) or its kind. */
export function familyOf(area = "") {
  const a = String(area || "").toLowerCase();
  if (/ring|earring|necklace|bracelet|jewel|watch|pendant/.test(a)) return "jewelry";
  if (/shoe|bag|hat|scarf|belt|sunglass|cloth|dress|fashion|women|men|style|socks|tank/.test(a)) return "fashion";
  if (/tech|gadget|phone|earbud|smartwatch|car|projector|electr/.test(a)) return "tech";
  if (/kid|toy|baby|squishy|child/.test(a)) return "kids";
  if (/home|kitchen|storage|lamp|pet|garden|decor/.test(a)) return "home";
  if (/beauty|hair|makeup|skin|nail/.test(a)) return "beauty";
  return "general";
}

// ── The playbooks (fixed, reviewed text; positive wording only) ──
const TIMING = {
  early: {
    seller: "החלון הכי רחב: זה הזמן להזמין דוגמה ולבדוק ספק, לפני שהמתחרים מגיעים.",
    creator: "זה הזמן לזווית הראשונה: מי שמראה ראשון בונה את הסיפור.",
    shopper: "השלב השקט של המוצר: זמן טוב לבדוק ולהשוות בנחת.",
  },
  active: {
    seller: "הביקוש עולה עכשיו: מלאי קטן ומבחן מהיר עדיפים על הזמנה גדולה.",
    creator: "התאוצה פעילה: סרטון השבוע תופס את הגל באמצע העלייה.",
    shopper: "הביקוש עולה: כדאי לבדוק מלאי וזמני משלוח לפני שהם מתארכים.",
  },
  peak: {
    seller: "התחרות גבוהה: נכנסים רק עם בידול ברור בחבילה, בצילום או בשירות.",
    creator: "הנושא מוכר: זווית חדשה ומפתיעה עדיפה על סקירה רגילה.",
    shopper: "השוק מלא בהיצע: זה הזמן להשוות מוכרים ולבחור לפי איכות.",
  },
  measuring: {
    seller: "המדידה בדרך: שומרים את המוצר ברשימה ובודקים שוב אחרי הקריאה הבאה.",
    creator: "המדידה בדרך: מכינים רעיון לסרטון ומחכים לקריאה הבאה של הרדאר.",
    shopper: "המדידה בדרך: שומרים את המוצר ובודקים את המחיר שוב בקרוב.",
  },
};

const SHIELD_BASE = {
  seller: { risk: "גל חיקויים", why: "מוצר שרץ מושך מוכרים נוספים תוך ימים.", fix: "בונים בידול מהיום הראשון: חבילה משלכם, צילום משלכם ומשלוח מהיר." },
  creator: { risk: "זווית שחוקה", why: "סקירה שנראית כמו של כולם נבלעת בפיד.", fix: "פותחים בבעיה אמיתית שהמוצר פותר, כבר בשתי השניות הראשונות." },
  shopper: { risk: "מחיר 'לפני' מנופח", why: "מחיר 'לפני' של מוכר הוא טענה שלו בלבד.", fix: "בודקים את היסטוריית המחיר בכפתור הקסם לפני הקנייה." },
};
const SHIELD_SELLER_MARGIN = { risk: "מרווח שנשחק", why: "עלות ספק, משלוח ועמלות מצטברות מהר.", fix: "קובעים מחיר מכירה שמכסה את כל העלויות לפני ההזמנה הראשונה." };
const SHIELD_FAMILY = {
  seller: {
    fashion: { risk: "מידות והחזרות", why: "מידה שגויה היא החזרה יקרה.", fix: "טבלת מידות מדויקת ודוגמה בשתי מידות לפני מלאי." },
    jewelry: { risk: "צבע וציפוי", why: "ציפוי משתנה בין משלוחים.", fix: "דוגמה פיזית ובדיקת ציפוי לפני מלאי." },
    tech: { risk: "תקינה ובטיחות", why: "מוצר חשמלי נבחן בתקן הישראלי.", fix: "בדיקת תקע, מתח 230V ותקן לפני מכירה." },
    kids: { risk: "בטיחות ילדים", why: "חלקים קטנים וחומרים נבדקים בקפידה.", fix: "תו תקן ובדיקת חלקים קטנים מול הספק." },
    home: { risk: "נפח ומשלוח", why: "מוצר נפחי מייקר את המשלוח.", fix: "בודקים משקל ונפח לפני שמתמחרים משלוח." },
    beauty: { risk: "רכיבים ותוקף", why: "רכיבים ותאריך תפוגה הם תנאי למכירה.", fix: "רשימת רכיבים ותאריך תפוגה מהספק, בכתב." },
    general: SHIELD_SELLER_MARGIN,
  },
  creator: {
    fashion: { risk: "התאמה על הגוף", why: "צילום על קולב מסתיר את הגזרה.", fix: "מצלמים על גוף אמיתי, באור יום." },
    jewelry: { risk: "ברק אמיתי", why: "פילטר מגזים את הברק ומאבד אמון.", fix: "צילום מקרוב באור טבעי, ממספר זוויות." },
    tech: { risk: "הדגמה שעובדת", why: "חיתוכים מהירים מעוררים חשד.", fix: "הדגמה רציפה בטייק אחד, מההדלקה עד התוצאה." },
    kids: { risk: "שימוש בטוח", why: "הורים בודקים בטיחות לפני הכול.", fix: "מראים את הגיל המתאים ואת השימוש הנכון." },
    home: { risk: "לפני ואחרי", why: "מוצר לבית נמכר דרך שינוי שרואים.", fix: "צילום לפני ואחרי באותה זווית ובאותו אור." },
    beauty: { risk: "תוצאה אמיתית", why: "קהל היופי מזהה עריכה בשנייה.", fix: "צילום באור יום, בצבעים הטבעיים, עם תוצאה רציפה." },
    general: { risk: "אמינות", why: "הקהל מזהה פרסום מוסתר.", fix: "#פרסומת וקישור שותפים בגלוי, ושימוש אמיתי מול המצלמה." },
  },
  shopper: {
    fashion: { risk: "מידה", why: "מידות של מוכרים מחו״ל שונות לעיתים מהמידות בארץ.", fix: "משווים את טבלת המידות לבגד שכבר יש בבית." },
    jewelry: { risk: "חומר", why: "\"כסף\" ו\"זהב\" בכותרת הם טענה של המוכר.", fix: "בודקים בתמונות קונים ובביקורות איך המוצר נראה אחרי זמן." },
    tech: { risk: "תקע ומתח", why: "מוצרים חשמליים מגיעים עם תקעים שונים.", fix: "בודקים סוג תקע ומתח 230V לפני הקנייה." },
    kids: { risk: "גיל ובטיחות", why: "ההתאמה לגיל קובעת את הבטיחות.", fix: "בודקים את הגיל המומלץ ותו התקן בעמוד המוצר." },
    home: { risk: "מידות אמיתיות", why: "תמונות מוכר מגדילות את המוצר.", fix: "בודקים את המידות בסנטימטרים מול המקום בבית." },
    beauty: { risk: "רכיבים", why: "עור רגיש מגיב לרכיבים מסוימים.", fix: "קוראים את רשימת הרכיבים לפני הקנייה." },
    general: { risk: "איכות", why: "תמונות מוכר מוחמאות.", fix: "קוראים ביקורות עם תמונות קונים ובודקים את דירוג המוכר." },
  },
};

const SCENARIOS = [
  { id: "fast", he: "האצה מהירה", en: "Fast acceleration", rule: {
    seller: "מגדילים מלאי בהדרגה, רק אחרי מכירות אמיתיות.",
    creator: "מעלים סרטון המשך תוך 48 שעות, כל עוד הגל עולה.",
    shopper: "קונים מוקדם, לפני שהמלאי והמחיר זזים.",
  } },
  { id: "steady", he: "התקדמות רגועה", en: "Steady progress", rule: {
    seller: "מחזיקים מלאי קטן ובודקים זווית שיווק נוספת.",
    creator: "בונים סדרה קצרה של שלושה סרטונים סביב שימוש אחד.",
    shopper: "עוקבים אחרי המחיר וקונים בנקודה נוחה.",
  } },
  { id: "copycats", he: "גל חיקויים ורוויה", en: "Copycat wave & saturation", rule: {
    seller: "עוברים לבידול, או מסיימים בנקיון עם המלאי הקיים.",
    creator: "עוברים לזווית השוואה, או למוצר הבא של הרדאר.",
    shopper: "בוחרים לפי איכות ומוכר מוכח; המחירים בדרך כלל יורדים בשלב הזה.",
  } },
];

const AFTER = {
  seller: { push: "הוספות לעגלה ומכירות חוזרות ב־\u206648–72\u2069 השעות הראשונות: מגדילים בזהירות.", pivot: "עלות לקליק עולה וההמרות נשארות נמוכות, או מוכרים חדשים מורידים מחיר: משנים הצעה או יוצאים בנקיון." },
  creator: { push: "צפייה מלאה גבוהה ושיתופים ב־\u206648–72\u2069 השעות הראשונות: ממשיכים לסרטון המשך.", pivot: "הצפיות נעצרות אחרי השנייה הראשונה: מחליפים פתיח, או עוברים לזווית אחרת." },
  shopper: { push: "המחיר יציב והמוכר שולח מהר ב־\u206648–72\u2069 השעות האלה: זו נקודה טובה לקנות.", pivot: "המחיר קופץ או זמן המשלוח מתארך: משווים מוכר אחר." },
};

const PLAYBOOK = {
  seller: { title: "הצעה וחבילה", step: "מזמינים היום דוגמה אחת, ובונים חבילה: המוצר עם אביזר משלים במחיר אחד, וצילום משלכם." },
  creator: { title: "זווית ויראלית", step: "מצלמים היום סרטון של 15 שניות: פתיח עם הבעיה, הדגמה אחת רציפה, וסיום עם #פרסומת וקישור שותפים." },
  shopper: { title: "צ'קליסט קנייה חכמה", step: "לפני שקונים: היסטוריית מחיר בכפתור הקסם, דירוג המוכר, תמונות קונים וזמן המשלוח לכתובת שלך." },
};

/** The whole brief for one item and one role. */
export function compassFor(item = {}, persona = "seller", { kind = "envelope" } = {}) {
  const role = IDS.has(persona) ? persona : PERSONAS[0].id;
  const s = signalsOf(item, kind);
  const stage = waveStage(s);
  const family = familyOf(s.area);
  const shield = role === "seller"
    ? [SHIELD_BASE.seller, family === "general" ? SHIELD_SELLER_MARGIN : SHIELD_FAMILY.seller[family]]
    : [SHIELD_BASE[role], SHIELD_FAMILY[role][family]];
  return {
    persona: role,
    lock: { sealed: s.sealed, due: s.due, dayN: s.dayN, change: s.change, kind: s.kind, book: s.book || null },
    stage: { ...stage, insight: TIMING[stage.id][role] },
    shield,
    scenarios: SCENARIOS.map((x) => ({ id: x.id, he: x.he, en: x.en, rule: x.rule[role] })),
    after: AFTER[role],
    playbook: PLAYBOOK[role],
    family,
  };
}

/** Every public Hebrew line this module can show (for the language and honesty tests). */
export function allLines() {
  const out = [];
  for (const p of PERSONAS) out.push(p.he);
  for (const s of Object.values(STAGES)) out.push(s.he);
  for (const t of Object.values(TIMING)) out.push(...Object.values(t));
  for (const v of Object.values(SHIELD_BASE)) out.push(v.risk, v.why, v.fix);
  out.push(SHIELD_SELLER_MARGIN.risk, SHIELD_SELLER_MARGIN.why, SHIELD_SELLER_MARGIN.fix);
  for (const fam of Object.values(SHIELD_FAMILY)) for (const v of Object.values(fam)) out.push(v.risk, v.why, v.fix);
  for (const sc of SCENARIOS) out.push(sc.he, ...Object.values(sc.rule));
  for (const a of Object.values(AFTER)) out.push(a.push, a.pivot);
  for (const b of Object.values(PLAYBOOK)) out.push(b.title, b.step);
  return out;
}
