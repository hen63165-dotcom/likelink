import fs from "node:fs";
const all={};for(let i=0;i<100;i++)Object.assign(all,JSON.parse(fs.readFileSync(`/tmp/claude-0/prices/${String(i).padStart(2,"0")}.json`)));
const cases=[
 {id:"1005007476663588",name:"חולצת אימון לגברים, בלי שרוולים",from:"2026-11-14",to:"2026-11-27",pts:{"2026-11-17":"לפני","2026-11-18":"קפיצה","2026-11-23":"\"מבצע\""},line:"ה\"מבצע\" רק החזיר אותה למחיר של לפני הקפיצה"},
 {id:"1005012061688172",name:"מתקן סבון אוטומטי לקיר",from:"2026-11-17",to:"2026-11-30",pts:{"2026-11-22":"לפני","2026-11-23":"קפיצה","2026-11-24":"\"מבצע\""},line:"יום אחד כמעט פי 2, ולמחרת \"ירד\" בחזרה",anchor:{"2026-11-22":"start","2026-11-24":"end"}},
 {id:"1005013461862167",name:"סווטשירט נשים עם קפוצ'ון",from:"2026-11-26",to:"2026-12-08",pts:{"2026-12-03":"לפני","2026-12-04":"קפיצה","2026-12-07":"\"מבצע\""},line:"גם אחרי ה\"מבצע\" עדיין יקר ב־₪14 ממה שהיה"},
 {id:"1005010718373063",name:"נעלי בלרינה שטוחות",from:"2026-11-26",to:"2026-12-08",pts:{"2026-12-03":"לפני","2026-12-04":"קפיצה","2026-12-08":"היום"},line:"ה\"ירידה\" עדיין גבוהה מהמחיר המקורי"},
];
const sh=n=>Number.isInteger(n)?n:n.toFixed(2);
const dm=d=>`${+d.slice(8)}.${+d.slice(5,7)}`;
const css=`@font-face{font-family:H;src:url(heebo-hebrew.woff2) format("woff2");font-weight:100 900}@font-face{font-family:H;src:url(heebo-latin.woff2) format("woff2");font-weight:100 900;unicode-range:U+0000-00FF}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;background:#fbfbfd;font-family:H;color:#18181b;padding:80px 80px 72px;display:flex;flex-direction:column}
.mark{display:flex;align-items:center;gap:14px;direction:ltr;justify-content:flex-end}.ll{width:48px;height:48px;background:#09090b;color:#fff;font-weight:800;font-size:20px;display:grid;place-items:center}.wm{font-weight:800;letter-spacing:.32em;font-size:24px}
.n{font-size:28px;font-weight:700;color:#71717a;margin-top:56px}h2{font-size:64px;font-weight:900;line-height:1.1;margin-top:10px}
.line{font-size:40px;font-weight:700;line-height:1.35;margin-top:auto}.src{font-size:24px;color:#71717a;margin-top:18px;line-height:1.5}
.foot{margin-top:auto;background:#09090b;color:#fff;padding:36px 44px;font-size:52px;font-weight:800}`;
const page=(b)=>`<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><style>${css}</style></head><body><div class="mark"><span class="wm">LIKELINK</span><span class="ll">LL</span></div>${b}</body></html>`;
function chart(c){const s=all[c.id].filter(r=>r[0]>=c.from&&r[0]<=c.to);const W=920,Hh=560,P={l:30,r:30,t:70,b:60};
 const ps=s.map(r=>r[1]),mn=Math.min(...ps),mx=Math.max(...ps),lo=mn-(mx-mn)*.25,hi=mx+(mx-mn)*.2;
 const t0=Date.parse(s[0][0]),t1=Date.parse(s.at(-1)[0]);
 const X=d=>W-P.r-(Date.parse(d)-t0)/(t1-t0)*(W-P.l-P.r), Y=p=>P.t+(hi-p)/(hi-lo)*(Hh-P.t-P.b);
 let g=`<svg width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" style="margin-top:40px;direction:ltr"><polyline fill="none" stroke="#18181b" stroke-width="5" stroke-linejoin="round" points="${s.map(r=>X(r[0])+","+Y(r[1])).join(" ")}"/>`;
 for(const [d,lab] of Object.entries(c.pts)){const r=s.find(x=>x[0]===d);if(!r)continue;const up=lab==="קפיצה";const x=X(d);const anc=c.anchor?.[d]||(x<160?"start":x>W-160?"end":"middle");const dx=anc==="start"?-14:anc==="end"?14:0;const col=up?"#dc2626":lab==="לפני"?"#71717a":"#09090b";
  g+=`<circle cx="${X(d)}" cy="${Y(r[1])}" r="12" fill="${col}"/><text x="${x+dx}" y="${Y(r[1])+(up?-30:52)}" text-anchor="${anc}" font-family="H" font-weight="800" font-size="34" fill="${col}">₪${sh(r[1])}</text>`;}
 g+=`<text x="${W-P.r}" y="${Hh-10}" font-family="H" font-size="24" fill="#a1a1aa" text-anchor="end">${dm(s[0][0])}</text><text x="${P.l}" y="${Hh-10}" font-family="H" font-size="24" fill="#a1a1aa">${dm(s.at(-1)[0])}</text></svg>`;
 g+=`<div style="display:flex;gap:28px;flex-wrap:wrap;margin-top:18px;font-size:30px;font-weight:700">${Object.entries(c.pts).map(([d,lab])=>{const r=s.find(x=>x[0]===d);const col=lab==="קפיצה"?"#dc2626":lab==="לפני"?"#71717a":"#09090b";return `<span style="display:inline-flex;align-items:center;gap:10px;color:${col}"><i style="width:18px;height:18px;border-radius:50%;background:${col};display:inline-block"></i>${lab} ${dm(d)}: ₪${sh(r[1])}</span>`}).join("")}</div>`;return g;}
const slides=[];
slides.push(page(`<h2 style="font-size:104px;margin-top:150px;line-height:1.05">תפסנו את זה.</h2><p style="font-size:48px;font-weight:700;line-height:1.35;margin-top:40px">"מבצעים" שרק החזירו<br>את המחיר לאחור.</p><p class="src" style="font-size:30px;margin-top:40px">4 מוצרים מהחנות שלנו. המחירים האמיתיים שהרדאר רשם כל בוקר, חתומים בביטקוין.</p><div class="foot" style="font-size:40px">החליקי ←</div>`));
cases.forEach((c,i)=>slides.push(page(`<p class="n">${i+1} מתוך 4</p><h2>${c.name}</h2>${chart(c)}<p class="line">${c.line}</p><p class="src">המחיר "החל מ־" שאליאקספרס הראתה כל בוקר, בשקלים עם משלוח לישראל. הרישום מראה מה קרה למחיר. הסיבה לקפיצה מחוץ לרישום.</p>`)));
slides.push(page(`<h2 style="font-size:88px;margin-top:130px;line-height:1.08">לפני שקונים<br>ב"מבצע":</h2><p style="font-size:44px;font-weight:700;line-height:1.4;margin-top:44px">שימי מוצר מאליאקספרס במעקב.<br>הטלפון יקבל הודעה רק כשהמחיר יורד באמת מתחת למחיר הרגיל שהרדאר רשם.</p><p class="src" style="font-size:30px;margin-top:30px">בלי הרשמה ובלי סיסמה.</p><div class="foot">כתבי "מעקב" בתגובות</div>`));
slides.forEach((h,i)=>fs.writeFileSync(`s${i}.html`,h));console.log(slides.length);
