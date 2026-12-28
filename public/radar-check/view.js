import {replay,summary,sealed,selective} from "./measure.js";
const el=id=>document.getElementById(id);
const ratio=(a,b)=>b?"⁦"+a+"/"+b+" ("+(100*a/b).toFixed(1)+"%)⁩":"אין נתונים";
const row=(target,values,main=false)=>{
  const tr=el(target).insertRow();
  if(main)tr.dataset.main="";
  for(const value of values)tr.insertCell().textContent=value;
};
const pct=(hits,n)=>n?(100*hits/n).toFixed(1)+"%":"—";
function showGate(records){
  const value=el("threshold").value;
  const threshold=value==="adaptive"?value:Number(value);
  const result=selective(records,threshold);
  const {n,hits,rank,quiet,warmup,avoided,missed,unique,firstHits,wins,losses}=result;
  const days=records.length,active=days-quiet;
  el("precision").textContent=pct(hits,n);
  el("control").textContent=pct(rank,n);
  el("fraction").textContent=n?hits+" מתוך "+n:"אין בחירות";
  el("controlN").textContent=n?rank+" מתוך "+n:"אין השוואה";
  el("paired").textContent=n?"המסנן ניצח ב־"+wins+" בקרים, הפסיד ב־"+losses+" וסיים בתיקו ב־"+(active-wins-losses)+".":"אף מוצר לא עבר את הסף. אי אפשר לחשב דיוק.";
  el("coverageLabel").textContent="בקרים עם בחירה · "+active+" מתוך "+days;
  el("coverage").value=active/days;
  el("silence").textContent=quiet+" בקרים ללא בחירה, מהם "+warmup+" בקרים של איסוף נתונים.";
  el("trade").textContent="בהשוואה לכל בחירות המחקר לפני סינון, המסנן חסך "+avoided+" בחירות שגויות וגם ויתר על "+missed+" הצלחות.";
  el("unique").textContent=unique?"כשסופרים רק את הפעם הראשונה שבה כל מוצר נבחר, התקבלו "+firstHits+" הצלחות מתוך "+unique+" מוצרים שונים.":"";
  el("cuts").replaceChildren();
  for(const t of ["adaptive",0.3,0.5,0.7]){
    const v=selective(records,t);
    row("cuts",[t==="adaptive"?"מתעדכן":t.toFixed(2),v.n?v.hits+"/"+v.n:"—",v.n?v.rank+"/"+v.n:"—",(days-v.quiet)+"/"+days],t===threshold);
  }
  el("gatedDays").replaceChildren();
  for(const d of [...result.daily].reverse()){
    row("gatedDays",[d.date,d.n?d.hits+"/"+d.n:"—",d.n?d.rank+"/"+d.n:"—",d.warmup?"איסוף":d.n?"בחירה":"המתנה"]);
  }
}
async function read(name){
  const r=await fetch("../radar/"+name+".json",{cache:"no-store"});
  if(!r.ok)throw Error();
  return r.json();
}
try{
  const [board,data]=await Promise.all([read("board"),read("backtest")]);
  const date=board.at.slice(0,10);
  if(date!==data.at || !Number.isFinite(Date.parse(board.at)))throw Error();
  const cache=new Map([3,7].map(h=>[h,{blind:sealed(board,h),records:replay(data,h)}]));
  const age=Date.now()-Date.parse(board.at);
  if(age>36*3600000||age<0)el("warning").textContent="יש לבדוק את תאריך הלוח. התוצאות מוצגות כארכיון בלבד.";
  el("status").textContent="לוח מ־"+date+" · כל המספרים מחושבים מהקבצים הציבוריים";
  function render(h){
    for(const b of document.querySelectorAll("button")) b.setAttribute("aria-pressed",String(Number(b.dataset.h)===h));
    const {blind:{leader,rank,duel:d},records}=cache.get(h);
    el("locked").replaceChildren();
    const note=document.createElement("b");
    note.textContent=d.wins>d.losses&&d.p<=0.05?"המדידה המצטברת עוברת את סף המבחן. יש לבדוק את חלון ההכרעה הרשמי.":"טרם הוכח יתרון לרדאר";
    el("locked").append(note);
    for(const text of [
      "הרדאר ניצח ב־"+d.wins+" בקרים, הפסיד ב־"+d.losses+" וסיים בתיקו ב־"+d.ties+".",
      "הרדאר "+ratio(leader.hits,leader.of)+" · הדירוג הפשוט "+ratio(rank.hits,rank.of),
      "מבחן סימן דו־צדדי ⁦p = "+Number(d.p.toPrecision(4))+"⁩. הסף שנקבע הוא 0.05."]){
      const p=document.createElement("p");p.textContent=text;el("locked").append(p);
    }
    el("threshold").onchange=()=>showGate(records);
    showGate(records);
    const s=summary(records,20);
    el("scope").textContent="סף עלייה של "+(h===3?10:25)+"% בתוך "+h+" ימים. בקובץ "+s.rows.toLocaleString("en-US")+" תצפיות על פני "+s.days+" בקרים.";
    el("rows").replaceChildren();el("daily").replaceChildren();
    for(const k of [1,5,20]){
      const v=summary(records,k);
      row("rows",[k,...[v.baseline,v.research,v.possible].map(x=>ratio(x,v.slots).replace(" (","\n("))],k===20);
    }
    for(const r of [...records].reverse()){
      const v=summary([r],20);
      row("daily",[r.date,v.baseline,v.research,v.possible]);
    }
    el("cap").textContent="גם בחירה מושלמת בדיעבד הייתה מגיעה לכל היותר ל־"+ratio(s.possible,s.slots)+" במדגם ה־20.";
    el("delta").textContent="בשיטה הניסיונית נרשמו "+s.wins+" ניצחונות, "+s.losses+" הפסדים ו־"+s.ties+" תוצאות תיקו מול הדירוג הפשוט. פער ההצלחות הכולל הוא ⁦"+(s.research-s.baseline)+"⁩.";
  }
  for(const b of document.querySelectorAll("button"))b.onclick=()=>render(Number(b.dataset.h));
  render(3);
  el("results").hidden=false;
}catch{
  el("status").textContent="הנתונים חסרים או אינם תואמים. התוצאות הוסתרו. אפשר לבדוק את קובצי המקור ולרענן.";
}
