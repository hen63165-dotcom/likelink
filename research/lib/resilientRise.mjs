// Research only. Never send an order signal to the customer or modify the sealed rankings.
import { createHash } from 'node:crypto';
const shift = (day, n) => new Date(Date.parse(day+'T00:00:00Z')+86400000*n).toISOString().slice(0,10);
const count = n => Number.isSafeInteger(n) && n >= 0;
const price = n => Number.isFinite(n) && n > 0;
const rank = (rows,key) => [...rows].sort((a,b)=>b[key]-a[key] || b.base-a.base || (a.id<b.id?-1:1));

export function select(days, d) {
  const today = days[d];
  const rows = [];
  const past = Array.from({length:7},(_,i)=>days[shift(d,-i-1)]);
  let eligible = 0, twoIntervals = 0;
  for (const [id,base] of Object.entries(today?.o || {})) {
    if (!count(base) || base < 10) continue;
    eligible++;
    const prior = [];
    for (let k=1;k<=7 && prior.length<2;k++) {
      const day = past[k-1];
      const n = day?.o?.[id];
      if (count(n)) prior.push({n,k,p:day.p?.[id]});
    }
    const [y,z] = prior;
    if (!z || !y.n || !z.n) continue;
    twoIntervals++;
    const p = today.p?.[id];
    if (![p,y.p,z.p].every(price)) continue;
    // Same listing, shekel starting price in product memory. Counts are rolling 30-day totals.
    const last = Math.log(base/y.n)/y.k;
    const first = Math.log(y.n/z.n)/(z.k-y.k);
    const weekly = past[6]?.o?.[id];
    rows.push({id, base, last, floor:Math.min(last,first),
      stable:p>=y.p && y.p>=z.p, shortHistory:!count(weekly)});
  }
  const candidates = rows.filter(r=>r.stable && r.floor>0);
  const signal = rank(candidates,'floor').slice(0,20);
  // Matched budget and identical price-observed population, not the official H-SHORT list.
  return {eligible,twoIntervals,priced:rows.length,qualified:candidates.length,
    signal, control:rank(rows,'last').slice(0,signal.length)};
}

export function replay(days) {
  const dates = Object.keys(days).sort();
  const latest = dates.at(-1);
  if (!latest) return {status:'NO_DATA'};
  const stats = () => ({selected:0, observed:0, doubled:0, missing:0, noWeekReading:0});
  const signal=stats(), control=stats();
  let mornings=0, active=0, overlap=0;
  for(const d of dates) {
    const due = shift(d,7);
    if (due>latest) break;
    mornings++;
    const picks=select(days,d);
    if (picks.signal.length) active++;
    const ids = new Set(picks.signal.map(r=>r.id));
    overlap+=picks.control.filter(r=>ids.has(r.id)).length;
    for (const [list,group] of [[picks.signal,signal],[picks.control,control]]) {
      for (const r of list) {
        group.selected++;
        if (r.shortHistory) group.noWeekReading++;
        const n=days[due]?.o?.[r.id];
        if (!count(n)) { group.missing++; continue; }
        group.observed++;
        if (n>=2*r.base) group.doubled++;
      }
    }
  }
  const {eligible,twoIntervals,priced,qualified,...lists}=select(days,latest);
  const digest=createHash('sha256').update(JSON.stringify([latest,lists])).digest('hex');
  return {status:'EXPLORATORY_ONLY',from:dates[0],latest,mornings,active,overlap,signal,control,
    current:{eligible,twoIntervals,priced,qualified,selected:lists.signal.length,digest}};
}
