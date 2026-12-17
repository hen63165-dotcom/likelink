import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Go, PriceLine, useL } from "./kit";
import { EditorialProductImage } from "./EditorialImage.jsx";
import { productPath } from "../../lib/acquisition.js";
import { snapshotDailyEditData } from "../../lib/catalogSnapshot.js";
import { evidenceDay } from "../../lib/growth/dailyTrendEvidence.js";
import { styleEdit } from "../../lib/v2/styleEdit.js";
import "./styleEdit.css";

function EditCard({ row }) {
  const { L, lang } = useL();
  const [gone, setGone] = useState(false);
  const onGiveUp = useCallback(() => setGone(true), []);
  if (gone) return null;
  const to = productPath(row.id);
  const saving = Math.floor((1 - Number(row.product.price) / row.reason.proof.medianILS) * 100);
  const date = new Date(row.product.priceCheckedAt).toLocaleDateString(lang === "he" ? "he-IL" : "en-GB", { day: "numeric", month: "numeric" });
  return (
    <li className="ll-style-card">
      <Go to={to} className="ll-style-photo" aria-label={row.title}>
        <EditorialProductImage candidates={row.images} alt={row.title} ratio="4 / 5" minWidth={180} cover="plain" onGiveUp={onGiveUp} />
      </Go>
      <div className="ll-style-card-body">
        <div className="ll-style-card-label">{L(row.label.he, row.label.en)}</div>
        <strong className="ll-style-value">{L(`${saving}% מתחת לחציון שנמדד`, `${saving}% below checked median`)}</strong>
        <Go to={to} className="ll-style-name">{row.title}</Go>
        <p className="ll-style-reason">{L(row.reason.he, row.reason.en)}</p>
        <p className="ll-style-reason">{L(`נבדקו ${row.reason.proof.compared} מודעות · חציון ₪${row.reason.proof.medianILS.toFixed(2)}`, `${row.reason.proof.compared} listings checked · median ₪${row.reason.proof.medianILS.toFixed(2)}`)}</p>
        <div className="ll-style-card-price"><PriceLine product={row.product} /></div>
        <p className="ll-style-date">{L(`מחיר נקרא ב־${date}`, `Price read ${date}`)}</p>
        <Go to={to} className="ll-style-cta">{L("לפרטים ולרכישה", "Details & buy")}{lang === "he" ? <ArrowLeft size={15} aria-hidden="true" /> : <ArrowRight size={15} aria-hidden="true" />}</Go>
      </div>
    </li>
  );
}

/** Existing public graph plus the already cached deployment proof copy. No store or database requests. */
export function StyleEdit({ graph, id = "style-edit", max = 4, more = true }) {
  const { L, lang } = useL();
  const products = graph?.products;
  const [proofData, setProofData] = useState(null);
  useEffect(() => {
    let live = true;
    snapshotDailyEditData().then((rows) => { if (live) setProofData(rows); }).catch(() => { if (live) setProofData({ available: false, ownerId: null, products: [] }); });
    return () => { live = false; };
  }, []);
  const [day, setDay] = useState(() => evidenceDay(Date.now()));
  useEffect(() => {
    const update = () => setDay(evidenceDay(Date.now()));
    const timer = setInterval(update, 60_000); // clock only; no data requests
    document.addEventListener("visibilitychange", update);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", update); };
  }, []);
  const rows = useMemo(() => styleEdit(products, { max, proofProducts: proofData?.products, ownerId: proofData?.ownerId }), [products, max, day, proofData]);
  if (!products?.length || proofData === null) return null;
  return (
    <section className="ll-style-edit" data-size={max > 4 ? "wide" : "standard"} aria-labelledby={`${id}-title`} id={id}>
      <div className="ll-style-top">
        <div>
          <p className="ll-style-kicker" lang="en" dir="ltr">LIKELINK / THE DAILY EDIT</p>
          <h2 id={`${id}-title`}>{L("המציאות של היום", "Today's discoveries")}</h2>
          <p className="ll-style-intro">{L("רק בחירות שעברו היום את שער הרדאר: עלייה שנמדדה בביקוש, בדיקת תמונות, שביעות רצון של 95% לפחות ומחיר הנמוך לפחות ב־10% מחציון מחירי המוצרים שנבדקו באותו סגנון.", "Only picks passing today’s radar gate: measured rising demand, screened photos, at least 95% store-reported satisfaction and a price at least 10% below the median of checked listings of the same style.")}</p>
        </div>
        {more ? <Go to="/trends" className="ll-style-all">{L("לכל הטרנדים", "All trends")}{lang === "he" ? <ArrowLeft size={19} aria-hidden="true" /> : <ArrowRight size={19} aria-hidden="true" />}</Go> : <Go to="/products" className="ll-style-all">{L("לכל המוצרים", "All products")}{lang === "he" ? <ArrowLeft size={19} aria-hidden="true" /> : <ArrowRight size={19} aria-hidden="true" />}</Go>}
      </div>
      {rows.length ? <ul className="ll-style-grid">{rows.map((row) => <EditCard key={row.id} row={row} />)}</ul> : <p className="ll-style-empty">{!proofData.available ? L("עותק הראיות אינו זמין כרגע. לא נציג המלצה ללא הראיה.", "The evidence copy is unavailable. Recommendations are withheld without it.") : !proofData.ownerId ? L("שיוך השותף לא אומת בעותק. המדף ממתין לאימות.", "Affiliate attribution was not confirmed in the copy. The shelf awaits verification.") : L("עדיין אין בחירה מתאימה עם ראיה מהיום. המדף יתעדכן כשיגיעו נתונים מתאימים.", "No eligible pick with evidence from today yet. The shelf updates when qualifying data arrives.")}</p>}
      <p className="ll-style-disclosure">{L("ההשוואה היא בין המודעות שנבדקו, לא הבטחה למחיר הנמוך בעולם. אין הבטחת איכות או מקוריות. המחיר הסופי בחנות. #פרסומת · קישורי שותפים.", "Comparison is limited to checked listings, not a worldwide lowest-price guarantee. No guarantee of quality or authenticity. Final price at the store. #ad · affiliate links.")}</p>
    </section>
  );
}
