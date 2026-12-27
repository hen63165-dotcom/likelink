import { orderSignals } from "../../lib/v2/orderSignals.mjs";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Go, PriceLine, ShareButton, useL } from "./kit";
import { EditorialProductImage } from "./EditorialImage.jsx";
import { productPath } from "../../lib/acquisition.js";
import { snapshotDailyEditData } from "../../lib/catalogSnapshot.js";
import { evidenceDay } from "../../lib/growth/dailyTrendEvidence.js";
import { styleEdit, styleEditReport, dailyCatalogGroups, editPhotoKey, visibleEditRows } from "../../lib/v2/styleEdit.js";
import { DealCost } from "./DealCost.jsx";
import { collage } from "./editCollage.mjs";
import "./styleEdit.css";

function EditImage({ src, alt = "", onFailure, ...props }) {
  const onGiveUp = useCallback(() => onFailure(src), [src, onFailure]);
  return <EditorialProductImage key={src} candidates={[src]} alt={alt} ratio="4 / 5" minWidth={180} cover="plain" onGiveUp={onGiveUp} {...props} />;
}

function EditCard({ row, onFailure, day }) {
  const [savingImage,setSavingImage]=useState(false);
  const [error,setError]=useState(false);
  async function saveCard(event){
    const button=event.currentTarget;
    setSavingImage(true);
    setError(false);
    try {
      const blob=await collage(row.images);
      if(!button.isConnected || evidenceDay(Date.now())!==day) throw Error("expired");
      const a=document.createElement("a");
      const url=URL.createObjectURL(blob);
      a.href=url;
      a.download="LikeLink-"+day+"-"+encodeURIComponent(row.id)+".jpg";
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    }catch{setError(true);}
    finally{setSavingImage(false);}
  }
  const { L, lang } = useL();
  const fail = useCallback((url) => onFailure(editPhotoKey(row,url)), [row, onFailure]);
  const to = productPath(row.id);
  const timing = row.reason.timing;
  const saving = Math.floor((1 - Number(row.product.price) / row.reason.proof.medianILS) * 100 + 1e-9);
  const date = new Date(row.reason.priceCheckedAt).toLocaleDateString(lang === "he" ? "he-IL" : "en-GB", { day: "numeric", month: "numeric", timeZone: "Asia/Jerusalem" });
  return (
    <li className="ll-style-card">
      <Go to={to} className="ll-style-photo" aria-label={row.title}>
        <EditImage key={row.images[0]} src={row.images[0]} alt={row.title} onFailure={fail} />
      </Go>
      {row.images.length > 1 ? <div className="ll-style-details" style={{gridTemplateColumns:"repeat("+Math.min(2,new Set(row.images).size-1)+",minmax(0,1fr))"}} aria-hidden="true">
        {[...new Set(row.images)].slice(1, 5).map(src => <EditImage key={src} src={src} onFailure={fail} />)}
      </div> : null}
      <div className="ll-style-card-body">
        <div className="ll-style-card-label">{L(row.label.he, row.label.en)}</div>
        <Go to={to} className="ll-style-name">{row.title}</Go>
        <button type="button" className="ll-style-share" disabled={savingImage} onClick={saveCard}>{savingImage?L("מכינים…","Preparing…"):L("שמירת תמונת העריכה","Save editorial image")}</button>
        {error && <p role="status">{L("אי אפשר לשמור את התמונות כרגע. נסו שוב מהמדף המעודכן.","Could not save these photos. Try the current edit again.")}</p>}
        <div className="ll-style-card-price"><PriceLine product={row.product} /></div>
        <strong className="ll-style-value">{L(`${saving}% מתחת לחציון שנמדד`, `${saving}% below checked median`)}</strong>
        {timing?.state === "signal" ? <div className="ll-early-facts">
          <strong>{L("סימנים בחו״ל · שקט בחיפוש בעברית","Interest abroad · quiet Hebrew searches")}</strong>
          <p>{L(`השלמות חיפוש ב־${timing.countries} מדינות מחוץ לישראל. בגוגל וביוטיוב בעברית לא נמצאו השלמות היום.`,`Search suggestions in ${timing.countries} countries outside Israel. No Hebrew suggestions on Google or YouTube today.`)}</p>
          <p>{L(`${timing.similar} מודעות בחיפוש הפריט באליאקספרס. היצע בחנויות בישראל לא נבדק.`,`${timing.similar} listings in the AliExpress item search. Israeli store supply was not measured.`)}</p>
        </div> : timing?.state === "crowded" ? <p className="ll-style-reason">{L(`היצע רחב באליאקספרס · ${timing.similar} מודעות באחד החיפושים`,`Broad supply on AliExpress · ${timing.similar} listings in one search`)}</p> : null}
        <div className="ll-style-proof">
          <p className="ll-style-reason">{L(row.reason.he, row.reason.en)} · {L("95%+ לפי דיווח החנות", "95%+ store-reported satisfaction")}</p>
          <p className="ll-style-reason">{L(`נבדקו ${row.reason.proof.compared} מודעות · חציון ₪${row.reason.proof.medianILS.toFixed(2)}`, `${row.reason.proof.compared} listings checked · median ₪${row.reason.proof.medianILS.toFixed(2)}`)}</p>
          <p className="ll-style-reason">{L(`${row.reason.proof.orders30d.toLocaleString("he-IL")} הזמנות ב־30 יום · קצב שבועי מחושב +${row.reason.proof.weeklyRisePct.toFixed(1)}%`, `${row.reason.proof.orders30d.toLocaleString("en-US")} orders in 30 days · estimated weekly growth +${row.reason.proof.weeklyRisePct.toFixed(1)}%`)}</p>
          <p className="ll-style-date">{L(`מחיר נקרא ב־${date}`, `Price read ${date}`)}</p>
        </div>
        <DealCost key={JSON.stringify([row.id,row.product.price,row.reason.proof.day,row.reason.proof.medianILS])} L={L} price={row.product.price} median={row.reason.proof.medianILS} />
        <div className="ll-style-card-actions">
          <Go to={to} className="ll-style-cta">{L("לפרטים ולרכישה", "Details & buy")}{lang === "he" ? <ArrowLeft size={15} aria-hidden="true" /> : <ArrowRight size={15} aria-hidden="true" />}</Go>
          <ShareButton path={to} title={row.title} image={row.images[0]} productId={row.id} marketerId={row.product.marketerId} className="ll-style-share" />
        </div>
      </div>
    </li>
  );
}

/** Existing public graph plus the already cached deployment proof copy. No store or database requests. */
export function StyleEdit({ graph, id = "style-edit", max = 4, more = true, fullCatalog = false }) {
  const { L, lang } = useL();
  const products = graph?.products;
  const [proofData, setProofData] = useState(null);
  const [day, setDay] = useState(() => evidenceDay(Date.now()));
  useEffect(() => {
    let live = true, sequence = 0;
    const update = () => {
      if (document.visibilityState === "hidden") return;
      const request = ++sequence;
      const today = evidenceDay(Date.now());
      setDay(today);
      snapshotDailyEditData().then(rows => {
        if (live && sequence === request && today === evidenceDay(Date.now())) setProofData(rows);
      });
    };
    update();
    const timer = setInterval(update, 60_000); // cached, bounded retries, visible tabs only
    document.addEventListener("visibilitychange", update);
    return () => { live = false; clearInterval(timer); document.removeEventListener("visibilitychange", update); };
  }, []);
  const rows = useMemo(() => {
    const options = { max, proofProducts: proofData?.available === true ? proofData.products : [], ownerId: proofData?.available === true ? proofData.ownerId : null };
    return fullCatalog ? styleEditReport(products,options).rows : styleEdit(products,options);
  }, [products, max, day, proofData, fullCatalog]);
  const [failedPhotos,setFailedPhotos] = useState(() => new Set());
  const markFailure = useCallback(key => setFailedPhotos(prev => prev.has(key) ? prev : new Set([...prev,key])), []);
  const visible = useMemo(() => visibleEditRows(rows,failedPhotos),[rows,failedPhotos]);
  const groups = useMemo(() => dailyCatalogGroups(visible), [visible]);
  const [group,setGroup] = useState("all");
  const [shown,setShown] = useState(12);
  const activeGroup = groups.some(g=>g.id===group) ? group : "all";
  const filtered = fullCatalog && activeGroup!=="all" ? visible.filter(r=>r.group===activeGroup) : visible;
  const pageRows = fullCatalog ? filtered.slice(0,shown) : filtered;
  const selectGroup = key => { setGroup(key);setShown(12); };
  const signals = fullCatalog ? orderSignals(proofData,products,day) : [];
  const pending = proofData === null || !Array.isArray(products);
  const available = proofData?.available === true;
  const hasOwner = Boolean(proofData?.ownerId);
  const status = pending ? "reading" : !available ? "unavailable" : !hasOwner ? "unattributed" : visible.length ? "ready" : rows.length ? "photos-unavailable" : "empty";
  return (
    <section className="ll-style-edit" data-size={fullCatalog || max > 4 ? "wide" : "standard"} data-proof-status={status} aria-labelledby={`${id}-title`} id={id}>
      <div className="ll-style-top">
        <div>
          <p className="ll-style-kicker" lang="en" dir="ltr">LIKELINK / THE DAILY EDIT</p>
          <a className="ll-world-link" href={lang === "he" ? "/world-check?lang=he" : "/world-check?lang=en"}>{L("בדיקה מהירה · מחיר עד הבית, רווח או עניין בקהל", "Quick check · delivered cost, profit or audience interest")}</a>
          <h2 id={`${id}-title`}>{fullCatalog ? L("קטלוג הטרנדים המאומתים","Verified trend catalog") : L("המציאות של היום", "Today's discoveries")}</h2>
          <p className="ll-style-intro">{L("ביקוש עולה שנמדד, תמונות שנבדקו ומחיר נמוך לפחות ב־10% מחציון המודעות שנבדקו באותו סגנון. שביעות רצון של 95% לפחות לפי דיווח החנות.", "Measured rising demand, screened photos and a price at least 10% below the median of checked listings of the same style. At least 95% store-reported satisfaction.")}</p>
        </div>
        {more ? <Go to="/trends" className="ll-style-all">{L("לכל הטרנדים", "All trends")}{lang === "he" ? <ArrowLeft size={19} aria-hidden="true" /> : <ArrowRight size={19} aria-hidden="true" />}</Go> : <Go to="/products" className="ll-style-all">{L("לכל המוצרים", "All products")}{lang === "he" ? <ArrowLeft size={19} aria-hidden="true" /> : <ArrowRight size={19} aria-hidden="true" />}</Go>}
      </div>
      {fullCatalog && visible.length > 0 ? <div className="ll-style-catalog-tools">
        <p role="status">{L(`${visible.length} בחירות מאומתות · ${groups.length} קטגוריות`,`${visible.length} verified picks · ${groups.length} categories`)}</p>
        <div role="group" aria-label={L("סינון קטגוריה","Filter by category")} className="ll-style-catalog-filters">
          <button type="button" aria-pressed={activeGroup==="all"} onClick={()=>selectGroup("all")}>{L("הכל","All")} ({visible.length})</button>
          {groups.map(g=><button type="button" key={g.id} aria-pressed={activeGroup===g.id} onClick={()=>selectGroup(g.id)}>{L(...g.label)} ({g.count})</button>)}
        </div>
      </div> : null}
      {visible.length ? <><ul className="ll-style-grid">{pageRows.map((row) => <EditCard day={day} key={JSON.stringify([row.id,day,row.images])} row={row} onFailure={markFailure} />)}</ul>
        {fullCatalog && filtered.length>shown ? <button type="button" className="ll-style-load" onClick={()=>setShown(n=>n+12)}>{L("עוד בחירות מאומתות","More verified picks")} ({filtered.length-shown})</button> : null}</> : <div className="ll-style-empty">
        <div role="status" className="ll-style-empty-copy">
          <strong>{pending ? L("קוראים את הראיות", "Checking the evidence") : !available ? L("הראיות אינן זמינות כרגע", "Evidence temporarily unavailable") : !hasOwner ? L("ממתינים לאימות שיוך השותף", "Awaiting affiliate attribution") : status === "photos-unavailable" ? L("תמונות הבחירות אינן זמינות כרגע", "Verified picks’ photos unavailable") : L("עדיין אין בחירה מאומתת מהיום", "No verified pick for today yet")}</strong>
          <p>{pending ? L("טוענים את העותק המאומת.", "Loading the trusted copy.") : !available || !hasOwner ? L("המדף ייפתח רק לאחר אימות הנתונים.", "The edit opens only after the data is verified.") : status === "photos-unavailable" ? L("לא נציג תמונה חלופית לא מאומתת. אפשר לבדוק מוצר בינתיים.", "We do not substitute an unverified photo. You can still check an item.") : L("כשמוצר יעבור את כל הבדיקות, הוא יופיע כאן. בינתיים אפשר לבדוק מוצר שמעניין אותך.", "A product appears here once it passes every check. Meanwhile, you can check an item you have in mind.")}</p>
        </div>
        <Go to="/magic" className="ll-style-empty-action">{L("בדיקת מוצר", "Check a product")}{lang === "he" ? <ArrowLeft size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}</Go>
      </div>}
      {signals.length>0 && <section className="ll-style-card-body">
        <h2>{L("במעקב · הזמנות בעלייה","Watchlist · Rising orders")}</h2>
        <p>{L("השינוי השבועי במונה ההזמנות ל־30 יום ב־AliExpress. יתרון מחיר וביקוש עולמי לא אומתו. למעקב בלבד.","Weekly change in the AliExpress 30-day order count. Price advantage and global demand unverified. Research only.")} <time dateTime={day}>{day}</time></p>
        <ul>{signals.map(s=><li key={s.id}><bdi>{s.title}</bdi> · {s.orders} {L("הזמנות","orders")} · <bdi dir="ltr">+{s.rise.toFixed(1)}%</bdi></li>)}</ul>
      </section>}
      {!visible.length && !pending ? <DealCost L={L} /> : null}
      <p className="ll-style-disclosure">{L("ההשוואה היא בין המודעות שנבדקו, לא הבטחה למחיר הנמוך בעולם. אין הבטחת איכות או מקוריות. המחיר הסופי בחנות. #פרסומת · קישורי שותפים.", "Comparison is limited to checked listings, not a worldwide lowest-price guarantee. No guarantee of quality or authenticity. Final price at the store. #ad · affiliate links.")}</p>
    </section>
  );
}
