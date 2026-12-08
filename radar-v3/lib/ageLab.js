// 🕰️ The age lab (look only, outside both frozen radars): the store's API sends no listing date, so a
// "new" listing is new to the radar's own reading. Does the item number itself keep the listing order?
// On the radar's real pool, each listing's number against the day the radar first saw it: the rank
// correlation, the week-by-week median number, and a line fitted on the earlier half of the days and
// checked on the later half (days of error). A look back on the radar's own records, never a sealed
// result; nothing here changes what the radar picks.
export const AGE = { warmupDays: 3, bornSmall: 10 };

const DAY = 86_400_000;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY);
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

function ranks(xs) {
  const idx = xs.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(xs.length);
  for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2; i = j + 1; }
  return r;
}
export function spearman(xs, ys) {
  if (xs.length < 3) return null;
  const a = ranks(xs), b = ranks(ys), n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return da && db ? Math.round((num / Math.sqrt(da * db)) * 1000) / 1000 : null;
}

/** Rows {id:number (scaled), day:number, small:boolean} from the pool, after the pool's first days. */
export function ageRows(pool = {}, items = {}, { rules = AGE } = {}) {
  const firsts = Object.values(pool).map((e) => e?.first).filter(Boolean).sort();
  if (!firsts.length) return [];
  const start = dayNum(firsts[0]) + rules.warmupDays;
  const rows = [];
  for (const e of Object.values(pool)) {
    if (!e?.first || !/^\d{6,20}$/.test(String(e.id))) continue;
    const day = dayNum(e.first);
    if (day < start) continue;
    const r = items[e.id] && typeof items[e.id] === "object" ? Object.entries(items[e.id]).filter(([d]) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()[0] : null;
    const o = r ? Number(r[1]?.orders ?? r[1]) : Number(e.orders);
    // Item numbers carry 16 digits: kept exact enough for ranking and a line by scaling to millions.
    rows.push({ id: Number(BigInt(e.id) / 1_000_000n), day, small: Number.isFinite(o) && o < rules.bornSmall });
  }
  return rows;
}

function fit(rows) {
  const n = rows.length; if (n < 3) return null;
  const mx = rows.reduce((s, r) => s + r.id, 0) / n, my = rows.reduce((s, r) => s + r.day, 0) / n;
  let sxy = 0, sxx = 0; for (const r of rows) { sxy += (r.id - mx) * (r.day - my); sxx += (r.id - mx) ** 2; }
  if (!sxx) return null; const b = sxy / sxx; return { a: my - b * mx, b };
}

export function ageVerdict(rows) {
  const out = { n: rows.length, rho: spearman(rows.map((r) => r.id), rows.map((r) => r.day)) };
  const small = rows.filter((r) => r.small);
  out.small = { n: small.length, rho: spearman(small.map((r) => r.id), small.map((r) => r.day)) };
  const days = [...new Set(rows.map((r) => r.day))].sort((a, b) => a - b);
  const weeks = new Map();
  for (const r of rows) { const w = Math.floor((r.day - days[0]) / 7); if (!weeks.has(w)) weeks.set(w, []); weeks.get(w).push(r.id); }
  out.weeks = [...weeks.entries()].sort((a, b) => a[0] - b[0]).map(([w, ids]) => ({ week: w, n: ids.length, median: median(ids) }));
  out.weeksRising = out.weeks.every((w, i) => i === 0 || w.median >= out.weeks[i - 1].median);
  if (days.length >= 4) {
    const split = days[Math.floor(days.length / 2)];
    const train = small.length >= 20 ? small : rows;
    const f = fit(train.filter((r) => r.day < split));
    const test = train.filter((r) => r.day >= split);
    if (f && test.length) {
      const err = test.map((r) => Math.abs(f.a + f.b * r.id - r.day));
      out.line = { on: train === small ? "born small" : "all", trained: train.filter((r) => r.day < split).length, tested: test.length, medianErrDays: Math.round(median(err) * 10) / 10, within3: Math.round((err.filter((e) => e <= 3).length / err.length) * 1000) / 10 };
    }
  }
  return out;
}
// state opened for the lab
