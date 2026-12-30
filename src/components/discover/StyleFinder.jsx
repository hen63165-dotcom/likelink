import React, { useState, useEffect } from "react";
import { Go, useL } from "./kit";
import { SeasonalShelf } from "./SeasonalShelf.jsx";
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
  ["Dior",null,"סניקרס קנבס שחורות","Black canvas sneakers women"],
  ["Celine",null,"קפוצ׳ון קצר","Cropped hoodie"],
  ["Miu Miu",null,"נעלי בובה לילדות","Kids Mary Jane shoes"],
  ["YI",null,"מצלמת אבטחה","Security camera"],
  ["COS", null, "תיק כתף עם דש", "Flap shoulder bag"],
  ["Delulu Watch", null, "שעון יד לבן עם לוח טורקיז", "White wristwatch with turquoise dial"],
  ["Alo Yoga", "flare-leggings", "טייץ מתרחב", "Flared leggings"],
  ["adidas", "wide-sweatpants", "מכנסי טרנינג רחבים", "Wide sweatpants"],
  ["UGG", "fur-slippers", "מגפי חורף לנשים", "Women snow boots"],
  ["ZARA", "ballet-flats", "נעלי בלרינה", "Ballet flats"],
  ["lululemon", "yoga-set", "סט יוגה", "Yoga set"],
  ["The North Face", null, "מעיל עם כובע", "Hooded coat"],
  ["Chanel", null, "תיק כתף מרופד", "Quilted shoulder bag"],
  ["Bottega Veneta", null, "תיק קלוע", "Woven bag"],
  ["Ralph Lauren", null, "סריג צווארון עגול", "Crewneck sweater"],
  ["Dr. Martens", null, "מגפוני שרוכים", "Lace-up boots"],
];

function PressSignals() {
  const { L } = useL();
  const [rows,setRows] = useState([]);
  useEffect(()=>{
    const controller = new AbortController();
    fetch("https://hen63165-dotcom.github.io/likelink/radar/dupe.json",{signal:controller.signal})
      .then(r=>r.ok?r.json():null).then(data=>{
        if(!Array.isArray(data?.signals))return;
        const now=Date.now();
        const fresh=data.signals.filter(row=>row?.brand && row.query && Number.isFinite(Date.parse(row.firstSeen)) && Array.isArray(row.sources))
          .map(row=>({...row,sources:row.sources.filter(x=>/^https:\/\//.test(x?.url) && now>=Date.parse(x.published) && now-Date.parse(x.published)<7*86400000)}))
          .filter(row=>row.sources.length);
        setRows(fresh);
      }).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  if(!rows.length)return null;
  return <section className="ll-style">
    <h2>{L("האזכורים הראשונים ברדאר","Spotted in the press")}</h2>
    <p>{L("סיקור בתקשורת בלבד. עדיין אין הוכחה לעלייה בביקוש המקומי.", "Press coverage only. Local demand has yet to be established.")}</p>
    {rows.map(r=><article key={r.id}>
      <p>{r.level==="category"?L("אזכור של מותג וקטגוריה","Brand and category mention"):L("אזכור בשם","Named mention")}</p>
      <h3><bdi dir="ltr">{r.brand} {r.model}</bdi> · {L(r.he,r.query)}</h3>
      <p>{L("נצפה לראשונה","First observed")} <bdi>{r.firstSeen.slice(0,16).replace("T"," ")} UTC</bdi></p>
      <ul>{r.sources.map(x=><li key={x.url}><a className="underline" target="_blank" rel="noopener noreferrer" href={x.url}>{x.source} · {x.published.slice(0,10)}</a></li>)}</ul>
      <Go className="ll-browse" to={"/magic?q="+encodeURIComponent([r.brand,r.model].filter(Boolean).join(" "))}>{L("חיפוש לפי השם שפורסם","Search by reported name")}</Go>{" "}
      <Go className="ll-browse" to={"/magic?q="+encodeURIComponent(r.query)+"&compare=1"}>{L("לחיפוש חלופות בסגנון דומה","Search similar styles")}</Go>
    </article>)}
  </section>;
}

export function StyleFinder() {
  return <><SeasonalShelf ideas={ideas}/><PressSignals/></>;
}
