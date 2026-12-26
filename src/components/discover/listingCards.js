// Client-side evidence filter for existing Magic search responses. Never infer a visual match.
const clean = v => typeof v === 'string' ? v.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu,'').replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/gu,'').replace(/\s+/g,' ').trim() : '';
const high = /(?:^|[^\p{L}])(?:עקב(?:ים|י)?[\s־-]+ה?גבוה(?:ה|ים|ות)?|high[\s-]+heel(?:s|ed)?)(?!\p{L})/iu;
const heeled = /(?:נעל(?:י|יים)?|סנדל(?:י|ים)?|מגפ(?:י|יים)?)\s+(?:עם\s+)?עקב|סטילטו|\bstilettos?\b|\bheels?\b|(?:^|\s)עקבים(?:\s|$)/iu;
const accessory = /מדרס|רפיד|מגן|מגני|כרית|כריות|מדבק|תיקון|אביזר|כאב|גרבי|מחזיק|שרוך|שרוכי|מגביה|תוספת|קישוט|צעצוע|בוב[הת]|שרשרת|עגיל|נעלי בלט|נעליים שטוחות|עקב נמוך|\b(?:pads?|insoles?|liners?|cushions?|protectors?|grips?|inserts?|repair|replacement|caps?|covers?|accessor\w*|pain|socks?|stickers?|keychains?|charms?|dolls?|earrings?|toys?|flats?|low[\s-]+heels?)\b/iu;
const types = [
  [/סנדל|\bsandals?\b/iu,'סנדלי עקב','Heeled sandals'],
  [/מגפ|\bboots?\b/iu,'מגפי עקב','Heeled boots'],
  [/סטילטו|\bstilettos?\b/iu,'נעלי סטילטו','Stilettos'],
  [/נעל|\b(?:shoes?|pumps?|mules?|heels)\b/iu,'נעלי עקב','Heels']
];
const families = [
  [/נעל(?:יים|י|ים)?(?:\s|$)|\bshoes?\b/iu,/נעל|סנדל|מגפ|סניקר|\b(?:shoes?|boots?|sandals?|sneakers?|pumps?)\b/iu],
  [/(?:^|\s)תיק(?:י|ים)?(?:\s|$)|\b(?:bags?|handbags?)\b/iu,/(?:^|\s)תיק(?:י|ים)?(?:\s|$)|\b(?:bags?|handbags?|backpacks?|totes?)\b/iu],
  [/שעו(?:ן|ני|נים)|\bwatches\b/iu,/שעו(?:ן|ני|נים)|\bwatch(?:es)?\b/iu],
  [/עגיל|\bearrings?\b/iu,/עגיל|\bearrings?\b/iu]
];
export function searchWords(raw) {
  const q=clean(raw);
  const next=q.replace(high, m => m.replace(/עקב(?:ים|י)?[\s־-]+ה?גבוה(?:ה|ים|ות)?/u,'high heels'));
  return next.length<=80 ? next : q;
}
export function listingCards(raw, items, he=true) {
  const q=clean(raw);
  const strict=high.test(q);
  const heels=!accessory.test(q) && (strict || heeled.test(q) || /(?:^|\s)עקב(?:\s|$)/u.test(q));
  const kind=families.find(([re])=>re.test(q));
  const out=[], seen=new Set();
  for(const item of Array.isArray(items)?items:[]) {
    const title=clean(item?.storeTitle);
    if(!title || !item.buy || !item.check || !item.image || !item.id || seen.has(item.id) || item.currency!=='ILS' || !Number.isFinite(item.price) || item.price<=0) continue;
    let label=title;
    if(heels) {
      const type=types.find(([re])=>re.test(title));
      if(!type || accessory.test(title) || !(strict ? high.test(title) : high.test(title)||heeled.test(title))) continue;
      if(types.slice(0,3).some(([re])=>re.test(q)&&!re.test(title))) continue;
      label=type[he?1:2];
      if(high.test(title)) label=type===types[3] ? (he?'נעלי עקב גבוה':'High heels') : label+(he?' · עקב גבוה':' · High heel');
    } else if(kind && !kind[1].test(title)) continue;
    seen.add(item.id);
    out.push({...item,storeTitle:title,title:label});
  }
  return out;
}
