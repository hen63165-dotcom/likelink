// 👀 /watch — "מבצע אמיתי או מזויף": a person follows products; the radar reads each one's price every morning and
// sends one alert to her phone when the price is really under the usual price it recorded (src/lib/growth/watchlist.js,
// api/_utils/watchHandler.mjs). No sign-up form: the device keeps its own key (src/lib/watchClient.js).
import { useEffect, useState } from "react";
import { PRICES_HOME, priceShard, dealVerdict, dealLines } from "../../lib/growth/realDeal.js";
import { mergeSeries, chanceOf, recordState, sparkPoints, WATCH } from "../../lib/growth/watchlist.js";

const dmy = (d) => (d ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");
const shk = (n) => (Number.isInteger(n) ? String(n) : Number(n).toFixed(2));
import { watchList, watchAdd, watchRemove, watchAlertsOn } from "../../lib/watchClient.js";
import { loadBoard } from "./radarLoad.js";
import { Go } from "./kit.jsx";

const today = () => new Date().toISOString().slice(0, 10);
const shardCache = new Map();
async function shard(id) {
  const s = priceShard(id);
  if (!shardCache.has(s)) shardCache.set(s, fetch(`${PRICES_HOME}/${s}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
  return shardCache.get(s);
}

const ADD_ERRORS = {
  no_item: "הקישור הזה מוביל לדף של חנות. הדביקי קישור לדף של מוצר אחד.",
  not_aliexpress: "כרגע המעקב עובד על מוצרים מאליאקספרס. הדביקי קישור של מוצר משם.",
  list_full: `הרשימה מלאה (${WATCH.maxItems} מוצרים). הסירי מוצר כדי להוסיף חדש.`,
  storage_blocked: "הדפדפן חוסם שמירה. פתחי את הדף בחלון רגיל (בלי גלישה בסתר).",
};

function Row({ item, board, onRemove }) {
  const [deal, setDeal] = useState(null);
  const [rec, setRec] = useState(null);
  useEffect(() => {
    let live = true;
    shard(item.id).then((s) => {
      if (!live) return;
      const series = mergeSeries(s?.[item.id], item.own);
      const st = recordState(series, today());
      setRec({ ...st, line: sparkPoints(series) });
      if (st.ready) setDeal(dealLines(dealVerdict(series, { today: today() })));
      else setDeal(null);
    });
    return () => { live = false; };
  }, [item.id, item.own]);
  const chance = chanceOf(board, item.id);
  return (
    <li className="ll-watch-row">
      {item.image ? <img className="ll-thumb" src={item.image} alt="" loading="lazy" /> : null}
      <div className="ll-watch-body">
        <p className="ll-watch-title">{item.title || `מוצר ${item.id}`}</p>
        {rec === null ? <p className="ll-watch-deal">קוראת את רישום המחירים…</p> : null}
        {rec && rec.n > 0 ? (
          <p className="ll-watch-rec">
            {rec.line ? <svg className="ll-watch-spark" viewBox="0 0 160 40" width="160" height="40" aria-hidden="true"><polyline points={rec.line} fill="none" stroke="currentColor" strokeWidth="2" /></svg> : null}
            <span>עכשיו ₪{shk(rec.now)} · נרשם מ־{dmy(rec.first)}, {rec.n === 1 ? "קריאה אחת" : `${rec.n} קריאות`}</span>
          </p>
        ) : null}
        {rec && rec.n === 0 ? <p className="ll-watch-deal">הקריאה הראשונה של המחיר תיכנס ברישום של מחר בבוקר.</p> : null}
        {deal ? <p className={`ll-watch-deal is-${deal.tone}`}><strong>{deal.title}</strong> {deal.text}</p> : null}
        {rec && rec.n > 0 && !rec.ready ? (
          <p className="ll-watch-deal">⏳ "מבצע אמיתי" נקבע רק מול מחיר רגיל של כמה ימים. אם המחיר נקרא כל בוקר, התשובה הראשונה תגיע בערך ב־{dmy(rec.readyBy)}, וההתראה תגיע לטלפון לבד.</p>
        ) : null}
        {chance ? (
          <p className="ll-watch-chance">
            🎯 הסיכוי שההזמנות שלו יעלו ב־{chance.line}% תוך {chance.h} ימים: {chance.p}% · הציון הזה עבר את הבדיקה על {chance.rec.n} מקרים שנבדקו
          </p>
        ) : null}
        <div className="ll-watch-actions">
          <Go to={`/magic?u=${encodeURIComponent(`https://www.aliexpress.com/item/${item.id}.html`)}`}>בדיקה מלאה</Go>
          <button type="button" onClick={() => onRemove(item.id)}>הסרה מהמעקב</button>
        </div>
      </div>
    </li>
  );
}

export function WatchPage() {
  const [items, setItems] = useState(null);
  const [alerts, setAlerts] = useState(false);
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [board, setBoard] = useState(null);

  useEffect(() => {
    watchList().then((r) => { setItems(r?.ok ? r.items : []); setAlerts(Boolean(r?.alerts)); if (!r?.ok && r?.error) setNote(ADD_ERRORS[r.error] || "הרשימה תיטען בעוד רגע. נסי לרענן."); });
    loadBoard().then((b) => setBoard(b?.board || b || null)).catch(() => {});
    try {
      const pre = new URL(window.location.href).searchParams.get("u");
      if (pre) setLink(pre);
    } catch { /* the field stays empty */ }
  }, []);

  async function add(e) {
    e?.preventDefault();
    const u = link.trim();
    if (!u) return;
    setBusy(true); setNote("");
    try {
      const res = await fetch(`/api/store?mode=magic&u=${encodeURIComponent(u)}`, { headers: { accept: "application/json" } });
      const body = await res.json().catch(() => null);
      const item = body?.report?.item;
      if (!body?.ok || !item?.id) { setNote(ADD_ERRORS[body?.reason] || "הקישור נקרא חלקית. נסי שוב בעוד רגע."); return; }
      const r = await watchAdd({ id: item.id, title: item.title, image: item.image });
      if (!r?.ok) { setNote(ADD_ERRORS[r?.error] || "השמירה תסתיים בניסיון הבא. נסי שוב."); return; }
      const fresh = await watchList();
      setItems(fresh?.ok ? fresh.items : r.items);
      setLink("");
      setNote(alerts ? "נוסף למעקב. התראה תגיע לטלפון ברגע שהמחיר באמת יורד." : "נוסף למעקב. הפעילי התראות כדי לקבל הודעה לטלפון.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id) {
    const r = await watchRemove(id);
    if (r?.ok) setItems(r.items.map((x) => ({ ...x, own: (items || []).find((y) => y.id === x.id)?.own || [] })));
  }

  async function turnOn() {
    const r = await watchAlertsOn();
    if (r?.ok) { setAlerts(true); setNote("ההתראות פעילות בטלפון הזה."); return; }
    setNote(r?.error === "denied" ? "הדפדפן חסם התראות. אפשרי אותן בהגדרות האתר ונסי שוב." : r?.error === "unsupported" ? "בטלפון הזה ההתראות עובדות אחרי שמוסיפים את האתר למסך הבית." : "ההתראות יופעלו בניסיון הבא. נסי שוב.");
  }

  return (
    <main className="lx-wrap ll-watch" dir="rtl">
      <h1>מבצע אמיתי או מזויף</h1>
      <p className="ll-watch-lead">
        תפסיקי ליפול על מבצעים מזויפים. הרדאר רושם כל בוקר את המחיר האמיתי, וחותם אותו כך שאי אפשר לשנות אותו.
        הוסיפי מוצר, והטלפון שלך יקבל הודעה אחת ברגע שהמחיר יורד באמת מתחת למחיר הרגיל.
      </p>
      <form className="ll-watch-add" onSubmit={add}>
        <label htmlFor="watch-link">קישור למוצר</label>
        <input id="watch-link" type="url" inputMode="url" placeholder="https://www.aliexpress.com/item/…" value={link} onChange={(e) => setLink(e.target.value)} />
        <button type="submit" disabled={busy || !link.trim()}>{busy ? "בודקת…" : "הוספה למעקב"}</button>
      </form>
      {!alerts ? <button type="button" className="ll-watch-alerts" onClick={turnOn}>הפעלת התראות לטלפון</button> : <p className="ll-watch-on">🔔 ההתראות פעילות בטלפון הזה</p>}
      {note ? <p className="ll-watch-note" role="status">{note}</p> : null}
      {items === null ? <p>טוענת את הרשימה…</p> : items.length ? (
        <ul className="ll-watch-list">{items.map((it) => <Row key={it.id} item={it} board={board} onRemove={remove} />)}</ul>
      ) : <p className="ll-watch-empty">הרשימה מחכה למוצר הראשון שלך.</p>}
      <section className="ll-watch-how">
        <h2>איך זה עובד</h2>
        <ul>
          <li>כל בוקר הרדאר קורא את המחיר של כל מוצר ברשימה, בשקלים עם משלוח לישראל.</li>
          <li>"מבצע אמיתי" נקבע רק מול המחיר הרגיל שהרדאר עצמו רשם, אחרי 3 קריאות לפחות. המחיר "לפני" של המוכר נשאר מחוץ לחשבון.</li>
          <li>רישום המחירים היומי של הרדאר חתום בביטקוין, וכל אחד יכול לבדוק אותו.</li>
          <li>הרשימה שמורה במכשיר הזה בלי אימייל ובלי סיסמה. בשרת נשמר רק קוד מוצפן של המכשיר.</li>
        </ul>
      </section>
    </main>
  );
}
