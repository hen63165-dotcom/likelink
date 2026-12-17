import React, { useCallback, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Go, PriceLine, useL } from "./kit";
import { EditorialProductImage } from "./EditorialImage.jsx";
import { productPath } from "../../lib/acquisition.js";
import { styleEdit } from "../../lib/v2/styleEdit.js";
import "./styleEdit.css";

function EditCard({ row }) {
  const { L, lang } = useL();
  const [gone, setGone] = useState(false);
  const onGiveUp = useCallback(() => setGone(true), []);
  if (gone) return null;
  const to = productPath(row.id);
  const date = new Date(row.product.priceCheckedAt).toLocaleDateString(lang === "he" ? "he-IL" : "en-GB", { day: "numeric", month: "numeric" });
  return (
    <li className="ll-style-card">
      <Go to={to} className="ll-style-photo" aria-label={row.title}>
        <EditorialProductImage candidates={row.images} alt={row.title} ratio="4 / 5" minWidth={180} cover="plain" onGiveUp={onGiveUp} />
      </Go>
      <div className="ll-style-card-body">
        <div className="ll-style-card-label">{L(row.label.he, row.label.en)}</div>
        <Go to={to} className="ll-style-name">{row.title}</Go>
        <p className="ll-style-reason">{L(row.reason.he, row.reason.en)}</p>
        <div className="ll-style-card-price"><PriceLine product={row.product} /></div>
        <p className="ll-style-date">{L(`מחיר נקרא ב־${date}`, `Price read ${date}`)}</p>
        <Go to={to} className="ll-style-cta">{L("לפרטים ולרכישה", "Details & buy")}{lang === "he" ? <ArrowLeft size={15} aria-hidden="true" /> : <ArrowRight size={15} aria-hidden="true" />}</Go>
      </div>
    </li>
  );
}

/** Only the graph already loaded for this page. No additional data requests. */
export function StyleEdit({ graph, id = "style-edit", max = 4, more = true }) {
  const { L, lang } = useL();
  const products = graph?.products;
  const rows = useMemo(() => styleEdit(products, { max, dailyInterest: graph?.dailyInterest }), [products, max, graph?.dailyInterest]);
  if (!products?.length) return null;
  return (
    <section className="ll-style-edit" data-size={max > 4 ? "wide" : "standard"} aria-labelledby={`${id}-title`} id={id}>
      <div className="ll-style-top">
        <div>
          <p className="ll-style-kicker" lang="en" dir="ltr">LIKELINK / THE DAILY EDIT</p>
          <h2 id={`${id}-title`}>{L("המציאות של היום", "Today's discoveries")}</h2>
          <p className="ll-style-intro">{L("בחירות מכל הקטגוריות: מוצרים שנוספו היום מלוח הטרנדים או שזכו לעניין שנמדד היום באתר. המחירים נקראו בחנות.", "Picks across all categories: added from the trend board today or showing interest recorded on LikeLink today. Prices read from the store.")}</p>
        </div>
        {more ? <Go to="/trends" className="ll-style-all">{L("לכל הטרנדים", "All trends")}{lang === "he" ? <ArrowLeft size={19} aria-hidden="true" /> : <ArrowRight size={19} aria-hidden="true" />}</Go> : <Go to="/products" className="ll-style-all">{L("לכל המוצרים", "All products")}{lang === "he" ? <ArrowLeft size={19} aria-hidden="true" /> : <ArrowRight size={19} aria-hidden="true" />}</Go>}
      </div>
      {rows.length ? <ul className="ll-style-grid">{rows.map((row) => <EditCard key={row.id} row={row} />)}</ul> : <p className="ll-style-empty">{L("עדיין אין בחירה מתאימה עם ראיה מהיום. המדף יתעדכן כשיגיעו נתונים מתאימים.", "No eligible pick with evidence from today yet. The shelf updates when qualifying data arrives.")}</p>}
      <p className="ll-style-disclosure">{L("לא מוצגים כמותגים מקוריים או כטרנד עולמי ללא ראיה. המחיר הסופי בחנות. #פרסומת · קישורי שותפים.", "Not represented as original designer brands or global trends without evidence. Final price at the store. #ad · affiliate links.")}</p>
    </section>
  );
}
