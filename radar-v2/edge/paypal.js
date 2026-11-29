// 💳 PayPal for Radar V2's tiers (the owner, 29.11: prices in shekels, PayPal only, the project's own
// PayPal credentials read as they are). A subscription is opened at PayPal and only PayPal's own word
// changes access: every webhook is checked with PayPal's verify-webhook-signature before anything is
// written, and the subscription is then read back from PayPal itself. The yearly plans are one
// 12-month term with no automatic renewal (the site's rule, Consumer Protection Law 13א). Pure apart
// from `fetchImpl`.
export const V2_PLANS = Object.freeze({
  pro_m: { tier: "pro", months: 1, price: 149, name: "LikeLink Radar Pro · חודשי" },
  pro_y: { tier: "pro", months: 12, price: 1390, name: "LikeLink Radar Pro · שנתי" },
  biz_m: { tier: "business", months: 1, price: 399, name: "LikeLink Radar Business · חודשי" },
  biz_y: { tier: "business", months: 12, price: 3790, name: "LikeLink Radar Business · שנתי" },
});
export const CURRENCY = "ILS";
export const FIRST_CYCLE_CAP = 100; // "מחזור גישה ראשון — מוגבל ל־100 חשבונות פעילים" (the owner, 29.11)
export const WEBHOOK_EVENTS = Object.freeze([
  "BILLING.SUBSCRIPTION.ACTIVATED", "BILLING.SUBSCRIPTION.CANCELLED", "BILLING.SUBSCRIPTION.SUSPENDED",
  "BILLING.SUBSCRIPTION.EXPIRED", "BILLING.SUBSCRIPTION.PAYMENT.FAILED", "PAYMENT.SALE.COMPLETED", "PAYMENT.SALE.DENIED",
]);

export const apiBase = (env) => (env === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");
export const paypalEnv = (raw) => (String(raw || "").toLowerCase() === "live" ? "live" : "sandbox");

export function planBody(productId, key) {
  const p = V2_PLANS[key];
  const yearly = p.months === 12;
  return {
    product_id: productId, name: p.name, status: "ACTIVE",
    billing_cycles: [{ frequency: { interval_unit: yearly ? "YEAR" : "MONTH", interval_count: 1 }, tenure_type: "REGULAR", sequence: 1, total_cycles: yearly ? 1 : 0, pricing_scheme: { fixed_price: { value: String(p.price), currency_code: CURRENCY } } }],
    payment_preferences: { auto_bill_outstanding: true, payment_failure_threshold: 1, setup_fee_failure_action: "CANCEL" },
  };
}

export function client({ env, id, secret, fetchImpl = fetch }) {
  const base = apiBase(env);
  let token = null;
  const auth = async () => {
    if (token) return token;
    const r = await fetchImpl(`${base}/v1/oauth2/token`, { method: "POST", headers: { authorization: `Basic ${btoa(`${id}:${secret}`)}`, "content-type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" });
    if (!r.ok) throw new Error(`paypal_auth_${r.status}`);
    token = (await r.json()).access_token;
    return token;
  };
  const call = async (method, path, body, extra = {}) => {
    const r = await fetchImpl(`${base}${path}`, { method, headers: { authorization: `Bearer ${await auth()}`, "content-type": "application/json", ...extra }, body: body ? JSON.stringify(body) : undefined });
    const t = await r.text();
    if (!r.ok) throw new Error(`paypal_${path.split("/")[2] || "call"}_${r.status}`);
    return t ? JSON.parse(t) : {};
  };
  return {
    /** The product, the four plans and the webhook, once per environment (ids kept by the caller). */
    async setup(existing = {}, webhookUrl) {
      const out = { ...existing };
      if (!out.product) out.product = (await call("POST", "/v1/catalogs/products", { name: "LikeLink Radar V2", type: "SERVICE", category: "SOFTWARE" }, { "PayPal-Request-Id": `ll2v2-product-${env}` })).id;
      out.plans = { ...(out.plans || {}) };
      for (const key of Object.keys(V2_PLANS)) if (!out.plans[key]) out.plans[key] = (await call("POST", "/v1/billing/plans", planBody(out.product, key), { "PayPal-Request-Id": `ll2v2-plan-${env}-${key}-${V2_PLANS[key].price}` })).id;
      if (!out.webhook) out.webhook = (await call("POST", "/v1/notifications/webhooks", { url: webhookUrl, event_types: WEBHOOK_EVENTS.map((name) => ({ name })) })).id;
      return out;
    },
    subscribe: (planId, accountId, urls) => call("POST", "/v1/billing/subscriptions", {
      plan_id: planId, custom_id: accountId,
      application_context: { brand_name: "LikeLink", locale: "he-IL", shipping_preference: "NO_SHIPPING", user_action: "SUBSCRIBE_NOW", return_url: urls.ok, cancel_url: urls.cancel },
    }),
    get: (id) => call("GET", `/v1/billing/subscriptions/${encodeURIComponent(id)}`),
    cancel: (id) => call("POST", `/v1/billing/subscriptions/${encodeURIComponent(id)}/cancel`, { reason: "Cancelled by the subscriber in LikeLink" }),
    /** PayPal's own check of a webhook: SUCCESS only when PayPal signed this exact body for this webhook. */
    async verify(headers, rawBody, webhookId) {
      const h = (k) => headers.get(k) || "";
      if (!h("paypal-transmission-sig") || !webhookId) return false;
      const r = await call("POST", "/v1/notifications/verify-webhook-signature", {
        auth_algo: h("paypal-auth-algo"), cert_url: h("paypal-cert-url"), transmission_id: h("paypal-transmission-id"),
        transmission_sig: h("paypal-transmission-sig"), transmission_time: h("paypal-transmission-time"), webhook_id: webhookId, webhook_event: JSON.parse(rawBody),
      });
      return r.verification_status === "SUCCESS";
    },
  };
}

/** What a verified event means for access: the subscription id, its new state and the tier. */
export function eventEffect(evt = {}) {
  const r = evt.resource || {};
  const sub = r.billing_agreement_id || (String(evt.event_type || "").startsWith("BILLING.SUBSCRIPTION") ? r.id : null) || null;
  const state = {
    "BILLING.SUBSCRIPTION.ACTIVATED": "ACTIVE", "BILLING.SUBSCRIPTION.CANCELLED": "CANCELLED", "BILLING.SUBSCRIPTION.SUSPENDED": "SUSPENDED",
    "BILLING.SUBSCRIPTION.EXPIRED": "EXPIRED", "BILLING.SUBSCRIPTION.PAYMENT.FAILED": "PAYMENT_FAILED", "PAYMENT.SALE.DENIED": "PAYMENT_FAILED",
  }[evt.event_type] || null;
  const amount = Number(r.amount?.total ?? r.amount?.value ?? NaN);
  const currency = r.amount?.currency || r.amount?.currency_code || null;
  return { sub, state, amount: Number.isFinite(amount) ? amount : null, currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : null };
}

/** Which tier an account has from its subscriptions: the best one that is ACTIVE, or still within a
 *  cancelled period that was paid for. */
export function tierOf(subs = [], now = Date.now()) {
  const rank = { free: 0, pro: 1, business: 2 };
  let best = "free";
  for (const s of subs) {
    const live = s.status === "ACTIVE" || (s.status === "CANCELLED" && s.period_end && Date.parse(s.period_end) > now);
    if (live && rank[s.tier] > rank[best]) best = s.tier;
  }
  return best;
}

// The site's cancellation rules, the same numbers the V2 terms state (src/lib/billing/cancellation.js
// is the site's copy; this one reads V2's own records). 14ג: within 14 days of the first payment, a
// refund minus the lower of 5% and ₪100 and access ends now; a monthly plan after that keeps access to
// the end of the paid month; a yearly plan keeps the months already started and refunds the rest. A
// refund is never sent by the code: it is a request the owner pays through PayPal.
const DAY = 86400000;
const round2 = (n) => Math.round(Number(n) * 100) / 100;
export function addMonths(ms, months) {
  const d = new Date(ms);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()));
  t.setUTCDate(Math.min(d.getUTCDate(), new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()));
  return t.getTime();
}
export function cancelTerms({ planKey, startedAt, nextBillingAt = null, now = Date.now() } = {}) {
  const plan = V2_PLANS[planKey];
  const started = Date.parse(startedAt || "");
  if (!plan || !Number.isFinite(started)) return { accessUntil: new Date(now).toISOString(), refund: null };
  if (now - started <= 14 * DAY) {
    const fee = round2(Math.min(plan.price * 0.05, 100));
    return { accessUntil: new Date(now).toISOString(), refund: { amount: round2(plan.price - fee), fee, reason: "cooling_off_14d" } };
  }
  if (plan.months === 12) {
    let n = 1;
    while (n < 12 && addMonths(started, n) <= now) n++;
    const amount = round2((plan.price * (12 - n)) / 12);
    return { accessUntil: new Date(addMonths(started, n)).toISOString(), refund: amount > 0 ? { amount, fee: 0, reason: "yearly_unused_months" } : null };
  }
  const next = Date.parse(nextBillingAt || "");
  return { accessUntil: new Date(Math.max(Number.isFinite(next) ? next : addMonths(started, 1), now)).toISOString(), refund: null };
}

/** PayPal's own state of a subscription, read back after every event (the event alone never decides). */
export function readSubscription(s = {}, plans = {}) {
  const key = Object.keys(plans).find((k) => plans[k] === s.plan_id) || null;
  const status = { APPROVAL_PENDING: "PENDING", APPROVED: "PENDING", ACTIVE: "ACTIVE", SUSPENDED: "SUSPENDED", CANCELLED: "CANCELLED", EXPIRED: "EXPIRED" }[s.status] || null;
  const account = /^[0-9a-f-]{36}$/.test(String(s.custom_id || "")) ? s.custom_id : null;
  return { key, tier: key ? V2_PLANS[key].tier : null, status, account, startedAt: s.start_time || null, nextBillingAt: s.billing_info?.next_billing_time || null };
}
