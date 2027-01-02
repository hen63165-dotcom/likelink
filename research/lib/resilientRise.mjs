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
  return {coverage:coverageAudit(days),debut:coverageAudit(days,true),status:'EXPLORATORY_ONLY',from:dates[0],latest,mornings,active,overlap,signal,control,
    current:{eligible,twoIntervals,priced,qualified,selected:lists.signal.length,digest}};
}

// Listing-level audit. Use calendar days, never infer missing outcomes or external virality.
// Only observed doubling events (>=10 to >=2x on D+7) enter the distinct winner ledger.
// The experimental list reserves up to five of twenty slots for listings with a first
// measurable rise from zero (which ratio rankings cannot see); remaining slots use pace.
export function coverageAudit(days, debut=false) {
  const dates = Object.keys(days).sort();
  if (!dates.length) return { status: 'NO_DATA' };
  const last = dates.at(-1);
  const winners = new Set(), first = new Set();
  const missed = {firstReading:0, noRecentReading:0, onlyZero:0, rankedBelowCut:0, inFast:0};
  const summary = () => ({slots:0, observed:0, hits:0, missing:0, distinctHits:0});
  const fast=summary(), challenger=summary();
  const watch={status:'RESEARCH_ONLY',slots:0,observed:0,hits:0,missing:0};
  const hitSets = new Map([[fast,new Set()],[challenger,new Set()]]);
  let pairedDays=0, unpairedDays=0, dueMissing=0, observed=0, changed=0, rescued=0, displaced=0;
  let minNet=0, maxNet=0, daysWon=0, daysLost=0, uncertainDays=0;
  let current;
  for (const d of dates) {
    const due=shift(d,7), future=days[due]?.o;
    const mature=due<=last;
    const past=Array.from({length:7},(_,i)=>days[shift(d,-i-1)]?.o);
    const fastRows=[], zero=[], rows=[];
    for(const [id,base] of Object.entries(days[d]?.o||{})) {
      if (!count(base)) continue;
      const known=first.has(id);
      first.add(id);
      if (base<10) continue;
      let recent=false, pace=null, zeroDays=0;
      for (let k=1;k<=7;k++) {
        const prev=past[k-1]?.[id];
        if(!count(prev)) continue;
        recent=true;
        if (prev>0) { pace=Math.log(base/prev)/k; break; }
        if(!zeroDays) zeroDays=k;
      }
      const row={id,base,pace,known,recent,rate:zeroDays?base/zeroDays:0};
      rows.push(row);
      if(pace!==null) fastRows.push(row);
      else if(recent) zero.push(row);
    }
    const a=rank(fastRows,'pace').slice(0,20);
    // Experimental first-observation arm: numeric listing order is only a proxy, never a launch date.
    // Rank within first sightings by harmonic mean of order-count and listing-ID percentiles.
    // No price, future measurements or external feed needed. Tied counts share a rank.
    const pool=debut ? debutPool(rows) : rank(zero,'rate');
    const inserts=pool.slice(0,Math.min(5,Math.floor(a.length/4)));
    // Equal-budget substitution is a counterfactual only, never the watch output.
    const lanes=separateWatch(a,pool);
    const b=[...a.slice(0,a.length-inserts.length),...inserts];
    const ids=new Set(a.map(r=>r.id)), alt=new Set(b.map(r=>r.id));
    if(d===last) current={eligible:rows.length,fast:a.length,candidatePool:pool.length,watchOnly:lanes.watch.length,counterfactualReplacements:inserts.length,
      digest:createHash('sha256').update(JSON.stringify([d,lanes,b])).digest('hex')};
    if(!mature) continue;
    const outcome=r=>count(future?.[r.id])?Number(future[r.id]>=2*r.base):null;
    for(const r of lanes.watch) {
      watch.slots++;
      const hit=outcome(r);
      if(hit===null) watch.missing++;
      else {watch.observed++; watch.hits+=hit;}
    }
    for(const r of rows) {
      const hit=outcome(r);
      if(hit===null){dueMissing++;continue;}
      observed++;
      if(!hit||winners.has(r.id)) continue;
      winners.add(r.id);
      const reason=!r.known?'firstReading':!r.recent?'noRecentReading':r.pace===null?'onlyZero':ids.has(r.id)?'inFast':'rankedBelowCut';
      missed[reason]++;
      if(alt.has(r.id)&&!ids.has(r.id)) rescued++;
      if(ids.has(r.id)&&!alt.has(r.id)) displaced++;
    }
    if(!a.length){unpairedDays++;continue;}
    pairedDays++;
    let low=0,high=0;
    for(const [list,group,other,sign] of [[a,fast,alt,-1],[b,challenger,ids,1]]) {
      for(const r of list){
        group.slots++;
        const hit=outcome(r);
        if(hit===null) group.missing++;
        else {group.observed++;group.hits+=hit;if(hit)hitSets.get(group).add(r.id);}
        if(other.has(r.id)) continue; // shared unknowns cancel exactly
        if(sign===1) changed++;
        low+=hit===null?Math.min(0,sign):sign*hit;
        high+=hit===null?Math.max(0,sign):sign*hit;
      }
    }
    minNet+=low;maxNet+=high;
    if(low>0)daysWon++;else if(high<0)daysLost++;else if(low!==high)uncertainDays++;
  }
  for(const [group,set] of hitSets) group.distinctHits=set.size;
  return {status:'REPLAY_ONLY',observed,dueMissing,distinctWinners:winners.size,missed,
    pairedDays,unpairedDays,fast,watch,counterfactual:{rescued,displaced,challenger,changed,minNet,maxNet,daysWon,daysLost,uncertainDays},current};
}

function debutPool(rows) {
  const fresh=rows.filter(r=>!r.known && /^[1-9][0-9]{10,19}$/.test(r.id));
  const byVolume=rank(fresh,'base').reverse();
  const ranks=new Map();
  byVolume.forEach((r,i)=>ranks.set(r.base,i+1));
  fresh.sort((a,b)=>a.id.length-b.id.length || (a.id<b.id?-1:1));
  return rank(fresh.map((r,i)=>{
    const v=ranks.get(r.base), n=i+1;
    return {...r,priority:2*v*n/(v+n)};
  }),'priority');
}

export function separateWatch(primary, candidates) {
  const seen=new Set(primary.map(r=>r.id));
  const watch=[];
  for(const row of candidates) {
    if(!row.id || seen.has(row.id)) continue;
    seen.add(row.id);
    watch.push(row);
    if(watch.length===5) break;
  }
  return {primary:primary.slice(),watch};
}
