// 📡 The command room's "חיבורי ערוצים אוטונומיים" (the owner, 29.11): one sealed form per channel. A key is checked
// with the service's own read-only call before the function keeps it (sealed, AES-256-GCM); after that the
// channel publishes V2's posts by itself, each with its own counted link. The fields are never filled back:
// the function returns only "connected", the account's public name and the funnel per channel. Below it, the
// governed evolution as the daily run left it (replay, gate, signed versions, the canary's verdict).
import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/v2/passkey.js";

const nf = new Intl.NumberFormat("he-IL");
const FIELDS = {
  bluesky: { name: "Bluesky", how: "בהגדרות Bluesky: Privacy and security → App passwords → יצירת סיסמת אפליקציה (לא הסיסמה של החשבון).", fields: [["handle", "שם המשתמש (למשל name.bsky.social)"], ["appPassword", "סיסמת אפליקציה (xxxx-xxxx-xxxx-xxxx)"]] },
  mastodon: { name: "Mastodon", how: "בשרת שלך: Preferences → Development → New application, עם ההרשאה write:statuses, ואז Your access token.", fields: [["instance", "כתובת השרת (https://…)"], ["token", "Access token"]] },
  threads: { name: "Threads", how: "אפליקציית Meta עם Threads API: מזהה המשתמש ו־long-lived access token (בתוקף 60 יום).", fields: [["userId", "Threads user id"], ["token", "Long-lived access token"]] },
  ugc: { name: "ספק וידאו חיצוני (שמור לעתיד)", how: "מקום מוצפן למפתח של ספק UGC חיצוני. המפתח לא נבדק מול הספק ולא נעשה בו שימוש בלי אישור מפורש שלך ומתג ההוצאות; עד אז כל הסרטונים נוצרים במנוע הפנימי, בחינם.", fields: [["provider", "שם הספק (heygen, synthesia, creatify, arcads, other)"], ["apiKey", "מפתח API"]] },
  youtube: { name: "YouTube Shorts", how: "בפרויקט Google Cloud נפרד מזה של מפתח הרדאר: YouTube Data API v3, OAuth client מסוג Web, ו־refresh token עם ההרשאה youtube.upload.", fields: [["clientId", "OAuth client id"], ["clientSecret", "OAuth client secret"], ["refreshToken", "Refresh token"]] },
};
const STAGE = { clicks: "קליקים", signups: "הרשמות", paid: "מנויים בתשלום" };
const VERDICT = { INSUFFICIENT: "עוד אין מספיק נתונים", NO_DIFFERENCE: "אין הבדל מובהק", BETTER: "נמצא ניסוח טוב יותר", PROMOTION_DUE: "המועמד מוביל במובהק", CANARY_WORSE: "המועמד חלש יותר", HOLD: "ממשיכים למדוד" };

export default function ChannelsTab() {
  const [st, setSt] = useState(null);
  const [ev, setEv] = useState(null);
  const [form, setForm] = useState({});
  const [msg, setMsg] = useState({});
  const load = useCallback(async () => {
    const [c, e] = await Promise.all([api("/admin/channels"), api("/admin/evolve")]);
    if (c.status === 200) setSt(c.data);
    if (e.status === 200) setEv(e.data);
  }, []);
  useEffect(() => { load(); }, [load]);
  const save = async (ch) => {
    setMsg((m) => ({ ...m, [ch]: "בודק את הפרטים מול השירות…" }));
    const r = await api("/admin/channels", { method: "POST", body: { channel: ch, ...(form[ch] || {}) } });
    setForm((f) => ({ ...f, [ch]: {} }));
    setMsg((m) => ({ ...m, [ch]: r.status === 200 ? "מחובר. הפוסט הבא ייצא גם לכאן." : r.status === 409 ? "השירות לא אישר את הפרטים. שום דבר לא נשמר." : "הפרטים לא בפורמט הנכון." }));
    load();
  };
  const remove = async (ch) => { await api("/admin/channels/remove", { method: "POST", body: { channel: ch } }); setMsg((m) => ({ ...m, [ch]: "החיבור הוסר." })); load(); };
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-base font-semibold">חיבורי ערוצים אוטונומיים</h2>
        <p className="text-sm opacity-80">כל מפתח נבדק מול השירות לפני שהוא נשמר, ונשמר מוצפן בשרת בלבד. אחרי החיבור, כל נעילה וכל ציון מתפרסמים בערוץ לבד, עם קישור מדוד משלו. טלגרם והפיד באתר כבר פועלים.</p>
        {Object.entries(FIELDS).map(([ch, f]) => {
          const c = st?.channels?.[ch] || {};
          return (
            <div key={ch} className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{f.name}</strong>
                <span className={`text-xs rounded-full px-3 py-1 ${c.connected ? "bg-emerald-700/40" : "border border-white/20"}`}>{c.connected ? `מחובר${c.handle ? ` · ${c.handle}` : c.account ? ` · ${c.account}` : ""}` : "לא מחובר"}</span>
              </div>
              <p className="text-xs opacity-70">{f.how}</p>
              <div className="grid gap-2 md:grid-cols-2">
                {f.fields.map(([k, label]) => (
                  <label key={k} className="text-xs space-y-1">
                    <span className="opacity-80">{label}</span>
                    <input type={/password|token|secret/i.test(k) ? "password" : "text"} dir="ltr" autoComplete="off" spellCheck={false} value={form[ch]?.[k] || ""} onChange={(e) => setForm((x) => ({ ...x, [ch]: { ...(x[ch] || {}), [k]: e.target.value } }))} className="w-full rounded-lg bg-black/40 border border-white/15 px-3 py-2 text-sm" />
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => save(ch)} className="rounded-xl px-4 py-2 text-sm font-semibold bg-white text-black">{c.connected ? "החלפת המפתח" : "חיבור"}</button>
                {c.connected ? <button type="button" onClick={() => remove(ch)} className="rounded-xl px-4 py-2 text-sm border border-white/20">הסרת החיבור</button> : null}
              </div>
              {msg[ch] ? <p className="text-xs" role="status">{msg[ch]}</p> : null}
            </div>
          );
        })}
        <p className="text-xs opacity-70">YouTube: סרטון Short נוצר לכל ציון חדש. מכסת ה־API החינמית מספיקה לכ־6 העלאות ביום, ופרויקט שעוד לא עבר את ביקורת YouTube מעלה כסרטונים פרטיים עד שהביקורת מאושרת.</p>
      </section>
      <section className="space-y-3">
        <h2 className="text-base font-semibold">המשפך לפי ערוץ</h2>
        {st?.record && Object.keys(st.record).length ? (
          <table className="w-full text-sm"><thead><tr className="opacity-70"><th className="text-start">ערוץ</th>{Object.values(STAGE).map((s) => <th key={s} className="text-start">{s}</th>)}<th className="text-start">הכנסה</th></tr></thead>
            <tbody>{Object.entries(st.record).map(([ch, r]) => <tr key={ch} className="border-t border-white/10"><td>{ch}</td><td>{nf.format(r.clicks)}</td><td>{nf.format(r.signups)}</td><td>{nf.format(r.paid)}</td><td>₪{nf.format(r.revenue)}</td></tr>)}</tbody></table>
        ) : <p className="text-sm opacity-70">עוד שקט: המשפך נמדד מהפוסט הראשון.</p>}
      </section>
      <section className="space-y-3">
        <h2 className="text-base font-semibold">האבולוציה המבוקרת</h2>
        {ev?.at ? (
          <div className="space-y-2 text-sm">
            <p className="opacity-80">ריצה אחרונה: {new Date(ev.at).toLocaleString("he-IL")} · בדיקות האבטחה: {ev.secure ? "עברו" : "לא עברו, שום דבר לא קודם"}</p>
            {Object.entries(ev.replay || {}).map(([angle, x]) => <p key={angle}>ניסוח "{angle}": {VERDICT[x.verdict] || x.verdict}{x.p !== null ? ` (p ${x.p})` : ""}</p>)}
            <p>הצל של הרדאר מול V2: {VERDICT[ev.canary?.verdict] || "עוד אין מספיק נתונים"}{ev.canary?.mornings ? ` · ${ev.canary.mornings} בקרים` : ""}</p>
            <p className="opacity-80">גרסאות חתומות: {(ev.versions || []).length ? ev.versions.map((v) => `${v.version} (${v.status})`).join(" · ") : "עוד אין"}</p>
          </div>
        ) : <p className="text-sm opacity-70">הריצה הראשונה ב־02:41 UTC. לפני שיש פוסטים מדורגים, הכול נשאר "עוד אין מספיק נתונים".</p>}
      </section>
    </div>
  );
}
