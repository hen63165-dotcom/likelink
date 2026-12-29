import { lookOfProduct, dupeLook } from "../dupeLooks.js";
import { identityRefusalStrict } from "./storeGate.js";
import { waEligible, waPost } from "./whatsappKit.js";

const day = 86400000;
const press = new Map([
  ["oversized coat", "מעיל בגזרה רחבה"], ["red dress", "שמלה אדומה"],
  ["suede bag", "תיק זמש"], ["ballerina sneaker", "נעלי ספורט בסגנון בלרינה"],
  ["leather bag", "תיק עור"], ["faux fur scarf", "צעיף דמוי פרווה"],
  ["midi dress", "שמלת מידי"], ["wide sweatpants", "מכנסי טרנינג רחבים"],
  ["flared leggings", "טייץ מתרחב"], ["ballet flats", "נעלי בלרינה"],
  ["woven bag", "תיק קלוע"], ["ankle boots", "מגפונים"],
]);

// Press coverage is useful for discovery, never product-level sales evidence.
export function pressIdeas(report, now) {
  const seen = new Set();
  const rows = [];
  for (const row of Array.isArray(report?.looks) ? report.looks : []) {
    const age = now - Date.parse(row?.d);
    const name = press.get(String(row?.look).toLowerCase().replace(/^sported /,""));
    if (!name || seen.has(name) || !(age>=0 && age<7*day) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(row.d) || !Number.isInteger(row.outlets) || row.outlets<2) continue;
    seen.add(name);
    rows.push({name, date:row.d, outlets:row.outlets});
  }
  return rows.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);
}

// Rotate one item per style independently of catalog import dates.
// These are shopping suggestions only, never promoted to engine picks.
export function stylePosts(products, existing, now) {
  const used = new Set(existing.map(p=>String(p.itemId || p.id).replace(/^(ae|e)-/,"")));
  const photos = new Set(existing.flatMap(p=>p.images || []));
  const groups = new Map();
  for (const p of products) {
    const look = lookOfProduct(p);
    const age = now-Date.parse(p?.priceCheckedAt);
    if (!look || look==="mushroom-lamp" || !waEligible(p) || identityRefusalStrict(p.title) ||
        !/^ae-\d{6,20}$/.test(p.id) || used.has(p.id.slice(3)) ||
        !(age>=0 && age<=2*day && Number(p.price)>0 && Number.isFinite(Number(p.price))) ||
        p.priceSource!=="aliexpress_api" || (p.currency && p.currency!=="ILS")) continue;
    const post = waPost(p,{now,why:"style"});
    if (!post.safe || post.images.length<2 || post.images.some(u=>photos.has(u))) continue;
    if (!groups.has(look)) groups.set(look,[]);
    groups.get(look).push({...post,style:dupeLook(look).he});
  }
  const result=[];
  const rotate = Math.floor(now/day);
  const looks = ["flare-leggings","wide-sweatpants","yoga-set","ballet-flats","fur-slippers"].filter(k=>groups.has(k));
  const others = [...groups.keys()].filter(k=>!looks.includes(k)).sort();
  looks.push(...others.slice(rotate%Math.max(1,others.length)),...others.slice(0,rotate%Math.max(1,others.length)));
  for (let i=0;i<looks.length && result.length<6;i++) {
    const group=groups.get(looks[i]).sort((a,b)=>a.id.localeCompare(b.id));
    const post=group[(Math.floor(rotate/Math.max(1,looks.length))+rotate)%group.length];
    if (post.images.some(u=>photos.has(u))) continue;
    post.images.forEach(u=>photos.add(u));
    result.push(post);
  }
  return result;
}
