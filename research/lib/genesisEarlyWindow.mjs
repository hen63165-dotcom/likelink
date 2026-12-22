// EXP-017. Read-only, counts only. Protocol and limits in research/experiments/EXP-017.json.
// Every list is built before access to its outcome. A rolling count cannot date actual sales.
import { createHash } from "node:crypto";
import { WS, wilson } from "./winnerStudy.js";
import { verifyForwardEvidence } from "./genesisForwardEvidence.mjs";

const dateAt = (d, offset) => {
  const t = Date.parse(d + "T00:00:00Z");
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0,10) !== d) throw new Error("bad decision date");
  return new Date(t + offset * 86400000).toISOString().slice(0,10);
};
const count = n => Number.isSafeInteger(n) && n >= 0;
const price = n => Number.isFinite(n) && n > 0;
const sha = x => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const rank = (rows, key) => rows.filter(x => Number.isFinite(x[key]))
  .sort((a,b) => b[key]-a[key] || b.base-a.base || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const names = ["momentum3","radar","bridge","quietPace","quietPrice"];

// No post-decision data is passed to the scorer. A missing D-3 may still leave D-2 or D-1.
export function selectEarly(days,d) {
  const past = Array.from({length:8},(_,i)=>days[dateAt(d,-i)] || {});
  if (!past[0].o) throw new Error("missing decision day");
  const rows = [], changes = [];
  for (const [id,base] of Object.entries(past[0].o)) {
    if (!/^\d{6,20}$/.test(id) || !count(base) || base < WS.minOrders) continue;
    const o = past.map(day=>day.o?.[id]);
    const valid = k => count(o[k]) && o[k]>0;
    const rate = k => Math.log(base/o[k])/k;
    const k = [3,2,1].find(valid);
    const momentum3 = valid(3) ? rate(3) : null;
    // A short trace gets the same 3-day time denominator and a five-order pseudocount.
    const bridge = momentum3 ?? (k ? Math.log((base+5)/(o[k]+5))/3 : null);
    const radar = valid(7) ? base/o[7] : null;
    const p = past[0].p?.[id], y = past[1].p?.[id];
    const change = price(p) && price(y) ? Math.log(y/p) : null;
    if (Number.isFinite(change)) changes.push(change);
    const quiet = valid(1) && valid(2) && Math.max(base,o[1],o[2]) <= 1.10*Math.min(base,o[1],o[2]);
    rows.push({id,base,momentum3,bridge,radar,quiet,change,
      gap: valid(3) ? "valid3" : k ? "recent12" : [4,5,6,7].some(valid) ? "older47" : "noPositiveWeek",
      zero3: o[3]===0});
  }
  changes.sort((a,b)=>a-b);
  const drift = changes.length >= 50 ? changes[Math.floor(changes.length/2)] : null;
  const eligible = rows.filter(r=>r.quiet && r.momentum3!==null && Number.isFinite(r.change) && drift!==null);
  for (const r of eligible) {
    r.quietPace = r.momentum3;
    // A relative price move is an observation, not a claim of a real discount.
    r.quietPrice = r.change - drift;
  }
  const lists = Object.fromEntries(names.map(n=>[n,rank(rows,n).slice(0,WS.top)]));
  return {rows,lists,eligible:eligible.length,drift};
}

export function earlyDigest(days,d,sourceCommit,protocolSha,expected) {
  if(!/^[a-f0-9]{40}$/.test(sourceCommit) || !/^[a-f0-9]{64}$/.test(protocolSha)) throw new Error("invalid provenance");
  const {lists} = selectEarly(days,d);
  const selections = names.map(strategy => ({strategy,picks:lists[strategy].map(r=>[r.id,r.base])}));
  const body = {protocol:"EXP-017",sourceCommit,protocolSha,date:d,outcomeDate:dateAt(d,7),selections};
  const digest = sha(body);
  if (expected !== undefined) verifyForwardEvidence({body,sha:digest},expected);
  return {date:d,outcomeDate:body.outcomeDate,sourceCommit,protocolSha,digest,
    slots:selections.map(x=>x.picks.length),independentTimestampVerified:false,storedSheet:false};
}

const fresh = () => ({selected:0,read:0,hits:0,quietHits:0});
function grade(t,r,y) {
  t.selected++;
  if (!count(y)) return;
  t.read++;
  if (y >= 2*r.base) {
    t.hits++;
    if (r.quiet) t.quietHits++;
  }
}
function stats(t) {
  return {...t, unknown:t.selected-t.read, observed:t.read?t.hits/t.read:null,
    wilsonDescriptive:wilson(t.hits,t.read),bounds:t.selected?[t.hits/t.selected,(t.hits+t.selected-t.read)/t.selected]:null};
}

export function replayEarly(days,from,to) {
  dateAt(from,0); dateAt(to,0);
  if (from>to) throw new Error("bad period");
  const arms = Object.fromEntries(names.map(n=>[n,{slots:fresh(),first:fresh(),seen:new Set()}]));
  const bands = {}, unique = new Set(), firstWin = {}, slices = {};
  let mornings=0, eligible=0, missingDays=0, zero3Hits=0;
  for(let d=from;d<=to;d=dateAt(d,1)) {
    if (!days[d]?.o) {missingDays++;continue;}
    const m=selectEarly(days,d);
    const target=days[dateAt(d,7)]?.o ?? {};
    eligible+=m.eligible;
    mornings++;
    for(const r of m.rows) {
      const y=target[r.id];
      grade(bands[r.gap]??=fresh(),r,y);
      if (r.quiet && r.quietPrice != null) grade(slices[r.quietPrice>=-Math.log(0.9)?"drop10":"other"]??=fresh(),r,y);
      if (count(y)&&y>=2*r.base) {
        if(r.zero3) zero3Hits++;
        if(!unique.has(r.id)) {unique.add(r.id);firstWin[r.gap]=(firstWin[r.gap]||0)+1;}
      }
    }
    for(const name of names) {
      const arm=arms[name];
      for(const r of m.lists[name]) {
        grade(arm.slots,r,target[r.id]);
        // Freeze the FIRST selection, including an unknown outcome, before later selections.
        if(arm.seen.has(r.id))continue;
        arm.seen.add(r.id);
        grade(arm.first,r,target[r.id]);
      }
    }
  }
  const summarize=obj=>Object.fromEntries(Object.entries(obj).map(([key,t])=>[key,stats(t)]));
  return {from,to,mornings,missingDays,eligible,uniqueWinners:unique.size,firstWin,zero3Hits,
    bands:summarize(bands),quietPriceGroups:summarize(slices),
    arms:Object.fromEntries(names.map(n=>[n,{slots:stats(arms[n].slots),first:stats(arms[n].first)}])),
    superiorityProven:false};
}

export function earlyReport(days,source,protocol,log) {
  if (WS.h!==7 || WS.top!==20 || WS.minOrders!==10) throw new Error("pool parameters changed");
  const latest=Object.keys(days).sort().at(-1);
  for (const [from,to] of [["2026-11-06","2026-11-24"],["2026-11-25","2026-12-14"]]) {
    if(!latest || dateAt(to,7)>latest) continue;
    const {arms,...counts}=replayEarly(days,from,to);
    log("EXP-017 diagnostic "+JSON.stringify(counts));
    for(const [name,data] of Object.entries(arms)) log("EXP-017 arm "+JSON.stringify({from,name,...data}));
  }
  if(latest && latest >= "2026-12-22") log("EXP-017 digest "+JSON.stringify(earlyDigest(days,latest,source,protocol)));
}
