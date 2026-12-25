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
