import {brandIn, fashionKind} from "../../src/lib/styleNames.js";
// Separate from the sealed forecast experiment. Never backdate the time we first saw a story.
const targets = [
  ["cos-studio-flap","COS","Studio Flap",/\bCOS\b|(?:מותג|של) קוס/iu,/\bstudio\b|סטודיו/iu,/\bflap\b|פלאפ/iu,/\b(?:handbag|bag|tote)\b|תיק/iu,"תיק כתף עם דש","flap shoulder bag"],
  ["delulu-watch","Delulu Watch","",/\bdelulu\b|דלולו/iu,/\bwatch(?:es)?\b|שעו[נן]/iu,/\b(?:dial|wrist|watch|watches)\b|שעו[נן]/iu,/\b(?:dial|wrist|watch|watches)\b|שעו[נן]/iu,"שעון יד","wristwatch"],
  ["adidas-samba","adidas","Samba",/\badidas\b|אדידס/iu,/\bsamba\b|סמבה/iu,/\bsamba\b|סמבה/iu,/\bsamba\b|סמבה/iu,"נעלי ספורט","low profile sneakers"],
  ["ugg-ultra-mini","UGG","Ultra Mini",/\bugg\b/iu,/\bultra mini\b/iu,/\bultra mini\b/iu,/\bultra mini\b/iu,"מגפונים","short ankle boots"],
  ["lululemon-align","lululemon","Align",/\blululemon\b/iu,/\balign\b/iu,/\balign\b/iu,/\bleggings|pants\b|טייץ/iu,"טייץ","yoga leggings"],
];

export function observeSignals(previous, stories, source, site, observedAt) {
  const now=Date.parse(observedAt);
  const records={...previous};
  const host = new URL(site).hostname.replace(/^www\./,"");
  for (const story of stories) {
    const age=now-Date.parse(story.published);
    if (!(age>=0 && age<7*86400000) || !/^https:\/\//.test(story.url)) continue;
    let url;
    try { url=new URL(story.url,site); } catch {continue;}
    if (url.protocol!=="https:" || url.hostname.replace(/^www\./,"")!==host ||
        url.port || url.username || url.password || url.pathname==="/" || url.href.length>500) continue;
    url.hash="";
    const parts=story.text.replace(/<[^>]*>/g," ").split(/[.!?\n]/u);
    const found = [];
    for (const [id,brand,model,...rest] of targets) {
      if (!parts.some(s=>s.length<=250 && rest.slice(0,4).every(r=>r.test(s)))) continue;
      found.push({id,brand,model,he:rest[4],query:rest[5],level:"named"});
    }
    // A broader, separate watchlist. A brand next to a product category is
    // never scored as a model hit. Only two distinct sites can surface it.
    for (const part of parts) {
      const brand=brandIn(part);
      const he=fashionKind(part);
      if (!brand || !he || part.length>130 || found.some(x=>x.brand===brand)) continue;
      found.push({id:"category-"+brand+"-"+he,brand,model:"",he,query:he,level:"category"});
    }
    for (const item of found) {
      const id=item.id;
      const record=records[id]={...(records[id]||{...item,firstSeen:observedAt}),sources:{...records[id]?.sources}};
      // A repeated story cannot move first observation or multiply the source count.
      if (!record.sources[host] || Date.parse(record.sources[host].published)<Date.parse(story.published))
        record.sources[host]={source,url:url.href,published:story.published,seen:observedAt};
    }
  }
  return records;
}
export function recentSignals(records,now) {
  return Object.values(records).map(row=>({...row,sources:Object.values(row.sources)
    .filter(x=>now-Date.parse(x.published)>=0 && now-Date.parse(x.published)<7*86400000)}))
    .filter(r=>r.sources.length >= (r.level==="category"?2:1)).sort((a,b)=>b.sources.length-a.sources.length).slice(0,12);
}
