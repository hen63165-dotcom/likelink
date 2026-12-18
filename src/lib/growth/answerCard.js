// The answer card (the owner, 14.12, a drawing of the target answer: a stage, the quality of the evidence, one
// sentence, and three buttons — history, proofs, follow — "and the same answer as data for an outside system
// that holds your key"). Pure, and ONE source for both: the magic page draws `answerCard(...)` and the API sends
// `publicAnswer(...)` of the very same object, so the site and a key holder can never read two conclusions.
//
// It adds no threshold and no score:
//   - the conclusion is oneAnswer's (oneAnswer.js), unchanged;
//   - "evidence coverage" is a COUNT: how many of the five measurements behind the answer were measured for this
//     item now. It is said as "3 of 5", never as a grade, because nothing here measures how good the evidence is;
//   - the stage is the radar's own stage of the item's KIND, and only when the radar measured that kind
//     (radarBoard.js radarForItem). An unmeasured stage is said as on its way, never guessed.

import { oneAnswer, demandState } from "./oneAnswer.js";
import { lifecycleView, LIFECYCLE } from "../keys/commercial.js";
import { adviceRecordLine } from "./adviceRecord.js";

const LIFECYCLE_MIN = { readings: LIFECYCLE.minReadings, span: LIFECYCLE.minSpan };

export const ANSWER = Object.freeze({ version: "answer-1", roles: Object.freeze(["buy", "sell", "create", "import", "agent"]) });

const PRICE_READ = new Set(["REAL_LOW", "LOWER", "RAISED", "HIGHER", "SAME", "DROPPED"]);
const MARKET_UNREAD = new Set(["MEASURING", "OTHER_KIND"]);

/** The five measurements behind an answer, each measured or on its way (pure; a missing reading is never a zero). */
export function evidenceCoverage({ deal = null, hype = null, weekPct = null } = {}) {
  const marketRead = Boolean(hype) && !MARKET_UNREAD.has(hype.level);
  const demand = demandState(hype, weekPct);
  const parts = [
    { id: "price_record", he: "מחיר מול הרישום היומי של הרדאר", en: "price against the radar's daily record", measured: PRICE_READ.has(deal?.state) },
    { id: "results", he: "מספר תוצאות החיפוש לשם", en: "search results for the name", measured: marketRead && Number.isFinite(hype.listings) },
    { id: "search_signs", he: "סימני החיפוש בגוגל בארה״ב", en: "Google US search signs", measured: marketRead && Array.isArray(hype.buzz) },
    { id: "demand", he: "הזמנות של המוצר עצמו", en: "the item's own orders", measured: demand === "BUYERS" || demand === "FEW" || demand === "ZERO" || demand === "FOLLOWED" },
    { id: "direction", he: "כיוון ההזמנות בשבוע", en: "weekly order direction", measured: Number.isFinite(weekPct) },
  ];
  const measured = parts.filter((p) => p.measured).length;
  return { measured, of: parts.length, parts, he: `כיסוי הראיות: ${measured} מתוך ${parts.length} מדידות נמדדו`, en: `Evidence coverage: ${measured} of ${parts.length} measurements were measured` };
}

/** The stage, only as the radar measured it for the item's kind (radar = radarForItem's answer, or null). */
export function stageOf(radar) {
  const code = String(radar?.stage || "");
  if (!radar || !code || code === "UNVERIFIED" || !radar.stageHe) {
    return { measured: false, code: null, he: "השלב עוד בדרך למדידה", en: "The stage is still on its way to being measured", kind: null, by: null };
  }
  const by = radar.match === "item" ? "ITEM_ON_RADAR" : "TITLE_WORDS";
  const kind = radar.he || null;
  return {
    measured: true, code, kind, by,
    he: `שלב הסוג ברדאר: ${radar.stageHe}${kind ? ` (${kind}${by === "TITLE_WORDS" ? ", לפי שם המוצר" : ""})` : ""}`,
    en: `The kind's stage on the radar: ${code}${by === "TITLE_WORDS" ? " (matched by the item's name)" : ""}`,
  };
}

/** The card the page draws: oneAnswer's conclusion plus the coverage count and the stage; null for a stopped item. */
export function answerCard({ verdict = "OK", deal = null, hype = null, weekPct = null, role = "buy", radar = null } = {}) {
  const r = ANSWER.roles.includes(role) ? role : "buy";
  if (r === "agent") return agentCard({ verdict, deal, hype, weekPct, radar });
  const a = oneAnswer({ verdict, deal, hype, weekPct, role: r });
  if (!a) return null;
  const coverage = evidenceCoverage({ deal, hype, weekPct });
  const stage = stageOf(radar);
  const record = r === "buy" && verdict === "OK" ? adviceRecordLine(deal?.state) : null;
  return { ...a, role: r, coverage, stage, support: supportOf(a, coverage, stage), ...(record ? { record } : {}) };
}

/**
 * The AI agent's question (18.12; the owner: "for an AI agent: is there enough evidence to recommend it?"). It
 * never adds a verdict of its own: it reads the buyer's and the seller's cards from the same measurements and says
 * whether an agent may pass a recommendation on. RECOMMENDABLE only when every measurement behind the answer was
 * measured (support FULL), the check found no brand or character (verdict OK) and the price light is good;
 * a missing measurement is PARTIAL (say it with what is missing); none measured is NOT_ENOUGH_DATA.
 */
export function agentCard({ verdict = "OK", deal = null, hype = null, weekPct = null, radar = null } = {}) {
  const buy = oneAnswer({ verdict, deal, hype, weekPct, role: "buy" });
  if (!buy) return null;
  const sell = oneAnswer({ verdict, deal, hype, weekPct, role: "sell" });
  const coverage = evidenceCoverage({ deal, hype, weekPct });
  const stage = stageOf(radar);
  const support = supportOf(buy, coverage, stage);
  const flagged = verdict === "LOOK";
  const state = flagged ? "CHECK_FIRST" : support.state === "NOT_ENOUGH_DATA" ? "NOT_ENOUGH_DATA" : support.state === "FULL" && buy.tone === "good" ? "RECOMMENDABLE" : "PARTIAL";
  const T = {
    RECOMMENDABLE: ["good", "יש מספיק ראיות להמליץ", "כל המדידות שמאחורי התשובה נמדדו, והמחיר היום מתחת לרגיל שהרדאר רשם. סוכן יכול להמליץ ולצרף את המדידות."],
    PARTIAL: ["fair", "הראיות חלקיות", "סוכן יכול לתאר את מה שנמדד, ולציין מה עוד חסר. המלצה מלאה מחכה למדידות החסרות."],
    NOT_ENOUGH_DATA: ["pending", "המדידות עוד בדרך", "סוכן מחכה כאן: המדידות יגיעו בבדיקה הבאה."],
    CHECK_FIRST: ["warn", "בדיקה לפני המלצה", "בשם המוצר מופיע מותג, דמות או מפורסם. סוכן מחכה לבדיקה של אדם."],
  }[state];
  return {
    tone: T[0], title: T[1], line: T[2], code: state, basis: state === "RECOMMENDABLE" ? "OBSERVED_SIGNAL" : "INSUFFICIENT_DATA",
    lights: buy.lights, missing: support.missing.map((p) => p.he), next: `לקונה: ${buy.title}. למוכר: ${sell?.title || "—"}.`,
    role: "agent", coverage, stage, support, agent: { state, recommendable: state === "RECOMMENDABLE", buyer: buy.title, seller: sell?.title || null },
  };
}

/**
 * What the answer rests on, said apart (the owner, 14.12: "the radar must know when it lacks the information to
 * answer": a rise was detected / it rests on the orders that were available / the spread to other markets is
 * still missing / for now, keep following). Pure, from the same card: what was concluded, the measurements it
 * rests on, the ones still missing, and what to do while they are missing. It changes no conclusion; it marks a
 * conclusion made with a measurement missing as PARTIAL so neither the page nor a key holder reads it as whole.
 */
export function supportOf(a, coverage, stage) {
  const basedOn = coverage.parts.filter((p) => p.measured).map((p) => ({ id: p.id, he: p.he, en: p.en }));
  const missing = coverage.parts.filter((p) => !p.measured).map((p) => ({ id: p.id, he: p.he, en: p.en }));
  if (!stage.measured) missing.push({ id: "kind_stage", he: "שלב הסוג ברדאר, כולל ההתפשטות לשווקים נוספים", en: "the kind's stage on the radar, including its spread to other markets" });
  const state = !basedOn.length ? "NOT_ENOUGH_DATA" : missing.length ? "PARTIAL" : "FULL";
  const he = [
    `מה זוהה: ${a.title}`,
    basedOn.length ? `על מה זה נשען: ${basedOn.map((p) => p.he).join(" · ")}` : "על מה זה נשען: המדידות עוד בדרך, ולכן זו עדיין אינה מסקנה",
    ...(missing.length ? [`מה עוד חסר: ${missing.map((p) => p.he).join(" · ")}`] : []),
    state === "FULL" ? "כל המדידות שמאחורי התשובה נמדדו ברגע הבדיקה." : state === "PARTIAL" ? "ההמלצה כרגע: להמשיך לעקוב ולבדוק שוב. המדידות החסרות יכולות לשנות את המסקנה." : "ההמלצה כרגע: לבדוק שוב בעוד כמה דקות, כשהמדידות יגיעו.",
  ];
  return { state, detected: a.title, basedOn, missing, he };
}

const dmy = (d) => (typeof d === "string" && d.length >= 10 ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}` : "");
const ilsText = (n) => (Number.isFinite(n) ? `₪${Math.round(n * 100) / 100}` : "");
const DEMAND_HE = Object.freeze({ BUYERS: "יש הזמנות", FEW: "מעט הזמנות", ZERO: "אפס הזמנות" });

/**
 * The listing's own history, from the product memory's passport (memory/lib/serve.js publicPassport), as rows the
 * page draws and the API sends. Facts as read: the days the radar read it, the prices it recorded, the demand
 * state and its change. `passport` null = the memory could not be asked; NOT_IN_MEMORY = the radar's mornings
 * have not read this listing.
 */
export function historyView(passport) {
  const limits = [
    "ההיסטוריה היא של המודעה הזאת בלבד, לפי מספר הפריט בחנות. אותו מוצר אצל מוכר אחר הוא מודעה אחרת.",
    "הקריאה הראשונה היא הפעם הראשונה שהרדאר קרא את המודעה, והמוצר עצמו יכול להיות ותיק יותר.",
    "יום בלי קריאה הוא יום שהרדאר דילג עליו, ואינו נספר כאפס.",
    "המחירים בשקלים עם משלוח לישראל, כפי שהחנות החזירה באותו בוקר.",
  ];
  if (!passport || passport.ok !== true) return { state: "UNAVAILABLE", he: "ההיסטוריה של המודעה בדרך: זיכרון המוצרים עונה שוב בעוד רגע.", rows: [], limits };
  if (passport.status !== "IN_MEMORY") return { state: "NOT_IN_MEMORY", he: "המודעה הזאת עוד מחוץ לקריאות הבוקר של הרדאר. הרישום שלה מתחיל מהבדיקות שנעשות כאן, ומעקב מחיר מוסיף לה קריאה יומית.", rows: [], limits };
  const p = passport.price_ils || {}, d = passport.demand || {};
  const ch = d.change_between_first_and_last_reading;
  const rows = [
    { id: "first_read", he: "קריאה ראשונה של הרדאר", value: dmy(passport.first_read_by_radar) },
    { id: "last_read", he: "קריאה אחרונה", value: dmy(passport.last_read_by_radar) },
    { id: "days_read", he: "ימים שבהם נקראה", value: String(passport.days_read) },
    ...(p.status === "MEASURED_VALUE" ? [
      { id: "price_usual", he: "המחיר הרגיל שנרשם", value: ilsText(p.usual) },
      { id: "price_range", he: "טווח המחירים שנרשם", value: `${ilsText(p.low)} עד ${ilsText(p.high)}` },
      { id: "price_last", he: `המחיר בקריאה האחרונה (${dmy(p.last_day)})`, value: ilsText(p.last) },
      { id: "price_readings", he: "מספר קריאות המחיר", value: String(p.readings) },
    ] : [{ id: "price", he: "מחיר", value: "בדרך למדידה" }]),
    ...(d.state_at_last_reading ? [
      { id: "demand", he: `מצב ההזמנות בקריאה האחרונה (${dmy(d.last_day)})`, value: DEMAND_HE[d.state_at_last_reading] || d.state_at_last_reading },
      ...(ch ? [{ id: "demand_change", he: `שינוי בהזמנות מ־${dmy(ch.from)} עד ${dmy(ch.to)}`, value: `${ch.pct > 0 ? "+" : ""}${ch.pct}%` }] : []),
    ] : [{ id: "demand", he: "הזמנות", value: "בדרך למדידה" }]),
  ];
  return { state: "IN_MEMORY", he: `הרדאר קרא את המודעה הזאת ב־${passport.days_read} בקרים, מ־${dmy(passport.first_read_by_radar)}.`, rows, limits, lifecycle: lifecycleHe(passport) };
}

/** The listing's stage, in Hebrew, from the very function /api/v1/lifecycle answers with (commercial.js
 * lifecycleView), so the site and a key holder read one stage. A description of the record, never a forecast. */
export const STAGE_HE = Object.freeze({
  FIRST_OBSERVED: "נקראה לראשונה", EARLY_DEMAND: "הזמנות ראשונות", EARLY_GROWTH: "צמיחה מוקדמת",
  ACCELERATION: "האצה", MATURITY: "יציבה בקו הקונים", DECLINE: "ירידה", RECOVERY: "התאוששות", UNKNOWN: "בדרך למדידה",
});
export function lifecycleHe(passport) {
  const v = lifecycleView(passport);
  const steps = (v.steps || []).map((st) => ({ stage: st.stage, he: STAGE_HE[st.stage] || st.stage, day: dmy(st.day) }));
  const note = "תיאור של מה שנרשם עד עכשיו. מודעה יכולה לדלג על שלב או לחזור לשלב קודם.";
  if (v.status === "AVAILABLE") {
    const w = v.window || {};
    const caveats = (v.caveats || []).flatMap((c) => c.id === "RISE_WITH_PRICE_CUT" ? ["העלייה הגיעה יחד עם הורדת מחיר באותם ימים. הרישום מראה את שניהם, והסיבה נשארת פתוחה."] : c.id === "ACCELERATION_UNMEASURED" ? ["האצה נמדדת מ־6 קריאות הזמנה ומעלה."] : []);
    return { status: v.status, stage: v.stage, method: v.method_version, he: `שלב המודעה לפי הרישום שלה: ${STAGE_HE[v.stage]}.`, change: Number.isFinite(w.change_pct) ? `${w.change_pct > 0 ? "+" : ""}${w.change_pct}%` : null, steps, caveats, note };
  }
  if (v.status === "TOO_SHORT") return { status: v.status, stage: "UNKNOWN", method: v.method_version, he: `השלב נקבע מ־${LIFECYCLE_MIN.readings} קריאות הזמנה על פני ${LIFECYCLE_MIN.span} ימים לפחות. הרישום של המודעה עוד מתמלא.`, change: null, steps, caveats: [], note };
  return { status: v.status, stage: "UNKNOWN", method: v.method_version, he: "השלב יחושב מהקריאות היומיות של המודעה, כשהן יגיעו לזיכרון.", change: null, steps, caveats: [], note };
}

/**
 * The proofs of THIS item's answer (pure): one row per measurement behind the card, each with where it was read,
 * when, and how anyone can check it. A measurement still on its way is listed as such, never left out.
 *   seal = { d, sha256 } of the newest sealed price list that holds this item (realDeal.js), or null.
 */
export function proofRows({ item = {}, deal = null, seal = null, hype = null, weekPct = null, radar = null, boardDay = null, pricesHome = "" } = {}) {
  const at = (iso) => { const t = Date.parse(iso || ""); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
  const marketRead = Boolean(hype) && !MARKET_UNREAD.has(hype.level);
  const demand = demandState(hype, weekPct);
  return [
    { id: "price_now", he: "המחיר עכשיו", measured: Number.isFinite(item.price), value: Number.isFinite(item.price) ? ilsText(item.price) : null, source: "החנות, דרך ממשק השותפים הרשמי של אליאקספרס", at: at(item.checkedAt), check: "פותחים את עמוד המודעה בחנות ומשווים את המחיר." },
    { id: "price_record", he: "המחיר מול הרישום היומי של הרדאר", measured: PRICE_READ.has(deal?.state), value: PRICE_READ.has(deal?.state) && Number.isFinite(deal.usual) ? `רגיל ${ilsText(deal.usual)}` : null, source: "רישום המחירים היומי של הרדאר, פומבי", at: seal?.d || null, check: seal ? `רשימת המחירים של ${dmy(seal.d)} חתומה בביטקוין. מחשבים SHA-256 על הקובץ ומשווים ל־${seal.sha256.slice(0, 16)}…` : "הרשימה של היום נחתמת בקריאת הבוקר הבאה.", ...(seal && pricesHome ? { link: `${pricesHome}/days/${seal.d}.txt`, sha256: seal.sha256 } : {}) },
    { id: "results", he: "מספר תוצאות החיפוש לשם", measured: marketRead && Number.isFinite(hype.listings), value: marketRead && Number.isFinite(hype.listings) ? `${hype.listings.toLocaleString("en-US")} לשם ״${hype.phrase || ""}״` : null, source: "חיפוש בחנות, דרך ממשק השותפים הרשמי של אליאקספרס", at: at(hype?.measuredAt), check: "מחפשים את אותו שם באליאקספרס ומשווים את מספר התוצאות." },
    { id: "search_signs", he: "סימני החיפוש בגוגל בארה״ב", measured: marketRead && Array.isArray(hype.buzz), value: marketRead && Array.isArray(hype.buzz) ? (hype.buzz.length ? hype.buzz.slice(0, 4).join(", ") : "שקט") : null, source: "ההשלמות הפומביות של תיבת החיפוש של גוגל", at: at(hype?.measuredAt), check: "מקלידים את השם בגוגל בארה״ב ורואים אילו מילים מושלמות לידו." },
    { id: "demand", he: "הזמנות של המודעה", measured: ["BUYERS", "FEW", "ZERO"].includes(demand), value: DEMAND_HE[demand] || null, source: "ספירת ההזמנות ב־30 יום שהחנות מדווחת", at: at(hype?.measuredAt), check: "המספר מוצג בעמוד המודעה בחנות. כאן הוא נאמר כמצב בלבד." },
    { id: "direction", he: "כיוון ההזמנות בשבוע", measured: Number.isFinite(weekPct), value: Number.isFinite(weekPct) ? `${weekPct > 0 ? "+" : ""}${weekPct}%` : null, source: "קריאות הבוקר של הרדאר למודעה הזאת", at: boardDay ? String(boardDay).slice(0, 10) : null, check: "הקריאות היומיות נשמרות בזיכרון המוצרים, והלוח של אותו בוקר חתום." },
    { id: "stage", he: "שלב הסוג ברדאר", measured: stageOf(radar).measured, value: stageOf(radar).measured ? radar.stageHe : null, source: "לוח הרדאר של הבוקר", at: boardDay ? String(boardDay).slice(0, 10) : null, check: "הלוח של אותו בוקר חתום, וכל קביעה שלו נבדקת בעמוד ההוכחות הכללי." },
  ];
}

/** Where the three buttons go (pure). `site` = the site's origin, `api` = the API's origin. */
export function answerLinks({ itemId, site = "", api = "" } = {}) {
  const id = String(itemId || "");
  const page = `https://www.aliexpress.com/item/${id}.html`;
  return {
    history: `${api}/api/v1/passport?item=${id}`,
    proofs: `${site}/audit`,
    follow: `${site}/watch?u=${encodeURIComponent(page)}`,
    page: `${site}/magic?u=${encodeURIComponent(page)}`,
  };
}

/**
 * The same card as data (pure). Words are the site's own Hebrew sentences; the codes beside them (`code`, `basis`,
 * `tone`, the lights' ids, the coverage parts, the stage code) are what a program should read.
 */
export function publicAnswer(card, { itemId, measuredAt = null, site = "", api = "", usage, history = null, proofs = null } = {}) {
  if (!card) return { ok: true, item: String(itemId || ""), method: ANSWER.version, status: "STOPPED", note: "The check stopped this item (a kind the site does not list), so there is no answer card for it." };
  return {
    ok: true,
    item: String(itemId || ""),
    method: ANSWER.version,
    status: "ANSWERED",
    role: card.role,
    language: "he",
    answer: { tone: card.tone, code: card.code || null, basis: card.basis || null, title: card.title, line: card.line, ...(card.angle ? { angle: card.angle } : {}), missing: card.missing || [], next: card.next || null },
    ...(card.agent ? { agent: card.agent } : {}),
    ...(card.record ? { record: { ...card.record, kind: "LOOK_BACK", experiment: "EXP-008" } } : {}),
    lights: card.lights.map((l) => ({ id: l.id, tone: l.tone, label: l.label, text: l.text })),
    stage: card.stage,
    // PARTIAL = a measurement behind the answer is missing; NOT_ENOUGH_DATA = none was measured. Read it before the title.
    support: card.support ? { state: card.support.state, based_on: card.support.basedOn.map((p) => p.id), missing: card.support.missing.map((p) => p.id), he: card.support.he } : null,
    evidence_coverage: { measured: card.coverage.measured, of: card.coverage.of, he: card.coverage.he, en: card.coverage.en, parts: card.coverage.parts.map((p) => ({ id: p.id, measured: p.measured })) },
    history: history || null,
    proofs: Array.isArray(proofs) ? proofs.map((r) => ({ id: r.id, measured: r.measured, value: r.value, source: r.source, at: r.at, check: r.check, ...(r.link ? { link: r.link, sha256: r.sha256 } : {}) })) : [],
    links: answerLinks({ itemId, site, api }),
    limitations: [
      "the same conclusion the site's check page shows, made by the same code from the same measurements",
      "evidence_coverage is a count of measurements that were measured, not a grade of their quality",
      "stage is the radar's stage of the item's kind, present only when the radar measured that kind",
      "a measurement of the moment: no forecast and no promise",
      "support.state PARTIAL or NOT_ENOUGH_DATA means measurements behind the answer are missing: a missing measurement is not a zero and not a quiet sign, and it may change the conclusion",
    ],
    measuredAt,
    ...(usage ? { usage } : {}),
  };
}
