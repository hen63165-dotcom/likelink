// 🥇 The gold envelope, its one holder and the monthly credit (the owner, 29.11: "מעטפות בלעדיות 1-of-1 + אחריות").
//
//   the envelope  at most one of V2's own picks a day, sealed in advance on its 14-day line (`|gold=1`, predict.js
//                 goldOf) only when every signal agrees; a day without one is a quiet day. The world sees only its
//                 shop area, its window, the day it was sealed and whether it is open or held (goldPulse) — never the
//                 product, its basket or its signals.
//   the holder    one Business account may hold an envelope alone (claimGold): from that moment the product is
//                 hidden from every other account's list and file (account.js /api/v2/me/picks), for
//                 V2.gold.exclusiveDays at most and never past its opening day. One holder per envelope, ever
//                 (the table's primary key), and one open hold per account.
//   the credit    once V2 has `CREDIT.minClosed` closed claims of its own, a month whose verified hit share fell
//                 under the line the owner set in the command room flags every account that paid in that month
//                 (creditSweep, daily from the mirror). A flag is a row for her decision; her approval writes a
//                 refund request she pays in PayPal (approveCredit). Nothing is ever paid or changed by the code.
import { V2, addDays } from "../lib/config.js";
import { exclusiveUntil } from "../lib/predict.js";
import { lockOf } from "../lib/ledger.js";
import { config, db, env, openText, post, setConfig } from "./io.js";
import { V2_PLANS, client as paypal, paypalEnv, readSubscription } from "./paypal.js";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const AREA = /^[a-z0-9_-]{1,40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const GOLD_H = V2.gold.horizons[0];
export const CREDIT = Object.freeze({ minClosed: 50, minLine: 1, maxLine: 99 });
const q = encodeURIComponent;

/** The gold rows of V2's own 14-day sheet, newest first (service role only; never served as they are). */
const goldRows = (filter, limit = 1) => db(`v2_predictions?kind=eq.g&h=eq.${GOLD_H}&contender=eq.v2&claim->>gold=eq.true&${filter}&select=id,d,canonical_id,due,claim&order=d.desc&limit=${limit}`).then((r) => r || []);

/** The holds still running on `today` (every account): what the lists hide. */
export const goldHolds = async (today) => (DAY.test(String(today)) ? ((await db(`v2_gold_claims?until=gt.${today}&select=prediction_id,canonical_id,account_id,until&limit=500`)) || []) : []);

/** What the world may know about the newest sealed day's envelope (no product, no basket, no signal). */
export function goldView(day, row, hold, today) {
  if (!day || !DAY.test(String(day.d))) return null;
  if (lockOf(day.books) === "NO_LOCK") return { d: day.d, state: "no_lock" };
  if (!row) return { d: day.d, state: "quiet", window: GOLD_H };
  const area = AREA.test(String(row.claim?.area || "")) ? row.claim.area : null;
  const state = today >= row.due ? "opened" : hold ? "exclusive" : "open";
  return { d: row.d, state, area, window: GOLD_H, opens: row.due, ...(state === "exclusive" && DAY.test(String(hold.until)) ? { until: hold.until } : {}) };
}

/** The pulse's gold field, from the newest sealed day (null before the first seal). */
export async function goldPulse(days = [], today) {
  const last = days.at(-1);
  if (!last) return null;
  const [row] = await goldRows(`d=eq.${last.d}`);
  const [hold] = row ? ((await db(`v2_gold_claims?prediction_id=eq.${q(row.id)}&until=gt.${today}&select=until&limit=1`)) || []) : [];
  return goldView(last, row, hold, today);
}

/** One Business account takes the newest envelope still before its opening day, alone. */
export async function claimGold(a, today) {
  if (a?.tier !== "business") return { code: "gold_business_only", status: 403 };
  const [g] = await goldRows(`d=lte.${today}&due=gt.${today}`);
  if (!g) return { code: "gold_none", status: 404 };
  const [mine] = (await db(`v2_gold_claims?account_id=eq.${a.id}&until=gt.${today}&select=prediction_id,until&limit=1`)) || [];
  if (mine) return mine.prediction_id === g.id ? { ok: true, d: g.d, until: mine.until, opens: g.due, already: true } : { code: "gold_one_at_a_time", status: 409 };
  const until = exclusiveUntil(today, g.due);
  const ins = (await db("v2_gold_claims?on_conflict=prediction_id", {
    method: "POST",
    body: JSON.stringify([{ prediction_id: g.id, d: g.d, canonical_id: g.canonical_id, account_id: a.id, claimed_on: today, until }]),
    headers: { prefer: "resolution=ignore-duplicates,return=representation" },
  })) || [];
  if (!ins.length) return { code: "gold_taken", status: 409 };
  return { ok: true, d: g.d, until, opens: g.due };
}

/**
 * What one account's list shows of a row under the holds: `hidden` when another account holds its product,
 * `mine` with the day it opens to the others when this account holds it, else nothing. Pure.
 */
export function holdFor(row, account, holds = []) {
  const h = holds.find((x) => x.canonical_id === row?.canonical_id);
  if (!h) return null;
  return h.account_id === account ? { mine: true, until: h.until } : { hidden: true };
}

/** The month before `today` (Israel days): its first day and the first day after it. */
export function lastMonth(today) {
  const [y, m] = String(today).split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
  const end = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
  return { month: start.slice(0, 7), start, end };
}

/** Whether a month's record earns the credit: enough closed claims overall and a verified share under the line. Pure. */
export function creditDue({ closedTotal = 0, month = { graded: 0, hits: 0 }, line = null } = {}) {
  if (!Number.isFinite(line) || line < CREDIT.minLine || line > CREDIT.maxLine) return { due: false, why: "no_line" };
  if (closedTotal < CREDIT.minClosed) return { due: false, why: "sample_building" };
  if (!(month.graded > 0)) return { due: false, why: "no_month_record" };
  const rate = Math.round((month.hits / month.graded) * 1000) / 10;
  return rate < line ? { due: true, rate, line, n: month.graded } : { due: false, why: "above_line", rate, line, n: month.graded };
}

/** Daily (from the mirror): flags the accounts that paid in a month whose record fell under the owner's line. */
export async function creditSweep(today) {
  const set = (await config("credit")) || {};
  const line = Number(set.line);
  const { month, start, end } = lastMonth(today);
  const closed = (await db("v2_outcomes?select=result,v2_predictions!inner(kind,contender)&v2_predictions.contender=eq.v2&v2_predictions.kind=eq.g&result=in.(HIT,MISS)&limit=50000")) || [];
  const inMonth = (await db(`v2_outcomes?select=result,graded_on,v2_predictions!inner(kind,contender)&v2_predictions.contender=eq.v2&v2_predictions.kind=eq.g&result=in.(HIT,MISS)&graded_on=gte.${start}&graded_on=lt.${end}&limit=50000`)) || [];
  const verdict = creditDue({ closedTotal: closed.length, month: { graded: inMonth.length, hits: inMonth.filter((o) => o.result === "HIT").length }, line: Number.isFinite(line) ? line : null });
  if (!verdict.due) return { flagged: 0, ...verdict, month };
  const subs = (await db(`v2_subscriptions?tier=in.(pro,business)&created_at=lt.${end}&or=(status.eq.ACTIVE,period_end.gte.${start})&select=account_id,tier,provider_ref,env&limit=5000`)) || [];
  const rows = [...new Map(subs.filter((s) => UUID.test(String(s.account_id || ""))).map((s) => [s.account_id, s])).values()]
    .map((s) => ({ id: `cf_${month}_${s.account_id}`, month, account_id: s.account_id, tier: s.tier, provider_ref: s.provider_ref, env: s.env, rate: verdict.rate, line: verdict.line, n: verdict.n, status: "PENDING" }));
  if (rows.length) await db("v2_credit_flags?on_conflict=id", { method: "POST", body: JSON.stringify(rows), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } });
  return { flagged: rows.length, ...verdict, month };
}

/** The credit's amount: one month of the plan PayPal itself reports for the subscription (a yearly plan: a twelfth). */
export function monthOf(planKey) {
  const p = V2_PLANS[planKey];
  return p ? Math.round((p.price / p.months) * 100) / 100 : null;
}

/** Her decision on one flag: approve writes a refund request for her to pay in PayPal; dismiss records the no. */
export async function decideCredit(id, decision, { billingNow } = {}) {
  const [f] = (await db(`v2_credit_flags?id=eq.${q(id)}&select=id,month,account_id,tier,provider_ref,env,status&limit=1`)) || [];
  if (!f) return { code: "not_found", status: 404 };
  if (f.status !== "PENDING") return { ok: true, status: f.status };
  if (decision === "dismiss") {
    await db(`v2_credit_flags?id=eq.${q(id)}&status=eq.PENDING`, { method: "PATCH", body: JSON.stringify({ status: "DISMISSED", decided_at: new Date().toISOString() }), headers: { prefer: "return=minimal" } });
    return { ok: true, status: "DISMISSED" };
  }
  const billing = await billingNow();
  if (!env("PAYPAL_CLIENT_ID") || !env("PAYPAL_CLIENT_SECRET")) return { code: "paypal_not_connected", status: 409 };
  let amount = null;
  try {
    const pp = paypal({ env: paypalEnv(env("PAYPAL_ENV")), id: env("PAYPAL_CLIENT_ID"), secret: env("PAYPAL_CLIENT_SECRET") });
    amount = monthOf(readSubscription(await pp.get(f.provider_ref), billing.plans).key);
  } catch { amount = null; }
  if (amount === null) return { code: "paypal_unavailable", status: 502 };
  await post("v2_refund_requests", { id: `rr_credit_${f.month}_${f.account_id.slice(0, 8)}`, account_id: f.account_id, provider_ref: f.provider_ref, env: f.env, amount, fee: 0, reason: "monthly_credit" }, "resolution=ignore-duplicates,return=minimal");
  await db(`v2_credit_flags?id=eq.${q(id)}&status=eq.PENDING`, { method: "PATCH", body: JSON.stringify({ status: "APPROVED", amount, decided_at: new Date().toISOString() }), headers: { prefer: "return=minimal" } });
  return { ok: true, status: "APPROVED", amount };
}

/** The command room's gold tab: the envelopes, their holds and grades, the calibration report, the credit. */
export async function goldRoom(req, path, { ok, renew, fail, bodyJson, billingNow }) {
  if (path === "/api/v2/admin/gold" && req.method === "GET") {
    const today = new Date().toISOString().slice(0, 10);
    const envelopes = await goldRows(`d=gte.${addDays(today, -45)}`, 60);
    const ids = envelopes.map((g) => g.id);
    const holds = ids.length ? ((await db(`v2_gold_claims?prediction_id=in.(${ids.map((i) => `"${i}"`).map(q).join(",")})&select=prediction_id,account_id,claimed_on,until`)) || []) : [];
    const grades = ids.length ? ((await db(`v2_outcomes?prediction_id=in.(${ids.map((i) => `"${i}"`).map(q).join(",")})&select=prediction_id,result,pct,graded_on`)) || []) : [];
    const [vault] = (await db("v2_brain_vault?kind=eq.signals&select=version,ciphertext,created_at&order=created_at.desc&limit=1")) || [];
    let signals = null;
    try { signals = vault ? JSON.parse(await openText(vault.ciphertext)) : null; } catch { signals = null; }
    const flags = (await db("v2_credit_flags?select=id,month,tier,rate,line,n,status,amount,decided_at,account_id&order=month.desc&limit=200")) || [];
    return ok({
      envelopes: envelopes.map((g) => {
        const h = holds.find((x) => x.prediction_id === g.id);
        const r = grades.find((x) => x.prediction_id === g.id);
        return { d: g.d, area: g.claim?.area || null, opens: g.due, held: h ? { account: h.account_id.slice(0, 8), since: h.claimed_on, until: h.until } : null, result: r ? { r: r.result, pct: r.pct, on: r.graded_on } : null };
      }),
      signals: signals ? { d: signals.d, ledger: signals.ledger, proposals: signals.proposals } : null,
      credit: { line: Number.isFinite(Number(((await config("credit")) || {}).line)) ? Number(((await config("credit")) || {}).line) : null, minClosed: CREDIT.minClosed, flags: flags.map((f) => ({ ...f, account: f.account_id.slice(0, 8), account_id: undefined })) },
    });
  }
  if (path === "/api/v2/admin/gold/credit-line" && req.method === "POST") {
    const b = await bodyJson(req, 128);
    const line = b?.line === null ? null : Number(b?.line);
    if (line !== null && !(Number.isInteger(line) && line >= CREDIT.minLine && line <= CREDIT.maxLine)) return fail("admin", "bad_request", 400, renew);
    await setConfig("credit", { line, set_at: new Date().toISOString() });
    await db("v2_security_audits", { method: "POST", body: JSON.stringify({ check_name: "credit_line", ok: true, detail: { line }, action: "credit_line_set" }), headers: { prefer: "return=minimal" } });
    return ok({ ok: true, line });
  }
  if (path === "/api/v2/admin/gold/credit" && req.method === "POST") {
    const b = await bodyJson(req, 256);
    if (!/^cf_\d{4}-\d{2}_[0-9a-f-]{36}$/.test(String(b?.id || "")) || !["approve", "dismiss"].includes(b?.decision)) return fail("admin", "bad_request", 400, renew);
    const r = await decideCredit(b.id, b.decision, { billingNow });
    if (r.code) return fail("admin", r.code, r.status, renew);
    return ok(r);
  }
  return null;
}

/** The calibration report from the mirror, sealed into the vault once per day (kind signals, status shadow). */
export async function sealSignals(report, { sealText, sha256hex }) {
  if (!report || !DAY.test(String(report.d))) return 0;
  const content = JSON.stringify({ d: report.d, ledger: report.ledger || {}, proposals: Array.isArray(report.proposals) ? report.proposals.slice(0, 100) : [] });
  await db("v2_brain_vault?on_conflict=version", {
    method: "POST",
    body: JSON.stringify([{ version: `signals-${report.d}`, kind: "signals", status: "shadow", committed_sha: await sha256hex(content), ciphertext: await sealText(content), metrics: { proposals: (report.proposals || []).length } }]),
    headers: { prefer: "resolution=ignore-duplicates,return=minimal" },
  });
  return 1;
}
