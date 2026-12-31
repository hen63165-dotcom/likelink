import { compactBook, compareBooks, commonDays, gapBounds } from "./radar-history.mjs";
import { loadRadar } from "./radar-client.mjs";
import { recordsCsv, buildCoverage } from "./radar-records.mjs";

const el=id=>document.getElementById(id);
const params=new URL(location.href).searchParams;
const en=params.get("lang")==="en" || (!params.has("lang") && !navigator.language.startsWith("he"));
const t=(he,english)=>en?english:he;
const names={
  HIT:t("הושג","Hit"),MISS:t("הוחמץ","Miss"),OPEN:t("ממתין","Pending"),UNREAD:t("חסר","Missing"),
  radar:t("רדאר מוקדם","Early radar"),rank:t("דירוג פשוט","Simple ranking"),chance:t("אקראי","Random")
};
if(en){
  document.documentElement.lang="en";
  document.documentElement.dir="ltr";
  for(const node of document.querySelectorAll("[data-en]")) node.textContent=node.dataset.en;
  el("lang").textContent="עברית";
  el("home").href="/en";
}
const limit=12;
let index=0;
function render(data){
  const id=el("query").value.trim(), method=el("method").value, days=Number(el("horizon").value);
  benchmark(data,days);
  const rows=data.records.filter(r=>r.horizon_days===days && (!method||method===r.method) && (!id||id===r.listing_id)).reverse();
  const distinct=new Set(rows.map(r=>r.listing_id)).size;
  const counts=["HIT","MISS","OPEN","UNREAD"].map(k=>names[k]+" "+rows.filter(r=>r.status===k).length);
  el("stats").textContent=rows.length ? [t(`בחירות ${rows.length}`,`Picks ${rows.length}`),t(`פריטים שונים ${distinct}`,`Distinct listings ${distinct}`),...counts].join(" · ") :
    t("אין תוצאות למסננים שנבחרו. נסו מספר פריט מלא או נקו אותו.","No matching records. Try a full listing ID or clear the field.");
  const pages=Math.max(1,Math.ceil(rows.length/limit));
  index=Math.min(Math.max(0,index),pages-1);
  el("rows").replaceChildren();
  for(const r of rows.slice(index*limit,(index+1)*limit)){
    const row=el("rows").insertRow();
    const a=document.createElement("a");
    a.href=r.source;
    a.textContent=r.selected_on;
    a.dir="ltr";
    const headers=document.querySelectorAll("thead th");
    const first=row.insertCell();
    first.dataset.label=headers[0].textContent;
    first.append(a);
    for(const value of [names[r.method],r.listing_id,r.base_orders,r.orders??"—",r.observed_on??"—",names[r.status]]){
      const cell=row.insertCell();
      cell.dataset.label=headers[cell.cellIndex].textContent;
      const node=document.createElement(cell.cellIndex===2 && r.method==="radar" ? "a" : "bdi");
      if (node.tagName==="A") node.href="/deal-check?lang="+t("he","en")+"&item="+r.listing_id;
      node.textContent=value;
      cell.append(node);
    }
  }
  el("page").textContent=t(`עמוד ${index+1} מתוך ${pages}`,`Page ${index+1} of ${pages}`);
  el("prev").disabled=index===0;
  el("next").disabled=index+1>=pages;
  const url=new URL("/radar-data",location.origin);
  const q=url.searchParams;
  q.set("lang",t("he","en"));
  q.set("days",String(days));
  if(method) q.set("method",method);
  if(/^\d{6,20}$/.test(id)) q.set("item",id);
  if(index) q.set("page",String(index+1));
  el("save").hidden=!!id && !q.has("item");
  el("save").href=url.href;
  q.set("lang",t("en","he"));
  el("lang").href=url.href;
}
function benchmark(data,horizon){
  const result=commonDays(data,horizon);
  el("coverage").textContent=t(
    `טווח של ${horizon} ימים · בקרים שנכללו ${result.complete.length} · בקרים שהושמטו ${result.excluded}`,
    `${horizon}-day window · Mornings included ${result.complete.length} · Excluded ${result.excluded}`);
  el("dates").textContent=result.complete.join(" · ") || "—";
  el("scores").replaceChildren();
  const gap=gapBounds(result);
  el("gap").textContent=gap?t(
    `פער בשיעור הפגיעות של הרדאר פחות הדירוג הפשוט, בנקודות אחוז, בין ‎${gap.low.toFixed(1)} ל־‎${gap.high.toFixed(1)}. הטווח משקף את תרחישי הקיצון למדידות חסרות בלבד. הוא אינו רווח סמך.`,
    `Radar minus simple ranking in percentage points ranges from ${gap.low.toFixed(1)} to ${gap.high.toFixed(1)}. These extremes cover missing readings only. They are not a confidence interval.`):"";
  if(!result.complete.length) return;
  for(const r of result.results){
    const card=document.createElement("div");
    const title=document.createElement("strong");
    title.textContent=names[r.method];
    card.append(title);
    const measured=r.picks-r.missing;
    for (const [label,value] of [
      [t("פגיעות מתוך בחירות","Hits per pick"),r.hits+"/"+r.picks],
      [t("פגיעות בבחירה ראשונה","Hits on first picks"),r.firstHits+"/"+r.distinct],
      [t("כיסוי המדידה","Measurement coverage"),measured+"/"+r.picks],
      [t("פגיעות מתוך המדידות","Hits per measured pick"),measured ? r.hits+"/"+measured : "—"],
      [t("מדידות חסרות","Missing readings"),String(r.missing)]
    ]){
      const line=document.createElement("div"), n=document.createElement("bdi");
      n.dir="ltr";
      n.textContent=value;
      line.append(label+" ",n);
      card.append(line);
    }
    el("scores").append(card);
  }
}
function historyCheck(book) {
  const current=compactBook(book);
  const closed=current.sheets.filter(s=>!s.opened).sort((a,b)=>a.opens.localeCompare(b.opens));
  el("upcoming").textContent=closed.length?t(
    `גיליונות שטרם נפתחו · ${closed.length}. הפתיחה הקרובה · ${closed[0].opens}.`,
    `Sealed sheets awaiting release · ${closed.length}. Next opening · ${closed[0].opens}.`):"";
  download("archive",JSON.stringify(current),"application/json","radar-history-"+current.generatedAt+".json");
  el("history").hidden=false;
  el("history-link").hidden=false;
  const form=el("previous"), status=el("verdict"), details=el("findings");
  const words={
    expired:t("מחוץ לחלון השמירה","Outside retention window"),
    missing:t("גיליון חסר","Sheet missing"),different:t("טביעת האצבע השתנתה","Fingerprint changed"),
    waiting:t("עדיין סגור","Still sealed"),same:t("טביעת האצבע תואמת","Fingerprint matches"),
    revealed:t("נפתח ותואם לעותק השמור","Opened and matches saved copy")
  };
  form.onchange=async()=>{
    const file=form.files[0];
    if(!file) return;
    status.textContent=t("ההשוואה מתבצעת…","Comparing…");
    details.hidden=true;
    form.disabled=true;
    try {
      if(file.size>5*1024*1024) throw Error("size");
      const report=await compareBooks(JSON.parse(await file.text()),current);
      const n=report.sheets.filter(s=>s.state==="revealed").length;
      const sameDay=report.from===report.to;
      const note=sameDay?t("שני העותקים מאותו תאריך. ","Both copies have the same date. "):"";
      const alert=report.review?t("נמצאו הבדלים לבדיקה. ","Differences need review. "):"";
      status.toggleAttribute("data-warning",report.review);
      status.textContent=alert+note+t(
        `מאז ${report.from} · גיליונות שנפתחו והתאימו ${n} · תוצאות שהשתנו ${report.changes.length} · רשומות שיצאו מהמתנה ${report.resolved} · רשומות סופיות זהות ${report.unchanged}.`,
        `Since ${report.from} · Newly opened matches ${n} · Revised results ${report.changes.length} · Left pending status ${report.resolved} · Unchanged final records ${report.unchanged}.`);
      const list=el("differences");
      list.replaceChildren();
      for(const row of report.sheets){
        const li=document.createElement("li");
        li.textContent=row.day+" · "+words[row.state];
        list.append(li);
      }
      for(const change of report.changes.slice(0,10)){
        const li=document.createElement("li");
        li.dir="ltr";
        const show=x=>[x.status,x.orders??"—",x.observed_on??"—"].join(" ");
        li.textContent=change.id+" · "+show(change.before)+" → "+show(change.after);
        list.prepend(li);
      }
      download("audit-file",JSON.stringify(report,null,2),"application/json","comparison-"+report.from+"-"+report.to+".json");
      details.hidden=false;
    } catch (err) {
      status.dataset.warning="";
      status.textContent=err.message==="size"?t("הגודל המרבי הוא 5MB.","Maximum file size is 5 MB."):
        err.message==="reversed_dates"?t("העותק חדש יותר מהמקור הזמין.","Your copy is newer than the available source."):
        t("ההשוואה נעצרה. בחרו עותק שמור או early.json תקין. קובץ השורות הרגיל אינו מכיל חותמים סגורים.","Comparison stopped. Choose a valid saved copy or early.json. The standard record export excludes closed sheets.");
    } finally { form.disabled=false; form.value=""; }
  };
}
function download(id,contents,type,filename) {
  const a=el(id);
  if(a.href.startsWith("blob:")) URL.revokeObjectURL(a.href);
  a.href=URL.createObjectURL(new Blob([contents],{type}));
  a.download=filename;
}
el("replay").onclick=async()=>{
  const button=el("replay"), proof=el("proof");
  button.disabled=true;
  el("report").hidden=true;
  proof.textContent=t("בודקים…","Checking…");
  try {
    const res=await fetch("/radar-replay.json");
    if(!res.ok) throw Error("unavailable");
    const {before,after}=await res.json();
    const r=await compareBooks(before,after);
    const count=r.sheets.filter(s=>s.state==="revealed").length;
    if(r.review || count!==7 || r.from!=="2026-12-18" || r.to!=="2026-12-25") throw Error("review");
    proof.textContent=t(
      `כל ${count} הגיליונות שנפתחו תאמו. תוצאות סופיות ללא שינוי · ${r.unchanged}. יצאו מהמתנה · ${r.resolved}. עדיין בהמתנה מתוך העותק הקודם · ${r.pending}.`,
      `All ${count} openings matched. Unchanged final results · ${r.unchanged}. Left pending status · ${r.resolved}. Still pending from the earlier copy · ${r.pending}.`);
    download("report",JSON.stringify(r,null,2),"application/json","replay-2026-12-25.json");
    el("report").hidden=false;
  } catch {
    proof.textContent=t("לא ניתן לאמת את ההשוואה.","Could not verify the comparison.");
  } finally {button.disabled=false;}
};
async function load(){
  el("expanded").hidden=true;
  const {data,age,mode,ready,book}=await loadRadar({includeBook:true});
  const fallback=mode==="source_only";
  const state=el("state");
  state.toggleAttribute("data-warning",!ready || fallback);
  const warning=age==="recent"?"":age==="stale"?t("קובץ ישן. ","Stale snapshot. "):t("בדקו את תאריך הקובץ. ","Check the snapshot date. ");
  const status=fallback ?
    t("הייצוא אינו זמין כעת. הנתונים וההורדות חושבו מקובץ המקור. ","Export unavailable. Records and downloads rebuilt from source. ") :
    t("הייצוא תואם למקור. ","Export matches source. ");
  state.textContent=warning+status+t(
    `תאריך המקור · ${data.as_of}. גיליונות שעברו בדיקה · ${data.checked_sheets}. גיליונות פתוחים שהושמטו · ${data.withheld_sheets}.`,
    `Source dated ${data.as_of}. Checked sheets · ${data.checked_sheets}. Opened sheets withheld · ${data.withheld_sheets}.`);
  if(!ready || fallback) el("retry").hidden=false;
  if(!data.checked_sheets) return;
  // Keep both downloads on the exact snapshot shown, even during a rollout.
  download("csv",recordsCsv(data),"text/csv;charset=utf-8","radar-"+data.as_of+".csv");
  download("json",JSON.stringify(data)+"\n","application/json","radar-"+data.as_of+".json");
  if(["3","7","14"].includes(params.get("days"))) el("horizon").value=params.get("days");
  if(["rank","radar","chance"].includes(params.get("method"))) el("method").value=params.get("method");
  if(params.has("item")) el("query").value=/^\d{6,20}$/.test(params.get("item")) ? params.get("item") : "?";
  index=Math.max(0,Number.parseInt(params.get("page"),10)-1||0);
  for(const id of ["query","method","horizon"]) el(id).oninput=()=>{index=0;render(data);};
  el("prev").onclick=()=>{index--;render(data);};
  el("next").onclick=()=>{index++;render(data);};
  render(data);
  el("ready").hidden=false;
  if(ready) {
    try {
      const c=await buildCoverage(book);
      el("breadth").textContent=t(
        `${c.as_of} · ${c.listings} פריטים שונים, מהם ${c.additional_listings} מעבר לקובץ הרגיל. מספר פריטים שונים בכל שיטה`,
        `${c.as_of} · ${c.listings} distinct listings, including ${c.additional_listings} additional listings. Distinct listings per method`)+
        " · "+c.methods.map(m=>(names[m.method]||m.method)+" "+m.listings).join(" · ");
      download("extended",JSON.stringify(c),"application/json","coverage-"+c.as_of+".json");
      el("expanded").hidden=false;
    } catch { el("expanded").hidden=true; }
    try { historyCheck(book); } catch { el("history").hidden=true; }
  }
}
el("copy").onclick=async()=>{
  try{
    await navigator.clipboard.writeText(el("python").textContent);
    el("notice").textContent=t("הקוד הועתק","Code copied");
  }catch{
    const range=document.createRange();
    range.selectNodeContents(el("python"));
    const selection=window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    el("notice").textContent=t("הקוד מסומן להעתקה","Code selected for copying");
  }
};
el("retry").onclick=()=>location.reload();
load().catch(error=>{
  el("retry").hidden=false;
  el("csv").hidden=el("json").hidden=true;
  el("state").dataset.warning="";
  el("state").textContent=error.message==="snapshot_mismatch" ?
    t("נמצאה אי־התאמה בין הקבצים. ההצגה הושהתה עד לסנכרון.", "Snapshots disagree. Display paused pending synchronization.") :
    t("לא ניתן לאמת התאמה בין הקבצים כרגע. בדקו את המקור או נסו לרענן בהמשך.","Could not confirm that the files agree. Inspect the source or refresh later.");
});

el("verify").onclick=async()=>{
  const button=el("verify"), status=el("integrity"), report=el("consistency-report");
  button.disabled=true;
  report.hidden=true;
  if(report.href.startsWith("blob:")) URL.revokeObjectURL(report.href);
  report.removeAttribute("href");
  status.textContent=t("בודקים את שלושת הקבצים…","Checking all three files…");
  try {
    const {loadVerifiedRadar}=await import("./radar-integrity.mjs");
    const {receipt}=await loadVerifiedRadar();
    download("consistency-report",JSON.stringify(receipt,null,2),"application/json","radar-consistency-"+receipt.as_of+".json");
    report.hidden=false;
    status.textContent=t(
      `הקבצים תואמים ל־${receipt.as_of} · ${receipt.checked_sheets} גיליונות פתוחים · ${receipt.records} רשומות. לא נערכה השוואה לארכיון קודם.`,
      `Files agree for ${receipt.as_of} · ${receipt.checked_sheets} opened sheets · ${receipt.records} records. No prior archive compared.`);
  } catch(error) {
    status.textContent=error.message==="outside_date_window"
      ? t("תאריך המקור מחוץ לטווח המותר. אין דוח.","Source date outside the allowed window. No report.")
      : t("לא ניתן לאמת התאמה. בדקו את זמינות הקבצים ואת תוכנם לפני ייבוא.","Could not verify agreement. Check availability and file contents before importing.");
  } finally { button.disabled=false; }
};
