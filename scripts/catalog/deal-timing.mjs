import { consensusOf } from "../../src/lib/growth/israelGap.js";
import { GAP_IDS } from "../../src/lib/growth/worldGap.js";
import { evidenceDay } from "../../src/lib/growth/dailyTrendEvidence.js";
import { timingProof } from "../../src/lib/growth/dealTiming.js";

// Index only today's measured concepts. Duplicate associations are ambiguous,
// so never choose a more favorable category for the same listing.
export function marketSignals(board, awareness, now=Date.now()) {
  const result=new Map(), seen=new Set(), at=Date.parse(board?.at);
  const day=evidenceDay(now);
  if (!day || !Number.isFinite(at) || at>now || evidenceDay(at)!==day ||
      board?.teaser || !Array.isArray(board?.concepts)) return result;
  for (const c of board.concepts) {
    if (!Array.isArray(c?.items)) continue;
    const g=c.worldGap, history=awareness?.[c.id];
    const local=Array.isArray(history) ? history.at(-1) : null;
    const ok=c.measured===day && g?.d===day && local?.d===day &&
      ["GAP","QUIET"].includes(c.gap?.state) && !c.gap.arrivedOn &&
      local.il===0 && local.yt===0 && local.trend===false && consensusOf(local).state===c.gap.state &&
      ["FIRST_SIGNS","SPREADING"].includes(g.state) && Array.isArray(g.where) &&
      g.where.length===g.searched && new Set(g.where).size===g.searched &&
      g.where.every(id=>id!=="il" && GAP_IDS.includes(id)) && g.measured<=GAP_IDS.length &&
      !g.echo?.length && !g.trends?.length && ["STEADY","RISING","EMERGING","PEAK"].includes(c.stage) &&
      c.supply?.state!=="OVERSUPPLIED";
    for(const id of c.items){
      if(seen.has(id)){ result.delete(id); continue; }
      seen.add(id);
      if(!ok) continue;
      const facts={itemId:id,day,countries:g.searched,measured:g.measured,listings:c.today?.listings};
      if (Number.isSafeInteger(facts.listings) && facts.listings>0 && facts.listings<=2000 && g.searched>=2 && g.measured>=12 && g.searched*2<g.measured) result.set(id,facts);
    }
  }
  return result;
}

export function shelfTiming(p,day) {
  const id=String(p?.id), m=p?.market;
  if (!m) return null;
  const counts=[m.similar,m.kindListings,p.listings].filter(Number.isSafeInteger);
  if(counts.some(n=>n>2000)) return timingProof({itemId:id,day,state:"crowded",similar:Math.max(...counts)},id,day);
  if(m.state!=="OPEN" || !p.timingSignal) return null;
  return timingProof({...p.timingSignal,state:"signal",similar:m.similar},id,day);
}
