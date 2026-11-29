// 📦 The command room's "תור אישור" (the owner, 29.11: "every daily package goes, ready and verified, into a
// queue waiting for my approval; once I approve it publishes by itself to every connected channel, with one-click
// download or copy for the platforms that need a native upload with a trending sound"). Each package: the reel,
// the six slides, the text per channel, the first comment and the DM, the quality gate's checks, and two buttons.
// After approval: what each channel answered. Below: how each template version performs on the real funnel.
import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/v2/passkey.js";

const STATUS = { PENDING: "ממתינה לאישור", APPROVED: "אושרה, ממתינה לפרסום", PUBLISHED: "פורסמה", REJECTED: "נדחתה", EXPIRED: "פגה (לא הוחלט תוך 3 ימים)" };
const CHANNELS = { telegram: "טלגרם", bluesky: "Bluesky", threads: "Threads", mastodon: "Mastodon", instagram: "אינסטגרם", tiktok: "טיקטוק", facebook: "קבוצות פייסבוק", whatsapp: "וואטסאפ" };
const SENT = { ready_by_hand: "מוכן להעלאה ידנית", queued_for_shorts: "בתור ל־YouTube Shorts", quiet: "ממתין לסוף השבת" };
const CHECKS = {
  hash_verified: "טביעת האצבע אומתה מול הספר", hash_matches: "כל קטע האש שמופיע שייך לשורש", hebrew_direction: "עברית בכיוון הנכון", hebrew_present: "יש עברית בכל טקסט",
  no_exclamation: "בלי סימני קריאה", no_hype: "בלי מילות הייפ", no_leak: "בלי דליפה של שיטה או סוד", no_link_in_body: "בלי קישור או UTM בגוף הפוסט", no_limit_line: "בלי משפטי הגבלה",
  dates_traceable: "כל תאריך מאומת", numbers_traceable: "כל מספר מאומת", trigger_last: "מילת הטריגר בסוף", lengths: "אורך מתאים לכל ערוץ", captions_short: "כתוביות קצרות",
  slides_count: "6 שקופיות", voice_label: "סימון קריינות ממוחשבת", duration: "אורך 9–20 שניות", render_format: "1080×1920, H.264, AAC", ocr_hebrew: "OCR קרא את העברית נכון",
  spelling: "בדיקת איות", slides_rendered: "כל השקופיות נוצרו",
  no_books_word: "בלי המילה ״ספרים״ (רק ימי נעילה / נעילות מאומתות)", no_tviah_word: "בלי ״טביעה״ (רק ״חתימה״)", no_lo_word: "מה שיש, בלי המילים ״לא״ ו״אין״", date_line_alone: "תאריך לא צמוד למספר אחר באותה שורה",
  no_widow: "בלי שורת כתובית של מילה אחת", no_widow_rendered: "בלי מילה יתומה בשורה האחרונה (כפי שהדפדפן צייר)",
};

function Copy({ text, label = "העתקה" }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="rounded-full border border-white/20 px-3 py-1 text-xs" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { setDone(false); } }}>
      {done ? "הועתק" : label}
    </button>
  );
}

function sentLine(sent, ch) {
  if (sent?.[ch] != null) return "פורסם";
  const s = sent?.[`${ch}_state`];
  if (!s) return "—";
  if (/_not_connected$/.test(s)) return "לא מחובר";
  return SENT[s] || s;
}

function Package({ row, onDecide, busy }) {
  const p = row.pkg || {};
  const f = row.files || {};
  const failed = (row.qa?.checks || []).filter((c) => !c.ok);
  return (
    <article className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <strong>{`חבילה ${p.d || row.d}`}</strong>
        <span className={`text-xs rounded-full px-3 py-1 ${row.status === "PUBLISHED" ? "bg-emerald-700/40" : row.status === "PENDING" ? "bg-sky-700/40" : "border border-white/20"}`}>{STATUS[row.status] || row.status}</span>
      </header>
      <p className="text-xs opacity-70" dir="ltr">{[p.templates?.reel, p.templates?.carousel, p.templates?.post].filter(Boolean).join(" · ")}</p>
      <div className="grid gap-4 md:grid-cols-[240px_1fr]">
        <div className="space-y-2">
          {f.reel && <video src={f.reel} poster={f.poster} controls playsInline preload="none" className="w-full rounded-lg bg-black" style={{ aspectRatio: "9 / 16" }} />}
          <div className="flex flex-wrap gap-2 text-xs">
            {f.reel && <a className="rounded-full border border-white/20 px-3 py-1" href={f.reel} download>הורדת הסרטון</a>}
            <span className="opacity-70">{row.measured?.seconds ? `${row.measured.seconds} שניות` : ""}{row.measured?.voice && row.measured.voice !== "none" ? " · קריינות" : ""}</span>
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(f.slides || []).map((u, i) => (
              <a key={u} href={u} download className="shrink-0" aria-label={`שקופית ${i + 1}`}><img src={u} alt={`שקופית ${i + 1}`} className="h-40 rounded-md" style={{ aspectRatio: "4 / 5", width: "auto" }} loading="lazy" /></a>
            ))}
          </div>
          <p className="text-xs opacity-70">{p.sound?.reels}</p>
        </div>
      </div>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">הטקסטים לכל ערוץ</h3>
        {Object.entries(CHANNELS).map(([ch, name]) => (p.posts?.[ch] ? (
          <details key={ch} className="rounded-lg border border-white/10 p-2">
            <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm"><span>{name}</span><span className="text-xs opacity-70">{sentLine(row.sent, ch)}</span></summary>
            <pre className="mt-2 whitespace-pre-wrap text-sm leading-6" dir="rtl">{p.posts[ch]}</pre>
            <div className="mt-2 flex flex-wrap gap-2"><Copy text={p.posts[ch]} /></div>
          </details>
        ) : null))}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="opacity-80">תגובה ראשונה:</span><Copy text={p.pinned?.reel || ""} label="העתקת התגובה לסרטון" /><Copy text={p.pinned?.carousel || ""} label="העתקת התגובה לקרוסלה" /><Copy text={p.dm || ""} label="העתקת ההודעה בפרטי" />
        </div>
      </section>
      <details className="text-sm">
        <summary className="cursor-pointer">{failed.length ? `בדיקת האיכות: ${failed.length} בדיקות לא עברו` : `בדיקת האיכות: כל ${row.qa?.checks?.length || 0} הבדיקות עברו`}</summary>
        <ul className="mt-2 grid gap-1 md:grid-cols-2">
          {(row.qa?.checks || []).map((c) => <li key={c.id} className={c.ok ? "opacity-80" : "text-red-300"}>{c.ok ? "✓" : "✗"} {CHECKS[c.id] || c.id}</li>)}
        </ul>
        {row.run && <a className="mt-2 inline-block text-xs underline" href={row.run} rel="noreferrer" target="_blank">הריצה שיצרה את החבילה</a>}
      </details>
      {row.status === "PENDING" && (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => onDecide(row.id, "approve")} className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-black disabled:opacity-50">אישור ופרסום</button>
          <button type="button" disabled={busy} onClick={() => onDecide(row.id, "reject")} className="rounded-full border border-white/30 px-5 py-2 text-sm disabled:opacity-50">דחייה</button>
        </div>
      )}
    </article>
  );
}

export default function CreativeTab() {
  const [st, setSt] = useState(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const r = await api("/admin/creative"); if (r.status === 200) setSt(r.data); }, []);
  useEffect(() => { load(); }, [load]);
  const decide = async (id, decision) => {
    setBusy(true);
    setMsg(decision === "approve" ? "מאשרת ומפרסמת…" : "דוחה…");
    const r = await api("/admin/creative/decide", { method: "POST", body: { id, decision } });
    setBusy(false);
    setMsg(r.status === 200 ? (r.data?.deferred === "quiet" ? "אושר. הפרסום יצא אחרי השבת." : decision === "approve" ? "אושר ופורסם בערוצים המחוברים. השאר מוכנים להעלאה ידנית." : "נדחה.") : r.status === 409 ? "החבילה כבר הוחלטה או לא עברה את בדיקת האיכות." : "הפעולה לא הצליחה. שום דבר לא פורסם.");
    load();
  };
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className="text-base font-semibold">תור אישור</h2>
        <p className="text-sm opacity-80">כל יום נוצרת חבילה מהרשומות המאומתות של הרדאר: סרטון 9:16 עם קריינות, קרוסלה של 6 שקופיות ופוסטים לכל ערוץ. כל חבילה עוברת בדיקת איכות לפני שהיא מגיעה לכאן. שום דבר לא מתפרסם בלי האישור שלך, ולא בשבת.</p>
        {msg && <p className="text-sm" role="status">{msg}</p>}
      </section>
      {!st && <p className="text-sm opacity-70">טוען…</p>}
      {st && !st.queue?.length && <p className="text-sm opacity-80">עוד אין חבילה בתור. החבילה הבאה תיווצר בריצה הקרובה.</p>}
      {st?.queue?.map((row) => <Package key={row.id} row={row} onDecide={decide} busy={busy} />)}
      {st?.perf?.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">איך כל גרסה מביאה תוצאות</h3>
          <table className="w-full text-sm">
            <thead><tr className="opacity-70"><th className="text-right">גרסה</th><th>פרסומים</th><th>קליקים</th><th>הרשמות</th><th>מנויים</th></tr></thead>
            <tbody>{st.perf.map((x) => <tr key={`${x.angle}|${x.variant}`}><td dir="ltr" className="text-right">{x.template || `${x.angle} #${x.variant}`}</td><td className="text-center">{x.posts}</td><td className="text-center">{x.clicks}</td><td className="text-center">{x.signups}</td><td className="text-center">{x.paid}</td></tr>)}</tbody>
          </table>
          {st.worn?.length > 0 && <p className="text-xs opacity-80">{`גרסאות שנשחקו (מביאות פחות מחצי ממה שהביאו קודם): ${st.worn.map((w) => `${w.angle} #${w.variant}`).join(", ")}. הגרסה הבאה נכתבת בריצה היומית ונבחנת מולן.`}</p>}
        </section>
      )}
    </div>
  );
}
