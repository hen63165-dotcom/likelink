// Read-only research view. No prices, outbound links or commercial receipts.
export function orderSignals(snapshot,products,day) {
  if(!snapshot?.available||!snapshot.ownerId||!Array.isArray(snapshot.products)||!Array.isArray(products)||!day)return [];
  const seen=new Set(), result=[];
  for(const p of snapshot.products){
    const r=p?.orderObservation;
    if(!r||r.source!=="shelf_orders"||r.day!==day||p.status!=="approved"||p.marketerId!==snapshot.ownerId||
       !p.id||!p.title||p.title!==r.title||String(p.aliexpressId)!==r.itemId||seen.has(r.itemId)||
       !Number.isSafeInteger(r.orders30d)||r.orders30d<300||r.orders30d>=5000||
       !Number.isFinite(r.weeklyRisePct)||r.weeklyRisePct<10||r.weeklyRisePct>10000||
       p.dailyTrendEvidence?.day===day||!products.some(q=>q?.id===p.id&&q.title===p.title&&q.marketerId===p.marketerId))continue;
    seen.add(r.itemId);
    result.push({id:p.id,title:p.title,orders:r.orders30d,rise:r.weeklyRisePct});
  }
  return result.sort((a,b)=>b.rise-a.rise);
}
