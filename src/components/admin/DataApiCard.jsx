// The owner's control view of the data API and the product memory (GET /api/store?mode=keys&op=control, admin
// token). It shows what the server holds now: keys, today's answers, the memory's coverage and age. A missing
// record is said as missing.
import React, { useState } from "react";

const ATTENTION_HE = { memory_stale: "זיכרון המוצרים עודכן לפני יותר מ־30 שעות", memory_missing: "העותק של זיכרון המוצרים חסר בשרת", store_readings_cap_reached: "קריאות החנות של היום הגיעו לתקרה" };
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
      <p className="text-sm font-semibold">מרכז בקרה: מפתחות, שימוש וזיכרון המוצרים</p>
      <button type="button" onClick={load} className="btn mt-3 text-sm">{view ? "רענון" : "הצגת המצב עכשיו"}</button>
      {msg ? <p className="mt-2 text-xs text-muted" role="status">{msg}</p> : null}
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
      {view?.attention?.length ? <p className="mt-3 text-xs font-semibold" role="alert">דורש תשומת לב: {view.attention.map((a) => ATTENTION_HE[String(a).split(":")[0]] || a).join(" · ")}</p> : null}
      <p className="mt-3 text-xs text-muted leading-relaxed">המספרים נקראים מהשרת ברגע הלחיצה. מודעות בזיכרון הן מודעות באליאקספרס שהרדאר קרא, לפי מספר פריט.</p>
    </div>
  );
}
