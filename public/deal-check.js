import { estimate } from "./deal-math.js";

const $ = id => document.getElementById(id);
const page = new URL(location.href);
const en = page.searchParams.get("lang") === "en" || (!page.searchParams.has("lang") && !navigator.language.startsWith("he"));
const t = (he,english) => en ? english : he;
const locale = t("he-IL","en-US");
document.documentElement.lang = t("he","en");
document.documentElement.dir = t("rtl","ltr");
if (en) {
  for (const el of document.querySelectorAll("[data-en]")) el.textContent = el.dataset.en;
  $("home").href = "/en";
  $("language").textContent = "עברית";
}

const inputs = [...document.querySelectorAll("#inputs input")];
const money = new Intl.NumberFormat(locale,{minimumFractionDigits:2,maximumFractionDigits:2});
function calculate() {
  const r=estimate(inputs.map(el=>el.value));
  const out=$("result");
  out.toggleAttribute("data-error",r.state==="invalid" || r.remaining<0);
  if (r.state==="incomplete") out.textContent=t("מלאו את כל השדות לחישוב נקודת האיזון.","Complete all fields to see your break-even price.");
  else if (r.state==="invalid") out.textContent=t("הזינו סכומים חיוביים או אפס, עד שתי ספרות אחרי הנקודה. שיעור העמלות חייב להיות נמוך מ־100%.","Use non-negative amounts with up to two decimals and a fee below 100%.");
  else {
    const amount = money.format(Math.abs(r.remaining));
    out.textContent=[
      r.remaining === 0 ? t("איזון","Break-even") : r.remaining < 0 ? t(`הפסד משוער למכירה · ${amount}`,`Estimated loss per sale · ${amount}`) :
        t(`יתרה משוערת למכירה · ${amount}`,`Estimated amount left · ${amount}`),
      t(`הכנסה לאיזון · ${money.format(r.breakEven)}`,`Break-even income · ${money.format(r.breakEven)}`),
      r.beforeAds<0 ? t("העלות גבוהה מההכנסה עוד לפני פרסום.","Costs exceed income even before ads.") :
        t(`תקציב פרסום מרבי עד איזון · ${money.format(r.beforeAds)}`,`Ad spend at break-even · ${money.format(r.beforeAds)}`),
      t(`יתרה אם ההוצאות הכספיות יעלו ב־10% ושיעור העמלות יישאר קבוע · ${money.format(r.stressed)}`,`Amount left if costs rise 10% at the same fee rate · ${money.format(r.stressed)}`),
    ].join("\n");
  }
}
function reset() { for (const el of inputs) el.value=""; calculate(); }
$("inputs").addEventListener("input",calculate);
$("reset").onclick=()=>{reset();inputs[0].focus();};
function changeMode() {
  const affiliate = $("mode").value === "affiliate";
  const labels = affiliate
    ? [t("עמלה לעסקה","Commission per order"),t("הפקת תוכן לעסקה","Content per order"),t("תפעול לעסקה","Operations per order"),t("שאר ההוצאות","Other costs"),t("פרסום לעסקה","Ads per order"),t("ביטולים שלא נוכו","Unaccounted reversals"),t("עמלות משיכה והמרה (%)","Withdrawal and FX fees (%)")]
    : [t("מחיר מכירה","Sale price"),t("עלות המוצר","Product cost"),t("משלוח ומכס","Shipping and duties"),t("שאר ההוצאות","Other costs"),t("פרסום למכירה","Ads per sale"),t("עלות החזרות ממוצעת","Average returns cost"),t("עמלות באחוזים מההכנסה","Fees (% of income)")];
  inputs.forEach((input,i)=>input.previousElementSibling.textContent=labels[i]);
  $("hint").textContent = affiliate
    ? t("הזינו רק את העמלה שלכם. עמלה שטרם שולמה היא הערכה בלבד.","Enter only your commission. Unpaid commissions are estimates.")
    : t("השתמשו במחיר המכירה ללא מע״מ ובעלות הדגם המדויקת. כללו מסים שאינם ניתנים לקיזוז.","Use the sale price excluding VAT and the exact variant cost. Include nonrecoverable taxes.");
  reset();
}
$("mode").onchange=changeMode;
changeMode();

const pick=$("pick");
let current="";
function permalink(id,english) {
  const url=new URL("/deal-check",location.origin);
  url.searchParams.set("lang",english?"en":"he");
  if (id) url.searchParams.set("item",id);
  return url.href;
}
$("language").href=permalink("",!en);
$("share").onclick=async()=>{
  const id=current;
  const url=permalink(id,en);
  try {
    await navigator.clipboard.writeText(url);
    if (id===current) $("copied").textContent=t("קישור לנתונים הציבוריים בלבד הועתק.","Copied the public record link only.");
  } catch {
    if (id!==current) return;
    $("manual").hidden=false;
    $("manual").value=url;
    $("manual").select();
  }
};

async function start() {
  const [{openReceipt}, response]=await Promise.all([
    import("./receipt-match.js"),fetch("/early.json",{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(10000)})
  ]);
  if (!response.ok) throw Error();
  const book=await response.json();
  const choices=new Map();
  for (const sheet of book.sheets.filter(s=>s.opened===true).sort((a,b)=>b.d.localeCompare(a.d))) {
    for (const row of sheet.rows || []) {
      if (row.side==="radar" && /^\d{6,20}$/.test(row.item) && !choices.has(row.item))
        choices.set(row.item, (row.name ? row.name+" · " : "") + row.item);
    }
  }
  if (!choices.size) throw Error();
  pick.replaceChildren(...Array.from(choices,([id,label])=>new Option(label,id)));
  pick.disabled=false;
  async function show(id) {
    current=id;
    $("manual").hidden=true;
    $("copied").textContent="";
    $("evidence").hidden=true;
    $("language").href=permalink(id,!en);
    $("status").textContent=t("בודקים את פרטי הבחירה…","Checking selection…");
    const r=await openReceipt(book,id).catch(()=>null);
    if (current!==id) return;
    if (r?.state!=="matched") {
      $("status").textContent=t("הבחירה דורשת בדיקה. הנתונים מושהים.","Selection could not be confirmed. Figures withheld.");
      return;
    }
    $("status").textContent=t(`הקובץ עודכן ב־${book.generatedAt}. הבחירה היא תיעוד היסטורי.`,`Record updated ${book.generatedAt}. This is a historical pick.`);
    const body=document.querySelector("tbody");
    body.replaceChildren();
    for (const h of [0,3,7,14]) {
      const reading=h ? r.readings.find(x=>x.h===h) : {day:r.day,orders:r.base};
      const row=body.insertRow();
      row.insertCell().textContent=h?t(`בדיקת ${h} ימים`,`Day ${h} check`):t("בחירה","Selection");
      row.insertCell().textContent=reading?.day || "—";
      row.insertCell().textContent=reading?.orders ?? "—";
    }
    $("listing").href=`https://www.aliexpress.com/item/${id}.html`;
    $("targets").textContent = r.readings.map(({h, orders}) => {
      const target = ({3:10,7:100,14:50})[h];
      const reached = orders*100 >= r.base*(100+target);
      return t(`יעד ${h} ימים (+${target}%) · ${reached?"הושג":"הוחמץ"}`,`Day ${h} target (+${target}%) · ${reached?"met":"missed"}`);
    }).join("   /   ");
    $("check").href=en ? "/en?item="+id+"#trap-in" : "/magic?u="+encodeURIComponent(`https://www.aliexpress.com/item/${id}.html`);
    $("sheet").href="/early#sheet-"+r.day;
    $("evidence").hidden=false;
  }
  pick.onchange=()=>{
    reset();
    history.replaceState(null,"",permalink(pick.value,en));
    show(pick.value);
  };
  const requested=page.searchParams.get("item");
  if (requested!==null && !choices.has(requested)) {
    pick.prepend(new Option(t("בחרו פריט","Select a listing"),"",true,true));
    pick.options[0].disabled=true;
    pick.selectedIndex=0;
    if (/^\d{6,20}$/.test(requested)) {
      $("status").textContent=t(`פריט ${requested} אינו בגיליונות הפומביים. אפשר לחשב כדאיות לפי הנתונים שלכם גם בלי היסטוריית הזמנות.`, `Item ${requested} has no public radar history here. You can still calculate break-even using your own costs.`);
      $("language").href=permalink(requested,!en);
      return;
    }
    $("status").textContent=t("הפריט המבוקש מחוץ לגיליונות הזמינים. בחרו פריט אחר.","Requested listing is outside the available records. Choose another.");
    return;
  }
  pick.value=requested || choices.keys().next().value;
  await show(pick.value);
}
start().catch(()=>{
  pick.replaceChildren(new Option(t("נתונים חסרים","Data unavailable"),""));
  $("status").textContent=t("הגיליונות אינם זמינים כעת. אפשר לחשב לפי נתונים משלכם.","Records unavailable. You can still estimate with your own numbers.");
});
fetch("/api/v2/plans",{credentials:"omit",referrerPolicy:"no-referrer"}).then(r=>r.ok?r.json():null).then(info=>{
  if (info?.on===true) $("plans").textContent=t("למסלולי הרדאר","Radar plans");
}).catch(()=>{});
