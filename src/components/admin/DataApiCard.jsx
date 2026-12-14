// The owner's control view of the data API and the product memory (GET /api/store?mode=keys&op=control, admin
// token). It shows what the server holds now: keys, today's answers, the memory's coverage and age. A missing
// record is said as missing.
import React, { useState } from "react";

const LIGHT = { green: { dot: "#1F9D55", line: "#1F9D5555", text: "#15803D", he: "אומת" }, yellow: { dot: "#D9A400", line: "#D9A40066", text: "#8A6A00", he: "עם מגבלה" }, red: { dot: "#D64545", line: "#D6454566", text: "#B42318", he: "כשל" }, grey: { dot: "#9AA0A6", line: "#9AA0A655", text: "#5F6368", he: "חסר מידע" } };
const BACKUP_HE = { FRESH: "עדכני", STALE: "ישן", READ: "נקראה במלואה", PARTLY_UNREAD: "חלק מהרשימות נשארו בלי תשובה", NOT_READ: "תהליך הגיבוי הפסיק לשאול את המקור", INCOMPLETE_AT_SOURCE: "חסר קובץ במקור עצמו", COMPLETE: "שלם", CATCHING_UP: "קבצים חדשים בדרך", INCOMPLETE: "חסרים קבצים", EMPTY: "רשימה ריקה (זו תקלה)", UNKNOWN: "חסר מידע", PROVEN: "הוכח", PARTIAL: "הוכח לחלק מהקבצים", FAILED: "נכשל", NOT_PROVEN: "עוד בדרך להוכחה" };
const MISSING_HE = { COPY_LOST: "היומן אומר שהועתק, והאחסון אינו מחזיק אותו", NOT_STARTED: "ההעתקה שלו טרם התחילה", CALLED_NOT_FINISHED: "ההעתקה נשלחה ונשארה בלי סיום", COPY_FAILED: "ההעתקה נכשלה", NO_DIGEST: "חסרה טביעת אצבע במקור" };
const ATTENTION_HE = { memory_stale: "זיכרון המוצרים עודכן לפני יותר מ־30 שעות", memory_missing: "העותק של זיכרון המוצרים חסר בשרת", store_readings_cap_reached: "קריאות החנות של היום הגיעו לתקרה" , hunter_not_reported: "הצייד עוד בדרך לדווח לשרת את תוצאת הבוקר", hunter_stale: "הדיווח האחרון של הצייד ישן מ־30 שעות", hunter_incomplete: "הבוקר האחרון של הצייד נשאר חלקי", hunter_blocked: "הבוקר האחרון של הצייד נחסם אצל מקור", hunter_unknown: "תוצאת הצייד חסרה", backups_not_reported: "הבית השני עוד בדרך לדווח על העותקים", backups_stale: "הדיווח האחרון של הבית השני ישן מ־3 שעות", backups_tick_stale: "תהליך הגיבוי הפסיק לשאול את המקור", backups_tick_failed: "ריצות של תהליך הגיבוי נכשלו ביממה האחרונה", backups_source_unread: "רשימת קבצים במקור נשארה בלי תשובה", backups_source_empty: "רשימת קבצים במקור חזרה ריקה", backups_source_missing: "קובץ חובה חסר במקור", backups_empty: "רשימת הקבצים הצפויים ריקה", backups_missing: "קובץ חסר בבית השני", restore_not_proven: "שחזור מלא עם פענוח עוד בדרך להוכחה", restore_stale: "השחזור המלא האחרון ישן משבוע", restore_partial: "השחזור המלא כיסה רק חלק מהקבצים", restore_failed: "השחזור המלא האחרון נכשל", backups_failed: "העתקה לבית השני נכשלה ביממה האחרונה", backups_old_copy: "לאחד הקבצים העותק האחרון ישן מ־14 יום" };
const HUNTER_HE = { TECHNICAL_STATUS: "הריצה עצמה", FORECAST_SHEET_STATUS: "גיליון התחזיות", ORDERS_COVERAGE: "קריאות ההזמנות", WORLD_COVERAGE: "קריאות העולם", SOURCE_HEALTH: "בריאות המקורות", SIGNATURE_STATUS: "חתימה", DATA_COMPLETENESS: "שלמות הנתונים", BUSINESS_STATUS: "התוצאה העסקית" };
const WORD_HE = { COMPLETE: "מלא", PARTIAL: "חלקי", INCOMPLETE: "חסר", BLOCKED: "חסום", UNKNOWN: "חסר מידע", HASH_CREATED: "טביעת אצבע נוצרה", NO_SHEET: "בלי גיליון" };
const STATE_HE = { FRESH: "מעודכן", STALE: "ישן מ־30 שעות", MISSING: "חסר בשרת", UNKNOWN: "זמן העדכון חסר" };

export default function DataApiCard() {
  const [view, setView] = useState(null);
  const [msg, setMsg] = useState("");

  async function load() {
    setMsg("קוראת מהשרת…");
    let token = "";
    try { token = sessionStorage.getItem("ll_admin_token") || ""; } catch { token = ""; }
    try {
      const res = await fetch("/api/store?mode=keys&op=control", { headers: token ? { authorization: `Bearer ${token}` } : {} });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) { setView(null); setMsg(res.status === 404 ? "צריך כניסת מנהלת כדי לראות את הנתונים." : "השרת החזיר שגיאה. אפשר לנסות שוב."); return; }
      setView(data);
      setMsg("");
    } catch { setMsg("הקריאה נכשלה. אפשר לנסות שוב."); }
  }

  const m = view?.memory;
  return (
    <div className="surface rounded-2xl p-5 shadow-sm" dir="rtl">
      <p className="text-sm font-semibold">מרכז בקרה: מפתחות, זיכרון המוצרים, הצייד והגיבויים</p>
      <button type="button" onClick={load} className="btn mt-3 text-sm">{view ? "רענון" : "הצגת המצב עכשיו"}</button>
      {msg ? <p className="mt-2 text-xs text-muted" role="status">{msg}</p> : null}
      {view?.lights ? (
        <div className="mt-3" data-control="lights">
          <p className="text-xs text-muted leading-relaxed">רמזור לכל תחום בנפרד, בלי ציון כולל. ירוק: התנאים אומתו. צהוב: עובד עם מגבלה. אדום: כשל. אפור: חסר מידע לקביעה (אפור אינו "תקין").</p>
          <ul className="mt-2 grid gap-2">
            {view.lights.map((l) => (
              <li key={l.id} className="rounded-xl border p-3" style={{ borderColor: LIGHT[l.color].line }}>
                <details>
                  <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold" style={{ minHeight: 44 }}>
                    <span aria-hidden="true" className="inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: LIGHT[l.color].dot }} />
                    <span>{l.he}</span>
                    <span className="ms-auto text-xs font-bold" style={{ color: LIGHT[l.color].text }}>{LIGHT[l.color].he}</span>
                  </summary>
                  <ul className="mt-2 grid gap-1 text-xs leading-relaxed">
                    {l.evidence.map((e) => <li key={e}><bdi>{e}</bdi></li>)}
                    {l.at ? <li className="text-muted">נמדד: <span dir="ltr">{String(l.at).replace("T", " ").slice(0, 16)} UTC</span></li> : null}
                  </ul>
                </details>
                {l.action ? <p className="mt-1 text-xs font-semibold" role="alert">נדרש: {l.action}</p> : null}
              </li>
            ))}
          </ul>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <dt className="text-muted">האימות האחרון</dt><dd dir="ltr">{view.lastVerifiedAt ? `${view.lastVerifiedAt.replace("T", " ").slice(0, 16)} UTC` : "—"}</dd>
            <dt className="text-muted">הגיבוי הבא הצפוי</dt><dd dir="ltr">{view.next.backup.replace("T", " ").slice(0, 16)} UTC</dd>
            <dt className="text-muted">הדיווח הבא הצפוי</dt><dd dir="ltr">{view.next.report.replace("T", " ").slice(0, 16)} UTC</dd>
          </dl>
        </div>
      ) : null}
      {view ? (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted">מפתחות פעילים</dt><dd>{view.keys.live}</dd>
          <dt className="text-muted">מפתחות שבוטלו</dt><dd>{view.keys.revoked}</dd>
          <dt className="text-muted">מפתחות שנעשה בהם שימוש ב־24 שעות</dt><dd>{view.keys.usedLast24h}</dd>
          <dt className="text-muted">תשובות היום</dt><dd>{view.usageToday.answers}</dd>
          <dt className="text-muted">קריאות חנות היום</dt><dd>{view.usageToday.storeReadings} מתוך {view.usageToday.storeReadingsCap}</dd>
          <dt className="text-muted">זיכרון המוצרים</dt><dd>{STATE_HE[m.state] || m.state}</dd>
          {m.listings ? <><dt className="text-muted">מודעות בזיכרון</dt><dd>{Number(m.listings).toLocaleString("he-IL")}</dd></> : null}
          {m.firstDay ? <><dt className="text-muted">טווח הימים</dt><dd dir="ltr">{m.firstDay} → {m.lastDay}</dd></> : null}
          {m.ageHours !== null && m.ageHours !== undefined ? <><dt className="text-muted">עודכן לפני</dt><dd>{m.ageHours} שעות</dd></> : null}
        </dl>
      ) : null}
      {view?.hunter ? (
        <div className="mt-4">
          <p className="text-sm font-semibold">הצייד: הבוקר האחרון שדווח</p>
          {view.hunter.statuses ? (
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted">יום</dt><dd dir="ltr">{view.hunter.day}</dd>
              {Object.entries(HUNTER_HE).map(([k, he]) => <React.Fragment key={k}><dt className="text-muted">{he}</dt><dd>{WORD_HE[view.hunter.statuses[k]] || view.hunter.statuses[k]}</dd></React.Fragment>)}
              <dt className="text-muted">קריאות הזמנות שעוד חסרות</dt><dd>{view.hunter.ordersDue ?? "חסר מידע"}</dd>
              <dt className="text-muted">דווח לפני</dt><dd>{view.hunter.ageHours} שעות</dd>
            </dl>
          ) : <p className="mt-1 text-xs text-muted">הצייד עוד בדרך לדווח לשרת. הדיווח הראשון מגיע מהריצה הבאה שלו.</p>}
        </div>
      ) : null}
      {view?.backups ? (
        <div className="mt-4">
          <p className="text-sm font-semibold">גיבויים בבית השני וגרסת השרת</p>
          {view.backups.report?.state === "NOT_REPORTED" ? <p className="mt-1 text-xs text-muted">הבית השני עוד בדרך לדווח. הדיווח מתעדכן פעם בשעה.</p> : (
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted">הדיווח עצמו</dt><dd>{BACKUP_HE[view.backups.report?.state] || view.backups.report?.state}{view.backups.report?.ageHours != null ? ` · לפני ${view.backups.report.ageHours} שעות` : ""}</dd>
              <dt className="text-muted">קריאת רשימת הקבצים במקור</dt><dd>{BACKUP_HE[view.backups.source?.state] || view.backups.source?.state}</dd>
              <dt className="text-muted">שלמות מול המקור</dt><dd>{BACKUP_HE[view.backups.completeness?.state] || view.backups.completeness?.state}{view.backups.completeness?.expected != null ? ` · ${view.backups.completeness.copied} מתוך ${view.backups.completeness.expected} קבצים` : ""}</dd>
              <dt className="text-muted">העתקות שנכשלו ביממה</dt><dd>{view.backups.copies?.failedLast24h ?? "חסר מידע"}</dd>
              <dt className="text-muted">שחזור מלא עם פענוח</dt><dd>{BACKUP_HE[view.backups.restore?.full?.state] || view.backups.restore?.full?.state}{view.backups.restore?.full?.ageHours != null ? ` · לפני ${view.backups.restore.full.ageHours} שעות` : ""}</dd>
            </dl>
          )}
          {view.backups.completeness?.missing?.length ? (
            <ul className="mt-2 grid gap-1 text-sm" role="alert">
              {view.backups.completeness.missing.map((f) => <li key={`${f.tag}/${f.name}`}><span dir="ltr">{f.tag}/{f.name}</span> · חסר בבית השני: {MISSING_HE[f.why] || f.why}</li>)}
            </ul>
          ) : null}
          {view.backups.copies?.files?.length ? (
            <details className="mt-2 text-sm">
              <summary>כל הקבצים שבבית השני ({view.backups.copies.files.length})</summary>
              <ul className="mt-1 grid gap-1">
                {view.backups.copies.files.map((f) => <li key={`${f.tag}/${f.name}`}><span dir="ltr">{f.tag}/{f.name}</span> · עותק אחרון לפני {f.ageHours} שעות</li>)}
              </ul>
            </details>
          ) : null}
          <p className="mt-2 text-xs text-muted">גרסת השרת הרצה: <span dir="ltr">{view.versions?.serverBundle || "חסר מידע"}</span></p>
        </div>
      ) : null}
      {view?.attention?.length ? <p className="mt-3 text-xs font-semibold" role="alert">דורש תשומת לב: {view.attention.map((a) => ATTENTION_HE[String(a).split(":")[0]] || a).join(" · ")}</p> : null}
      <p className="mt-3 text-xs text-muted leading-relaxed">המספרים נקראים מהשרת ברגע הלחיצה. מודעות בזיכרון הן מודעות באליאקספרס שהרדאר קרא, לפי מספר פריט.</p>
    </div>
  );
}
