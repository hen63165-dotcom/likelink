import { loadRadar } from "./radar-client.mjs";
import { recordsCsv } from "./radar-records.mjs";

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
function download(id,contents,type,filename) {
  const a=el(id);
  a.href=URL.createObjectURL(new Blob([contents],{type}));
  a.download=filename;
}
async function load(){
  const {data,age,mode,ready}=await loadRadar();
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
