// Intake from arbitrary public hosts. Discovery is not proof or a denominator.
export function discover(events,trace){
  const seen=new Set(),out=[];
  for(const e of events){
    const u=new URL(e.url);
    if(u.protocol!=='https:'||u.username||u.password||/(^|\.)likelink\.ai\.?$/i.test(u.hostname)) throw Error('external HTTPS required');
    u.hash='';
    if(!Array.isArray(e.aliases)||!e.aliases.length)throw Error('identity clues required');
    const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    const aliases=e.aliases.map(norm);
    if(aliases.some(a=>a.length<3))throw Error('ambiguous clue');
    const key=JSON.stringify([u.href,aliases]);
    if(seen.has(key))continue;
    seen.add(key);
    const candidates=trace.filter(r=>aliases.some(a=>(' '+norm(r.title)+' ').includes(' '+a+' '))).map(r=>r.id);
    out.push({host:u.hostname,candidates,status:candidates.length?'review_identity':'no_title_match',lead:null});
  }
  return out;
}
