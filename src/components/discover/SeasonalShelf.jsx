import React,{useState,useEffect} from "react";
import {Go,useL} from "./kit";
import {seasonalPlan,pressPlan,shelfRows,risingRows} from "../../lib/growth/seasonalShelf.js";
import {sellerLabel} from "../../lib/styleNames.js";
import {OPEN_LIST_URL} from "../../lib/growth/openListView.js";
import "./seasonalShelf.css";

const shekels=new Intl.NumberFormat("he-IL",{style:"currency",currency:"ILS"});
const cache=new Map();
function Card({item,brand,onBroken}){
  const {L}=useL();
  const [en,he,tip]=item.style;
  const label=sellerLabel(item);
  const title=L(he,en.charAt(0).toUpperCase()+en.slice(1));
  const date=new Date(item.checkedAt).toLocaleDateString("en-GB",{day:"numeric",month:"numeric",timeZone:"Asia/Jerusalem"});
  return <article className="season-card">
    <div className="season-photo">
      <img src={item.image} onError={()=>onBroken(item.id)} alt={title} referrerPolicy="no-referrer" decoding="async"/>
    </div>
    <div className="season-info">
      <div className="season-tag">{item.weekPct ? L("הזמנות עלו ב־"+item.weekPct+"% בשבוע",item.weekPct+"% more orders this week") : item.coverage ? L("הסגנון סוקר ב־"+item.coverage+" מקורות אופנה","Style covered by "+item.coverage+" publications") : brand ? L("חלופה בסגנון דומה","Style alternative") : L("בחירת העונה","Seasonal pick")}</div>
      <h3>{title}</h3>
      {label && <small><bdi>{label}</bdi> · {L("לפי המוכר, המקוריות לא אומתה","Seller label, authenticity unverified")}</small>}
      <p>{L(tip,"Check the selected option and measurements against the listing before ordering.")}</p>
      <div className="season-facts"><strong>{item.rating}% {L("משוב חיובי","positive feedback")}</strong><span>{item.orders.toLocaleString("en-US")} {L("הזמנות","orders")}</span>{item.reviews && <span>{item.reviews} {L("ביקורות","reviews")}</span>}</div>
      <div className="season-end">
        <div><small>{L("מחיר התחלתי","From")}</small><strong><bdi>{shekels.format(item.price)}</bdi></strong></div>
        <a href={item.buy} rel="sponsored noopener noreferrer" target="_blank">{L("לקנייה ב־AliExpress","Shop AliExpress")} {L("←","→")}</a>
      </div>
      <details><summary>{L("פרטי המוכר והבדיקה","Listing and checks")} · <bdi>{date}</bdi></summary>
        <p dir="auto">{item.storeTitle}</p>
        {!item.reviews && <p>{L("המוכר לא מסר מספר ביקורות בתוצאות החיפוש.","Review count unavailable.")}</p>}
        <Go to={"/magic?u="+encodeURIComponent("https://www.aliexpress.com/item/"+item.id+".html")}>{L("בדיקת המוצר ברדאר","Check this item")}</Go>
      </details>
    </div>
  </article>
}

export function SeasonalShelf({ideas}){
  const {L}=useL();
  const [expanded,expand]=useState(false);
  const [selected,setSelected]=useState(-1);
  const [tick,refresh]=useState(Date.now);
  const [state,setState]=useState(null);
  const [broken,setBroken]=useState([]);
  const [brand,,,term]=ideas[selected]||[];
  const {season,queries}=seasonalPlan(tick);
  const key=term||"today";
  useEffect(()=>{
    const update=()=>{if(!document.hidden)refresh(Date.now())};
    const timer=setInterval(update,15*60000);
    document.addEventListener("visibilitychange",update);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",update)};
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),16000);
    let alive=true;
    const url=term?"/api/store?mode=magic&compare=1&q="+encodeURIComponent(term.toLowerCase()):OPEN_LIST_URL;
    async function read(path){
      try{
        const saved=cache.get(path);
        if(saved&&Date.now()-saved.at<15*60000)return saved.data;
        const r=await fetch(path,{signal:controller.signal,credentials:"omit"});
        if(!r.ok)return null;
        const data=await r.json();
        if(data?.ok===false)return null;
        cache.set(path,{data,at:Date.now()});
        return data;
      }catch{return null}
    }
    async function run(){
      if(term)await new Promise(resolve=>setTimeout(resolve,260));
      if(!alive)return;
      const [main,seasonal]=await Promise.all([read(url),term?null:read(new URL("seasonal.json",OPEN_LIST_URL).href)]);
      if(!alive)return;
      const now=Date.now();
      const daily=risingRows(main,now).sort((a,b)=>Number(/dryer|camera/.test(a.style[0]))-Number(/dryer|camera/.test(b.style[0])));
      const press=pressPlan({looks:Array.isArray(seasonal?.press)?seasonal.press.map(x=>({...x,look:x?.query})):[]},now);
      const group=q=>shelfRows(Array.isArray(seasonal?.rows)?seasonal.rows.filter(x=>x?.query===q).map(x=>({...x,weekPct:null,coverage:null})):[],now,q).slice(0,1);
      const other=queries.flatMap(group);
      const recent=press.flatMap(x=>group(x.query).map(row=>({...row,coverage:x.outlets})));
      const options=term?shelfRows(main?.items,now,term):[...daily.slice(0,1),...other.slice(0,2),...recent.slice(0,1),...daily.slice(1),...other.slice(2),...recent.slice(1)];
      const ids=new Set(),images=new Set();
      const rows=options.filter(x=>!ids.has(x.id)&&!images.has(x.image)&&ids.add(x.id)&&images.add(x.image));
      setState({key,rows,error:!main&&!seasonal});
    }
    run();
    return ()=>{alive=false;clearTimeout(timeout);controller.abort()};
  },[key,tick]);
  const current=state?.key===key?state:null;
  const cards=current?.rows.filter(x=>!broken.includes(x.id)&&Date.now()-Date.parse(x.checkedAt)<36*3600000).slice(0,6)||[];
  return <section className="season-wrap" aria-label={L("בחירות לקנייה","Shopping picks")}>
    <div className="season-head"><span>{L("הבחירות של לייקלינק","THE LIKELINK EDIT")}</span>
    <h2>{L(["חורף","אביב","קיץ","סתיו"][season]+" בסטייל",["Winter","Spring","Summer","Autumn"][season]+" edit")}</h2>
    <p>{L("עד 180 ₪ · לפחות 95% משוב חיובי ו־50 הזמנות","Up to ₪180 · 95%+ positive feedback and 50+ orders")}</p></div>
    <div className="season-chips" style={{flexWrap:expanded?"wrap":"nowrap"}}>{[L("הבחירות להיום","Today"),...ideas.map(x=>x[0])].map((b,i)=>
      <button key={b} aria-pressed={selected===i-1} type="button" onClick={()=>setSelected(i-1)}>{b}</button>)}</div>
    <button type="button" className="season-expand" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?L("צמצום הרשימה","Show less"):L("כל המותגים והסגנונות ＋","All brands and styles ＋")}</button>
    {term && <div className="season-ref"><strong>{L(ideas[selected][2],term)} · {L("חיפוש לפי הסגנון של ","Style search for ")}<bdi>{brand}</bdi></strong>
      <p>{L("ההתאמה לפי תיאור המוכר. אין אישור למקוריות או לזהות מלאה.","Based on listing details. Authenticity and exact match unverified.")}</p>
      <Go to={"/magic?q="+encodeURIComponent(brand)}>{L("חיפוש לפי שם המותג","Search by brand")}</Go></div>}
    <small>{L("פרסומת · קישורי שותפים. המחיר עשוי להשתנות לפי הדגם והמשלוח.","Ad · Affiliate links. Options and shipping may change the price.")}</small>
    <div role="status">{!current?L("בודקים מחירים ותמונות…","Checking listings…"):!cards.length?
      current.error?L("החנות לא ענתה כרגע. נסי שוב בעוד רגע.","Store unavailable. Please try again."):L("כרגע אין התאמה שעומדת בכל התנאים.","No qualifying match right now."):null}</div>
    <div className="season-grid">{cards.map(item=><Card key={item.id} item={item} brand={brand} onBroken={id=>setBroken(prev=>[...prev,id])}/>)}</div>
    {term&&<Go className="season-more" to={"/magic?q="+encodeURIComponent(term)+"&compare=1"}>{L("להשוואה נוספת לפי הסגנון","Compare more listings")}</Go>}
  </section>
}
