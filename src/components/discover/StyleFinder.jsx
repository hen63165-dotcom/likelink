import React, { useMemo, useState, useEffect } from "react";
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
  ["COS", null, "תיק כתף עם דש", "Flap shoulder bag", "בדקי את רוחב הפתח, אורך הידית וגודל התא הפנימי מול החפצים שאת לוקחת ליום עבודה.", "Check opening width, strap drop and interior dimensions against your work essentials."],
  ["Delulu Watch", null, "שעון יד לבן עם לוח טורקיז", "White wristwatch with turquoise dial", "בדקי את קוטר הלוח ואת אורך הרצועה. השווי בין הצבע בתמונות לבין הצבע שמופיע בבחירת הדגם.", "Check dial width and strap length. Compare the selected colour with the photos."],
  ["Alo Yoga", "flare-leggings", "טייץ מתרחב", "Flared leggings", "נסי עם סווטשירט קצר וסניקרס. בדקי את אורך הרגל הפנימית כדי שהמכפלת תישאר מעל הרצפה.", "Pair with a cropped sweatshirt and trainers. Check the inseam so the hem clears the floor."],
  ["adidas", "wide-sweatpants", "מכנסי טרנינג רחבים", "Wide sweatpants", "עם גופייה צמודה וג׳קט פתוח מקבלים איזון לגזרה הרחבה. השווי את רוחב המותן למכנסיים שכבר יש לך.", "Balance the wide leg with a fitted tank and an open jacket. Compare the waist with a pair you own."],
  ["UGG", "fur-slippers", "כפכפי פלטפורמה", "Platform slippers", "כפכפים עם ג׳ינס ישר וגרביים בהירות ללוק חורפי. לפני ההזמנה השווי את אורך כף הרגל לטבלת המידות.", "Try straight jeans and light socks. Compare your foot length with the size chart."],
  ["ZARA", "ballet-flats", "נעלי בלרינה", "Ballet flats", "מכנסיים שמסתיימים בקרסול משאירים את הנעל במרכז. אם כף הרגל רחבה, בדקי גם את רוחב החלק הקדמי.", "Ankle-length trousers frame the shoe. Check the toe box width if you have wide feet."],
  ["lululemon", "yoga-set", "סט יוגה", "Yoga set", "אפשר ללבוש את הסט יחד או לשלב את החלק העליון עם מכנסיים רחבים. בדקי אילו חלקים כלולים במחיר.", "Wear the set together or pair the top with wide trousers. Check which pieces the price includes."],
  ["The North Face", null, "מעיל עם כובע", "Hooded coat", "ללבישה מעל סריג, השווי את רוחב הכתפיים למעיל שאת כבר לובשת.", "Compare the shoulder width with a coat you wear over a sweater."],
  ["Chanel", null, "תיק כתף מרופד", "Quilted shoulder bag", "עם חולצה לבנה וג׳ינס התיק מקבל את כל תשומת הלב. בדקי מה אורך הרצועה.", "Pair with a white shirt and jeans. Check the strap length."],
  ["Bottega Veneta", null, "תיק קלוע", "Woven bag", "תיק קלוע מוסיף מרקם גם לחולצה לבנה וג׳ינס. בדקי שהפתח רחב מספיק לטלפון.", "A woven bag adds texture to a white tee and jeans. Check the opening fits your phone."],
  ["Ralph Lauren", null, "סריג צווארון עגול", "Crewneck sweater", "נסי מעל חולצה מכופתרת עם הצווארון בחוץ. השווי את רוחב החזה לסריג שאת לובשת מעל חולצה.", "Layer over a button-down with the collar showing. Compare chest width with a sweater you layer."],
  ["Dr. Martens", null, "מגפוני שרוכים", "Lace-up boots", "נסי עם חצאית מידי או ג׳ינס מקופל. שווה לבדוק אם יש רוכסן בצד לנעילה מהירה.", "Try a midi skirt or cuffed jeans. Look for a side zip for easier fastening."],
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

export function StyleFinder({graph}) {
  const { L } = useL();
  const [selected, choose] = useState(2);
  const looks = useMemo(() => trendsFront({products:graph?.products}).dupes, [graph?.products]);
  const [brand,id,he,en,tip,tipEn] = ideas[selected];
  const item = looks.find(x => x.id === id);
  const pics = item?.images.slice(0,4) || [];
  const label = item ? L(item.he,item.en) : L(he,en);
  return <><PressSignals/><section className="ll-style" aria-label={L("מותגים להשראה","Style inspiration")}>
    <h2>{L("מותגים וסגנונות", "Brands and styles")}</h2>
    <p>{L("בחרי מותג. אפשר לחפש אותו בשם או לגלות חלופות בסגנון דומה.", "Search for the brand by name or explore similar styles.")}</p>
    <div className="ll-choices">{ideas.map(([name],i)=><button key={name} type="button" aria-pressed={brand===name} onClick={()=>choose(i)}>{name}</button>)}</div>
    <div className="ll-edit" aria-live="polite">
      {pics.length>0 && <Go className="ll-shots" data-count={pics.length} to={item.to} aria-label={label}>
        {pics.map(url=><img key={url} src={url} alt="" loading="lazy" />)}
      </Go>}
      <div><p>{L("השראה מהסגנון של", "Inspired by")} <bdi dir="ltr">{brand}</bdi></p><h3>{label}</h3><p>{L(tip,tipEn)}</p>
        <Go className="ll-browse" to={"/magic?q="+encodeURIComponent(brand)}>{L("חיפוש לפי שם המותג", "Search for this brand")} · <bdi dir="ltr">{brand}</bdi></Go>
        <br/><br/><Go className="ll-browse" to={item?.to || "/magic?q="+encodeURIComponent(L(he,en))+"&compare=1"}>
          {item ? L("לפריטים בסגנון הזה","Browse this style") : L("חיפוש לפי סגנון","Search by style")}
        </Go>
        {item && <p><Go className="underline" to={"/magic?q="+encodeURIComponent(L(he,en))+"&compare=1"}>{L("השוואת חלופות לפי מחיר ודירוג","Compare alternatives by price and rating")}</Go></p>}
      </div>
    </div>
  </section></>;
}
