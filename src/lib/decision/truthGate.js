// 🚪 The truth gate (the owner, 22.12: "instead of looking for evidence that it is right, it looks for evidence
// that it is wrong, before it answers"). Pure and deterministic. It measures nothing itself and has no threshold of
// its own: it takes the states the site's own instruments already produced (the price record's verdict, the market
// read, the weekly pace, the identity check, the merchant's own sum) and asks, for one question, every way the
// answer "yes" could be wrong.
//
// A refuter is one named way to be wrong. Each is REFUTES (the measured state says the yes is wrong),
// HOLDS (it was measured and does not refute) or UNREAD (it was not measured: never a pass, never a fail).
//   RECOMMENDED      only when every refuter of the question was read and none refutes;
//   NOT_RECOMMENDED  when any refuter refutes (each is named);
//   MISSING_INFO     otherwise: the unread refuters are named, and they are the only facts that can change it.
// Every answer carries its certificate: what was measured, by which instrument, when, what is missing and the day
// to check again. A recommendation is a reading of today, never a promise; the follow-up is what grades it.

const DAY = 86_400_000;
const iso = (t) => new Date(t).toISOString();
const dayOf = (t) => iso(t).slice(0, 10);

const R = (id, source, state, why) => ({ id, source, state, why });

/** The refuters of each question. Each reads one state and says REFUTES / HOLDS / UNREAD. */
export const QUESTIONS = Object.freeze({
  // "Is it worth buying now?"
  buy: [
    (f) => R("identity", "identity check", f.identity == null ? "UNREAD" : f.identity === "CLEAN" ? "HOLDS" : "REFUTES", f.identity === "CLEAN" ? "the listing names no brand, character or unlisted kind" : "the listing is refused by the identity check"),
    (f) => R("price_fresh", "store price", f.priceAgeHours == null ? "UNREAD" : f.priceAgeHours <= 48 ? "HOLDS" : "UNREAD", "the store's price was read within 48 hours"),
    (f) => R("price_vs_usual", "price record", ["REAL_LOW", "LOWER", "SAME"].includes(f.deal) ? "HOLDS" : ["HIGHER", "RAISED"].includes(f.deal) ? "REFUTES" : "UNREAD",
      f.deal === "HIGHER" ? "the price is above the usual price the radar recorded" : f.deal === "RAISED" ? "the sale undoes a raise the radar recorded" : "the price against the radar's own daily record"),
  ],
  // "Is this sale real?"
  deal: [
    (f) => R("price_fresh", "store price", f.priceAgeHours == null ? "UNREAD" : f.priceAgeHours <= 48 ? "HOLDS" : "UNREAD", "the store's price was read within 48 hours"),
    (f) => R("under_usual", "price record", ["REAL_LOW", "LOWER"].includes(f.deal) ? "HOLDS" : ["SAME", "HIGHER", "RAISED", "DROPPED"].includes(f.deal) ? "REFUTES" : "UNREAD",
      f.deal === "RAISED" ? "the sale undoes a raise the radar recorded" : "the price is under the usual price the radar recorded"),
  ],
  // "Is it worth selling this now?"
  sell: [
    (f) => R("identity", "identity check", f.identity == null ? "UNREAD" : f.identity === "CLEAN" ? "HOLDS" : "REFUTES", "the listing names no brand, character or unlisted kind"),
    (f) => R("market_open", "market read", f.market === "OPEN" ? "HOLDS" : ["SATURATED", "BUZZ"].includes(f.market) ? "REFUTES" : "UNREAD", f.market === "SATURATED" ? "the market is saturated with similar listings" : f.market === "BUZZ" ? "the name is already buzzing abroad" : "the market read for this name"),
    (f) => R("demand", "weekly pace", f.pace === "RISING" ? "HOLDS" : ["COOLING", "FLAT"].includes(f.pace) ? "REFUTES" : "UNREAD", f.pace === "COOLING" ? "orders are cooling" : "the weekly pace of orders"),
    (f) => R("profit", "merchant's own sum", f.profit === "POSITIVE" ? "HOLDS" : f.profit === "LOSS" ? "REFUTES" : "UNREAD", f.profit === "LOSS" ? "one sale loses money at the costs given" : "the profit of one sale at the merchant's own costs"),
  ],
});

/** Ask one question. `facts` holds states only; `measuredAt` (ms) is when they were read; `now` is the clock. */
export function truthGate(question, facts = {}, { now, measuredAt } = {}) {
  const set = QUESTIONS[question];
  if (!set) return { status: "INVALID", error: "unknown_question", questions: Object.keys(QUESTIONS) };
  if (!Number.isFinite(now)) return { status: "INVALID", error: "now_required" };
  const refuters = set.map((r) => r(facts));
  const refuted = refuters.filter((r) => r.state === "REFUTES"), unread = refuters.filter((r) => r.state === "UNREAD");
  const status = refuted.length ? "NOT_RECOMMENDED" : unread.length ? "MISSING_INFO" : "RECOMMENDED";
  return {
    status, question,
    because: (refuted.length ? refuted : unread).map((r) => ({ id: r.id, source: r.source, why: r.why })),
    certificate: {
      refuters,
      read: refuters.length - unread.length, of: refuters.length,
      missing: unread.map((r) => r.id),
      measuredAt: Number.isFinite(measuredAt) ? iso(measuredAt) : null,
      answeredAt: iso(now),
      // A price or a market read is a reading of one morning: checked again the next day.
      recheckOn: dayOf(now + DAY),
      limits: ["a reading of today, never a promise", "it is as true as the states it was given; it measures nothing itself"],
    },
  };
}

/** The follow-up: grade an earlier answer by what was measured later. Never edits the answer; returns a new record. */
export function followUp(answer, later = {}, { now } = {}) {
  if (!answer || !answer.question || !QUESTIONS[answer.question] || !Number.isFinite(now)) return { status: "INVALID" };
  const again = truthGate(answer.question, later, { now });
  const held = answer.status === again.status;
  const outcome = again.status === "MISSING_INFO" ? "UNREAD" : held ? "HELD" : "CHANGED";
  return { question: answer.question, said: answer.status, saidAt: answer.certificate?.answeredAt || null, now: again.status, checkedAt: iso(now), outcome, changedBy: outcome === "CHANGED" ? again.because : [] };
}
