// Offline audit only. Input must come from independently verified archives.
// Never infer an exact SKU from image resemblance or an affiliate listing.
// Each row is the first occurrence in a predeclared observation window.
// UTC intervals allow date-only evidence without inventing precision.
function time(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s)
      || !Number.isFinite(Date.parse(s)) || new Date(s).toISOString() !== s.replace('Z','.000Z'))
    throw Error('invalid UTC timestamp');
  return Date.parse(s);
}
function index(rows, sources) {
  const map = new Map();
  for (const r of rows) {
    if (![r.sku,r.market,r.source,r.proof].every(v=>typeof v==='string' && v.trim() && v===v.trim())
        || !sources.includes(r.source) || r.exact!==true || r.verified!==true || !/^https:\/\//.test(r.proof))
      throw Error('unverified evidence');
    const key=JSON.stringify([r.sku,r.market]);
    const lo=time(r.from), hi=time(r.to);
    if (lo>hi) throw Error('reversed interval');
    const prev=map.get(key);
    map.set(key,{lo:Math.min(lo,prev?.lo??Infinity),hi:Math.min(hi,prev?.hi??Infinity),
      proofs:[...new Set([...(prev?.proofs??[]),r.proof])]});
  }
  return map;
}
// publicPicks are archived public recommendations, never private observations.
// external must include all eligible events, even products absent from Radar.
// Completeness and signatures are upstream responsibilities, not proven here.
export function auditLead({sources,publicPicks,external,complete}) {
  if (!Array.isArray(sources)||new Set(sources).size<2||sources.includes('LikeLink'))
    throw Error('independent comparison panel required');
  const radar=index(publicPicks,['LikeLink']), panel=index(external,sources);
  const rows=[];
  for (const key of new Set([...panel.keys(),...radar.keys()])) {
    const a=radar.get(key), b=panel.get(key);
    const result=complete!==true?'incomplete':!a?'miss':!b?'unconfirmed':
      a.hi<b.lo?'earlier':a.lo>b.hi?'later':'overlap';
    rows.push({key,result,minHours:result==='earlier'?(b.lo-a.hi)/3600000:null,
      radar:a?.proofs??[],external:b?.proofs??[]});
  }
  const earlier=rows.filter(r=>r.result==='earlier').length;
  return {scope:'observed panel only',rows,earlier,externalCount:panel.size,pickCount:radar.size,
    coverage:complete===true&&panel.size?earlier/panel.size:null,
    shareOfPicks:complete===true&&radar.size?earlier/radar.size:null};
}
