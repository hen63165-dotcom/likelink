/**
 * The trust page in plain Hebrew (the owner, 6.12: "מה זה אומר לא זכאי לפרסום? תסביר" over a screen that said
 * "CHECK_REQUIRED — Add an affiliate disclosure to the product description · affiliate_disclosure").
 *
 * Display only: the engine (src/lib/cloud/trustVerification.js) keeps its codes and its decisions; this module
 * turns each code into what a creator understands — what was found and what to do — and nothing here changes a
 * result. An unknown code gets the general line, never an invented reason.
 */

export const STATE_HE = {
  VERIFIED: "עבר את כל הבדיקות",
  CHECK_REQUIRED: "דרוש תיקון",
  REJECTED: "נעצר בבדיקה",
  EXPIRED: "הבדיקה ישנה, כדאי לבדוק שוב",
  SUSPENDED: "בבדיקה ידנית",
  SOURCE_UNAVAILABLE: "החנות לא ענתה, כדאי לנסות שוב",
};

export const STAGE_HE = {
  destination_url: "כתובת הקישור",
  domain_identity: "האתר שהקישור פותח",
  redirect_safety: "מבנה הקישור",
  product_identity: "פרטי המוצר",
  suspicious_url: "בטיחות הקישור",
  policy_violation: "ניסוח המוצר",
  misleading_content: "תיאור המוצר",
  ownership: "בעלות על המוצר",
  attribution: "שיוך לחנות",
  affiliate_disclosure: "שורת הגילוי הנאות",
};

/** What was found, per reason or issue code. */
const REASON_HE = {
  empty_url: "חסר קישור למוצר",
  invalid_url_format: "הקישור בפורמט שגוי",
  non_http_scheme: "הקישור צריך להתחיל ב־https",
  missing_hostname: "בקישור חסר שם אתר",
  suspicious_url_pattern: "הקישור מכיל קוד שהמערכת חוסמת",
  url_shortener_blocked: "קישור מקוצר של שירות כללי",
  unparseable_url: "את הקישור אי אפשר לקרוא",
  domain_not_in_allowlist: "האתר שהקישור פותח עוד מחוץ לרשימת תוכניות השותפים המוכרות",
  excessive_query_params: "בקישור יש הרבה פרמטרים של מעקב",
  no_product: "המוצר חסר",
  missing_or_invalid_id: "למוצר חסר מזהה",
  missing_or_invalid_title: "למוצר חסר שם",
  missing_price: "למוצר חסר מחיר",
  invalid_price_type: "המחיר בפורמט שגוי",
  missing_affiliate_url: "חסר קישור שותפים",
  policy_violation_detected: "בניסוח יש מילים שהאתר חוסם, כמו \"לזמן מוגבל\" או \"100% בטוח\"",
  bare_call_to_action: "התיאור הוא רק קריאה ללחוץ",
  no_actor: "צריך להתחבר לסטודיו",
  no_owner_on_product: "המוצר עוד מחוץ לחנות שלך",
  ownership_mismatch: "המוצר שייך לחנות אחרת",
  no_marketerId: "המוצר עוד מחוץ לחנות שלך",
  marketer_not_found: "החנות שהמוצר משויך אליה חסרה",
  hasDisclosure: "בתיאור המוצר חסרה שורת הגילוי הנאות",
};

/** What to do, per stage (the engine's own repairActionFor, said in Hebrew). */
const FIX_HE = {
  destination_url: "להדביק שוב את הקישור המלא מתוכנית השותפים, שמתחיל ב־https.",
  domain_identity: "להשתמש בקישור מתוכנית שותפים מוכרת (למשל אליאקספרס או אמזון), או לפנות אלינו לבדיקה ידנית של האתר.",
  redirect_safety: "להדביק קישור נקי יותר, עם פחות פרמטרים של מעקב.",
  product_identity: "להשלים למוצר שם, מחיר וקישור שותפים.",
  suspicious_url: "להדביק את הקישור הישיר מתוכנית השותפים.",
  policy_violation: "להסיר מהשם ומהתיאור מילים כמו \"לזמן מוגבל\", \"100% בטוח\" או \"לחצו כאן\".",
  misleading_content: "לכתוב בתיאור מה המוצר עושה וממה הוא עשוי, במשפט עובדתי.",
  ownership: "להוסיף את המוצר מהחנות שלך, מהחשבון שאיתו נכנסת.",
  attribution: "להוסיף את המוצר מהחנות שלך, מהחשבון שאיתו נכנסת.",
  affiliate_disclosure: "להוסיף לתיאור המוצר את השורה ⁦#פרסומת · קישור שותפים⁩. זו דרישה של החוק ושל הרשתות כשמקבלים עמלה.",
};

const GENERAL_FIX = "לפתוח את המוצר, לתקן את מה שסומן, ולהריץ בדיקה חוזרת.";

function codesOf(detail) {
  const r = detail?.reason;
  if (Array.isArray(r)) return r.map((x) => (typeof x === "string" ? x : x?.code || x?.rule || x?.type)).filter(Boolean);
  if (typeof r === "string" && r) return [r];
  if (detail?.stage === "affiliate_disclosure") return ["hasDisclosure"];
  return [];
}

/**
 * One row of the report in Hebrew: { where, found, fix }.
 * `where` names the check, `found` says what it found (one line), `fix` what to do.
 */
export function trustRowHe(detail) {
  const stage = String(detail?.stage || "");
  const found = codesOf(detail).map((c) => REASON_HE[c]).filter(Boolean);
  return {
    where: STAGE_HE[stage] || "בדיקה",
    found: found.length ? found.join(" · ") : (STATE_HE[detail?.status] || "נמצא משהו לתקן"),
    fix: FIX_HE[stage] || GENERAL_FIX,
  };
}

/** The product's line: what its state means for the buyer feed. */
export function trustSummaryHe(record, eligible) {
  if (!record) return "";
  if (eligible) return "מוכן לפיד הקונים";
  const n = (record.failures || []).length;
  if (n <= 1) return "תיקון אחד ונכנס לפיד הקונים";
  return `${n} תיקונים ונכנס לפיד הקונים`;
}
