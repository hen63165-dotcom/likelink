// Prospective research only. First 20 sealed mornings including abstentions.
// Compare first eligible 10..29 observations without weekly pace with the
// actual radar's first selections. Equal slots, never choose on outcome.
// Success = doubled rolling count at exactly D+7. Late readings stay missing.
import { createHash } from "node:crypto";
import { signTest } from "./winnerStudy.js";

const shift = (d,n) => new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10);
const order = s => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0),16777619);
  return h >>> 0;
};
const series = book => Object.values(book).map(e=>e.sheet.body)
  .filter(b=>b.exp013?.version===1).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,20);
const radar = b => b.selections.find(s=>s.strategy==="radar").picks;

// Only called after the existing runner verifies the old book. Never edit old sheets.
export function attach013(sheet,book,days) {
  const {date:d,outcomeDate} = sheet.body;
  const past = series(book);
  if (book[d] || past.length>=20 || outcomeDate!==shift(d,7) || past.some(b=>b.date>=d)) return sheet;
  const used = new Set(past.flatMap(b=>radar(b).map(x=>x.id)));
  const control = radar(sheet.body).filter(x=>!used.has(x.id));
  const weekly = days[shift(d,-7)]?.o;
  const pool = new Set(Object.entries(days[d]?.o??{}).filter(([id,n])=>
    /^\d{6,20}$/.test(id) && Number.isSafeInteger(n) && n>=10 && n<30 &&
    !(weekly?.[id]>0)).map(([id])=>id));
  for (const b of past) for (const p of b.exp013.candidate) pool.delete(p.id);
  for (const t of Object.keys(days).filter(t=>t<d)) {
    const prev = days[shift(t,-7)]?.o;
    for (const id of pool) if (days[t].o?.[id]>=10 && !(prev?.[id]>0)) pool.delete(id);
  }
  const ids = [...pool].sort((a,b)=>order(d+"|"+a)-order(d+"|"+b)||a.localeCompare(b));
  const candidate = ids.slice(0,control.length).map(id=>({id,orders:days[d].o[id]}));
  const exp013 = {version:1,candidate,control:control.slice(0,candidate.length)};
  const body = {...sheet.body,exp013};
  return {...sheet,body,sha:createHash("sha256").update(JSON.stringify(body)).digest("hex")};
}

export function report013(book,days) {
  const rows = series(book);
  const totals = () => ({selected:0,read:0,hits:0,missing:0});
  const candidate = totals(), control = totals(), leads = [];
  let won=0,lost=0,graded=0,readable=0;
  const all = Object.values(book).map(e=>e.sheet.body).sort((a,b)=>a.date.localeCompare(b.date));
  for (const b of rows) {
    const after = days[b.outcomeDate]?.o;
    if (!after) continue;
    graded++;
    const count = (list,t) => {
      let hits=0,read=0;
      for (const {id,orders} of list) {
        t.selected++;
        if (!Number.isFinite(after[id])) { t.missing++; continue; }
        t.read++; read++;
        if (after[id]<2*orders) continue;
        t.hits++; hits++;
        if (t===candidate) {
          const match = all.find(a=>a.date<=b.outcomeDate && radar(a).some(p=>p.id===id));
          if (match) leads.push((Date.parse(match.date)-Date.parse(b.date))/86400000);
        }
      }
      return {hits,read};
    };
    const a = count(b.exp013.candidate,candidate), c = count(b.exp013.control,control);
    if (Math.min(a.read,c.read)>=10) {
      readable++;
      if (a.hits>c.hits) won++;
      if (a.hits<c.hits) lost++;
    }
  }
  leads.sort((a,b)=>a-b);
  const mid = Math.floor(leads.length/2);
  const medianDays = leads.length ? (leads[mid]+leads[(leads.length-1)>>1])/2 : null;
  const p = signTest(won,lost);
  // Conservative sensitivity: even treating every missing control as a hit.
  const robustLift = control.hits>0 && candidate.hits>=1.5*(control.hits+control.missing);
  const review = readable===20 && won>lost && p!==null && p<=0.05 &&
    robustLift && leads.length>=10 && medianDays>=2;
  return {sealed:rows.length,graded,readable,candidate,control,won,lost,p,
    matchedHits:leads.length,medianDays,verdict:graded<20?"PENDING":review?"REVIEW_ONLY":"NOT_PROVEN"};
}
