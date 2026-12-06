// /radar-pro — the radar as its own product (Master Execution Order, item 7): what it is, real live
// examples from today's board (never a made-up one), the public self-grading record, the Basic and
// Pro tiers — with NO price and a waitlist until the owner approves the prices and switches billing
// on (radarPlans.js billingOf); then the price (monthly / yearly), the trial line and the upgrade
// button to PayPal (server: sub=radar-checkout). Bilingual (useL).
// No claim of uniqueness, no promised hit, no promised income: the proof is the public, sealed record.
import React, { useEffect, useMemo, useState } from "react";
import { BellRing, Check, Radar, ShieldCheck } from "lucide-react";
import { useMarketplace } from "../../context/MarketplaceContext";
import { getSessionToken } from "../../lib/auth.js";
import { acceptLegal, joinWaitlist } from "../../lib/legalConsent.js";
import { cancelRadarSubscription, fetchRadarSubscription, startRadarCheckout } from "../../lib/commerce.js";
import { RADAR_FEATURES, RADAR_GUARANTEE, RADAR_PLANS, RADAR_PRICES, accessOf, billingOf } from "../../lib/growth/radarPlans.js";
import { ConceptCard, TrialBanner } from "./radar";
import { loadBoard } from "./radarLoad.js";
import { STUDIO_SIGNUP } from "./PublicShell";
import { Go, Spinner, useL } from "./kit";
import { usePlainL } from "./radarDisplay.jsx";

const dm = (iso) => (typeof iso === "string" && iso.length >= 10 ? `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}` : "");

function Waitlist({ planId }) {
  const { L } = usePlainL();
  const [state, setState] = useState("idle");
  async function join() {
    setState("busy");
    const token = (await getSessionToken().catch(() => null)) || "";
    if (!token) { setState("signin"); return; }
    const r = await joinWaitlist(token, planId).catch(() => ({ ok: false }));
    setState(r?.ok ? "joined" : "error");
  }
  if (state === "joined") return <p className="mt-3 font-bold" role="status"><Check size={16} aria-hidden="true" /> {L("נרשמת לרשימת ההמתנה. נעדכן במייל לפני שמשהו משתנה.", "You're on the waitlist. We'll e-mail you before anything changes.")}</p>;
  return (
    <div className="mt-3">
      <button type="button" onClick={join} disabled={state === "busy"} className="lx-btn lx-btn-ink w-full" style={{ minHeight: 48 }}>
        <BellRing size={16} aria-hidden="true" /> {L("הצטרפות לרשימת ההמתנה", "Join the waitlist")}
      </button>
      {state === "signin" ? <p className="mt-2 text-[13px]">{L("צריך חשבון כדי להירשם. ", "An account is needed to join. ")}<Go to={STUDIO_SIGNUP} className="font-bold underline">{L("פתיחת חשבון חינם", "Open a free account")}</Go></p> : null}
      {state === "error" ? <p className="mt-2 text-[13px]" role="alert">{L("לא הצלחנו לרשום כרגע. נסו שוב בעוד רגע.", "We couldn't sign you up right now. Try again in a moment.")}</p> : null}
    </div>
  );
}

/** Upgrade (only while the owner's billing switch is on): consent, then PayPal's own approval page. */
function Upgrade({ planId, period }) {
  const { L } = usePlainL();
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState("idle");
  async function go() {
    if (!consent) { setState("consent"); return; }
    setState("busy");
    const token = (await getSessionToken().catch(() => null)) || "";
    if (!token) { setState("signin"); return; }
    const a = await acceptLegal(token, "checkout").catch(() => ({ ok: false }));
    if (!a?.ok) { setState("error"); return; }
    const r = await startRadarCheckout(token, planId, period).catch(() => ({ ok: false }));
    if (r?.ok && r.approveUrl) { window.location.assign(r.approveUrl); return; }
    setState(r?.error === "active_subscription_exists" ? "active" : "error");
  }
  return (
    <div className="mt-3">
      <label className="flex items-start gap-2 text-[13px] leading-5">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 3 }} />
        <span>{L("קראתי ואני מסכימה ", "I have read and agree to ")}<a href="/legal" className="underline">{L("לתנאים, לפרטיות ולמדיניות הביטול", "the terms, privacy and cancellation policy")}</a></span>
      </label>
      <button type="button" onClick={go} disabled={state === "busy"} className="lx-btn lx-btn-ink mt-2 w-full" style={{ minHeight: 48 }}>{L("שדרוג דרך PayPal", "Upgrade with PayPal")}</button>
      {state === "consent" ? <p className="mt-2 text-[13px]" role="alert">{L("צריך לסמן את האישור לתנאים.", "Please tick the terms box.")}</p> : null}
      {state === "signin" ? <p className="mt-2 text-[13px]">{L("צריך חשבון כדי לשדרג. ", "An account is needed to upgrade. ")}<Go to={STUDIO_SIGNUP} className="font-bold underline">{L("פתיחת חשבון חינם", "Open a free account")}</Go></p> : null}
      {state === "active" ? <p className="mt-2 text-[13px]" role="status">{L("כבר יש לך מנוי פעיל לרדאר.", "You already have an active radar subscription.")}</p> : null}
      {state === "error" ? <p className="mt-2 text-[13px]" role="alert">{L("לא הצלחנו להתחיל את התשלום. לא בוצע חיוב.", "We couldn't start the payment. Nothing was charged.")}</p> : null}
    </div>
  );
}

/**
 * The radar's plans, like a product pricing page: the free side, Basic and Pro side by side, the
 * monthly / yearly switch, the money-back box and (on /radar) the visitor's own subscription. Prices
 * and the PayPal button appear only while the owner's billing switch is on (billingOf); before that,
 * the waitlist. Used on /radar-pro and in the "מסלולים ומחיר" tab of /radar.
 */
export function RadarTiers({ withAccount = false }) {
  const { L, lang } = usePlainL();
  const { settings } = useMarketplace();
  const billing = billingOf(settings);
  const access = accessOf(settings);
  const [period, setPeriod] = useState("monthly");
  const freeRows = [
    L("הרקורד הציבורי של כל הקביעות, עם הציון שלהן", "The public record of every call, with its grade"),
    L("ספר החתימות בביטקוין, לבדיקה של כל אחד", "The ledger sealed in Bitcoin, for anyone to check"),
    L("האתגר השבועי: החוש השישי שלך מול הרדאר", "The weekly challenge: your sixth sense against the radar"),
    L("כפתור הקסם: בדיקת כל מוצר מאליאקספרס", "The magic button: check any AliExpress product"),
  ];
  return (
      <section id="radar-tiers" className="lx-wrap mt-10" aria-labelledby="rp-tiers" style={{ scrollMarginTop: 140 }}>
        <h2 id="rp-tiers" className="lx-display text-[24px] md:text-[30px]">{L("המסלולים", "The tiers")}</h2>
        {billing.enabled ? (
          <>
            <p className="mt-2 text-[14px]">{access.state === "TRIAL" ? L(`עכשיו תקופת ניסיון חינם (עוד ${access.daysLeft} ימים), בלי כרטיס אשראי ובלי חיוב אוטומטי בסופה. אחריה הרדאר נמשך במנוי.`, `A free trial is on now (${access.daysLeft} days left), no card and no automatic charge when it ends. After it, the radar continues with a subscription.`) : L("המנוי מתחדש כל חודש עד שמבטלים. המנוי השנתי הוא תקופה אחת של 12 חודשים, בלי חידוש אוטומטי. ביטול בכל עת לפי מדיניות הביטול.", "Monthly renews until you cancel. Yearly is one 12-month term with no automatic renewal. Cancel any time under the cancellation policy.")}</p>
            <div className="mt-3 flex gap-2" role="group" aria-label={L("תקופת חיוב", "Billing period")}>
              {[["monthly", L("חודשי", "Monthly")], ["yearly", L("שנתי (חודשיים מתנה)", "Yearly (2 months free)")]].map(([k, t]) => (
                <button key={k} type="button" onClick={() => setPeriod(k)} aria-pressed={period === k} className={`lx-btn ${period === k ? "lx-btn-ink" : "lx-btn-ghost"}`} style={{ minHeight: 38, padding: "4px 14px", fontSize: 14 }}>{t}</button>
              ))}
            </div>
          </>
        ) : (
          <p className="mt-2 text-[14px]">{L("הרדאר פתוח היום לכולם בחינם. המסלולים בהכנה: המחיר עוד לא נקבע ואין עדיין אפשרות לשלם. רשימת ההמתנה לא מחייבת בכלום.", "The radar is free and open to everyone today. The tiers are in preparation: no price is set and nothing can be paid yet. The waitlist commits you to nothing.")}</p>
        )}
        <div className="lx-rdr-plans mt-4">
          <article className="lx-card lx-rdr-plan p-5">
            <h3 className="text-[20px] font-extrabold">{L("חינם", "Free")}</h3>
            <p className="text-[14px]" style={{ color: "var(--lx-mute)" }}>{L("ההוכחה, לכל אחד", "The proof, for everyone")}</p>
            <p className="mt-2 text-[22px] font-extrabold">{L("בלי תשלום", "No charge")}</p>
            <ul className="mt-3 grid gap-1.5 text-[14px] leading-6">
              {freeRows.map((f) => <li key={f} className="flex gap-2"><Check size={16} aria-hidden="true" style={{ flex: "0 0 16px", marginTop: 4 }} /> {f}</li>)}
            </ul>
            <Go to="/radar#proof" className="lx-btn lx-btn-ghost mt-3 w-full" style={{ minHeight: 48 }}>{L("לראות את ההוכחה", "See the proof")}</Go>
          </article>
          {Object.values(RADAR_PLANS).map((p) => (
            <article key={p.id} className={`lx-card lx-rdr-plan p-5${p.id === "radar_basic" ? " is-main" : ""}`}>
              <h3 className="text-[20px] font-extrabold">{p.name[lang] || p.name.he}</h3>
              <p className="text-[14px]" style={{ color: "var(--lx-muted)" }}>{p.tagline[lang] || p.tagline.he}</p>
              {billing.enabled && RADAR_PRICES[p.id] ? (
                <p className="mt-2 text-[22px] font-extrabold">₪{billing.prices[p.id][period]}<span className="text-[14px] font-normal"> {period === "yearly" ? L("לשנה", "a year") : L("לחודש", "a month")}</span></p>
              ) : (
                <p className="mt-2 font-bold">{RADAR_PRICES[p.id] ? L("מחיר: עוד לא נקבע", "Price: not set yet") : L("בקרוב · רשימת המתנה", "Coming later · waitlist")}</p>
              )}
              <ul className="mt-3 grid gap-1.5 text-[14px] leading-6">
                {p.features.map((f) => <li key={f} className="flex gap-2"><Check size={16} aria-hidden="true" style={{ flex: "0 0 16px", marginTop: 4 }} /> {L(RADAR_FEATURES[f].he, RADAR_FEATURES[f].en)}</li>)}
              </ul>
              {billing.enabled && RADAR_PRICES[p.id] ? <Upgrade planId={p.id} period={period} /> : <Waitlist planId={p.id} />}
            </article>
          ))}
        </div>
        {billing.enabled && RADAR_GUARANTEE.live ? (
          <div className="lx-card mt-4 p-5" style={{ boxShadow: "none", border: "2px solid #0b0b0b", background: "#fffbeb" }}>
            <p className="text-[18px] font-extrabold"><ShieldCheck size={20} strokeWidth={1.5} aria-hidden="true" style={{ display: "inline", verticalAlign: "-4px", marginInlineEnd: 6 }} />{L("קביעת צלף שהחטיאה? החודש הבא עלינו.", "A sniper call that missed? Next month is on us.")}</p>
            <p className="mt-1 text-[14px] leading-6">{L(RADAR_GUARANTEE.termsHe.replace(/\s*❌\s*/g, " החטאה "), "If a radar sniper call sealed in a month you paid for is graded a miss after 14 days, one month's price comes back to you. At most one month per paid month. The refund is sent in PayPal within 14 days of the grade.")}</p>
          </div>
        ) : null}
        {withAccount ? <><ReturnStatus /><MySubscription /></> : null}
      </section>
  );
}

/** After PayPal's return: the server asks PayPal for the real status (never the redirect alone). */
function ReturnStatus() {
  const { L } = usePlainL();
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (typeof location === "undefined") return;
    const q = new URLSearchParams(location.search).get("sub");
    if (q === "cancel") { setMsg(L("התשלום בוטל ב־PayPal. לא בוצע חיוב.", "The payment was cancelled at PayPal. Nothing was charged.")); return; }
    if (q !== "return") return;
    (async () => {
      const token = (await getSessionToken().catch(() => null)) || "";
      const r = token ? await fetchRadarSubscription(token).catch(() => null) : null;
      setMsg(r?.access ? L("המנוי לרדאר פעיל. תודה!", "Your radar subscription is active. Thank you!") : L("PayPal עוד לא אישר את המנוי. נבדוק שוב כשתחזרי לעמוד.", "PayPal hasn't confirmed the subscription yet. We'll check again when you come back."));
    })();
  }, []);
  return msg ? <p className="lx-card mt-4 p-3 text-[14px]" role="status" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>{msg}</p> : null;
}

/**
 * The signed-in visitor's own radar subscription, with the cancel button (Consumer Protection Law:
 * cancelling is as easy as subscribing). The server cancels at PayPal first and applies the site's
 * cancellation terms; nothing here decides a date or an amount.
 */
function MySubscription() {
  const { L } = usePlainL();
  const [sub, setSub] = useState(null);
  const [state, setState] = useState("idle");
  const [result, setResult] = useState(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const token = (await getSessionToken().catch(() => null)) || "";
      if (!token) return;
      const r = await fetchRadarSubscription(token).catch(() => null);
      if (live && r?.ok && r.subscription && ["active", "pending", "cancelled"].includes(r.subscription.status)) setSub({ ...r.subscription, access: r.access });
    })();
    return () => { live = false; };
  }, []);
  if (!sub) return null;
  const plan = RADAR_PLANS[sub.planId];
  const name = plan ? L(plan.name.he, plan.name.en) : sub.planId;
  async function cancel() {
    const ok = typeof window === "undefined" ? false : window.confirm(L(
      "לבטל את המנוי לרדאר? החיוב הבא לא יתבצע. בתוך 14 יום מהתשלום הראשון מקבלים החזר (פחות דמי ביטול של 5%, עד ₪100). במנוי חודשי אחרי 14 יום, הגישה נשארת עד סוף החודש ששולם.",
      "Cancel the radar subscription? No further charge will be made. Within 14 days of the first payment you get a refund (minus a 5% fee, up to ₪100). On a monthly plan after 14 days, access stays until the end of the paid month.",
    ));
    if (!ok) return;
    setState("busy");
    const token = (await getSessionToken().catch(() => null)) || "";
    const r = token ? await cancelRadarSubscription(token).catch(() => ({ ok: false })) : { ok: false };
    if (r?.ok) { setSub({ ...r.subscription, access: Date.parse(r.subscription?.expiresAt || "") > Date.now() }); setResult(r.terms || null); setState("done"); }
    else setState(r?.error === "paypal_unreachable" || r?.error === "paypal_cancel_failed" ? "paypal" : "error");
  }
  return (
    <div className="lx-card mt-4 p-4" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }} aria-live="polite">
      <h2 className="text-[17px] font-extrabold">{L("המנוי שלי", "My subscription")}</h2>
      <p className="mt-1 text-[14px]">
        {name} · ₪{sub.price} {sub.billingPeriod === "yearly" ? L("לשנה", "a year") : L("לחודש", "a month")} · {
          sub.status === "active" ? L("פעיל", "active")
            : sub.status === "pending" ? L("מחכה לאישור של PayPal", "waiting for PayPal's approval")
              : sub.access ? L(`בוטל · הגישה עד ${dm(sub.expiresAt)}`, `cancelled · access until ${dm(sub.expiresAt)}`) : L("בוטל", "cancelled")
        }
      </p>
      {result?.refund?.amount > 0 ? <p className="mt-1 text-[13px]">{L(`נרשמה בקשת החזר של ₪${result.refund.amount}. ההחזר יבוצע דרך PayPal.`, `A refund request of ₪${result.refund.amount} was recorded. The refund is made through PayPal.`)}</p> : null}
      {sub.status === "active" || sub.status === "pending" ? (
        <button type="button" onClick={cancel} disabled={state === "busy"} className="lx-btn lx-btn-ghost mt-3" style={{ minHeight: 44 }}>{L("ביטול המנוי", "Cancel subscription")}</button>
      ) : null}
      {state === "paypal" ? <p className="mt-2 text-[13px]" role="alert">{L("PayPal לא ענה, ולכן לא בוטל כלום. אפשר לנסות שוב בעוד כמה דקות.", "PayPal didn't answer, so nothing was cancelled. Try again in a few minutes.")}</p> : null}
      {state === "error" ? <p className="mt-2 text-[13px]" role="alert">{L("הביטול לא הצליח ולא שונה כלום. אפשר לנסות שוב.", "The cancellation didn't go through and nothing changed. Please try again.")}</p> : null}
    </div>
  );
}

export function RadarProPage() {
  const { L, lang } = usePlainL();
  const [board, setBoard] = useState(undefined);
  useEffect(() => {
    let live = true;
    loadBoard().then((b) => { if (live) setBoard(b); });
    return () => { live = false; };
  }, []);
  const examples = useMemo(() => {
    const cs = board?.concepts || [];
    const rank = (c) => (c.window === "OPEN" ? 0 : c.stage === "EMERGING" ? 1 : c.stage === "RISING" ? 2 : 3);
    return cs.filter((c) => c.stage !== "UNVERIFIED").sort((a, b) => rank(a) - rank(b) || (b.alpha?.score ?? -1) - (a.alpha?.score ?? -1)).slice(0, 3);
  }, [board]);
  const record = board?.record;
  const hot = board?.site?.hot || [];

  return (
    <>
      <section className="lx-profile">
        <div className="lx-wrap py-10 md:py-16">
          <p className="lx-kicker mb-3"><Radar size={14} aria-hidden="true" /> {L("רדאר הטרנדים של LikeLink2", "The LikeLink2 trend radar")}</p>
          <h1 className="lx-profile-name">{L("לראות מה מתחיל לעלות, עם המספרים", "See what is starting to rise, with the numbers")}</h1>
          <p className="mt-3 max-w-2xl text-[16px] leading-7">{L("כל יום הרדאר מודד באליאקספרס את קצב ההזמנות, מוכרים חדשים ומחיר לכ־60 סוגי מוצרים, ובודק בהשלמות החיפוש של גוגל ויוטיוב בעשרות מדינות איפה כבר מחפשים אותם. כל סימון נשמר עם תאריך ונבדק אחרי 14 יום, והתוצאה מוצגת לכולם.", "Every day the radar measures order speed, new sellers and price for about 60 kinds of products on AliExpress, and checks Google and YouTube search suggestions in dozens of countries to see where people already search for them. Every call is saved with its date and graded 14 days later, in public.")}</p>
          <p className="mt-2 text-[13px]" style={{ color: "var(--lx-muted)" }}>{L("כל קביעה של הרדאר נחתמת מראש ונבדקת בפומבי, עם המקור והתאריך של כל מספר: רואים בדיוק כמה פגעו, עוד לפני שמצטרפים.", "Every radar call is sealed in advance and graded in public, with each number's source and date: you see exactly how many hit before you join.")}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Go to="/radar" className="lx-btn lx-btn-ink" style={{ minHeight: 52 }}>{L("לרדאר של היום", "Today's radar")}</Go>
            <a href="#radar-tiers" className="lx-btn lx-btn-ghost" style={{ minHeight: 52 }}>{L("המסלולים", "The tiers")}</a>
          </div>
          <TrialBanner />
          <ReturnStatus />
          <MySubscription />
        </div>
      </section>

      <section className="lx-wrap mt-8" aria-labelledby="rp-live">
        <h2 id="rp-live" className="lx-display text-[24px] md:text-[30px]">{L("דוגמאות חיות מהלוח של היום", "Live examples from today's board")}</h2>
        {board === undefined ? <div className="mt-6"><Spinner /></div> : null}
        {board === null ? <p className="mt-3">{L("הלוח של היום עוד לא זמין. אפשר לנסות שוב בעוד כמה דקות.", "Today's board isn't available yet. Try again in a few minutes.")}</p> : null}
        {board ? (
          <>
            <p className="mt-2 text-[13px]" style={{ color: "var(--lx-muted)" }}>{L(`עודכן ${dm(board.at)} · מקור: אליאקספרס, גוגל ויוטיוב`, `Updated ${dm(board.at)} · source: AliExpress, Google and YouTube`)}</p>
            {examples.length ? <ul className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">{examples.map((c) => <ConceptCard key={c.id} c={c} />)}</ul> : <p className="mt-3">{L("היום עוד אין סוג מוצר עם כיוון מדוד. הכיוון מופיע אחרי שתי מדידות בהפרש של יומיים.", "No kind has a measured direction yet today. A direction appears after two readings two days apart.")}</p>}
            {hot.length ? <p className="mt-4 text-[14px]">{L(`בנוסף: ${hot.length} מוצרים באתר שההזמנות שלהם מאיצות השבוע, לפי AliExpress.`, `Also: ${hot.length} products on the site whose orders are speeding up this week, per AliExpress.`)}</p> : null}
            <div className="lx-card mt-4 flex items-start gap-3 p-4" style={{ boxShadow: "none", border: "1px solid var(--lx-line)" }}>
              <ShieldCheck size={22} aria-hidden="true" style={{ flex: "0 0 22px", color: "#16a34a" }} />
              <p className="text-[14px] leading-6">{record?.graded ? L(`הדיוק עד היום: מתוך ${record.graded} סימונים שנבדקו, ${record.hits} באמת עלו (${record.accuracy}%).`, `Accuracy so far: of ${record.graded} graded calls, ${record.hits} really rose (${record.accuracy}%).`) : L(`עוד אין סימונים שעברו 14 יום. ${record?.pending ? `${record.pending} מחכים לבדיקה.` : ""} התוצאה תוצג כאן, גם אם היא לא טובה.`, `No call has passed 14 days yet. ${record?.pending ? `${record.pending} are waiting.` : ""} The result will show here, good or bad.`)}</p>
            </div>
          </>
        ) : null}
      </section>

      <RadarTiers />
    </>
  );
}
