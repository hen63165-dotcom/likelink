import {snapshot} from './genesisShadow.mjs';
const DAY=86400000;
export function productDNA(rows,cutoff){
 const groups=new Map();
 for(const r of snapshot(rows,cutoff)){
  if(!groups.has(r.id)) groups.set(r.id,[]);
  groups.get(r.id).push(r);
 }
 const result=[];
 for(const [id,rs] of groups){
  const last=rs.at(-1), first=rs[0], span=(Date.parse(last.day)-Date.parse(first.day))/DAY+1;
  const lookup=new Map(rs.map(r=>[r.day,r.orders]));
  const change=n=>{
   if(last.day!==cutoff) return null;
   const previous=lookup.get(new Date(Date.parse(cutoff)-n*DAY).toISOString().slice(0,10));
   return previous===undefined||previous===0?null:(last.orders-previous)/previous;
  };
  const growth3=change(3),growth7=change(7);
  const recent=rs.filter(r=>Date.parse(cutoff)-Date.parse(r.day)<7*DAY);
  result.push({id,firstObserved:first.day,lastObserved:last.day,observations:rs.length,observedSpanDays:span,coverage:rs.length/span,recentCoverage:recent.length/7,orders:last.day===cutoff?last.orders:null,growth3,growth7,consistentGrowth:growth3===null||growth7===null?null:growth3>0&&growth7>0,experimental:true});
 }
 return result;
}
