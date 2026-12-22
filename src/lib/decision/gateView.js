// 🚪 The truth gate on the page (the owner, 22.12: "connect the decision engine to the page"). Pure. It turns what
// the magic button already measured for one item into the states the truth gate asks about (truthGate.js), and the
// gate's answer into fixed Hebrew rows. It measures nothing and adds no threshold of its own:
//   identity  the check's own verdict (OK = clean);
//   price     the store's price of this check, against the radar's daily record (realDeal.js dealVerdict's state);
//   market    ONLY the radar's own gate for the item's kind (its action), never the number of search results:
//             a results count alone decides neither "open" nor "saturated" (the owner's directive of 13.12);
//   pace      the radar's own direction lines (oneAnswer.js directionLight);
//   profit    the merchant's own sum, when she gave her costs; unread otherwise.
// An unread state is said as unread ("בדרך למדידה"), never as a pass. Public wording says what IS.
import { directionLight } from "../growth/oneAnswer.js";
import { truthGate } from "./truthGate.js";

const HOUR = 3_600_000;

/** Which question a role asks; a role without one gets no gate. */
export const ROLE_QUESTION = Object.freeze({ buy: "buy", sell: "sell", import: "sell" });

const MARKET_OF = Object.freeze({ SATURATED: "SATURATED", PUBLISH_NOW: "OPEN", PUBLISH_FAST: "OPEN" });
const PACE_OF = Object.freeze({ good: "RISING", warn: "COOLING", fair: "FLAT" });

/** The states the gate reads, from the page's own measurements. Anything unmeasured stays null. */
export function gateFacts({ verdict = null, deal = null, weekPct = null, radar = null, checkedAt = null, profit = null, now } = {}) {
  const read = Date.parse(checkedAt || "");
  return {
    identity: verdict == null ? null : verdict === "OK" ? "CLEAN" : "REFUSED",
    priceAgeHours: Number.isFinite(read) && Number.isFinite(now) && now >= read ? (now - read) / HOUR : null,
    deal: deal?.state || null,
    market: MARKET_OF[radar?.action] || null,
    pace: Number.isFinite(weekPct) ? PACE_OF[directionLight(weekPct).tone] || null : null,
    profit: profit === "POSITIVE" || profit === "LOSS" ? profit : null,
  };
}

const ROW_HE = Object.freeze({
  identity: "שם המוצר נקי ממותג, מדמות ומסוג מוגבל",
  price_fresh: "מחיר החנות נקרא ב־48 השעות האחרונות",
  price_vs_usual: "המחיר עומד ברגיל שהרדאר רשם, או מתחתיו",
  under_usual: "המחיר מתחת לרגיל שהרדאר רשם",
  market_open: "סוג המוצר עבר את בדיקות השוק של הרדאר",
  demand: "ההזמנות עולות השבוע",
  profit: "מכירה אחת משאירה רווח בעלויות שלך",
});
const STATE_HE = Object.freeze({ HOLDS: "נבדק ועבר", REFUTES: "סותר את התשובה", UNREAD: "בדרך למדידה" });
const TITLE_HE = Object.freeze({
  RECOMMENDED: "כל מה שיכול היה לסתור את התשובה נבדק, והתשובה מחזיקה",
  NOT_RECOMMENDED: "מדידה אחת לפחות סותרת תשובה חיובית",
  MISSING_INFO: "חלק מהבדיקות בדרך למדידה, ולכן התשובה נשארת פתוחה",
});
const dm = (d) => (typeof d === "string" && d.length >= 10 ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");

/** The gate for one role, ready to draw; null for a role without a question or without a clock. */
export function gateView(role, inputs = {}) {
  const question = ROLE_QUESTION[role];
  if (!question || !Number.isFinite(inputs.now)) return null;
  const g = truthGate(question, gateFacts(inputs), { now: inputs.now, measuredAt: Date.parse(inputs.checkedAt || "") });
  if (g.status === "INVALID") return null;
  const c = g.certificate;
  return {
    question, status: g.status, title: TITLE_HE[g.status],
    rows: c.refuters.map((r) => ({ id: r.id, he: ROW_HE[r.id] || r.id, state: r.state, stateHe: STATE_HE[r.state] })),
    read: c.read, of: c.of,
    countHe: `${c.read} מתוך ${c.of} בדיקות נמדדו`,
    recheckHe: `מדידה של היום. הבדיקה הבאה: ${dm(c.recheckOn)}`,
  };
}
