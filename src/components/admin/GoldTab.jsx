// 🥇 The command room's "זהב וזיכויים" (the owner, 29.11: the high-conviction gate, the 1-of-1 envelopes, the closed
// calibration loop and the monthly credit). Every number is the server's own answer, read only here: the gold envelopes
// of the last 45 days (area, opening day, who holds it, its grade), the calibration loop's newest sealed report (per
// horizon and signal, the graded picks' hits with and without it, and the significant proposals — which feed the
// walk-forward fit and the sealed canary, never a weight directly), the credit line she sets and the flags waiting for
// her decision (approve writes a refund request she pays in PayPal; nothing is paid by the code).
import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/v2/passkey.js";

const Ltr = ({ children }) => <bdi dir="ltr">{children}</bdi>;
const dmy = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}` : "—");
const SIGNAL_HE = { top: "בראש הבחירות של V2", rankAgrees: "גם הדירוג הפשוט בחר", clean: "עבר את כל בדיקות הנגד", worldQuiet: "העולם עוד שקט", supplyLow: "מעט מוכרים", accel: "התאוצה עולה", beatsNoise: "הצמיחה מעל רעש הספירה", sellers: "יותר ממוכר אחד" };
const RESULT_HE = { HIT: "פגיעה", MISS: "החטאה", UNREAD: "נקרא באיחור, מחוץ לספירה" };
const STATUS_HE = { PENDING: "ממתין להחלטה שלך", APPROVED: "אושר: בקשת החזר נרשמה", DISMISSED: "נדחה" };

export default function GoldTab() {
  const [data, setData] = useState(null);
  const [line, setLine] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await api("/admin/gold");
    if (r.status === 200 && r.data) { setData(r.data); setLine(r.data.credit?.line === null || r.data.credit?.line === undefined ? "" : String(r.data.credit.line)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const saveLine = async () => {
    setBusy(true);
    const r = await api("/admin/gold/credit-line", { method: "POST", body: { line: line === "" ? null : Number(line) } });
    setNote(r.status === 200 ? (line === "" ? "הזיכוי כבוי." : `הקו נשמר: ${line}%.`) : "השמירה נדחתה: מספר שלם בין 1 ל־99, או ריק לכיבוי.");
    setBusy(false);
    load();
  };
  const decide = async (id, decision) => {
    setBusy(true);
    const r = await api("/admin/gold/credit", { method: "POST", body: { id, decision } });
    setNote(r.status === 200 ? (decision === "approve" ? `אושר. בקשת החזר נרשמה בסך ₪${r.data.amount}, לתשלום שלך ב־PayPal.` : "נדחה.") : r.data?.error === "paypal_unavailable" ? "PayPal עוד שותק. הכל נשאר כמו שהיה." : "הפעולה נדחתה.");
    setBusy(false);
    load();
  };

  if (!data) return <p className="text-sm opacity-70">טוען…</p>;
  const sig = data.signals;
  return (
    <div className="grid gap-6">
      <section className="rounded-2xl border border-white/10 p-5">
        <h2 className="mb-2 text-lg font-semibold">מעטפות הזהב</h2>
        <p className="mb-3 text-sm opacity-80">מעטפה אחת לכל היותר ביום, רק כשכל הסימנים מסכימים. יום שקט נשאר בספר כיום שקט, חתום כמו כל יום.</p>
        {data.envelopes.length ? (
          <ul className="grid gap-2 text-sm">
            {data.envelopes.map((g) => (
              <li key={`${g.d}`} className="rounded-xl border border-white/10 p-3">
                נחתמה <Ltr>{dmy(g.d)}</Ltr> · תחום <Ltr>{g.area || "—"}</Ltr> · נפתחת <Ltr>{dmy(g.opens)}</Ltr>
                {g.held ? <> · מוחזקת בידי <Ltr>{g.held.account}</Ltr> מ־<Ltr>{dmy(g.held.since)}</Ltr> עד <Ltr>{dmy(g.held.until)}</Ltr></> : " · פנויה"}
                {g.result ? <> · {RESULT_HE[g.result.r] || g.result.r}{Number.isFinite(g.result.pct) ? <> (<Ltr>{g.result.pct}%</Ltr>)</> : null}</> : null}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm opacity-70">מעטפת הזהב הראשונה תופיע כאן ביום שבו כל הסימנים מסכימים.</p>}
      </section>

      <section className="rounded-2xl border border-white/10 p-5">
        <h2 className="mb-2 text-lg font-semibold">לולאת הכיול</h2>
        <p className="mb-3 text-sm opacity-80">בכל סגירת חלון: כמה מהתחזיות שהיה להן כל סימן פגעו, מול אלה שהיו בלעדיו. הצעה מופיעה רק כשההבדל מובהק. המשקולות משתנות רק דרך המבחן החתום של הקנרית, אף פעם ישירות מכאן.</p>
        {sig ? (
          <>
            <p className="mb-2 text-sm">הדוח של <Ltr>{dmy(sig.d)}</Ltr></p>
            {Object.entries(sig.ledger || {}).map(([h, x]) => (
              <div key={h} className="mb-4 overflow-x-auto">
                <p className="text-sm font-semibold">חלון של <Ltr>{h}</Ltr> ימים · נבדקו <Ltr>{x.graded}</Ltr> · פגיעות <Ltr>{x.hits}</Ltr> · זהב <Ltr>{x.gold?.hits ?? 0}/{x.gold?.graded ?? 0}</Ltr></p>
                <table className="mt-1 w-full text-xs">
                  <thead><tr className="text-start opacity-70"><th className="p-1 text-start">סימן</th><th className="p-1">עם</th><th className="p-1">בלי</th><th className="p-1">הפרש</th><th className="p-1">p</th></tr></thead>
                  <tbody>
                    {Object.entries(x.signals || {}).map(([k, v]) => (
                      <tr key={k} className="border-t border-white/10">
                        <td className="p-1">{SIGNAL_HE[k] || k}</td>
                        <td className="p-1 text-center"><Ltr>{v.with.hits}/{v.with.n}</Ltr></td>
                        <td className="p-1 text-center"><Ltr>{v.without.hits}/{v.without.n}</Ltr></td>
                        <td className="p-1 text-center"><Ltr>{v.lift === null ? "—" : `${v.lift > 0 ? "+" : ""}${v.lift}`}</Ltr></td>
                        <td className="p-1 text-center"><Ltr>{v.p === null ? "—" : v.p}</Ltr></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            {sig.proposals?.length ? (
              <ul className="grid gap-1 text-sm">
                {sig.proposals.map((p) => <li key={`${p.h}-${p.signal}`}>חלון <Ltr>{p.h}</Ltr>: {p.direction === "strengthen" ? "לחזק" : "להחליש"} את "{SIGNAL_HE[p.signal] || p.signal}" (<Ltr>p {p.p}</Ltr>)</li>)}
              </ul>
            ) : <p className="text-sm opacity-70">הצעה מובהקת תופיע כאן מ־20 תחזיות שנבדקו בכל צד.</p>}
          </>
        ) : <p className="text-sm opacity-70">הדוח הראשון נחתם אחרי הציון הראשון (3.12).</p>}
      </section>

      <section className="rounded-2xl border border-white/10 p-5">
        <h2 className="mb-2 text-lg font-semibold">זיכוי חודשי</h2>
        <p className="mb-3 text-sm opacity-80">מרגע שיש <Ltr>{data.credit.minClosed}</Ltr> תחזיות צמיחה סגורות של V2: חודש שבו אחוז הפגיעה המאומת נמוך מהקו מסמן כאן כל מנוי ששילם באותו חודש. כל תשלום עובר דרכך: את מאשרת, ונרשמת בקשת החזר לתשלום שלך ב־PayPal. הקו מוצג בדף המסלולים מרגע שנשמר.</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">קו הפגיעה החודשי (%)
            <input inputMode="numeric" value={line} onChange={(e) => setLine(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="ריק = כבוי" className="w-32 rounded-lg border border-white/20 bg-transparent px-3 py-2" />
          </label>
          <button type="button" disabled={busy} onClick={saveLine} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black">שמירה</button>
        </div>
        {data.credit.flags.length ? (
          <ul className="mt-4 grid gap-2 text-sm">
            {data.credit.flags.map((f) => (
              <li key={f.id} className="rounded-xl border border-white/10 p-3">
                <Ltr>{f.month}</Ltr> · חשבון <Ltr>{f.account}</Ltr> · {f.tier === "business" ? "Business" : "Pro"} · פגיעה <Ltr>{f.rate}%</Ltr> מול קו <Ltr>{f.line}%</Ltr> מתוך <Ltr>{f.n}</Ltr> · {STATUS_HE[f.status] || f.status}{f.amount ? <> · <Ltr>₪{f.amount}</Ltr></> : null}
                {f.status === "PENDING" ? (
                  <span className="ms-2 inline-flex gap-2">
                    <button type="button" disabled={busy} onClick={() => decide(f.id, "approve")} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-black">אישור זיכוי</button>
                    <button type="button" disabled={busy} onClick={() => decide(f.id, "dismiss")} className="rounded-full border border-white/30 px-3 py-1 text-xs">דחייה</button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-sm opacity-70">הכל מעודכן: סימונים ממתינים יופיעו כאן.</p>}
        {note ? <p className="mt-3 text-sm" role="status">{note}</p> : null}
      </section>
    </div>
  );
}
