import {recent,quickIntent,direction,dateAt,gtin,margin,landed,reference,reports,weeks} from "./world-check.mjs";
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
let rates={ILS:1}, fxDate, quoteDate;
const reload=t("רעננו את הדף לקבלת נתונים עדכניים.","Refresh for current data.");
function clearImported(){
  if(!quoteDate)return;
  forgetQuote();
  $("amount").value="";
  $("currency").value="ILS";
  $("answer").replaceChildren();
  total();
}
function checkAge(){
  const now=Date.now();
  if(quoteDate&&!recent(quoteDate,now,90)){
    clearImported();
    $("prices").textContent=reload;
  }
  if(fxDate&&!recent(fxDate,now,5)){
    fxDate=null;
    rates={ILS:1};
    $("fx").textContent=t("תוקף שער ההמרה פג. ","Exchange rate expired. ")+reload;
    $("prices").textContent=reload;
    total();
  }
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkAge();});
window.addEventListener("pageshow",checkAge);
setInterval(checkAge,60000);
function total(){
  const now=Date.now();
  if(($("currency").value!=="ILS"&&!recent(fxDate,now,5)) || (quoteDate&&!recent(quoteDate,now,90))){
    $("profit").textContent=$("total").textContent=reload;
    $("total").toggleAttribute("data-error",true);
    return;
  }
  const r=landed($("amount").value,rates[$("currency").value],$("fees").value,$("local").value);
  const m=margin(r?.total,$("sale").value,$("expenses").value);
  $("profit").toggleAttribute("data-error",m?.profit<0);
  $("profit").textContent=m?t("מחיר איזון · ","Break-even · ")+money(m.minimum)+" · "+
    (m.profit<0?t("הפסד · ","Loss · "):t("רווח · ","Profit · "))+money(Math.abs(m.profit)):
    t("השלימו מחיר מוצר, תוספות, מחיר מכירה והוצאות מכירה.","Enter item price, extras, sale price and selling costs.");
  const out=$("total");
  out.toggleAttribute("data-error",r?.difference<0);
  if(!r){out.textContent=t("הזינו מחיר חיובי עם עד שתי ספרות אחרי הנקודה.","Enter a positive price with up to two decimals.");return;}
  const lines=[t("מחיר המוצר · ","Item · ")+money(r.converted)];
  if(quoteDate)lines.push(t("אומדן לפי דיווח עבר מ־","Estimate using a past report dated ")+quoteDate);
  if($("currency").value!=="ILS")lines.push(t("שער ייחוס מ־","Reference rate dated ")+fxDate);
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
function forgetQuote(){
  quoteDate=null;
  $("quote").hidden=true;
  $("quote").textContent="";
}
$("cost").oninput=e=>{
  if(["currency","amount"].includes(e.target.id))forgetQuote();
  $("answer").replaceChildren();
  total();
};
$("code").oninput=()=>{clearImported();$("prices").replaceChildren();};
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
  clearImported();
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
    if(r.currency!=="ILS"&&!recent(fxDate,Date.now(),5)){line(out,label);continue;}
    const estimate=landed(String(r.price),rates[r.currency],"","");
    if(!estimate){line(out,label);continue;}
    const use=node("button",t("להשוואה · ","Compare · ")+money(estimate.converted));
    use.onclick=()=>{
      if(!recent(r.date,Date.now(),90)||(r.currency!=="ILS"&&!recent(fxDate,Date.now(),5))){
        out.textContent=reload;return;
      }
      quoteDate=r.date;
      $("amount").value=String(r.price);$("currency").value=r.currency;
      for(const key of ["fees","local","sale","expenses"])$(key).value="";
      $("quote").hidden=false;
      $("quote").textContent=t("דיווח היסטורי בלבד · ","Past report only · ")+code+" · "+r.country+" · "+r.date+" · Open Prices";
      $("answer").replaceChildren();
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
  $("breadth").textContent="";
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
  $("fit").textContent=langs[k]+(v?t(" · מ־"+v[0]+" ל־"+v[1]+" צפיות"," · "+v[0]+" to "+v[1]+" views"):"")+" · "+(!v?t("אין מספיק נתונים לקהל הזה.","Insufficient data for this audience."):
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
      const values=weeks(await load(url),k,now,title);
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
  const {rising,eligible,falling}=direction(recap);
  $("breadth").textContent=eligible?
    t("מתוך "+eligible+" שפות עם לפחות 100 צפיות בשבוע הבסיס, ב־"+rising+" נמדדה עלייה של 20% ומעלה וב־"+falling+" ירידה.",
      "Of "+eligible+" languages with at least 100 prior weekly views, "+rising+" rose by 20% or more and "+falling+" declined."):
    t("בסיס הצפיות קטן מדי להשוואת מגמה.","Too few views to compare trends.");
  out.replaceChildren(node("strong",page.title+" · "+good.length+"/7"),node("p",from+" – "+dateAt(now,9)+"  /  "+dateAt(now,8)+" – "+to));
  for(const {values:[before,after],k,title,slug} of good){
    const value=node("bdi",before+" → "+after+(before>=100?"  ("+(after>before?"+":"")+((after/before-1)*100).toFixed(1)+"%)":""));
    value.dir="ltr";
    line(out,node("a",langs[k]+" · "+title,"https://"+k+".wikipedia.org/wiki/"+slug),value);
  }
  fit();
});

const examples={
  range:t("80 + 10–45 מול 120","80 + 10–45 vs 120"),
  compare:t("80 + 12 מול 120","80 + 12 vs 120"),
  sell:t("80 + 12 למכירה ב 150 - 18","80 + 12 sell at 150 - 18"),
  topic:"Sneakers",barcode:"3017620422003"
};
const query=$("query"), answer=$("answer");
query.placeholder=examples.compare;
const instructions={
  empty:t("מחיר מוצר + כל התוספות מול מחיר סופי בארץ. הסכומים נשארים בדפדפן.",
    "Item price + all extras vs local total. Amounts stay in this browser."),
  range:t("בשקלים · מחיר מוצר ועוד טווח התוספות מול מחיר סופי בארץ.","In ₪ · Item plus a range of extras vs local total."),
  compare:t("בשקלים · מחיר מוצר ועוד כל התוספות מול מחיר סופי בארץ.",
    "In ₪ · Item price plus all extras vs local total."),
  sell:t("בשקלים · עלות מוצר ועוד תוספות, מחיר מכירה פחות הוצאות מכירה ליחידה.",
    "In ₪ · Item plus extras, sale price less selling costs per unit."),
  item:t("הקישור ייפתח בכפתור הקסם לבדיקת המוצר בחנות.","The Magic Button will check this store link."),
  link:t("לקישור מחנות אחרת פתחו את כפתור הקסם. להשוואת מחירים הזינו סכומים בשקלים.",
    "For another store open the Magic Button. For a comparison enter prices in ₪."),
  barcode:t("הברקוד יישלח ל־Open Prices לחיפוש דיווחי עבר.","Sends the barcode to Open Prices for past reports."),
  digits:t("בדקו את ספרות הברקוד. להשוואה הזינו שני מחירים.","Check the barcode digits or enter two prices to compare."),
  topic:t("שם הנושא יישלח לוויקימדיה לבדיקת צפיות. אל תזינו מידע אישי.",
    "Sends this topic to Wikimedia to compare views. Do not enter private details."),
  invalid:t("נסו אחת מהדוגמאות או השתמשו בשדות למטה. אפשר להשוות גם בלי לדעת את התוספות.",
    "Try an example or use the fields below. You can compare even when extras are unknown.")
};
function preview(){
  const {kind}=quickIntent(query.value);
  answer.replaceChildren();
  $("hint").textContent=instructions[kind];
  $("go").textContent=({
    topic:t("בדיקת עניין","Check interest"),barcode:t("חיפוש מחירים","Find prices"),
    item:t("בדיקת המוצר","Check listing"),sell:t("חישוב רווח","Estimate profit"),
    range:t("בדיקת טווח","Check range"),compare:t("השוואה","Compare")
  })[kind]||t("בדיקה","Check");
}
query.oninput=preview;
preview();
function result(title,detail,warning,action,href){
  answer.toggleAttribute("data-warn",warning);
  answer.replaceChildren(node("strong",title),node("p",detail));
  const a=document.createElement("a");
  a.href=href;a.textContent=action;
  answer.append(a);
}
function sendToForm(form,field,value,section){
  if($(field).disabled){
    answer.textContent=t("בדיקה קודמת עדיין מתבצעת. נסו שוב בסיומה.","A check is in progress. Try again when it finishes.");
    return;
  }
  $(field).value=value;
  $(form).requestSubmit();
  $(section).setAttribute("tabindex","-1");
  $(section).focus({preventScroll:true});
  $(section).scrollIntoView({block:"start"});
}
function exampleAction(){
  query.placeholder=query.value;
  query.value="";
  $("go").textContent=t("בדיקה","Check");
  $("hint").textContent=instructions.empty;
  const a=answer.querySelector("a");
  a.textContent=t("בדיקה עם הסכומים שלי","Check my own figures");
  a.href="#query";
  a.onclick=e=>{e.preventDefault();query.focus();};
}
function decide(sample){
  preview();
  const q=quickIntent(query.value);
  if(q.kind==="item"){location.assign("/magic?u="+encodeURIComponent(q.url));return;}
  if(q.kind==="topic"){sendToForm("topic","term",q.term,"creators");return;}
  if(q.kind==="barcode"){sendToForm("lookup","code",q.code,"lookup");return;}
  const prefix=sample?t("דוגמה בלבד · ","Example only · ")+query.value+" · ":t("לפי הסכומים שהזנתם · ","Based on your figures · ");
  if(q.kind==="range"){
    const title=q.minSaving>0?t("מחו״ל זול יותר ב־","Buying abroad saves at least ")+money(q.minSaving)+t(" לפחות",""):
      q.maxSaving<0?t("בארץ זול יותר ב־","Buying locally saves at least ")+money(-q.maxSaving)+t(" לפחות",""):
      q.minSaving===q.maxSaving?t("המחיר הסופי זהה","Final prices are equal"):
      t("התשובה תלויה בתוספות בקופה","Check the extras at checkout");
    const detail=t("עד הבית · ","Delivered · ")+money(q.best)+" – "+money(q.worst)+
      (q.limit>=0?t(". המחירים שווים כשהתוספות מגיעות ל־",". Prices match when extras reach ")+money(q.limit):
        t(". המחיר המקומי נמוך עוד לפני התוספות.",". Local is cheaper even before extras."));
    result(title,prefix+detail,q.minSaving<=0,t("בדיקה עם הסכום המדויק","Use exact costs"),"#cost");
    if(sample){exampleAction();return;}
    forgetQuote();
    for(const key of ["fees","sale","expenses"])$(key).value="";
    $("amount").value=q.amount;$("local").value=q.local;$("currency").value="ILS";
    $("seller").open=false;
    total();
    return;
  }
  const selling=q.kind==="sell";
  if(!selling && q.kind!=="compare"){
    const link=q.kind==="link";
    result(t("צריך עוד פרט","More information needed"),instructions[q.kind],true,
      link?t("פתיחת כפתור הקסם","Open Magic Button"):t("השוואה בשדות נפרדים","Use separate fields"),
      link?"/magic":"#cost");
    return;
  }
  const values={amount:q.amount,currency:"ILS",fees:q.fees,local:selling?"":q.other,
    sale:selling?q.other:"",expenses:q.expenses};
  const r=landed(values.amount,1,values.fees,values.local);
  const m=margin(r.total,values.sale,values.expenses);
  const diff=selling?m?.profit:r.difference;
  const unknown=diff==null;
  let title,detail;
  if(unknown){
    title=selling?t("חסרות הוצאות לחישוב הרווח","Costs needed to estimate profit"):
      r.limit>0?t("משתלם רק אם התוספות נמוכות מ־","Cheaper only if extras are below ")+money(r.limit):
      t("אין יתרון במחיר גם בלי תוספות","No saving even before extras");
    detail=t("השלימו את כל העלויות. הזינו 0 רק אם באמת אין הוצאה.","Include all costs. Enter 0 only when there is no charge.");
  }else{
    title=(selling?(diff<0?t("הפסד משוער ליחידה · ","Estimated loss per unit · "):t("רווח משוער ליחידה · ","Estimated profit per unit · ")):
      (diff<0?t("בארץ זול יותר ב־","Local is cheaper by "):t("מחו״ל זול יותר ב־","Buying abroad saves ")))+money(Math.abs(diff));
    if(!diff)title=selling?t("המכירה בנקודת האיזון","Sale breaks even"):t("המחיר הסופי זהה","Final prices are equal");
    detail=selling?t("מחיר איזון ליחידה כולל הוצאות מכירה · ","Break-even including selling costs · ")+money(m.minimum)+
        t(". לפני מס הכנסה והוצאות קבועות.",". Before income tax and overhead."):
      t("עד הבית · ","Delivered · ")+money(r.total)+t(" מול "," vs ")+money(r.total+diff)+
        t(". ודאו שכללתם מסים ומשלוח ובדקו שזה אותו דגם.",". Include tax and delivery and verify the same variant.");
  }
  result(title,prefix+detail,unknown||diff<0,
    sample?t("בדיקה עם הסכומים שלי","Check my own figures"):t("פירוט ועריכה","View and edit costs"),
    sample?"#query":selling?"#seller":"#cost");
  if(sample){exampleAction();return;}
  forgetQuote();
  for(const [key,v] of Object.entries(values))$(key).value=v;
  $("seller").open=selling;
  total();
}
$("quick").onsubmit=e=>{e.preventDefault();decide(false);};
document.querySelectorAll("[data-example]").forEach(button=>{
  button.disabled=false;
  button.onclick=()=>{
    query.value=examples[button.dataset.example];
    decide(true);
  };
});

for(const selector of ["#go","#topic button","#lookup button"])document.querySelector(selector).disabled=false;
total();
