// 📒 The price advice's own record (18.12; the owner: "a commercial decision in seconds, with proofs"). Pure data.
// What the buyer's advice did when it was graded by what the price did next: research/lib/decisionProof.js
// (EXP-008, protocol pinned by SHA-256, decide-3: every decision counted, final grades only), run on the product
// memory's real prices. A LOOK BACK, said as one: the advice rule (realDeal.js dealVerdict) was fixed on 16.11 and
// nothing was fitted, but only the sealed mornings graded from 24.12 on are independent. A test keeps these numbers
// equal to the newest result recorded in research/experiments/EXP-008.json, so the page never says other numbers.

export const ADVICE_RECORD = Object.freeze({
  experiment: "EXP-008",
  method: "decide-3",
  run: "50237926919",
  from: "2026-11-30",
  to: "2026-12-17",
  kind: "LOOK_BACK",
  wait: Object.freeze({ all: 18602, saved: 9198, cost: 4549, flat: 2182, noReading: 2673, medianSavingPct: 2.0 }),
  deal: Object.freeze({ all: 5749, read: 5173, rosePct: 89.4, usualRosePct: 58.3, waitingCostPct: 11.6 }),
  sealedFrom: "2026-12-17",
  firstSealedGrade: "2026-12-24",
});

const pct = (a, n) => Math.round((a / n) * 1000) / 10;

/** The record line for the buyer's answer (pure): only for the two advices the record grades, else null. */
export function adviceRecordLine(state, r = ADVICE_RECORD) {
  const span = "30.11–17.12";
  const tail = `בדיקה לאחור על רישום המחירים של הרדאר (${span}). המבחן הנעול מקבל ציונים מ־24.12.`;
  if (state === "HIGHER") {
    const w = r.wait;
    return { id: "wait", he: `כשהרדאר אמר "כדאי לחכות", ההמתנה של שבוע חסכה ב־${pct(w.saved, w.all)}% מ־${w.all.toLocaleString("en-US")} המקרים, עלתה יותר ב־${pct(w.cost, w.all)}%, בלי שינוי ב־${pct(w.flat, w.all)}%, ובלי מדידה ב־${pct(w.noReading, w.all)}%. ${tail}`,
      en: `When the radar said "wait", a week's wait saved money in ${pct(w.saved, w.all)}% of ${w.all} cases, cost more in ${pct(w.cost, w.all)}%, no change in ${pct(w.flat, w.all)}%, no reading in ${pct(w.noReading, w.all)}%. A look back on the radar's price record (${span}); the sealed test is graded from 24.12.` };
  }
  if (state === "REAL_LOW" || state === "LOWER") {
    const d = r.deal;
    return { id: "deal", he: `כשהרדאר אמר "מבצע אמיתי", המחיר עלה בתוך שבוע ב־${d.rosePct}% מהמקרים שנמדדו (${d.read.toLocaleString("en-US")}), מול ${d.usualRosePct}% במחיר רגיל. מי שחיכה שבוע שילם בחציון ${d.waitingCostPct}% יותר. ${tail}`,
      en: `When the radar said "real deal", the price rose within a week in ${d.rosePct}% of the ${d.read} cases read, against ${d.usualRosePct}% at the usual price; waiting a week cost a median ${d.waitingCostPct}% more. A look back (${span}); the sealed test is graded from 24.12.` };
  }
  return null;
}
