// 📡 The antenna on /magic: a creator turns their OWN store link into a LikeLink short link in one press.
// The link forwards to exactly what they pasted (their affiliate parameters untouched); LikeLink keeps one anonymous
// count per person per day. The manage link (with its token) is shown once and kept only on this device.
import React, { useState } from "react";
import { useL } from "./kit";
import { badgeLine, targetOf } from "../../lib/antenna/antenna.js";

const SAVED = "ll.antenna.links";
const remember = (row) => { try { const all = JSON.parse(localStorage.getItem(SAVED) || "[]"); localStorage.setItem(SAVED, JSON.stringify([row, ...all.filter((x) => x.code !== row.code)].slice(0, 30))); } catch { /* the page works without it */ } };

export function SmartLink({ link, verdict = null }) {
  const { he } = useL();
  const [st, setSt] = useState({ phase: "idle" });
  const [copied, setCopied] = useState(false);
  if (!he || !targetOf(link)) return null;
  const dayHe = new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric" }).format(new Date());
  async function create() {
    setSt({ phase: "loading" });
    try {
      const r = await fetch("/api/store?mode=link&op=create", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: link }) });
      const j = await r.json();
      if (!r.ok || !j?.ok) throw new Error(j?.error || "failed");
      remember({ code: j.code, short: j.short, token: j.token, at: Date.now() });
      setSt({ phase: "done", ...j });
    } catch { setSt({ phase: "error" }); }
  }
  const text = st.phase === "done" ? `${badgeLine({ verdict, dayHe })}\n${st.short}` : "";
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); } };
  return (
    <div className="mt-3 rounded-2xl p-3" style={{ border: "1px solid var(--lx-line)" }}>
      <p className="text-[13px] font-bold">קישור חכם ליוצרים ולערוצים</p>
      <p className="mt-1 text-[13px] leading-6">הקישור שהדבקת נשאר בדיוק כמו שהוא, כולל קוד השותף שלך, וכל העמלה שלך. מקבלים קישור קצר ושורת "נבדק בראדאר" להדבקה מתחתיו, ורואים כמה אנשים לחצו כל יום.</p>
      {st.phase === "done" ? (
        <div className="mt-2 grid gap-2">
          <pre dir="auto" className="whitespace-pre-wrap rounded-xl p-2 text-[13px]" style={{ background: "var(--lx-sky-50, #eef6fb)" }}>{text}</pre>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="lx-btn lx-btn-ink !min-h-[40px]" onClick={copy}>{copied ? "הועתק" : "העתקה"}</button>
            <a className="lx-btn lx-btn-ghost !min-h-[40px]" href={st.stats} target="_blank" rel="noopener">הלחיצות שלי</a>
          </div>
          <p className="lx-mute text-[12px]">קישור "הלחיצות שלי" הוא שלך בלבד, ונשמר רק במכשיר הזה. הספירה אנונימית: כמה אנשים לחצו, אף פעם לא מי.</p>
        </div>
      ) : (
        <button type="button" className="lx-btn lx-btn-ink mt-2 !min-h-[44px]" onClick={create} disabled={st.phase === "loading"}>{st.phase === "loading" ? "יוצרת קישור…" : "יצירת קישור חכם"}</button>
      )}
      {st.phase === "error" ? <p role="alert" className="mt-2 text-[13px] font-bold" style={{ color: "#b42318" }}>הקישור עוד לא נוצר. נסי שוב בעוד דקה.</p> : null}
    </div>
  );
}
