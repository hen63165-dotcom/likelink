import {dateAt,gtin,margin,landed,reference,reports,weeks} from "./world-check.mjs";
const $=id=>document.getElementById(id);
const params=new URL(location.href).searchParams;
const en=params.get("lang")==="en" || (!params.has("lang") && !navigator.language.startsWith("he"));
const t=(he,english)=>en?english:he;
if(en){
  document.documentElement.lang="en";
  document.documentElement.dir="ltr";
  document.title="World comparison · LikeLink";
  document.querySelectorAll("[data-en]").forEach(n=>n.textContent=n.dataset.en);
  $("lang").textContent="עברית";
  $("lang").href="?lang=he";
}
const money=c=>"₪"+(c/100).toFixed(2);
const load=async url=>{
  const r=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error("source unavailable");
  return r.json();
};
function node(tag,text,href){
  const n=document.createElement(tag);
  n.textContent=text;
  if(href){n.href=href;n.target="_blank";n.rel="noopener noreferrer";}
  return n;
}
function line(parent,...children){
  const div=document.createElement("div");
  div.className="reading";
  div.append(...children);
  parent.append(div);
}
const unavailable=t("המקור לא זמין כעת. נסו שוב.","Source unavailable. Please retry.");
const checking=t("בודקים…","Checking…");
let rates={ILS:1}, fxDate;
function total(){
  const r=landed($("amount").value,rates[$("currency").value],$("fees").value,$("local").value);
  const m=margin(r?.total,$("sale").value,$("expenses").value);
  $("profit").textContent=m?t("מחיר איזון · ","Break-even · ")+money(m.minimum)+" · "+
    (m.profit<0?t("הפסד · ","Loss · "):t("רווח · ","Profit · "))+money(Math.abs(m.profit)):
    t("השלימו מחיר מוצר, תוספות, מחיר מכירה והוצאות מכירה.","Enter item price, extras, sale price and selling costs.");
  const out=$("total");
  out.toggleAttribute("data-error",r?.difference<0);
  if(!r){out.textContent=t("הזינו מחיר חיובי עם עד שתי ספרות אחרי הנקודה.","Enter a positive price with up to two decimals.");return;}
  const lines=[t("מחיר המוצר · ","Item · ")+money(r.converted)];
  if(r.total!==null) lines.push(t("סה״כ משוער · ","Estimated total · ")+money(r.total));
  else lines.push(t("חסר סכום תוספות תקין.","Enter all extra costs even if zero."));
  if(r.difference!==null) lines.push(!r.difference?t("מחיר זהה","Same total"):
    (r.difference>0?t("זול יותר מחו״ל ב־","Less from abroad by "):t("זול יותר בארץ ב־","Less locally by "))+money(Math.abs(r.difference)));
  else if(r.limit!==null) lines.push(r.limit>0?t("נקודת איזון לתוספות · ","Extras at break-even · ")+money(r.limit):t("אין יתרון עוד לפני התוספות.","No price advantage before extras."));
  else lines.push(t("הוסיפו מחיר מקומי סופי להשוואה.","Add a positive local total to compare."));
  out.textContent=lines.join("\n");
}
function revealSeller(){if(location.hash==="#seller")$("seller").open=true;}
window.addEventListener("hashchange",revealSeller);
document.querySelector('a[href="#seller"]').onclick=()=>$("seller").open=true;
revealSeller();
$("cost").oninput=total;
$("code").oninput=()=>$("prices").replaceChildren();
total();
$("fx").textContent=checking;
const fxReady=load("https://api.frankfurter.dev/v1/latest?base=ILS").then(data=>{
  const ref=reference(data,Date.now());
  if(!ref) throw Error("old");
  rates=ref.rates;fxDate=ref.date;
  for(const k of Object.keys(rates).sort())if(k!=="ILS")$("currency").add(new Option(k,k));
  $("fx").textContent=t("שער ייחוס מ־","Reference rate dated ")+fxDate+t(". השער בחיוב עשוי להשתנות.",". Your card rate may differ.");
}).catch(()=>{$("fx").textContent=t("שער עדכני אינו זמין. השוואה בשקלים בלבד.","No recent rates. ILS comparison only.");});
function bind(id,result,run){
  const form=$(id),out=$(result);
  form.onsubmit=async e=>{
    e.preventDefault();
    if(form.querySelector("button").disabled)return;
    const controls=[...form.elements];
    controls.forEach(n=>n.disabled=true);
    out.textContent=checking;
    try{await run(out);}catch{out.textContent=unavailable;}
    finally{controls.forEach(n=>n.disabled=false);}
  };
}
bind("lookup","prices",async out=>{
  const code=$("code").value.trim();
  if(!gtin(code)){out.textContent=t("בדקו את ספרות הברקוד.","Check the barcode digits.");return;}
  const data=await load("https://prices.openfoodfacts.org/api/v1/prices?product_code="+code+"&order_by=-date&size=50");
  const all=reports(data,code,Date.now());
  await fxReady;
  const latest=new Map();
  for(const r of all)if(!latest.has(r.country))latest.set(r.country,r);
  if(!all.length){out.textContent=t("לא נמצא דיווח עדכני מתאים. אפשר להזין הצעה מכל חנות.","No recent match. Enter a quote from any store.");return;}
  out.replaceChildren(node("strong",all[0].name+" · "+code),node("p",t("דיווח אחרון לכל מדינה במדגם","Latest report per country in this sample")));
  for(const r of latest.values()){
    const label=node("a",r.country+" · "+r.date+" · "+r.price+" "+r.currency+(r.discounted?t(" · מבצע"," · sale"):""),"https://prices.openfoodfacts.org/prices/"+r.id);
    label.dir="auto";
    const estimate=landed(String(r.price),rates[r.currency],"","");
    if(!estimate){line(out,label);continue;}
    const use=node("button",t("להשוואה · ","Compare · ")+money(estimate.converted));
    use.onclick=()=>{
      $("amount").value=String(r.price);$("currency").value=r.currency;
      $("fees").value="";$("local").value="";
      total();$("fees").focus();$("cost").scrollIntoView({block:"start"});
    };
    line(out,label,use);
  }
});
const langs={en:t("אנגלית","English"),he:t("עברית","Hebrew"),de:t("גרמנית","German"),fr:t("צרפתית","French"),ja:t("יפנית","Japanese"),es:t("ספרדית","Spanish"),ar:t("ערבית","Arabic")};
for(const [k,v] of Object.entries(langs))$("audience").add(new Option(v,k));
$("audience").value=en?"en":"he";
let recap;
function clearTopic(){
  recap=null;
  $("views").replaceChildren();
  $("fit").textContent="";
  const link=$("download");
  if(link.hasAttribute("href"))URL.revokeObjectURL(link.href);
  link.removeAttribute("href");
  link.hidden=true;
}
$("term").oninput=clearTopic;
$("goal").onchange=fit;
function fit(){
  if(!recap)return;
  const k=$("audience").value, v=recap[k];
  const idea={
    teach:t("נסו מדריך קצר שמדגים שימוש אחד ומדדו שמירות.","Show one use in a short tutorial and measure saves."),
    engage:t("הציגו שתי אפשרויות בסקר ובדקו כמה מהצופים הצביעו.","Poll viewers on two options and track participation."),
    sell:t("השוו עלות עד הבית מול חלופה, ציינו קשר מסחרי ומדדו קליקים ורכישות בנפרד.","Compare delivered costs, disclose sponsorship and track clicks and purchases separately.")
  }[$("goal").value];
  $("fit").textContent=langs[k]+" · "+(!v?t("אין מספיק נתונים לקהל הזה.","Insufficient data for this audience."):
    v[0]<100?t("מעט צפיות בשבוע הבסיס. בדקו עניין בסקר קצר.","Small base. Test interest with a poll."):
    v[1]>=1.2*v[0]?t("הצפיות בערך עלו לפחות ב־20%. ","Article views rose at least 20%. ")+idea:
    v[1]<v[0]?t("הצפיות ירדו. בדקו צורך בשאלת קהל לפני השקעה.","Views declined. Ask your audience before investing."):
    t("אין זינוק ברור. ","No clear surge. ")+idea);
}
$("audience").onchange=fit;
bind("topic","views",async out=>{
  clearTopic();out.textContent=checking;
  const term=$("term").value.trim();
  if(!term || /[|<>:/]/.test(term)){out.textContent=t("הזינו שם ערך אחד.","Enter one article title.");return;}
  const lang=/[א-ת]/.test(term)?"he":"en",now=Date.now();
  const api="https://"+lang+".wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=langlinks%7Cpageprops&ppprop=disambiguation&lllimit=500&titles=";
  const res=await load(api+encodeURIComponent(term)), page=res.query?.pages?.[0];
  if(!page || page.ns!==0 || !page.pageid || page.pageprops?.disambiguation!=null){
    out.textContent=t("לא נמצא ערך חד־משמעי. נסו שם מדויק יותר.","No unique article. Try a more precise title.");return;
  }
  const from=dateAt(now,15),to=dateAt(now,2);
  const results=await Promise.all(Object.keys(langs).map(async k=>{
    const title=k===lang?page.title:page.langlinks?.find(l=>l.lang===k)?.title;
    if(!title)return null;
    const slug=encodeURIComponent(title.replaceAll(" ","_"));
    try{
      const url="https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/"+k+".wikipedia.org/all-access/user/"+slug+"/daily/"+from.replaceAll("-","")+"00/"+to.replaceAll("-","")+"00";
      const values=weeks(await load(url),k,now);
      return values?{values,k,title,slug,url}:null;
    }catch{return null;}
  }));
  const good=results.filter(Boolean);
  if(!good.length){out.textContent=t("אין שבועיים מלאים להשוואה במקורות הזמינים.","No complete two-week series available.");return;}
  const report={metric:"Wikimedia user pageviews, all access",article:page.title,
    weeksUTC:[[from,dateAt(now,9)],[dateAt(now,8),to]],requestedLanguages:Object.keys(langs),
    results:good.map(({k,title,url,values})=>({language:k,title,source:url,weeklyViews:values}))};
  $("download").href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
  $("download").hidden=false;
  recap=Object.fromEntries(good.map(r=>[r.k,r.values]));
  out.replaceChildren(node("strong",page.title+" · "+good.length+"/7"),node("p",from+" – "+dateAt(now,9)+"  /  "+dateAt(now,8)+" – "+to));
  for(const {values:[before,after],k,title,slug} of good){
    const value=node("bdi",before+" → "+after+(before>=100?"  ("+(after>before?"+":"")+((after/before-1)*100).toFixed(1)+"%)":""));
    value.dir="ltr";
    line(out,node("a",langs[k]+" · "+title,"https://"+k+".wikipedia.org/wiki/"+slug),value);
  }
  fit();
});
