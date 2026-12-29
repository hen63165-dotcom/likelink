import React, { useMemo, useState } from "react";
import { Go, useL } from "./kit";
import { trendsFront } from "../../lib/v2/storeHome.js";
import { withBase } from "../../lib/basePath.js";
import { isStoreLink } from "../../lib/growth/magic.js";
import "./styleFinder.css";

export function QuickCheck() {
  const { L } = useL();
  const [error, setError] = useState(false);
  function submit(e) {
    e.preventDefault();
    const q = e.currentTarget.elements.query.value.trim();
    const url = isStoreLink(q) && !/\s/.test(q);
    if (!url && (q.length < 2 || q.length > 80 || !/[\p{L}]/u.test(q) || /[:/@]|www\.|\.[a-z]{2}/i.test(q))) {
      setError(true);
      return;
    }
    window.location.assign(withBase("/magic?" + (url ? "u" : "q") + "=" + encodeURIComponent(q)));
  }
  return <form className="ll-quick" onSubmit={submit}>
    <label htmlFor="ll-query">{L("מה מצאת ורצית לבדוק?", "What would you like to check?")}</label>
    <div><input id="ll-query" name="query" dir="auto" required maxLength={2048} onChange={()=>setError(false)}
      placeholder={L("שם מוצר או קישור מ־AliExpress", "Product or AliExpress link")} />
      <button type="submit">{L("בדיקה", "Check")}</button></div>
    {error && <p role="alert">{L("כתבי שם מוצר קצר או הדביקי קישור מלא מ־AliExpress.", "Enter a short product name or a full AliExpress URL.")}</p>}
  </form>;
}

// Editorial references are separate from listings and never passed to product search.
const ideas = [
  ["Alo Yoga", "flare-leggings", "טייץ מתרחב", "Flared leggings", "נסי עם סווטשירט קצר וסניקרס. בדקי את אורך הרגל הפנימית כדי שהמכפלת תישאר מעל הרצפה.", "Pair with a cropped sweatshirt and trainers. Check the inseam so the hem clears the floor."],
  ["adidas", "wide-sweatpants", "מכנסי טרנינג רחבים", "Wide sweatpants", "עם גופייה צמודה וג׳קט פתוח מקבלים איזון לגזרה הרחבה. השווי את רוחב המותן למכנסיים שכבר יש לך.", "Balance the wide leg with a fitted tank and an open jacket. Compare the waist with a pair you own."],
  ["UGG", "fur-slippers", "כפכפי פלטפורמה", "Platform slippers", "כפכפים עם ג׳ינס ישר וגרביים בהירות ללוק חורפי. לפני ההזמנה השווי את אורך כף הרגל לטבלת המידות.", "Try straight jeans and light socks. Compare your foot length with the size chart."],
  ["Zara", "ballet-flats", "נעלי בלרינה", "Ballet flats", "מכנסיים שמסתיימים בקרסול משאירים את הנעל במרכז. אם כף הרגל רחבה, בדקי גם את רוחב החלק הקדמי.", "Ankle-length trousers frame the shoe. Check the toe box width if you have wide feet."],
  ["Bottega Veneta", null, "תיק קלוע", "Woven bag", "תיק קלוע מוסיף מרקם גם לחולצה לבנה וג׳ינס. בדקי שהפתח רחב מספיק לטלפון.", "A woven bag adds texture to a white tee and jeans. Check the opening fits your phone."],
  ["Ralph Lauren", null, "סריג צווארון עגול", "Crewneck sweater", "נסי מעל חולצה מכופתרת עם הצווארון בחוץ. השווי את רוחב החזה לסריג שאת לובשת מעל חולצה.", "Layer over a button-down with the collar showing. Compare chest width with a sweater you layer."],
  ["Dr. Martens", null, "מגפוני שרוכים", "Lace-up boots", "נסי עם חצאית מידי או ג׳ינס מקופל. שווה לבדוק אם יש רוכסן בצד לנעילה מהירה.", "Try a midi skirt or cuffed jeans. Look for a side zip for easier fastening."],
];

export function StyleFinder({graph}) {
  const { L } = useL();
  const [selected, choose] = useState(0);
  const looks = useMemo(() => trendsFront({products:graph?.products}).dupes, [graph?.products]);
  const [brand,id,he,en,tip,tipEn] = ideas[selected];
  const item = looks.find(x => x.id === id);
  const pics = item?.images.slice(0,4) || [];
  const label = item ? L(item.he,item.en) : L(he,en);
  return <section className="ll-style" aria-label={L("מותגים להשראה","Style inspiration")}>
    <h2>{L("איזה סגנון את אוהבת?", "Whose style do you like?")}</h2>
    <p>{L("המותגים להשראה בלבד. הפריטים בחנות נבחרים לפי סגנון ואין אימות למקוריות.", "Brands are style references only. Shop matches are by style and are not authenticated.")}</p>
    <div className="ll-choices">{ideas.map(([name],i)=><button key={name} type="button" aria-pressed={brand===name} onClick={()=>choose(i)}>{name}</button>)}</div>
    <div className="ll-edit" aria-live="polite">
      {pics.length>0 && <Go className="ll-shots" data-count={pics.length} to={item.to} aria-label={label}>
        {pics.map(url=><img key={url} src={url} alt="" loading="lazy" />)}
      </Go>}
      <div><h3>{label}</h3><p>{L(tip,tipEn)}</p>
        <Go className="ll-browse" to={item?.to || "/magic?q="+encodeURIComponent(L(he,en))}>
          {item ? L("לפריטים בסגנון הזה","Browse this style") : L("חיפוש לפי סגנון","Search by style")}
        </Go>
      </div>
    </div>
  </section>;
}
