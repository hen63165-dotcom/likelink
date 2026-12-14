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

export const ANSWER = Object.freeze({ version: "answer-1", roles: Object.freeze(["buy", "sell", "create"]) });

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
  const a = oneAnswer({ verdict, deal, hype, weekPct, role: r });
  if (!a) return null;
  return { ...a, role: r, coverage: evidenceCoverage({ deal, hype, weekPct }), stage: stageOf(radar) };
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
export function publicAnswer(card, { itemId, measuredAt = null, site = "", api = "", usage } = {}) {
  if (!card) return { ok: true, item: String(itemId || ""), method: ANSWER.version, status: "STOPPED", note: "The check stopped this item (a kind the site does not list), so there is no answer card for it." };
  return {
    ok: true,
    item: String(itemId || ""),
    method: ANSWER.version,
    status: "ANSWERED",
    role: card.role,
    language: "he",
    answer: { tone: card.tone, code: card.code || null, basis: card.basis || null, title: card.title, line: card.line, missing: card.missing || [], next: card.next || null },
    lights: card.lights.map((l) => ({ id: l.id, tone: l.tone, label: l.label, text: l.text })),
    stage: card.stage,
    evidence_coverage: { measured: card.coverage.measured, of: card.coverage.of, he: card.coverage.he, en: card.coverage.en, parts: card.coverage.parts.map((p) => ({ id: p.id, measured: p.measured })) },
    links: answerLinks({ itemId, site, api }),
    limitations: [
      "the same conclusion the site's check page shows, made by the same code from the same measurements",
      "evidence_coverage is a count of measurements that were measured, not a grade of their quality",
      "stage is the radar's stage of the item's kind, present only when the radar measured that kind",
      "a measurement of the moment: no forecast and no promise",
    ],
    measuredAt,
    ...(usage ? { usage } : {}),
  };
}
