// Inputs are monetary amounts per sale. Blank is unknown, not zero.
export function estimate(fields) {
  if (fields.length !== 5 || fields.some(x => !x.trim())) return { state:"incomplete" };
  if (fields.some(x => !/^\d{1,9}([.,]\d{1,2})?$/.test(x.trim()))) return { state:"invalid" };
  const [sale,cost,ship,extra,ads] = fields.map(x => Math.round(Number(x.trim().replace(",","."))*100));
  if (!sale) return { state:"invalid" };
  const beforeAds = sale - cost - ship - extra;
  return { state:"ready", remaining:(beforeAds-ads)/100, beforeAds:beforeAds/100, breakEven:(cost+ship+extra+ads)/100 };
}
