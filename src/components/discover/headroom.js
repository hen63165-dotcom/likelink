// Personal scenarios only. Integer hundredths, explicit amounts in one currency.
export function headroom(limit, price, extras) {
  const raw = [limit, price, extras];
  if (!raw.every(v => typeof v === 'string' && /^\d{1,9}(?:[.,]\d{1,2})?$/.test(v))) return null;
  const [cap, base, fees] = raw.map(v => {
    const [whole, fraction = ''] = v.split(/[.,]/);
    return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  });
  if (!cap || !base) return null;
  return { total: base + fees, left: cap - base - fees };
}
