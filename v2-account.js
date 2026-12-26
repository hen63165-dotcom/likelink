// 👤 The account page of Radar V2: sign up with the terms and a passkey, sign in with the passkey, see
// the plan, pay through PayPal (only while the owner has opened the paid plans), cancel in one click,
// export or delete the account's data, see the day's sealed forecasts the plan opens. Every number on
// the page comes from /api/v2/me and /api/v2/me/picks; the dealer's details from /api/v2/business.
import { goldLine } from "/v2-check.js";

const TERMS = "v2-2026-11-30a";
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const msg = (t) => { $("[data-msg]").textContent = t || ""; };
const nf = new Intl.NumberFormat("he-IL");
const PRICES = { pro: { m: 149, y: 1390 }, biz: { m: 399, y: 3790 } };
const GOAL = { store: "חנות", affiliate: "קישורי שותפים", creator: "יצירת תוכן" };
const TIER = { free: "Free", pro: "Pro", business: "Business" };
const STATUS = { ACTIVE: "פעיל", PENDING: "ממתין לאישור PayPal", CANCELLED: "בוטל", SUSPENDED: "מושהה", EXPIRED: "הסתיים", PAYMENT_FAILED: "חיוב נכשל: הגישה מוקפאת" };
const day = (t) => (t ? new Date(t).toLocaleDateString("he-IL") : "—");

const b64 = (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s).length + 3) % 4)), (c) => c.charCodeAt(0));
const u64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function api(path, { method = "GET", body } = {}) {
  try {
    const r = await fetch(`/api/v2${path}`, { method, credentials: "same-origin", cache: "no-store", headers: body === undefined ? { accept: "application/json" } : { accept: "application/json", "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    let data = null;
    try { data = await r.json(); } catch { data = null; }
    return { status: r.status, data, res: r };
  } catch {
    return { status: 0, data: null };
  }
}
const why = (r) => ({ 0: "אין חיבור כרגע. אפשר לנסות שוב.", 429: "יותר מדי ניסיונות. אפשר לנסות שוב בעוד דקה.", 503: "החלק הזה מושהה לבדיקה. אפשר לנסות שוב מאוחר יותר." }[r.status] || {
  challenge_expired: "השלב פג. אפשר להתחיל שוב.", passkey_refused: "המפתח לא התקבל. אפשר לנסות שוב.", terms_required: "יש לאשר את התנאים.",
  gold_business_only: "את מעטפת הזהב נועלים במסלול Business.", gold_none: "המעטפה הנוכחית כבר נפתחה, והבאה נחתמת כשכל הסימנים מסכימים.", gold_taken: "חשבון אחר כבר נעל את המעטפה הזאת.", gold_one_at_a_time: "לחשבון שלך כבר יש מעטפה נעולה פתוחה.",
  billing_off: "הרכישה עדיין סגורה.", billing_not_ready: "המסלולים ב־PayPal עדיין לא הוכנו.", already_subscribed: "לחשבון כבר יש מסלול פעיל.", first_cycle_full: "מחזור הגישה הראשון מלא.", business_seats_full: "כל מושבי Business תפוסים. מושב נפתח כשמנוי משחרר אותו.", paypal_unavailable: "PayPal לא אישר. שום דבר לא השתנה. אפשר לנסות שוב.",
}[r.data?.error] || "הפעולה לא הושלמה. אפשר לנסות שוב.");

// A plan chosen on the home page (?plan=pro_y) opens this page on its period.
let period = /^(pro|biz)_y$/.test(new URLSearchParams(location.search).get("plan") || "") ? "y" : "m";
let me = null;
const KIND = { growth: "צמיחה בהזמנות", arrival: "הגעה למדינה", trap: "אזהרת מלכודת" };
const WHO = { v2: "רדאר V2", rank: "הדירוג הפשוט", random: "הגרלה" };

function paint() {
  for (const card of $$("[data-plan]")) {
    const p = PRICES[card.dataset.plan][period];
    card.querySelector("[data-price]").textContent = `₪${nf.format(p)}`;
    const save = Math.round((1 - p / (PRICES[card.dataset.plan].m * 12)) * 100);
    card.querySelector("[data-per]").textContent = period === "m" ? "לחודש · מתחדש כל חודש עד ביטול" : `לשנה · חיסכון של כ־${save}% · כ־₪${nf.format(Math.round(p / 12))} לחודש · תקופה אחת בלי חידוש אוטומטי`;
    const buy = card.querySelector("[data-buy]");
    buy.hidden = !canBuy();
  }
  $("[data-b2b]").hidden = !canBuy();
  for (const b of $$("[data-period]")) b.setAttribute("aria-pressed", String(b.dataset.period === period));
  $("[data-billing-note]").textContent = me?.billing?.on
    ? `התשלום ב־PayPal. נותרו ${nf.format(me.billing.seatsLeft)} מקומות במחזור הראשון.${seats ? ` במסלול Business פנויים ${nf.format(seats.left)} מושבים מתוך ${nf.format(seats.cap)}.` : ""}`
    : open ? "התשלום פתוח, דרך PayPal ובשקלים. פותחים חשבון בתחילת העמוד, ובוחרים כאן מסלול." : "הרכישה נפתחת בעמוד הזה. המחירים בשקלים, כולל הכול.";
}

const canBuy = () => Boolean(me && me.billing?.on && me.account.tier === "free");

async function dealer() {
  const r = await api("/business");
  if (r.status !== 200 || r.data?.set !== true) return;
  $("[data-dealer-name]").textContent = r.data.name || "—";
  $("[data-dealer-id]").textContent = r.data.dealerId || "—";
  $("[data-dealer-address]").textContent = r.data.address || "—";
  $("[data-dealer-contact]").textContent = r.data.contact || "—";
  $("[data-dealer]").hidden = false;
}

async function picks() {
  const list = $("[data-picks]");
  list.textContent = "";
  $("[data-picks-file]").hidden = true;
  const r = await api("/me/picks");
  if (r.status !== 200) { $("[data-picks-note]").textContent = why(r); return; }
  const { tier, open = 0, picks: rows = [] } = r.data;
  if (tier === "free") {
    $("[data-picks-note]").textContent = open
      ? `נעולות עכשיו ${nf.format(open)} תחזיות של רדאר V2. במסלול Free הן נפתחות ביום הציון שלהן, בספר ההוכחות.`
      : "עוד שקט: אין כרגע תחזית נעולה פתוחה של רדאר V2.";
    return;
  }
  $("[data-picks-note]").textContent = rows.length ? `${nf.format(rows.length)} תחזיות נעולות פתוחות. כל אחת מקבלת ציון בפומבי ביום שנקבע לה.` : "עוד שקט: אין כרגע תחזית נעולה פתוחה.";
  for (const p of rows.slice(0, 60)) {
    const li = document.createElement("li");
    const head = document.createElement("div");
    head.className = "k";
    head.textContent = `${WHO[p.contender] || p.contender} · ${KIND[p.kind] || p.kind} · ${p.h} ימים · נחתמה ${day(p.d)} · ציון ${day(p.due)}`;
    li.append(head);
    const row = document.createElement("div");
    if (p.capped) {
      // The crowding guard: held for the subscribers who already hold it; graded in public like every claim.
      row.textContent = "נעולה להגנת מנויים קיימים. הציון שלה מתפרסם בפומבי ביום שנקבע לה.";
    } else if (p.kind === "growth" || p.kind === "trap") {
      if (p.gold) row.append(p.gold.mine ? `מעטפת הזהב שלך · בלעדית עד ${day(p.gold.until)} · ` : "מעטפת זהב · ");
      (p.items || []).slice(0, 10).forEach((it, i) => {
        if (i) row.append(" · ");
        row.append(Object.assign(document.createElement("a"), { href: it.url, target: "_blank", rel: "noopener nofollow", textContent: `פריט ${it.id}` }));
      });
    } else {
      row.textContent = p.phrase || "";
    }
    li.append(row);
    list.append(li);
  }
  $("[data-picks-file]").hidden = tier !== "business";
}

// 🥇 The gold envelope: its state from the pulse (area, window and seal only) and, for Business, the one-holder lock.
const dmy = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}` : "");
async function goldBox() {
  const note = $("[data-gold-note]");
  const btn = $("[data-gold-claim]");
  btn.hidden = true;
  const r = await api("/pulse");
  const g = r.status === 200 ? goldLine(r.data?.gold, dmy) : null;
  note.textContent = g ? g.he : "מעטפת הזהב הראשונה נחתמת ביום הראשון שכל הסימנים מסכימים.";
  btn.hidden = !(g?.state === "open" && me?.account?.tier === "business");
}
$("[data-gold-claim]").addEventListener("click", async () => {
  const r = await api("/me/gold", { method: "POST", body: {} });
  if (r.status !== 200) { msg(why(r)); return; }
  msg(r.data.already ? `המעטפה כבר נעולה לך עד ${day(r.data.until)}.` : `המעטפה ננעלה לך בלבד עד ${day(r.data.until)}. היא נמצאת ברשימת התחזיות שלך.`);
  goldBox();
  picks();
});

function show(data) {
  me = data;
  $("[data-out]").hidden = Boolean(me);
  $("[data-in]").hidden = !me;
  if (me) {
    const sub = me.subscriptions.find((s) => ["ACTIVE", "PENDING", "PAYMENT_FAILED", "SUSPENDED"].includes(s.status)) || me.subscriptions[0];
    $("[data-tier]").textContent = TIER[me.account.tier] || me.account.tier;
    $("[data-sub]").textContent = sub ? `${TIER[sub.tier]} · ${STATUS[sub.status] || sub.status}${sub.until ? ` · עד ${day(sub.until)}` : ""}` : "אין";
    $("[data-since]").textContent = day(me.account.since);
    $("[data-goal]").textContent = GOAL[me.account.goal] || "—";
    $("[data-reterms]").hidden = me.account.termsCurrent;
    $("[data-cancel]").hidden = !sub || !["ACTIVE", "PENDING", "PAYMENT_FAILED", "SUSPENDED"].includes(sub.status);
    picks();
    goldBox();
  }
  paint();
}

// The Business seats, live from the server (counts only; null when unread, then nothing is said about them).
let seats = null;
// Whether the paid plans are open now, for a visitor who has no account yet.
let open = false;
async function loadSeats() {
  const r = await api("/plans");
  open = r.status === 200 && r.data?.on === true;
  seats = r.status === 200 && r.data?.businessSeats && Number.isInteger(r.data.businessSeats.left) ? r.data.businessSeats : null;
}

async function load() {
  await loadSeats();
  const r = await api("/me");
  if (r.status === 200) return show(r.data);
  if (r.status === 401) return show(null);
  show(null);
  msg(why(r));
}

async function createKey(publicKey) {
  const c = await navigator.credentials.create({ publicKey: { ...publicKey, challenge: b64(publicKey.challenge), user: { ...publicKey.user, id: b64(publicKey.user.id) }, excludeCredentials: [] } });
  return { id: c.id, clientDataJSON: u64(c.response.clientDataJSON), attestationObject: u64(c.response.attestationObject) };
}
async function useKey(publicKey) {
  const c = await navigator.credentials.get({ publicKey: { ...publicKey, challenge: b64(publicKey.challenge), allowCredentials: [] } });
  return { id: c.id, clientDataJSON: u64(c.response.clientDataJSON), authenticatorData: u64(c.response.authenticatorData), signature: u64(c.response.signature) };
}

$("[data-signup]").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  if (!window.PublicKeyCredential) return msg("הדפדפן הזה לא תומך במפתחות גישה. אפשר לפתוח את העמוד בדפדפן עדכני.");
  msg("יוצר מפתח גישה…");
  const o = await api("/auth/register/options", { method: "POST", body: { terms: f.get("terms") === "on", termsVersion: TERMS } });
  if (o.status !== 200) return msg(why(o));
  let credential;
  try { credential = await createKey(o.data.publicKey); } catch { return msg("יצירת המפתח בוטלה."); }
  const r = await api("/auth/register/verify", { method: "POST", body: { terms: true, termsVersion: TERMS, goal: f.get("goal"), locale: "he", challengeId: o.data.challengeId, credential } });
  if (r.status !== 200) return msg(why(r));
  msg("החשבון נוצר.");
  load();
});

const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Line\/|Snapchat|Pinterest/i;

$("[data-login]").addEventListener("click", async () => {
  if (!window.PublicKeyCredential) return msg("הדפדפן הזה לא תומך במפתחות גישה.");
  msg("");
  const o = await api("/auth/login/options", { method: "POST", body: {} });
  if (o.status !== 200) return msg(why(o));
  let credential;
  try { credential = await useKey(o.data.publicKey); } catch { return msg(IN_APP.test(navigator.userAgent || "") ? "בתוך אפליקציה (כמו אינסטגרם) מפתח גישה לא נפתח. לוחצים על ⋯ למעלה, בוחרים ״פתיחה בדפדפן״, ונכנסים שוב." : "הכניסה לא הושלמה. אפשר ללחוץ שוב ולאשר בטביעת אצבע, בזיהוי פנים או בקוד המכשיר."); }
  const r = await api("/auth/login/verify", { method: "POST", body: { challengeId: o.data.challengeId, credential } });
  if (r.status !== 200) return msg(why(r));
  msg("");
  load();
});

$("[data-accept]").addEventListener("click", async () => {
  const r = await api("/me/terms", { method: "POST", body: { terms: true, termsVersion: TERMS } });
  msg(r.status === 200 ? "התנאים אושרו." : why(r));
  load();
});

for (const b of $$("[data-period]")) b.addEventListener("click", () => { period = b.dataset.period; paint(); });
$("[data-picks-file]").addEventListener("click", () => { location.href = "/api/v2/me/picks?download=1&format=csv"; });
for (const card of $$("[data-plan]")) {
  card.querySelector("[data-buy]").addEventListener("click", async () => {
    const plan = `${card.dataset.plan}_${period}`;
    msg("מעביר ל־PayPal…");
    const r = await api("/billing/checkout", { method: "POST", body: { plan, business: $("[data-b2b-ok]").checked } });
    if (r.status === 200 && /^https:\/\/www\.(sandbox\.)?paypal\.com\//.test(r.data?.approve || "")) { location.href = r.data.approve; return; }
    msg(why(r));
  });
}

$("[data-cancel]").addEventListener("click", async () => {
  if (!confirm("לבטל את המנוי? החיוב הבא נעצר מיד ב־PayPal. ביטול תוך 14 יום מהתשלום מזכה בהחזר בניכוי 5% או ₪100, הנמוך מביניהם.")) return;
  msg("מבטל ב־PayPal…");
  const r = await api("/billing/cancel", { method: "POST", body: {} });
  msg(r.status === 200 ? "המנוי בוטל ב־PayPal." : why(r));
  load();
});

$("[data-export]").addEventListener("click", async () => {
  const r = await api("/me/export");
  if (r.status !== 200) return msg(why(r));
  const blob = new Blob([JSON.stringify(r.data, null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `likelink-radar-my-data-${day(Date.now()).replace(/\D/g, "")}.json` });
  document.body.append(a); a.click(); a.remove();
  msg("הקובץ ירד.");
});

$("[data-delete]").addEventListener("click", async () => {
  if (!confirm("למחוק את החשבון ואת הנתונים לצמיתות? מנוי פעיל יבוטל קודם ב־PayPal. רשומות תשלום נשמרות 7 שנים לפי חובת החוק.")) return;
  msg("מוחק…");
  const r = await api("/me/delete", { method: "POST", body: { confirm: "delete" } });
  msg(r.status === 200 ? "החשבון והנתונים נמחקו." : why(r));
  load();
});

$("[data-logout]").addEventListener("click", async () => { await api("/auth/logout", { method: "POST", body: {} }); msg("יצאת מהחשבון."); load(); });
$("[data-logout-all]").addEventListener("click", async () => { await api("/auth/logout-all", { method: "POST", body: {} }); msg("יצאת מכל המכשירים."); load(); });

// Back from PayPal: the page asks again until PayPal's own word arrives (at most a minute and a half).
(async () => {
  const back = new URLSearchParams(location.search).get("paypal");
  dealer();
  await load();
  if (back === "cancel") {
    // The page has just read PayPal's own word (load → /me). A subscription still waiting was never approved: it is
    // released, so the person can choose a plan again at once instead of waiting an hour.
    if (me?.account?.tier === "free" && me.subscriptions.some((s) => s.status === "PENDING") && !me.subscriptions.some((s) => s.status === "ACTIVE")) { await api("/billing/cancel", { method: "POST", body: {} }); await load(); }
    msg("התשלום ב־PayPal לא הושלם. שום דבר לא חויב.");
  }
  if (back === "ok") {
    msg("PayPal מאשר את התשלום. הגישה נפתחת ברגע שהאישור מגיע.");
    for (let i = 0; i < 9 && me?.account?.tier === "free"; i++) { await new Promise((r) => setTimeout(r, 10_000)); await load(); }
    if (me && me.account.tier !== "free") msg("המסלול פעיל.");
  }
})();
