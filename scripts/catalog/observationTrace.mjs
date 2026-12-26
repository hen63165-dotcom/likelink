// Internal observation only. Selection never establishes publication.
export function traceShelf(previous,candidates,picks,verdicts,rechecks,day) {
  const cutoff=new Date(Date.parse(day+'T00:00:00Z')-89*86400000).toISOString().slice(0,10);
  const map=new Map((Array.isArray(previous)?previous:[]).filter(x=>x?.last>=cutoff).map(x=>[x.id,x]));
  const selected=new Set(picks.map(p=>String(p.id)));
  const checked=new Map(rechecks.map(r=>[String(r.id),r]));
  for(const c of candidates){
    const id=String(c.id), prior=map.get(id);
    const title=typeof c.title==='string'?c.title.trim().slice(0,180):'';
    const same=prior && prior.title===title;
    const reason=selected.has(id)?'selected_internal':(checked.get(id)||verdicts.get(id))?.reason;
    map.set(id,{id,title,first:same?prior.first:day,last:day,
      firstSelected:(same&&prior.firstSelected)||(selected.has(id)?day:null),
      lastDecision:typeof reason==='string'&&/^[a-z0-9_]{1,80}$/i.test(reason)?reason:'not_selected_unknown'});
  }
  return [...map.values()];
}
