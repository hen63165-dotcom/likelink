// 🏛️ The command room (/admin, the owner only; loaded only after the server confirmed her session).
// Everything here is read from the V2 function's own answers: counts and sums the database computed, the
// security log as the sentinel wrote it, the daily digests, PayPal's state. Nothing is typed in.
// Tone: short, plain, no exclamation marks (the owner, 29.11). 15 minutes without activity ends the
// session; any answer that says the session ended closes the room.
import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../lib/v2/passkey.js";

const AdminView = lazy(() => import("./AdminView"));
const ChannelsTab = lazy(() => import("./ChannelsTab"));
const CreativeTab = lazy(() => import("./CreativeTab"));
const SeatsTab = lazy(() => import("./SeatsTab"));
const GoldTab = lazy(() => import("./GoldTab"));
const IDLE_MS = 15 * 60_000;
const nf = new Intl.NumberFormat("he-IL");
const ils = (n) => `₪${nf.format(Math.round(Number(n) || 0))}`;
const when = (t) => (t ? new Date(t).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" }) : "—");
const Ltr = ({ children }) => <bdi dir="ltr">{children}</bdi>;

const TABS = [
  ["overview", "סקירה"],
  ["digests", "דוחות יומיים"],
  ["security", "אבטחה"],
  ["billing", "תשלומים"],
  ["backups", "גיבויים"],
  ["creative", "תור אישור"],
  ["channels", "חיבורי ערוצים"],
  ["seats", "מושבים ודליפות"],
  ["gold", "זהב וזיכויים"],
  ["alerts", "התראות"],
  ["site", "ניהול האתר"],
];
const FLAG_LABELS = { public: "כל הנתיבים הציבוריים", go: "קישורים חכמים", verify: "אימות יום חתום", pulse: "הדופק הציבורי", ingest: "קליטה מהריצה היומית", accounts: "כניסה והרשמה", billing: "רכישת מסלולים" };
const CHECK_LABELS = { sentinel_outside: "בדיקת השומר מבחוץ", rls_and_triggers: "הרשאות ונעילות במסד", isolate: "נתיב הושהה", admin_block: "ניסיון כניסה נחסם", owner_flag: "שינוי מתג", owner_key_registered: "מפתח הבעלים נרשם", owner_reset: "מפתח הבעלים אופס", billing_setup: "הכנת PayPal", billing_switch: "מתג התשלומים", business_details: "פרטי העסק", paypal_webhook: "הודעת PayPal שלא אומתה", backup_restore: "שחזור מגיבוי", channel_connected: "ערוץ חובר", channel_removed: "ערוץ הוסר", evolve_promote: "ניסוח קודם אחרי מבחן", evolve_rollback: "גרסה הוחזרה אוטומטית", creative_decision: "החלטה על חבילת תוכן", seats: "מכסת מושבים", leak_block: "חסימת חשבון מדליף", credit_line: "קו הזיכוי החודשי" };
// The parts of an hourly snapshot (the V2 function's backup module, BACKUP.tables), as she reads them.
const PART_LABELS = { days: "ימים חתומים", reveals: "גיליונות שנחשפו", entities: "מוצרים במעקב", predictions: "תחזיות", outcomes: "ציונים", vault: "גרסאות במוח", config: "הגדרות הכספת", accounts: "חשבונות", keys: "מפתחות גישה", subs: "מנויים", refunds: "בקשות החזר", gold: "נעילות זהב", credit: "סימוני זיכוי" };
const STATE_LABELS = { made: "נוצר", stored: "שמור מחוץ למסד", pruned: "הוסר מההיסטוריה" };
const BACKUP_ERRORS = { backup_missing: "הקובץ לא נמצא בשמירה החיצונית.", backup_unreadable: "אי אפשר לקרוא את הקובץ.", backup_damaged: "הקובץ לא תואם לרישום שלו.", backup_signature: "החתימה של הקובץ לא תואמת.", backup_other_key: "הקובץ נוצר במפתח אחר." };
const kb = (n) => (Number(n) >= 1024 * 1024 ? `${nf.format(Math.round(Number(n) / 104857.6) / 10)} MB` : `${nf.format(Math.max(1, Math.round(Number(n) / 1024)))} KB`);
const partsLine = (c = {}) => Object.entries(c).filter(([, n]) => Number(n) > 0).map(([k, n]) => `${PART_LABELS[k] || k} ${nf.format(n)}`).join(" · ") || "ריק";

function Stat({ label, value, note }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="text-xs opacity-70">{label}</div>
      <div className="text-2xl font-semibold mt-1">{value}</div>
      {note ? <div className="text-xs opacity-60 mt-1">{note}</div> : null}
    </div>
  );
}
const Section = ({ title, children }) => (
  <section className="space-y-3">
    <h2 className="text-base font-semibold">{title}</h2>
    {children}
  </section>
);
const Btn = ({ children, onClick, tone = "light", disabled }) => (
  <button type="button" disabled={disabled} onClick={onClick} className={`rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50 ${tone === "danger" ? "bg-red-600 text-white" : tone === "ghost" ? "border border-white/20" : "bg-white text-black"}`}>{children}</button>
);

export default function CommandRoom({ onClosed }) {
  const [tab, setTab] = useState("overview");
  const [ov, setOv] = useState(null);
  const [digests, setDigests] = useState([]);
  const [openDigest, setOpenDigest] = useState(null);
  const [audits, setAudits] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [biz, setBiz] = useState(null);
  const [bk, setBk] = useState(null);
  const [check, setCheck] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const last = useRef(Date.now());

  const call = useCallback(async (path, opts) => {
    const r = await api(path, opts);
    if (r.status === 404 && path.startsWith("/admin/")) { onClosed?.(); return null; }
    return r;
  }, [onClosed]);

  const load = useCallback(async () => {
    const [o, d, s, rf, bz, bu] = await Promise.all([call("/admin/overview"), call("/admin/digests"), call("/admin/security"), call("/admin/refunds"), call("/admin/business"), call("/admin/backups")]);
    if (o?.status === 200) setOv(o.data);
    if (bu?.status === 200) setBk(bu.data);
    if (bz?.status === 200) setBiz(bz.data);
    if (d?.status === 200) setDigests(d.data.digests || []);
    if (s?.status === 200) setAudits(s.data.audits || []);
    if (rf?.status === 200) setRefunds(rf.data.refunds || []);
  }, [call]);
  useEffect(() => { load(); }, [load]);

  // 15 minutes without activity: the session ends here too (the server's cookie ends on its own).
  useEffect(() => {
    const touch = () => { last.current = Date.now(); };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"];
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const t = setInterval(async () => {
      if (Date.now() - last.current > IDLE_MS) { clearInterval(t); await api("/admin/logout", { method: "POST", body: {} }); onClosed?.(); }
    }, 30_000);
    return () => { clearInterval(t); events.forEach((e) => window.removeEventListener(e, touch)); };
  }, [onClosed]);

  const act = async (path, body, done) => {
    setBusy(true); setNote("");
    const r = await call(path, { method: "POST", body });
    setBusy(false);
    if (!r) return;
    setNote(r.status === 200 ? done : r.data?.message ? `לא בוצע (${r.data.error}).` : "לא בוצע.");
    load();
  };

  // A check opens the snapshot (its hash, its signature, its key) and says what a restore would add; the
  // restore itself only adds missing rows, after she confirms.
  const checkBackup = async (id) => {
    setBusy(true); setNote(""); setCheck(null);
    const r = await call("/admin/backups/check", { method: "POST", body: { id } });
    setBusy(false);
    if (!r) return;
    if (r.status === 200) setCheck(r.data);
    else setNote(BACKUP_ERRORS[r.data?.error] || "הבדיקה לא הושלמה.");
  };
  const restoreBackup = async (id) => {
    if (!window.confirm("לשחזר מהגיבוי הזה? יתווספו רק שורות שחסרות עכשיו. שום שורה קיימת לא תשתנה ולא תימחק.")) return;
    setBusy(true); setNote("");
    const r = await call("/admin/backups/restore", { method: "POST", body: { id, confirm: "restore" } });
    setBusy(false);
    if (!r) return;
    if (r.status === 200) {
      const added = Object.entries(r.data.added || {}).filter(([, n]) => n > 0).map(([k, n]) => `${PART_LABELS[k] || k} ${nf.format(n)}`).join(" · ");
      setNote(added ? `השחזור הושלם. נוספו: ${added}.` : "השחזור הושלם. לא חסרה אף שורה.");
      setCheck(null);
      load();
    } else setNote(BACKUP_ERRORS[r.data?.error] || "השחזור לא הושלם. שום דבר לא השתנה.");
  };

  const enablePush = async () => {
    setBusy(true); setNote("");
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("unsupported");
      const perm = await Notification.requestPermission();
      if (perm !== "granted") throw new Error("denied");
      const k = await call("/admin/push/key");
      if (k?.status !== 200) throw new Error("key");
      const reg = await navigator.serviceWorker.register("/v2-push-sw.js", { scope: "/v2-push/" });
      await navigator.serviceWorker.ready;
      const raw = Uint8Array.from(atob(k.data.key.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((k.data.key.length + 3) % 4)), (c) => c.charCodeAt(0));
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }));
      const j = sub.toJSON();
      const r = await call("/admin/push/subscribe", { method: "POST", body: { endpoint: j.endpoint, keys: j.keys } });
      if (r?.status !== 200) throw new Error("subscribe");
      const cache = await caches.open("ll2-push");
      await cache.put("/v2-push/token", new Response(r.data.token));
      setNote("ההתראות פעילות במכשיר הזה.");
      load();
    } catch (e) {
      setNote(e?.message === "denied" ? "הדפדפן לא אישר התראות. אפשר לאשר בהגדרות האתר בדפדפן." : e?.message === "unsupported" ? "הדפדפן הזה לא תומך בהתראות. באייפון: הוסיפי את האתר למסך הבית ופתחי משם." : "ההפעלה לא הושלמה. אפשר לנסות שוב.");
    }
    setBusy(false);
  };

  const unread = digests.filter((d) => !d.read_at).length;
  const m = ov?.money || {};
  const u = ov?.users || {};
  const rd = ov?.radar || {};
  const sc = ov?.security || {};
  const flags = ov?.flags || {};
  const locked = flags.public && flags.public.enabled === false;

  return (
    <div dir="rtl" className="min-h-screen bg-neutral-950 text-white"><div className="max-w-5xl mx-auto p-4 md:p-8 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">חדר הפיקוד</h1>
        <div className="flex gap-2">
          {locked ? <span className="rounded-full bg-red-600/80 px-3 py-1 text-xs font-semibold">מצב נעילה פעיל</span> : null}
          <Btn tone="ghost" onClick={async () => { await api("/admin/logout", { method: "POST", body: {} }); onClosed?.(); }}>יציאה</Btn>
        </div>
      </header>

      <nav role="tablist" aria-label="חדר הפיקוד" className="flex flex-wrap gap-2">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded-full px-4 py-2 text-sm ${tab === id ? "bg-white text-black font-semibold" : "border border-white/15"}`}>
            {label}{id === "digests" && unread ? <span className="mr-2 rounded-full bg-sky-500 px-2 text-xs text-white">{unread} חדשים</span> : null}
          </button>
        ))}
      </nav>
      {note ? <p role="status" className="text-sm opacity-90">{note}</p> : null}

      {tab === "overview" && (
        <div className="space-y-6">
          {!ov ? <p className="text-sm opacity-70">טוען…</p> : null}
          <Section title="הכנסות ומנויים">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat label="הכנסה החודש" value={ils(m.revenue_month_ils)} note={`${nf.format(m.payments_month || 0)} תשלומים מאומתים`} />
              <Stat label="הכנסה מצטברת" value={ils(m.revenue_total_ils)} />
              <Stat label="מנויי Pro פעילים" value={nf.format(m.active_by_tier?.pro || 0)} />
              <Stat label="מנויי Business פעילים" value={nf.format(m.active_by_tier?.business || 0)} />
              <Stat label="ממתינים לאישור PayPal" value={nf.format(m.pending || 0)} />
              <Stat label="חיובים שנכשלו (30 יום)" value={nf.format(m.failed_payments_30d || 0)} />
              <Stat label="בקשות החזר פתוחות" value={nf.format(m.refunds_open || 0)} />
            </div>
          </Section>
          <Section title="משתמשים">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat label="חשבונות" value={nf.format(u.accounts || 0)} />
              <Stat label="פעילים בשבוע" value={nf.format(u.active_7d || 0)} />
              <Stat label="חדשים בשבוע" value={nf.format(u.new_7d || 0)} />
              <Stat label="לפי מטרה" value={`${nf.format(u.by_goal?.store || 0)} · ${nf.format(u.by_goal?.affiliate || 0)} · ${nf.format(u.by_goal?.creator || 0)}`} note="חנות · שותפים · יוצרת" />
            </div>
          </Section>
          <Section title="ביצועי הרדאר">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat label="ימים חתומים" value={nf.format(rd.sealed_days || 0)} note={rd.latest_sealed ? <>אחרון: <Ltr>{rd.latest_sealed}</Ltr></> : "החתימה מתחילה ב־30.11"} />
              <Stat label="תחזיות חתומות" value={nf.format(rd.claims || 0)} />
              <Stat label="נבדקו" value={nf.format(rd.graded || 0)} />
              <Stat label="פגיעות" value={nf.format(rd.hits || 0)} note={rd.graded ? `מתוך ${nf.format(rd.graded)} שנבדקו` : "אין עדיין תחזית שהגיע מועד בדיקתה"} />
            </div>
          </Section>
          <Section title="אבטחה">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat label="בדיקות ב־24 שעות" value={nf.format(sc.checks_24h || 0)} note={`${nf.format(sc.failed_24h || 0)} נכשלו`} />
              <Stat label="בדיקה אחרונה מבחוץ" value={<span className="text-base"><Ltr>{when(sc.last_check)}</Ltr></span>} />
              <Stat label="ניסיונות שנחסמו" value={nf.format(sc.blocks_24h || 0)} note={`${nf.format(sc.honeypot_24h || 0)} במלכודות`} />
              <Stat label="מנוע V1" value={ov?.v1?.freeze_ok === true ? "ללא שינוי" : ov?.v1?.freeze_ok === false ? "השתנה" : "לא נבדק"} note={ov?.v1?.checked_at ? <>נבדק: <Ltr>{when(ov.v1.checked_at)}</Ltr></> : null} />
            </div>
          </Section>
        </div>
      )}

      {tab === "digests" && (
        <Section title="דוחות יומיים">
          {!digests.length ? <p className="text-sm opacity-70">הדוח הראשון נבנה כל בוקר ב־03:50 UTC.</p> : null}
          <ul className="space-y-2">
            {digests.map((d) => (
              <li key={d.d} className="rounded-xl border border-white/10 p-3">
                <button type="button" className="w-full flex justify-between text-right" onClick={() => { setOpenDigest(openDigest === d.d ? null : d.d); if (!d.read_at) act("/admin/digests/read", { d: d.d }, ""); }}>
                  <span><Ltr>{d.d}</Ltr></span>
                  {!d.read_at ? <span className="rounded-full bg-sky-500 px-2 text-xs text-white">לא נקרא</span> : <span className="text-xs opacity-60">נקרא</span>}
                </button>
                {openDigest === d.d ? (
                  <dl className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-2 text-sm">
                    <div><dt className="opacity-60">תשלומים</dt><dd>{nf.format(d.body?.money?.payments || 0)} · {ils(d.body?.money?.revenue_ils)}</dd></div>
                    <div><dt className="opacity-60">מנויים חדשים / ביטולים</dt><dd>{nf.format(d.body?.money?.new_subscriptions || 0)} / {nf.format(d.body?.money?.cancellations || 0)}</dd></div>
                    <div><dt className="opacity-60">חשבונות חדשים / פעילים</dt><dd>{nf.format(d.body?.users?.new_accounts || 0)} / {nf.format(d.body?.users?.active_accounts || 0)}</dd></div>
                    <div><dt className="opacity-60">קליקים בקישורים</dt><dd>{nf.format(d.body?.users?.clicks || 0)}</dd></div>
                    <div><dt className="opacity-60">תחזיות חתומות / נבדקו / פגיעות</dt><dd>{nf.format(d.body?.radar?.claims_sealed || 0)} / {nf.format(d.body?.radar?.graded || 0)} / {nf.format(d.body?.radar?.hits || 0)}</dd></div>
                    <div><dt className="opacity-60">בדיקות אבטחה / נכשלו</dt><dd>{nf.format(d.body?.security?.checks || 0)} / {nf.format(d.body?.security?.failed_checks || 0)}</dd></div>
                    <div><dt className="opacity-60">מנוע V1</dt><dd>{d.body?.v1?.freeze_ok === true ? "ללא שינוי" : d.body?.v1?.freeze_ok === false ? "השתנה" : "לא נבדק"}</dd></div>
                    {d.body?.growth ? <div><dt className="opacity-60">הפוסט שהביא הכי הרבה</dt><dd>{d.body.growth.angle} · {nf.format(d.body.growth.clicks || 0)} קליקים</dd></div> : null}
                  </dl>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {tab === "security" && (
        <div className="space-y-6">
          <Section title="מצב נעילה">
            <p className="text-sm opacity-80">נעילה משהה מיד את כל הנתיבים הציבוריים. חדר הפיקוד נשאר פתוח לך, ותשלומים מ־PayPal ממשיכים להיקלט.</p>
            {locked
              ? <Btn onClick={() => act("/admin/flags", { name: "public", enabled: true }, "הנעילה הוסרה.")} disabled={busy}>הסרת הנעילה</Btn>
              : <Btn tone="danger" onClick={() => act("/admin/flags", { name: "public", enabled: false }, "מצב נעילה פעיל.")} disabled={busy}>הפעלת מצב נעילה</Btn>}
          </Section>
          <Section title="מתגים">
            <ul className="space-y-2">
              {Object.entries(FLAG_LABELS).filter(([k]) => k !== "public").map(([k, label]) => {
                const f = flags[k];
                const on = !f || f.enabled !== false;
                return (
                  <li key={k} className="flex items-center justify-between rounded-xl border border-white/10 p-3 text-sm">
                    <span>{label}{f?.reason === "sentinel_isolated" ? <span className="mr-2 text-red-300">הושהה בבדיקת האבטחה</span> : null}</span>
                    <Btn tone={on ? "ghost" : "light"} disabled={busy} onClick={() => act("/admin/flags", { name: k, enabled: !on }, on ? "הושהה." : "הופעל.")}>{on ? "השהיה" : "הפעלה"}</Btn>
                  </li>
                );
              })}
            </ul>
          </Section>
          <Section title="יומן האבטחה">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-right opacity-60"><th className="py-1">מתי</th><th>בדיקה</th><th>תוצאה</th><th>פרט</th></tr></thead>
                <tbody>
                  {audits.map((a, i) => (
                    <tr key={i} className="border-t border-white/10">
                      <td className="py-1"><Ltr>{when(a.at)}</Ltr></td>
                      <td>{CHECK_LABELS[a.check] || <Ltr>{a.check}</Ltr>}</td>
                      <td>{a.ok ? "תקין" : <span className="text-red-300">נכשל</span>}</td>
                      <td><Ltr>{[a.action, ...(a.failed || [])].filter(Boolean).join(", ")}</Ltr></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      )}

      {tab === "billing" && (
        <div className="space-y-6">
          <Section title="PayPal">
            <ul className="text-sm space-y-1">
              <li>חשבון PayPal: {ov?.billing?.paypalKeys ? "מחובר" : "לא מחובר"} · סביבה: <Ltr>{ov?.billing?.env || "—"}</Ltr></li>
              <li>המסלולים ב־PayPal: {ov?.billing?.ready ? "מוכנים (4 מסלולים ו־webhook)" : "עוד לא הוכנו"}</li>
              <li>רכישה באתר: {ov?.billing?.on ? "פתוחה" : "סגורה"}</li>
            </ul>
            <div className="flex flex-wrap gap-2">
              {!ov?.billing?.ready ? <Btn disabled={busy || !ov?.billing?.paypalKeys} onClick={() => act("/admin/billing/setup", {}, "המסלולים הוכנו ב־PayPal.")}>הכנת המסלולים ב־PayPal</Btn> : null}
              {ov?.billing?.ready && !ov?.billing?.on ? <Btn disabled={busy} onClick={() => act("/admin/billing/switch", { on: true }, "הרכישה פתוחה.")}>פתיחת הרכישה</Btn> : null}
              {ov?.billing?.on ? <Btn tone="ghost" disabled={busy} onClick={() => act("/admin/billing/switch", { on: false }, "הרכישה נסגרה.")}>סגירת הרכישה</Btn> : null}
            </div>
            <p className="text-xs opacity-70">המסלולים פתוחים לעסקים ולאנשים פרטיים. קונה לצורך עסקי יכול לסמן זאת לפני התשלום, והסימון נשמר עם המנוי. חוק הגנת הצרכן (סעיף 14ג) מחייב להציג לצרכן בעסקה מרחוק את שם העוסק, מספר העוסק וכתובתו: ממלאים אותם בפרטי העסק למטה.</p>
            <p className="text-xs opacity-70">המחירים: Pro ‏₪149 לחודש או ₪1,390 לשנה · Business ‏₪399 לחודש או ₪3,790 לשנה. המסלול השנתי הוא תקופה אחת של 12 חודשים, בלי חידוש אוטומטי.</p>
          </Section>
          <Section title="פרטי העסק">
            <p className="text-sm opacity-80">הפרטים נשמרים מוצפנים. כשהתיבה ״להציג בעמוד המסלולים״ מסומנת והשם, מספר העוסק והכתובת מלאים, הם מוצגים לקונה לפני התשלום.</p>
            <form key={biz?.saved || "new"} className="space-y-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); act("/admin/business", { name: String(f.get("name") || ""), dealerId: String(f.get("dealerId") || ""), address: String(f.get("address") || ""), contact: String(f.get("contact") || ""), show: f.get("show") === "on" }, "הפרטים נשמרו."); }}>
              <label className="block text-sm">שם העסק<input name="name" maxLength={80} defaultValue={biz?.name || ""} className="mt-1 w-full rounded-lg bg-white/10 px-3 py-2" /></label>
              <label className="block text-sm">מספר עוסק<input name="dealerId" dir="ltr" inputMode="numeric" pattern="[0-9]{5,12}" maxLength={12} defaultValue={biz?.dealerId || ""} className="mt-1 w-full rounded-lg bg-white/10 px-3 py-2" /></label>
              <label className="block text-sm">כתובת למכתבים (למשל תא דואר)<input name="address" maxLength={160} defaultValue={biz?.address || ""} className="mt-1 w-full rounded-lg bg-white/10 px-3 py-2" /></label>
              <label className="block text-sm">פנייה (מייל או טלפון של העסק)<input name="contact" maxLength={120} defaultValue={biz?.contact || ""} className="mt-1 w-full rounded-lg bg-white/10 px-3 py-2" /></label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="show" defaultChecked={biz?.show === true} /> להציג בעמוד המסלולים</label>
              <button type="submit" disabled={busy} className="rounded-xl px-4 py-2 text-sm font-semibold bg-white text-black disabled:opacity-50">שמירת הפרטים</button>
            </form>
            <p className="text-xs opacity-70">מצב: {biz?.show ? "מוצג לקונים" : "לא מוצג"}{biz?.saved ? <> · נשמר <Ltr>{when(biz.saved)}</Ltr></> : null}</p>
          </Section>
          <Section title="בקשות החזר">
            {!refunds.length ? <p className="text-sm opacity-70">אין בקשות.</p> : null}
            <ul className="space-y-2">
              {refunds.map((r) => (
                <li key={r.id} className="rounded-xl border border-white/10 p-3 text-sm space-y-2">
                  <div>{ils(r.amount)} · {r.reason === "cooling_off_14d" ? "ביטול תוך 14 יום" : "חודשים שלא נוצלו"} · <Ltr>{when(r.created_at)}</Ltr> · מנוי <Ltr>{r.provider_ref}</Ltr></div>
                  {r.done_at ? <div className="opacity-70">שולם · <Ltr>{r.done_ref}</Ltr></div> : (
                    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const ref = new FormData(e.currentTarget).get("ref"); act("/admin/refunds/done", { id: r.id, ref: String(ref || "").trim().toUpperCase() }, "סומן כשולם."); }}>
                      <input name="ref" dir="ltr" required pattern="[A-Za-z0-9]{8,30}" placeholder="מספר ההחזר ב־PayPal" className="flex-1 rounded-lg bg-white/10 px-3 py-2" />
                      <button type="submit" disabled={busy} className="rounded-xl px-4 py-2 text-sm font-semibold bg-white text-black disabled:opacity-50">סימון כשולם</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        </div>
      )}

      {tab === "backups" && (
        <div className="space-y-6">
          <Section title="גיבוי שעתי">
            <p className="text-sm opacity-80">כל שעה נשמר גיבוי של ספר החתימות, הגדרות הכספת ונתוני המנויים. הוא מוצפן וחתום, ונשמר מחוץ למסד הנתונים. נשמרים {nf.format(bk?.policy?.hourly || 48)} הגיבויים האחרונים וגיבוי אחד לכל יום ב־{nf.format(bk?.policy?.daily || 30)} הימים האחרונים.</p>
            <p className="text-sm">הגיבוי האחרון: {bk?.backups?.[0] ? <><Ltr>{when(bk.backups[0].at)}</Ltr> · {STATE_LABELS[bk.backups[0].state] || bk.backups[0].state}</> : "עוד לא נוצר. הגיבוי הראשון נוצר בבדיקה השעתית הבאה."}</p>
            <details className="rounded-xl border border-white/10 p-3 text-sm">
              <summary className="cursor-pointer">מפרט טכני ▾</summary>
              <ul className="mt-2 space-y-1">
                <li>הצפנה: <Ltr>AES-256-GCM</Ltr> · חתימה: <Ltr>Ed25519</Ltr></li>
                <li>מזהה מפתח ההצפנה: <Ltr>{bk?.kid || "—"}</Ltr></li>
                <li>המפתח הציבורי של החתימה: <Ltr>{bk?.pub || "—"}</Ltr></li>
                {bk?.release ? <li>השמירה החיצונית: <a className="underline" href={bk.release} target="_blank" rel="noopener noreferrer"><Ltr>{bk.release.replace(/^https:\/\//, "")}</Ltr></a></li> : null}
              </ul>
            </details>
          </Section>
          {check ? (
            <Section title="בדיקת שחזור">
              <p className="text-sm">הגיבוי מ־<Ltr>{when(check.at)}</Ltr> נפתח: הטביעה, החתימה והמפתח תואמים.</p>
              <ul className="text-sm space-y-1">
                {Object.entries(check.plan || {}).filter(([, p]) => p.inBackup > 0).map(([k, p]) => (
                  <li key={k}>{PART_LABELS[k] || k}: {nf.format(p.inBackup)} בגיבוי · {nf.format(p.present)} קיימים · {p.add ? <strong>{nf.format(p.add)} חסרים ויתווספו</strong> : "אין חסרים"}{p.skipped ? ` · ${nf.format(p.skipped)} לא יוחזרו (חשבון שנמחק או מפתח הבעלים)` : ""}</li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Btn tone="danger" disabled={busy || !Object.values(check.plan || {}).some((p) => p.add > 0)} onClick={() => restoreBackup(check.id)}>שחזור השורות החסרות</Btn>
                <Btn tone="ghost" disabled={busy} onClick={() => setCheck(null)}>סגירה</Btn>
              </div>
            </Section>
          ) : null}
          <Section title="היסטוריית הגיבויים">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-right opacity-60"><th className="py-1">מתי</th><th>גודל</th><th>מה בפנים</th><th>מצב</th><th></th></tr></thead>
                <tbody>
                  {(bk?.backups || []).map((b) => (
                    <tr key={b.id} className="border-t border-white/10 align-top">
                      <td className="py-1"><Ltr>{when(b.at)}</Ltr></td>
                      <td><Ltr>{kb(b.size)}</Ltr></td>
                      <td>{partsLine(b.counts)}</td>
                      <td>{STATE_LABELS[b.state] || b.state}</td>
                      <td>{b.state === "stored" ? <Btn tone="ghost" disabled={busy} onClick={() => checkBackup(b.id)}>בדיקה</Btn> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      )}

      {tab === "seats" && (
        <Suspense fallback={<p className="text-sm opacity-70">טוען…</p>}><SeatsTab /></Suspense>
      )}
      {tab === "gold" && (
        <Suspense fallback={<p className="text-sm opacity-70">טוען…</p>}><GoldTab /></Suspense>
      )}
      {tab === "creative" && (
        <Suspense fallback={<p className="text-sm opacity-70">טוען…</p>}><CreativeTab /></Suspense>
      )}
      {tab === "channels" && (
        <Suspense fallback={<p className="text-sm opacity-70">טוען…</p>}><ChannelsTab /></Suspense>
      )}
      {tab === "alerts" && (
        <Section title="התראות חיות למכשיר">
          <p className="text-sm opacity-80">התראה על כל תשלום, ביטול, חיוב שנכשל, נתיב שהושהה וניסיון כניסה שנחסם. ההתראה עצמה לא נושאת פרטים אישיים.</p>
          <p className="text-sm">מכשירים רשומים: {nf.format(ov?.push?.devices || 0)}</p>
          <div className="flex flex-wrap gap-2">
            <Btn disabled={busy} onClick={enablePush}>הפעל התראות חיות למכשיר</Btn>
            <Btn tone="ghost" disabled={busy || !ov?.push?.devices} onClick={() => act("/admin/push/test", {}, "התראת בדיקה נשלחה.")}>שליחת התראת בדיקה</Btn>
          </div>
          <p className="text-xs opacity-70">מייל: {ov?.email?.resend ? "מחובר" : "כבוי. הדוחות וההתראות מגיעים לכאן ולמכשיר."}</p>
        </Section>
      )}

      {tab === "site" && (
        <Suspense fallback={<p className="text-sm opacity-70">טוען…</p>}>
          <AdminView />
        </Suspense>
      )}
    </div></div>
  );
}
