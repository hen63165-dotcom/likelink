// 👀 /watch — "מבצע אמיתי או מזויף": a person follows products; the radar reads each one's price every morning and
// sends one alert to her phone when the price is really under the usual price it recorded (src/lib/growth/watchlist.js,
// api/_utils/watchHandler.mjs). No sign-up form: the device keeps its own key (src/lib/watchClient.js).
import { useEffect, useState } from "react";
import { PRICES_HOME, priceShard, dealVerdict, dealLines } from "../../lib/growth/realDeal.js";
import { mergeSeries, chanceOf, recordState, sparkPoints, WATCH, COUNTRIES, keyOfItem, symOf } from "../../lib/growth/watchlist.js";

const dmy = (d) => (d ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");
const shk = (n) => (Number.isInteger(n) ? String(n) : Number(n).toFixed(2));
import { watchList, watchAdd, watchRemove, watchAlertsOn, savedCountry, saveCountry } from "../../lib/watchClient.js";
import { loadBoard } from "./radarLoad.js";
import { Go, useL } from "./kit.jsx";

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
  const { L, lang } = useL();
  const [deal, setDeal] = useState(null);
  const [rec, setRec] = useState(null);
  const m = symOf(item.c);
  useEffect(() => {
    let live = true;
    // The radar's sealed public record is in shekels shipped to Israel; another country keeps its own record.
    (item.c ? Promise.resolve({}) : shard(item.id)).then((s) => {
      if (!live) return;
      const series = mergeSeries(s?.[item.id], item.own);
      const st = recordState(series, today());
      setRec({ ...st, line: sparkPoints(series) });
      // The verdict's words carry the shekel sign; another country gets them only with its own sign.
      if (st.ready) {
        const d = dealLines(dealVerdict(series, { today: today() }));
        setDeal(d && item.c ? { ...d, text: String(d.text || "").replaceAll("₪", m) } : d);
      } else setDeal(null);
    });
    return () => { live = false; };
  }, [item.id, item.own]);
  const chance = chanceOf(board, item.id);
  return (
    <li className="ll-watch-row">
      {item.image ? <img className="ll-thumb" src={item.image} alt="" loading="lazy" /> : null}
      <div className="ll-watch-body">
        <p className="ll-watch-title">{item.title || L(`מוצר ${item.id}`, `Product ${item.id}`)}{item.c ? <span className="ll-watch-country"> · {lang === "he" ? COUNTRIES[item.c].he : COUNTRIES[item.c].en}</span> : null}</p>
        {rec === null ? <p className="ll-watch-deal">קוראת את רישום המחירים…</p> : null}
        {rec && rec.n > 0 ? (
          <p className="ll-watch-rec">
            {rec.line ? <svg className="ll-watch-spark" viewBox="0 0 160 40" width="160" height="40" aria-hidden="true"><polyline points={rec.line} fill="none" stroke="currentColor" strokeWidth="2" /></svg> : null}
            <span>{L(`עכשיו ${m}${shk(rec.now)} · נרשם מ־${dmy(rec.first)}, ${rec.n === 1 ? "קריאה אחת" : `${rec.n} קריאות`}`, `Now ${m}${shk(rec.now)} · recorded since ${dmy(rec.first)}, ${rec.n === 1 ? "1 reading" : `${rec.n} readings`}`)}</span>
          </p>
        ) : null}
        {rec && rec.n === 0 ? <p className="ll-watch-deal">{L("הקריאה הראשונה של המחיר תיכנס ברישום של מחר בבוקר.", "The first price reading joins tomorrow morning's record.")}</p> : null}
        {deal ? <p className={`ll-watch-deal is-${deal.tone}`}><strong>{deal.title}</strong> {deal.text}</p> : null}
        {rec && rec.n > 0 && !rec.ready ? (
          <p className="ll-watch-deal">{L(`⏳ "מבצע אמיתי" נקבע רק מול מחיר רגיל של כמה ימים. אם המחיר נקרא כל בוקר, התשובה הראשונה תגיע בערך ב־${dmy(rec.readyBy)}, וההתראה תגיע לטלפון לבד.`, `⏳ A real deal is judged only against a usual price of several days. With a reading every morning, the first answer comes around ${dmy(rec.readyBy)}, and the alert reaches your phone by itself.`)}</p>
        ) : null}
        {chance && !item.c ? (
          <p className="ll-watch-chance">
            🎯 הסיכוי שההזמנות שלו יעלו ב־{chance.line}% תוך {chance.h} ימים: {chance.p}% · הציון הזה עבר את הבדיקה על {chance.rec.n} מקרים שנבדקו
          </p>
        ) : null}
        <div className="ll-watch-actions">
          <Go to={`/magic?u=${encodeURIComponent(`https://www.aliexpress.com/item/${item.id}.html`)}`}>{L("בדיקה מלאה", "Full check")}</Go>
          <button type="button" onClick={() => onRemove(keyOfItem(item))}>{L("הסרה מהמעקב", "Stop following")}</button>
        </div>
      </div>
    </li>
  );
}

const CODES = Object.keys(COUNTRIES);

export function WatchPage() {
  const { L, lang } = useL();
  const [country, setCountry] = useState(() => savedCountry(CODES));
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
      const r = await watchAdd({ id: item.id, title: item.title, image: item.image, country });
      if (!r?.ok) { setNote(ADD_ERRORS[r?.error] || "השמירה תסתיים בניסיון הבא. נסי שוב."); return; }
      const fresh = await watchList();
      setItems(fresh?.ok ? fresh.items : r.items);
      setLink("");
      setNote(alerts ? "נוסף למעקב. התראה תגיע לטלפון ברגע שהמחיר באמת יורד." : "נוסף למעקב. הפעילי התראות כדי לקבל הודעה לטלפון.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(key) {
    const r = await watchRemove(key);
    if (r?.ok) setItems(r.items);
  }

  async function turnOn() {
    const r = await watchAlertsOn();
    if (r?.ok) { setAlerts(true); setNote("ההתראות פעילות בטלפון הזה."); return; }
    setNote(r?.error === "denied" ? "הדפדפן חסם התראות. אפשרי אותן בהגדרות האתר ונסי שוב." : r?.error === "unsupported" ? "בטלפון הזה ההתראות עובדות אחרי שמוסיפים את האתר למסך הבית." : "ההתראות יופעלו בניסיון הבא. נסי שוב.");
  }

  return (
    <main className="lx-wrap ll-watch" dir={lang === "he" ? "rtl" : "ltr"}>
      <h1>{L("מבצע אמיתי או מזויף", "A real deal or a fake one")}</h1>
      <p className="ll-watch-lead">
        {L("תפסיקי ליפול על מבצעים מזויפים. הרדאר רושם כל בוקר את המחיר האמיתי. הוסיפי מוצר, והטלפון שלך יקבל הודעה אחת ברגע שהמחיר יורד באמת מתחת למחיר הרגיל.", "Stop falling for fake sales. The radar records the real price every morning. Follow a product, and your phone gets one alert the moment its price really drops under its usual price.")}
      </p>
      <form className="ll-watch-add" onSubmit={add}>
        <label htmlFor="watch-link">{L("קישור למוצר מאליאקספרס", "An AliExpress product link")}</label>
        <input id="watch-link" type="url" inputMode="url" placeholder="https://www.aliexpress.com/item/…" value={link} onChange={(e) => setLink(e.target.value)} />
        <label htmlFor="watch-country">{L("המחיר במדינה שלך", "The price in your country")}</label>
        <select id="watch-country" value={country} onChange={(e) => { setCountry(e.target.value); saveCountry(e.target.value); }}>
          {CODES.map((c) => <option key={c} value={c}>{(lang === "he" ? COUNTRIES[c].he : COUNTRIES[c].en)} · {COUNTRIES[c].cur}</option>)}
        </select>
        <button type="submit" disabled={busy || !link.trim()}>{busy ? L("בודקת…", "Checking…") : L("הוספה למעקב", "Follow")}</button>
      </form>
      {!alerts ? <button type="button" className="ll-watch-alerts" onClick={turnOn}>{L("הפעלת התראות לטלפון", "Turn on phone alerts")}</button> : <p className="ll-watch-on">{L("🔔 ההתראות פעילות בטלפון הזה", "🔔 Alerts are on for this phone")}</p>}
      {note ? <p className="ll-watch-note" role="status">{note}</p> : null}
      {items === null ? <p>{L("טוענת את הרשימה…", "Loading your list…")}</p> : items.length ? (
        <ul className="ll-watch-list">{items.map((it) => <Row key={keyOfItem(it)} item={it} board={board} onRemove={remove} />)}</ul>
      ) : <p className="ll-watch-empty">{L("הרשימה מחכה למוצר הראשון שלך.", "Your list is waiting for its first product.")}</p>}
      <section className="ll-watch-how">
        <h2>{L("איך זה עובד", "How it works")}</h2>
        <ul>
          <li>{L("כל בוקר הרדאר קורא את המחיר של כל מוצר ברשימה, במטבע של המדינה שבחרת ועם משלוח אליה, דרך הממשק הרשמי של אליאקספרס.", "Every morning the radar reads each product's price in your country's currency, shipped to you, through AliExpress's official API.")}</li>
          <li>{L("בישראל המחיר מצטרף לרישום החתום של הרדאר מ־16.11. במדינות אחרות הרישום מתחיל ביום שמוסיפים את המוצר.", "In Israel the price joins the radar's sealed record kept since 16.11. In other countries the record starts the day you follow the product.")}</li>
          <li>{L('"מבצע אמיתי" נקבע רק מול המחיר הרגיל שהרדאר עצמו רשם, אחרי 3 קריאות לפחות. המחיר "לפני" של המוכר נשאר מחוץ לחשבון.', "A real deal is judged only against the usual price the radar itself recorded, from 3 readings. The seller's \"before\" price stays out of it.")}</li>
          <li>{L("רישום המחירים היומי של הרדאר בישראל חתום בביטקוין, וכל אחד יכול לבדוק אותו.", "The radar's daily Israeli price record is sealed in Bitcoin, and anyone can check it.")}</li>
          <li>{L("הרשימה שמורה במכשיר הזה בלי אימייל ובלי סיסמה. בשרת נשמר רק קוד מוצפן של המכשיר.", "Your list lives on this device, with no e-mail and no password. The server keeps only a hashed code of the device.")}</li>
        </ul>
      </section>
    </main>
  );
}
