// Monetary amounts per transaction, with the fee in percentage points.
// The original five-field API accepts a single all-inclusive extra cost.
export function estimate(fields) {
  const legacy = fields.length === 5;
  if ((!legacy && fields.length !== 7) || fields.some(x => typeof x !== "string" || !x.trim()))
    return { state:"incomplete" };
  if (fields.some(x => !/^\d{1,9}([.,]\d{1,2})?$/.test(x.trim()))) return { state:"invalid" };
  const [sale,cost,ship,extra,ads,refunds=0,fee=0] = fields.map(x => Math.round(Number(x.trim().replace(",","."))*100));
  if ((!sale && legacy) || fee >= 10000) return { state:"invalid" };
  // Integer cents and basis points. Products are safe within the 9-digit input limit.
  const fixed = cost + ship + extra + refunds + ads;
  const remaining = sale - Math.ceil(sale * fee / 10000) - fixed;
  const breakEven = Math.ceil(fixed * 10000 / (10000 - fee));
  const result = {state:"ready", remaining:remaining/100, beforeAds:(remaining+ads)/100, breakEven:breakEven/100};
  if (!legacy) result.stressed = (remaining - Math.ceil(fixed/10))/100;
  return result;
}
