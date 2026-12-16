// 🔁 The edge loop: memory, learning and prediction as ONE mechanism, measured in public (16.12, the owner:
// "focus, unite, verify the three: memory — gather what others do not hold; learning — turn every mistake into a
// measurable improvement; prediction — prove the radar names opportunities earlier and more accurately").
//
// It runs beside the frozen radars and reads only their public, already-graded cases (/radar/backtest.json: what
// was known each morning and what happened after). Each morning, walk-forward:
//   memory     — every case graded by that morning (never a later outcome);
//   learning   — a model refit that morning on those cases, misses included as labels (the mistakes are the data);
//   prediction — its top picks against the simple ranking (fastest pace) and chance (that morning's base rate).
// Two ablations say what each part adds: the same learner with only the last SHORT_MEMORY graded days (does the
// memory matter?) and the ranking itself (does the learning matter?). Every verdict comes from bars written here,
// before any reading published by this file: more mornings won than lost AND a two-sided sign test p ≤ 0.05.
// Nothing here changes a pick, a grade, a line or a threshold of either radar.

export const EDGE = Object.freeze({
  version: "edge-loop-2",
  topK: 20, // the backtest's own top k
  minKnownDays: 3, // a morning is scored once 3 graded days exist
  shortMemory: 3, // the ablation's memory: the last 3 graded days
  alpha: 0.05,
  l2: 1,
  horizons: [3, 7],
});

const add = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(x) ? x : 0));

/** Rows of one horizon from the public file (columns by name, so a reordered file still reads right). */
export function rowsOf(file, h) {
  const cols = Array.isArray(file?.columns) ? file.columns : [];
  const i = Object.fromEntries(cols.map((c, k) => [c, k]));
  if (!Array.isArray(file?.cases) || !("day" in i) || !("grew" in i)) return [];
  return file.cases.filter((r) => r[i.horizon] === h).map((r) => ({
    d: String(r[i.day]), o: Number(r[i.orders]) || 0, p: Number(r[i.pacePerDay]) || 0,
    cp: Number(r[i.confirmedPacePerDay]), z: Number(r[i.noiseZ]), low: Number(r[i.radarLowWeekPct]), y: r[i.grew] ? 1 : 0,
    it: "item" in i ? String(r[i.item]) : "",
  }));
}

/** 🧠 The memory others do not hold (edge-loop-2, 16.12): each listing's own graded past, as of its own morning.
 *  For a case of day d: how many earlier cases of the same listing were already graded by d (day + h ≤ d) and how
 *  many of them grew. The simple ranking reads today's pace only; this is what the radar alone accumulated.
 *  Computed from outcomes known on the case's own day, so it never sees a later morning. */
export function withItemMemory(rows, h) {
  const by = new Map();
  for (const r of rows) { if (!r.it) continue; if (!by.has(r.it)) by.set(r.it, []); by.get(r.it).push(r); }
  return rows.map((r) => {
    const past = r.it ? by.get(r.it).filter((q) => q !== r && add(q.d, h) <= r.d) : [];
    const hits = past.reduce((a, q) => a + q.y, 0);
    return { ...r, mn: past.length, mh: hits };
  });
}

/** The learner's signals plus the listing's own memory: has it been seen graded, and how often did it grow. */
export function memoryFeatures(r) {
  const n = r.mn || 0;
  return [...features(r), Math.log1p(n) / 3, n ? (r.mh + 0.5) / (n + 1) - 0.5 : 0];
}

/** The learner's measured signals: size, week pace, confirmed pace, noise z, the low-end growth (all known that morning). */
export function features(r) {
  const rate = r.o > 0 ? r.p / r.o : 0;
  const crate = r.o > 0 ? (Number.isFinite(r.cp) ? r.cp : r.p) / r.o : 0;
  return [1, Math.log1p(r.o), clamp(rate * 7, -1, 3), clamp(crate * 7, -1, 3), clamp(r.z, -5, 10) / 5, clamp(r.low, -100, 300) / 100];
}

/** L2 logistic regression by Newton steps; returns a scoring function. */
export function fitLearner(train, { l2 = EDGE.l2, steps = 25, feat = features } = {}) {
  const X = train.map(feat);
  const y = train.map((r) => r.y);
  const k = X[0]?.length || 6;
  let w = new Array(k).fill(0);
  for (let it = 0; it < steps && X.length; it++) {
    const g = new Array(k).fill(0);
    const H = Array.from({ length: k }, () => new Array(k).fill(0));
    for (let n = 0; n < X.length; n++) {
      const x = X[n];
      const s = 1 / (1 + Math.exp(-x.reduce((a, v, j) => a + v * w[j], 0)));
      for (let j = 0; j < k; j++) { g[j] += (s - y[n]) * x[j]; for (let m = 0; m < k; m++) H[j][m] += s * (1 - s) * x[j] * x[m]; }
    }
    for (let j = 1; j < k; j++) { g[j] += l2 * w[j]; H[j][j] += l2; }
    H[0][0] += 1e-6;
    const A = H.map((row, r) => [...row, g[r]]);
    for (let c = 0; c < k; c++) {
      let p = c;
      for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = 0; r < k; r++) { if (r === c || !A[c][c]) continue; const f = A[r][c] / A[c][c]; for (let q = c; q <= k; q++) A[r][q] -= f * A[c][q]; }
    }
    w = w.map((v, j) => (A[j][j] ? v - A[j][k] / A[j][j] : v));
  }
  return (r) => feat(r).reduce((a, v, j) => a + v * w[j], 0);
}

/** Two-sided sign test over won/lost mornings (ties dropped). */
export function signTest(won, lost) {
  const n = won + lost;
  if (!n) return 1;
  let c = 1, tail = 0;
  for (let i = 0; i <= Math.min(won, lost); i++) { tail += c; c = (c * (n - i)) / (i + 1); }
  return Math.min(1, (2 * tail) / 2 ** n);
}

/** One horizon, walk-forward: per morning the hits of the loop, the short-memory loop, the ranking and chance. */
export function walkForward(rowsIn, h, { rules = EDGE } = {}) {
  const rows = withItemMemory(rowsIn, h);
  const days = [...new Set(rows.map((r) => r.d))].sort();
  const mornings = [];
  for (const d of days) {
    const pool = rows.filter((r) => r.d === d);
    const known = rows.filter((r) => add(r.d, h) <= d); // only outcomes already known that morning
    const knownDays = [...new Set(known.map((r) => r.d))].sort();
    if (knownDays.length < rules.minKnownDays || !pool.length) continue;
    const recent = new Set(knownDays.slice(-rules.shortMemory));
    const loop = fitLearner(known);
    const short = fitLearner(known.filter((r) => recent.has(r.d)));
    const mem = fitLearner(known, { feat: memoryFeatures });
    const k = Math.max(1, Math.min(rules.topK, Math.floor(pool.length / 5) || rules.topK));
    const top = (score) => [...pool].sort((a, b) => score(b) - score(a)).slice(0, k);
    const hits = (sel) => sel.reduce((a, r) => a + r.y, 0);
    mornings.push({
      d, k, pool: pool.length, memoryDays: knownDays.length, memoryCases: known.length,
      loop: hits(top(loop)), short: hits(top(short)), ranking: hits(top((r) => r.p)), memory: hits(top(mem)),
      remembered: pool.filter((r) => r.mn > 0).length,
      chance: Math.round((pool.reduce((a, r) => a + r.y, 0) / pool.length) * k * 100) / 100,
    });
  }
  return mornings;
}

function duel(mornings, a, b) {
  let won = 0, lost = 0, tied = 0;
  for (const m of mornings) { if (m[a] > m[b]) won++; else if (m[a] < m[b]) lost++; else tied++; }
  const p = signTest(won, lost);
  return { won, lost, tied, p: Math.round(p * 1000) / 1000, proven: won > lost && p <= EDGE.alpha };
}

/** The whole reading: per horizon, the three mechanisms' verdicts and the combined one. */
export function edgeReading(file, { rules = EDGE } = {}) {
  const out = { version: rules.version, at: file?.at || null, horizons: {} };
  for (const h of rules.horizons) {
    const m = walkForward(rowsOf(file, h), h, { rules });
    const picks = m.reduce((a, x) => a + x.k, 0);
    const share = (key) => (picks ? Math.round((m.reduce((a, x) => a + x[key], 0) / picks) * 1000) / 10 : null);
    const memory = duel(m, "loop", "short");
    const learning = duel(m, "loop", "ranking");
    const vsChance = duel(m, "loop", "chance");
    const itemMemory = duel(m, "memory", "ranking");
    const memoryAdds = duel(m, "memory", "loop");
    // Learning from mistakes, measured: the loop's lead over the ranking on the later half of the mornings
    // against the earlier half. More graded mistakes should make that lead grow; said only as measured.
    const half = Math.floor(m.length / 2);
    const lead = (xs) => { const k = xs.reduce((a, x) => a + x.k, 0); return k ? Math.round(((xs.reduce((a, x) => a + x.memory - x.ranking, 0)) / k) * 1000) / 10 : null; };
    const curve = { earlier_half_lead_pts: lead(m.slice(0, half)), later_half_lead_pts: lead(m.slice(half)) };
    curve.improving = curve.earlier_half_lead_pts !== null && curve.later_half_lead_pts !== null ? curve.later_half_lead_pts > curve.earlier_half_lead_pts : null;
    const combined = itemMemory.proven || learning.proven;
    out.horizons[h] = {
      mornings: m.length, picks,
      hit_share_pct: { loop: share("loop"), item_memory: share("memory"), short_memory: share("short"), ranking: share("ranking"), chance: share("chance") },
      remembered_share_pct: picks ? Math.round((m.reduce((a, x) => a + x.remembered, 0) / m.reduce((a, x) => a + (x.pool || 0), 0) || 0) * 1000) / 10 : null,
      item_memory: { question: "Does the listing's own graded past (memory only the radar holds) beat the simple ranking?", ...itemMemory },
      item_memory_adds: { question: "Does that memory add to the same learner without it?", ...memoryAdds },
      learning_curve: curve,
      memory: { question: "Does the full memory beat a 3-day memory?", ...memory },
      learning: { question: "Does learning from every graded outcome beat the simple ranking?", ...learning },
      prediction_vs_chance: { question: "Does the loop beat chance?", ...vsChance },
      verdict: combined ? "ADVANTAGE_PROVEN" : vsChance.proven ? "BEATS_CHANCE_NOT_RANKING" : "NOT_PROVEN",
      mornings_detail: m,
    };
  }
  const v = Object.values(out.horizons).map((x) => x.verdict);
  out.verdict = v.length && v.every((x) => x === "ADVANTAGE_PROVEN") ? "ADVANTAGE_PROVEN" : v.some((x) => x === "ADVANTAGE_PROVEN") ? "PARTIAL" : "NOT_PROVEN";
  return out;
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const VERDICT_HE = {
  ADVANTAGE_PROVEN: "היתרון על הדירוג הפשוט הוכח לפי הרף שנכתב מראש.",
  BEATS_CHANCE_NOT_RANKING: "עוקף את המקרה בבירור. מול הדירוג הפשוט: עוד בבדיקה, והיתרון טרם הוכח.",
  NOT_PROVEN: "עוד בבדיקה: היתרון טרם הוכח.",
};
const VERDICT_EN = {
  ADVANTAGE_PROVEN: "The advantage over the simple ranking is proven by the bar written in advance.",
  BEATS_CHANCE_NOT_RANKING: "Clearly ahead of chance. Against the simple ranking: still in test, the advantage is unproven.",
  NOT_PROVEN: "Still in test: the advantage is unproven.",
};

/** The public page (static, no script): each mechanism's question, its record, its p, and the verdict as measured. */
export function edgeHtml(r, { origin = "https://likelink.ai" } = {}) {
  const block = (h, x) => {
    const row = (name, d) => `<tr><th scope="row">${esc(name)}</th><td>${d.won}–${d.lost}${d.tied ? ` (${d.tied} שוויון)` : ""}</td><td dir="ltr">p = ${d.p}</td><td>${d.proven ? "הוכח" : "טרם הוכח"}</td></tr>`;
    return `<section><h2>${h} ימים קדימה · ${x.mornings} בקרים · ${x.picks} בחירות</h2>
<p class="v">${esc(VERDICT_HE[x.verdict])}</p>
<table><caption>אחוז הבחירות שעלו מעל הקו</caption><tbody>
<tr><th scope="row">הלולאה (זיכרון מלא + למידה)</th><td dir="ltr">${x.hit_share_pct.loop}%</td></tr>
<tr><th scope="row">הלולאה + ההיסטוריה של כל מוצר (זיכרון שרק לרדאר יש)</th><td dir="ltr">${x.hit_share_pct.item_memory}%</td></tr>
<tr><th scope="row">אותה למידה עם זיכרון של 3 ימים בלבד</th><td dir="ltr">${x.hit_share_pct.short_memory}%</td></tr>
<tr><th scope="row">הדירוג הפשוט (הקצב המהיר ביותר)</th><td dir="ltr">${x.hit_share_pct.ranking}%</td></tr>
<tr><th scope="row">מקרה (שיעור הבסיס של אותו בוקר)</th><td dir="ltr">${x.hit_share_pct.chance}%</td></tr>
</tbody></table>
<table><caption>בקרים שניצחה מול בקרים שהפסידה</caption><thead><tr><th>השאלה</th><th>ניצחה–הפסידה</th><th>מבחן הסימן</th><th>מצב</th></tr></thead><tbody>
${row("זיכרון: זיכרון מלא מול 3 ימים", x.memory)}
${row("למידה: הלולאה מול הדירוג הפשוט", x.learning)}
${row("זיכרון המוצרים מול הדירוג הפשוט", x.item_memory)}
${row("זיכרון המוצרים מוסיף ללולאה?", x.item_memory_adds)}
${row("חיזוי: הלולאה מול מקרה", x.prediction_vs_chance)}
</tbody></table>
<p>למידה מטעויות, כפי שנמדדה: היתרון על הדירוג הפשוט במחצית הראשונה של הבקרים <span dir="ltr">${x.learning_curve.earlier_half_lead_pts ?? "—"}</span> נקודות, במחצית השנייה <span dir="ltr">${x.learning_curve.later_half_lead_pts ?? "—"}</span> נקודות. מבחן מובהקות לשיפור הזה: ייערך כשיצטברו מספיק בקרים.</p></section>`;
  };
  const hs = Object.entries(r.horizons).map(([h, x]) => block(h, x)).join("\n");
  const day = String(r.at || "").slice(0, 10);
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>לולאת היתרון: זיכרון, למידה וחיזוי · LikeLink Radar</title>
<meta name="description" content="הזיכרון, הלמידה והחיזוי של הרדאר כמנגנון אחד, נמדד בפומבי מול הדירוג הפשוט ומול מקרה, לפי רף שנכתב מראש. התוצאה כמו שהיא, גם כשהיתרון טרם הוכח.">
<link rel="canonical" href="${origin}/edge">
<meta property="og:type" content="website">
<meta property="og:title" content="לולאת היתרון של הרדאר: זיכרון, למידה וחיזוי">
<meta property="og:url" content="${origin}/edge">
<meta name="robots" content="index, follow">
<style>
body{margin:0;background:#fbfbfd;color:#18181b;font-family:Heebo,system-ui,sans-serif;line-height:1.65}
main{max-width:860px;margin:0 auto;padding:32px max(16px,env(safe-area-inset-left,0px)) 48px max(16px,env(safe-area-inset-right,0px))}
h1{font-size:clamp(26px,4vw,40px);line-height:1.15;margin:0 0 12px}h2{font-size:20px;margin:28px 0 8px}
.v{font-weight:800}table{width:100%;border-collapse:collapse;margin:10px 0;font-variant-numeric:tabular-nums}
th,td{border-bottom:1px solid #e4e4e7;padding:8px 6px;text-align:start}caption{text-align:start;font-weight:700;padding:6px 0}
.en{direction:ltr;text-align:left;color:#52525b}a{color:inherit;font-weight:700}
@media (prefers-color-scheme:dark){body{background:#09090b;color:#f4f4f5}th,td{border-color:#27272a}.en{color:#a1a1aa}}
</style>
</head>
<body><main>
<h1>לולאת היתרון: זיכרון, למידה וחיזוי כמנגנון אחד</h1>
<p>בכל בוקר הלולאה לומדת רק מתוצאות שכבר נבדקו עד אותו בוקר, כולל הטעויות, ובוחרת את ${EDGE.topK} המוצרים שהכי סביר שיעלו. הבחירה נמדדת מול הדירוג הפשוט ומול מקרה, על אותם מוצרים ואותם ימים. "הוכח" נאמר רק כשהיא מנצחת ביותר בקרים משהיא מפסידה ומבחן הסימן נותן p של 0.05 או פחות. הרף נכתב לפני הקריאה.</p>
<p class="v">${esc(VERDICT_HE[r.verdict] || VERDICT_HE.NOT_PROVEN)}</p>
${hs}
<h2>מאיפה המספרים</h2>
<p>מהמקרים הציבוריים שהרדאר כבר נתן להם ציון: <a href="https://hen63165-dotcom.github.io/likelink/radar/backtest.json">backtest.json</a> (מה היה ידוע בכל בוקר ומה קרה אחר כך). הקוד: <code dir="ltr">src/lib/radar/edgeLoop.js</code>, גרסה <code dir="ltr">${esc(r.version)}</code>. נכון ל־<time datetime="${esc(day)}" data-updated dir="ltr">${esc(day)}</time>. אפשר לחשב הכל מחדש מהקובץ הזה ב־<a href="${origin}/edge.json">edge.json</a>.</p>
<p>הלולאה רצה לצד שני הרדארים ולא משנה אף בחירה, ציון או קו שלהם. המבחן העיוור החתום נקרא ב־29.12 לפי הכללים שלו.</p>
<p class="en" lang="en">${esc(VERDICT_EN[r.verdict] || VERDICT_EN.NOT_PROVEN)} Each morning the loop learns only from outcomes already graded by then, misses included, and is read against the simple ranking and chance on the same items and days; "proven" needs more mornings won than lost and a sign test p ≤ 0.05, a bar written before the reading.</p>
</main></body></html>
`;
}
