// 🧾 An empty answer is a measured zero (the owner, 15.12: "fix it from the root, reliable, verified").
// AliExpress's order.list answers resp_code 405 "The result is empty" when the window holds no order of that
// status: the store read the account and found none. The reader (api/_utils/aliexpressAffiliate.mjs and
// src/lib/growth/earnings.js, frozen until 29.12) counts any non-200 code as a refusal, so a month with no purchase
// was stored as PROVIDER_ERROR and the scheduler showed the job as failed (15.12 14:01 UTC: both lists answered 405).
// The radar's own run receipt already reads 405 as a valid empty answer (runReceipt.js aeAnswer).
//
// This builds beside the frozen reader: only when BOTH lists answered exactly that empty answer and nothing else
// failed does the record become OK with zero orders, the store's answers kept as they were (`answers`), amounts
// null (never 0 money), and `emptyAnswer: true` so every reader can say "0 purchases in 30 days, the store answered
// empty". Any other code, a missing list, a network error or a list that returned orders leaves the record exactly
// as it was: a refusal is never turned into zero orders. Pure: no network, no file.

export const EMPTY_ANSWER = /^(paid|confirmed):resp_405:The result is empty\b/;

/** The record as it should be stored: unchanged, or OK with zero orders when the store answered empty twice. */
export function emptyIsZero(record) {
  if (!record || typeof record !== "object" || record.state !== "PROVIDER_ERROR") return { record, changed: false };
  const errors = Array.isArray(record.errors) ? record.errors : [];
  if (errors.length !== 2 || !errors.every((e) => EMPTY_ANSWER.test(String(e)))) return { record, changed: false };
  const names = new Set(errors.map((e) => String(e).split(":")[0]));
  if (!(names.has("paid") && names.has("confirmed"))) return { record, changed: false };
  const zero = (x) => ({ ...(x || {}), orders: 0, paidAmount: null, estimatedCommission: null, settledCommission: null });
  if (Number(record.paid?.orders) > 0 || Number(record.confirmed?.orders) > 0) return { record, changed: false };
  return {
    changed: true,
    record: { ...record, state: "OK", errors: [], answers: errors, emptyAnswer: true, paid: zero(record.paid), confirmed: zero(record.confirmed) },
  };
}

// The server-only key the frozen reader writes (its EARNINGS_KEY; a test keeps the two equal).
export const EARNINGS_RECORD_KEY = "affiliate:earnings";
