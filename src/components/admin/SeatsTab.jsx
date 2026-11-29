// 🪑 The command room's "מושבים ודליפות" (the owner, 29.11: "Capacity-Constrained Alpha", "איתור מדליף"): the Business
// seat cap and the live count of seats taken, the crowding cap (how many accounts may open one pick before it is held
// for those who have it), and the leak finder — paste a leaked list or CSV, see which account it most likely came from
// (the canary watermark: row order, basket order and each row's reference), and block that account in one click.
// Every number is the server's own answer; nothing is typed in.
import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/v2/passkey.js";

const Ltr = ({ children }) => <bdi dir="ltr">{children}</bdi>;

export default function SeatsTab() {
  const [seats, setSeats] = useState(null);
  const [cap, setCap] = useState("");
  const [crowd, setCrowd] = useState("");
  const [text, setText] = useState("");
  const [found, setFound] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api("/admin/seats");
    if (r.status === 200 && r.data) { setSeats(r.data); setCap(String(r.data.cap)); setCrowd(String(r.data.crowding)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    setBusy(true);
    const r = await api("/admin/seats", { method: "POST", body: { cap: Number(cap), crowding: Number(crowd) } });
    setNote(r.status === 200 ? "נשמר." : "השמירה נדחתה: מספר שלם בין 1 ל־5,000.");
    setBusy(false);
    load();
  };
  const find = async () => {
    setBusy(true);
    const r = await api("/admin/leak", { method: "POST", body: { text } });
    setFound(r.status === 200 && r.data ? r.data : { error: true });
    setBusy(false);
  };
  const block = async (account, unblock = false) => {
    setBusy(true);
    const r = await api("/admin/block", { method: "POST", body: { account, unblock } });
    setNote(r.status === 200 ? (unblock ? "החשבון שוחרר." : "החשבון נחסם והתנתק מכל המכשירים.") : "הפעולה נדחתה.");
    setBusy(false);
  };

  return (
    <div className="grid gap-6">
      <section className="rounded-2xl border border-white/10 p-5">
        <h2 className="mb-2 text-lg font-semibold">מושבי Business</h2>
        {seats ? (
          <p className="text-sm">תפוסים <Ltr>{seats.taken}</Ltr> מתוך <Ltr>{seats.cap}</Ltr> · פנויים <Ltr>{seats.left}</Ltr> · סביבת PayPal <Ltr>{seats.env}</Ltr></p>
        ) : <p className="text-sm opacity-70">טוען…</p>}
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">מכסת מושבים
            <input inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value.replace(/\D/g, ""))} className="w-28 rounded-lg border border-white/20 bg-transparent px-3 py-2" />
          </label>
          <label className="grid gap-1 text-sm">סף צפיפות לכל תחזית
            <input inputMode="numeric" value={crowd} onChange={(e) => setCrowd(e.target.value.replace(/\D/g, ""))} className="w-28 rounded-lg border border-white/20 bg-transparent px-3 py-2" />
          </label>
          <button type="button" disabled={busy} onClick={save} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black">שמירה</button>
        </div>
        <p className="mt-2 text-xs opacity-70">תחזית שנפתחה במספר החשבונות הזה נשמרת למי שכבר מחזיק בה, ולשאר מוצגת כ״נעולה להגנת מנויים קיימים״. המספרים נשארים בחדר הזה בלבד.</p>
      </section>

      <section className="rounded-2xl border border-white/10 p-5">
        <h2 className="mb-2 text-lg font-semibold">איתור מדליף</h2>
        <p className="text-sm opacity-80">מדביקים רשימה או קובץ CSV שדלף. כל רשימה בתשלום מסודרת אחרת לכל מנוי, וכל שורה בקובץ נושאת קוד ייחודי, בלי לשנות אף ערך.</p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} dir="ltr" className="mt-3 w-full rounded-lg border border-white/20 bg-transparent p-3 font-mono text-xs" placeholder="1005006861665924, 1005007..." />
        <button type="button" disabled={busy || !text.trim()} onClick={find} className="mt-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black">איתור</button>
        {found?.error && <p className="mt-3 text-sm">האיתור נדחה. אפשר לנסות שוב בעוד רגע.</p>}
        {found && !found.error && (
          <div className="mt-3 text-sm">
            <p>נמצאו <Ltr>{found.ids}</Ltr> מספרי מוצר ו־<Ltr>{found.refs}</Ltr> קודי שורה; <Ltr>{found.matched ?? 0}</Ltr> מהם שייכים לתחזיות פתוחות. נבדקו <Ltr>{found.accounts ?? 0}</Ltr> חשבונות בתשלום.</p>
            {found.matches?.length ? (
              <ul className="mt-2 grid gap-2">
                {found.matches.map((m) => (
                  <li key={m.account} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 p-3">
                    <span>חשבון <Ltr>{m.account.slice(0, 8)}</Ltr> · {m.tier === "business" ? "Business" : "Pro"}</span>
                    <span>קודי שורה תואמים <Ltr>{m.refs}</Ltr></span>
                    <span>התאמת סדר <Ltr>{Math.round(m.likeness * 100)}%</Ltr> על <Ltr>{m.items}</Ltr> מוצרים{m.day ? <> · יום <Ltr>{m.day}</Ltr></> : null}</span>
                    <button type="button" disabled={busy} onClick={() => block(m.account)} className="rounded-full border border-red-300/60 px-3 py-1 text-xs">חסימה בקליק</button>
                    <button type="button" disabled={busy} onClick={() => block(m.account, true)} className="rounded-full border border-white/20 px-3 py-1 text-xs">שחרור</button>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 opacity-80">אין התאמה לחשבון בתשלום ברשימה הזו.</p>}
          </div>
        )}
        {note && <p className="mt-3 text-sm">{note}</p>}
      </section>
    </div>
  );
}
