const day=86400000;
export const dateAt=(time,back)=>new Date(time-back*day).toISOString().slice(0,10);
export function recent(d,now,days){
  return typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) &&
    dateAt(Date.parse(d),0)===d && d<=dateAt(now,0) && d>=dateAt(now,days);
}
export function gtin(code){
  return /^(?:\d{8}|\d{12,14})$/.test(code) && !/^0+$/.test(code) &&
    [...code].reverse().reduce((sum,n,i)=>sum+Number(n)*(i%2?3:1),0)%10===0;
}
export function reference(data,now){
  if(data?.base!=="ILS" || data?.amount!==1 || !recent(data.date,now,5)) return null;
  const entries=Object.entries(data.rates||{}).filter(([k,v])=>/^[A-Z]{3}$/.test(k) && k!=="ILS" && Number.isFinite(v) && v>0);
  return entries.length ? {date:data.date,rates:{...Object.fromEntries(entries),ILS:1}} : null;
}
export function reports(data,code,now){
  if(!gtin(code) || !Array.isArray(data?.items)) throw Error("invalid response");
  const seen=new Set(), rows=[];
  for(const r of data.items.slice(0,50)){
    const country=r?.location?.osm_address_country_code?.toUpperCase?.();
    if(r?.product_code!==code || r.product?.code!==code || !recent(r.date,now,90) ||
       r.duplicate_of!=null || r.price_per!=null && r.price_per!=="UNIT" ||
       !Number.isSafeInteger(r.id) || r.id<=0 || !Number.isFinite(r.price) || r.price<=0 ||
       !/^[A-Z]{3}$/.test(r.currency) || !/^[A-Z]{2}$/.test(country) || seen.has(r.id)) continue;
    seen.add(r.id);
    rows.push({country,date:r.date,price:r.price,currency:r.currency,id:r.id,
      discounted:r.price_is_discounted===true,name:String(r.product.product_name||code).slice(0,100)});
  }
  return rows.sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
}
const parse=v=>/^\d{1,7}(?:[.,]\d{1,2})?$/.test(v)?Math.round(Number(String(v).replace(",","."))*100):null;
export function margin(cost,sale,expenses){
  const revenue=parse(sale), overhead=parse(expenses);
  if(!Number.isSafeInteger(cost)||cost<1||!revenue||overhead===null)return null;
  return {minimum:cost+overhead,profit:revenue-cost-overhead};
}
export function landed(amount,rate,fees,local){
  const price=parse(amount), extra=parse(fees), other=parse(local);
  if(!price || !Number.isFinite(rate) || rate<=0) return null;
  const converted=Math.round(price/rate);
  if(!Number.isSafeInteger(converted) || converted<1)return null;
  const total=extra===null?null:converted+extra;
  return {converted,total,difference:total===null||!other?null:other-total,limit:other?other-converted:null};
}
export function weeks(data,lang,now){
  if(data?.items?.length!==14)return null;
  const counts=new Map();
  for(const r of data.items){
    if(r.project!==lang+".wikipedia" || r.agent!=="user" || !Number.isSafeInteger(r.views) || r.views<0)return null;
    counts.set(r.timestamp,r.views);
  }
  const totals=[0,0];
  for(let i=0;i<14;i++){
    const x=counts.get(dateAt(now,15-i).replaceAll("-","")+"00");
    if(x===undefined)return null;
    totals[Math.floor(i/7)]+=x;
  }
  return totals;
}

// Explicit grammar. Never infer zero costs or send a failed calculation to search.
export function quickIntent(raw) {
  const s=String(raw??"").trim();
  if(!s)return {kind:"empty"};
  if(s.length>2000)return {kind:"invalid"};
  if(/^https?:\/\//i.test(s)){
    try{
      const u=new URL(s);
      if(!u.username&&!u.password&&!u.port&&!/\s/.test(s)&&
        /(^|\.)aliexpress\.(com|us|ru)$/i.test(u.hostname))
        return {kind:"item",url:s};
    }catch{}
    return {kind:"link"};
  }
  if(/^\d+$/.test(s))return gtin(s)?{kind:"barcode",code:s}:{kind:"digits"};
  if(s.length>120)return {kind:"invalid"};
  const words=s.replace(/\s+/g," ").replace(/ש["״']ח/gu,"₪");
  const number=String.raw`\s*₪?\s*(\d{1,7}(?:[.,]\d{1,2})?)\s*₪?\s*`;
  const range=words.match(new RegExp("^"+number+"[+]"+number+"[-–]"+number+"(?:מול|לעומת|vs[.]?)"+number+"$","i"));
  if(range){
    const [,amount,low,high,local]=range;
    const best=landed(amount,1,low,local),worst=landed(amount,1,high,local);
    if(best?.difference==null||worst?.difference==null||best.total> worst.total)return {kind:"invalid"};
    return {kind:"range",best:best.total,worst:worst.total,minSaving:worst.difference,
      maxSaving:best.difference,limit:best.limit,amount,local};
  }
  const m=words.match(new RegExp("^"+number+"(?:[+]"+number+")?(מול|לעומת|vs[.]?|sell at|למכירה ב)"+number+"(?:[-]"+number+")?$","i"));
  if(m){
    const [,amount,fees="",action,other,expenses=""]=m;
    const sale=/^(sell|למכירה)/i.test(action);
    if(!parse(amount)||!parse(other)||(!sale&&expenses))return {kind:"invalid"};
    return {kind:sale?"sell":"compare",amount,fees,other,expenses};
  }
  if(s.length<=85 && /^[A-Za-zא-ת][A-Za-zא-ת '״׳’-]*$/u.test(s))
    return {kind:"topic",term:s};
  return {kind:"invalid"};
}

// Count changes only on complete series with a sufficient prior base.
export function direction(series){
  const usable=Object.values(series).filter(v=>Array.isArray(v)&&v.length===2&&
    v.every(n=>Number.isSafeInteger(n)&&n>=0)&&v[0]>=100);
  return {eligible:usable.length,rising:usable.filter(([a,b])=>b>=1.2*a).length,
    falling:usable.filter(([a,b])=>b<a).length};
}
