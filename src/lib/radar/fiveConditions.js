// 🏁 The five conditions (the owner, 9.12, over an outside audit that named five conditions a trend tool must meet
// to "lead the market": a predictive win over a simple baseline, discovery before the competitors, source coverage,
// commercial reliability, business use; "break through, no lies, update after the merge"). One public page that
// answers each condition every day from the records only — the public board (read through the reviewer's kit,
// auditKit.js) and Radar 2's public plans — with the bar written here, before anyone reads the page, and the raw
// result beside it. Display only: nothing of either frozen radar is imported for writing or changed.
//
// Status words: PASS ("עבר") only when the condition's own bar is met by counts; BELOW ("מתחת לרף") when the
// counts say the bar is missed; TEST ("בבדיקה") while the record is too small to say. A missing record is TEST,
// never PASS.

import { auditKit, signTest } from "./auditKit.js";

export const FIVE_FORMAT = "likelink-five-conditions/1";
export const ORIGIN = "https://likelink2.vercel.app";

/** The bars, written before the page is read. */
export const BARS = Object.freeze({
  duelP: 0.05, // 1: more mornings won than lost against the simple ranking, two-sided sign test
  minRace: 3, // 2: races decided (ahead + behind) before a side can be named
  sourcesShare: 0.8, // 3: share of the run's sources that answered with data
  sourceValidRate: 95, // 3: the store's valid-answer rate over the last runs
  rangeProven: 1, // 4: at least one calibrated promise proven by its own written rule
  paying: 1, // 5: at least one paying account on Radar 2's plans
});

const STATUS = Object.freeze({ PASS: { he: "עבר", en: "Pass" }, BELOW: { he: "מתחת לרף", en: "Below its bar" }, TEST: { he: "בבדיקה", en: "In test" } });
const n = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
const pct = (a, b) => (b > 0 ? Math.round((1000 * a) / b) / 10 : null);

/** Condition 1: the radar's pick against the simple ranking, per horizon, by the sealed protocol's rule. */
function predictive(board, kit) {
  const picks = kit.claims.filter((c) => c.id.startsWith("radar-pick-"));
  const horizons = picks.map((c) => {
    const d = c.data || {};
    const m = d.mornings || { wins: 0, losses: 0, ties: 0 };
    const p = signTest(n(m.wins), n(m.losses));
    return { h: Number(c.id.split("-").pop()), rule: d.rule || null, radarRate: d.radarRate ?? null, rankRate: d.rankRate ?? null, wins: n(m.wins), losses: n(m.losses), ties: n(m.ties), p };
  });
  const noise = (board.versus?.horizons || []).map((h) => ({ h: h.h, rate: h.noise?.rate ?? null, wins: n(h.noiseDuel?.wins), losses: n(h.noiseDuel?.losses), ties: n(h.noiseDuel?.ties) }));
  const decided = horizons.filter((x) => x.wins + x.losses > 0);
  const status = horizons.length && horizons.every((x) => x.p !== null && x.p <= BARS.duelP && x.wins > x.losses)
    ? "PASS"
    : decided.some((x) => x.losses > x.wins) ? "BELOW" : "TEST";
  return {
    id: "predictive", status, horizons, noise,
    title: { he: "ניצחון חיזוי מול דירוג פשוט", en: "A predictive win over a simple ranking" },
    bar: { he: "יותר בקרים מנוצחים מאשר מפסידים מול הדירוג הפשוט, במבחן סימנים דו־צדדי p ≤ 0.05, בכל אופק.", en: "More mornings won than lost against the simple ranking, two-sided sign test p ≤ 0.05, at every horizon." },
    next: { he: "הקריאה החתומה של המבחן העיוור: 29.12.2026.", en: "The blind test's sealed reading: 29 Dec 2026." },
  };
}

/** Condition 2: discovery before the competitors — Google's own search, the open trend blogs, the world's news. */
function early(kit) {
  const races = ["race-google", "race-trend-blogs", "race-news"].map((id) => {
    const d = kit.claims.find((c) => c.id === id)?.data || {};
    const first = n(d.radarFirst), them = n(d.googleFirst ?? d.theyFirst ?? d.newsFirst);
    return { id, calls: n(d.calls), radarFirst: first, theyFirst: them, quiet: n(d.quiet), lateRead: n(d.lateRead), beforeTracking: n(d.sealedBeforeTracking) };
  });
  const first = races.reduce((s, r) => s + r.radarFirst, 0), them = races.reduce((s, r) => s + r.theyFirst, 0);
  const status = first + them < BARS.minRace ? "TEST" : first > them ? "PASS" : "BELOW";
  return {
    id: "early", status, races, radarFirst: first, theyFirst: them,
    title: { he: "גילוי מוקדם לפני המתחרים", en: "Discovery before the competitors" },
    bar: { he: `מתוך ${BARS.minRace} מרוצים מוכרעים לפחות, הרדאר ראשון ביותר מרוצים: מול החיפוש של גוגל, בלוגי הטרנדים הפתוחים וחדשות העולם.`, en: `With at least ${BARS.minRace} decided races, the radar first in more of them: against Google's own search, the open trend blogs and the world's news.` },
    next: { he: "המירוץ המוקדם של הצייד: ציונים ראשונים 12.12 (7 ימים) ו־19.12 (14 יום).", en: "The hunter's early race: first grades 12 Dec (7 days) and 19 Dec (14 days)." },
  };
}

/** Condition 3: source coverage — the run's own receipt and the store's valid-answer rate. */
function coverage(board) {
  const st = board.sourcesToday || {};
  const states = Object.values(st).map((v) => (typeof v === "string" ? v : v?.state)).filter(Boolean);
  const ok = states.filter((s) => s === "OK").length;
  const waiting = states.filter((s) => s === "REQUIRES_CONNECTION").length;
  const closed = states.filter((s) => /ROBOTS/.test(s)).length;
  const ae = board.sourceHealth?.sources?.aliexpress || null;
  const world = st.world && typeof st.world === "object" ? { categories: n(st.world.categories), readToday: n(st.world.readToday), fullRoundDays: st.world.fullRoundDays ?? null } : null;
  const connected = states.length - waiting; // a source waiting for the owner's connection is counted from the day it is connected
  const share = connected > 0 ? ok / connected : 0;
  const status = !states.length || !ae ? "TEST" : share >= BARS.sourcesShare && n(ae.validRate) >= BARS.sourceValidRate ? "PASS" : "BELOW";
  return {
    id: "coverage", status, sources: states.length, connected, ok, waiting, closed, sharePct: pct(ok, connected),
    storeValidRate: ae ? n(ae.validRate) : null, runs: n(board.sourceHealth?.runs), world,
    title: { he: "כיסוי מקורות", en: "Source coverage" },
    bar: { he: `לפחות ${BARS.sourcesShare * 100}% מהמקורות המחוברים ענו בנתונים בסריקה של היום, והחנות ענתה תשובה תקינה ב־${BARS.sourceValidRate}% לפחות מהבקשות.`, en: `At least ${BARS.sourcesShare * 100}% of the connected sources answered with data in today's scan, and the store gave a valid answer to at least ${BARS.sourceValidRate}% of requests.` },
    next: { he: "מקורות שמחכים לחיבור שלך נספרים מהיום שהם מחוברים.", en: "Sources waiting for a connection count from the day they are connected." },
  };
}

/** Condition 4: commercial reliability — the gate keeps saturated kinds out, and the promises that hold. */
function reliability(board, kit) {
  const g = board.callGate || {};
  const keptOut = ["world_known", "world_spreading", "buzz", "israel_arrived", "fading", "saturated", "noise", "unmeasured", "world_unmeasured"].reduce((s, k) => s + n(g[k]), 0);
  const proven = kit.claims.filter((c) => /^(range|chance)-/.test(c.id) && c.status === "PROVEN").map((c) => ({ id: c.id, data: c.data }));
  const below = kit.claims.filter((c) => /^(range|chance)-/.test(c.id) && c.status === "NOT_MET").map((c) => c.id);
  const status = !g.d ? "TEST" : proven.length >= BARS.rangeProven ? "PASS" : "BELOW";
  return {
    id: "reliability", status, gate: { day: g.d || null, rising: n(g.rising), called: n(g.called), keptOut }, proven, below,
    title: { he: "אמינות מסחרית", en: "Commercial reliability" },
    bar: { he: "שער הקביעות עובד על המועמדים של היום (מוצר רווי, מוכר בעולם או שכבר הגיע לישראל נשאר בחוץ), ולפחות הבטחה מכוילת אחת מוכחת לפי הכלל שנכתב לה מראש.", en: "The call gate works on the day's candidates (saturated, known or already-in-Israel kinds kept out), and at least one calibrated promise is proven by the rule written for it in advance." },
    next: { he: "הבטחות שמתחת לרף מוצגות כמו שהן, ומשתפרות רק אחרי 29.12.", en: "Promises below their bar are shown as they are, and improve only after 29 Dec." },
  };
}

/** Condition 5: business use — paying accounts on Radar 2's own plans (the public seat counter). */
function business(plans) {
  const seats = plans?.businessSeats;
  const cap = Number.isFinite(seats?.cap) ? seats.cap : null, left = Number.isFinite(seats?.left) ? seats.left : null;
  const paying = cap !== null && left !== null ? Math.max(0, cap - left) : null;
  const status = paying === null ? "TEST" : paying >= BARS.paying ? "PASS" : "BELOW";
  return {
    id: "business", status, businessSeats: { cap, left, taken: paying },
    title: { he: "שימוש עסקי", en: "Business use" },
    bar: { he: "לפחות חשבון עסקי משלם אחד על התוכניות של רדאר 2, לפי מונה המושבים הציבורי.", en: "At least one paying Business account on Radar 2's plans, by the public seat counter." },
    next: { he: "פיילוט עם חנויות, משווקים, יבואנים ויוצרים: פברואר 2027.", en: "A pilot with shops, marketers, importers and creators: February 2027." },
  };
}

/** The five conditions from the public board and Radar 2's public plans. */
export function fiveConditions(board, { plans = null, generatedAt = new Date().toISOString() } = {}) {
  const b = board || {};
  const kit = auditKit(b, { generatedAt });
  const rows = [predictive(b, kit), early(kit), coverage(b), reliability(b, kit), business(plans)];
  const summary = { PASS: 0, BELOW: 0, TEST: 0 };
  for (const r of rows) summary[r.status]++;
  return { format: FIVE_FORMAT, generatedAt, boardAt: kit.boardAt || null, bars: BARS, summary, rows };
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const iso = (x) => `<span dir="ltr">${esc(x)}</span>`;
const p4 = (p) => (p === null ? "—" : Number(p.toPrecision(3)));
const rate = (x) => (x === null || x === undefined ? "—" : `${x}%`);

/** "range-3-90" → "טווח 3 ימים ב־90%", "chance-7" → "סיכוי מכויל 7 ימים". */
export function promiseName(id) {
  const [kind, h, level] = String(id).split("-");
  return kind === "range" ? `טווח ${h} ימים ב־${level}%` : `סיכוי מכויל ${h} ימים`;
}

/** One line of raw numbers per condition, in Hebrew. */
export function rawLine(r) {
  if (r.id === "predictive") {
    const h = r.horizons.map((x) => `${x.h} ימים: הרדאר ${rate(x.radarRate)} מול הדירוג ${rate(x.rankRate)}, בקרים ${x.wins}–${x.losses}–${x.ties} (p ${p4(x.p)})`).join(" · ");
    const z = r.noise.filter((x) => x.rate !== null).map((x) => `${x.h} ימים ${rate(x.rate)}, ${x.wins}–${x.losses}–${x.ties}`).join(" · ");
    return `${h || "הבקרים הראשונים בדירוג"}${z ? ` · צמיחה מעבר לרעש: ${z}` : ""}`;
  }
  if (r.id === "early") {
    const names = { "race-google": "החיפוש של גוגל", "race-trend-blogs": "בלוגי הטרנדים", "race-news": "חדשות העולם" };
    return r.races.map((x) => `${names[x.id]}: הרדאר ראשון ${x.radarFirst}, הם ראשונים ${x.theyFirst}, עוד שקט ${x.quiet} מתוך ${x.calls}`).join(" · ");
  }
  if (r.id === "coverage") {
    return `${r.ok} מתוך ${r.connected} מקורות מחוברים ענו בנתונים (${rate(r.sharePct)}) · ${r.waiting} מחכים לחיבור · ${r.closed} סגורים לפי כללי הגישה של האתר · החנות: ${rate(r.storeValidRate)} תשובות תקינות ב־${r.runs} הסריקות האחרונות${r.world ? ` · ${r.world.readToday} קטגוריות עולם נקראו היום מתוך ${r.world.categories}` : ""}`;
  }
  if (r.id === "reliability") {
    const pr = r.proven.map((c) => promiseName(c.id)).join(", ");
    return `השער ב־${r.gate.day || "—"}: ${r.gate.rising} סוגים עולים, ${r.gate.keptOut} נשארו בחוץ, ${r.gate.called} קביעות · מוכח: ${pr || "—"}${r.below.length ? ` · מתחת לרף: ${r.below.map(promiseName).join(", ")}` : ""}`;
  }
  const s = r.businessSeats;
  return s.taken === null ? "מונה המושבים נקרא בבנייה הבאה" : `${s.taken} חשבונות עסקיים משלמים · ${s.left} מושבים פנויים מתוך ${s.cap}`;
}

export function fiveHtml(five) {
  const s = five.summary;
  const day = String(five.generatedAt || "").slice(0, 10);
  const rows = five.rows.map((r, i) => `<li class="c c-${r.status.toLowerCase()}" id="${esc(r.id)}">
  <p class="st"><b>${esc(STATUS[r.status].he)}</b> · ${esc(STATUS[r.status].en)}</p>
  <h2>${i + 1}. ${esc(r.title.he)}</h2>
  <p class="bar">הרף: ${esc(r.bar.he)}</p>
  <p class="num">${esc(rawLine(r))}</p>
  <p class="nt">${esc(r.next.he)}</p>
  <p class="en" dir="ltr" lang="en">${esc(r.title.en)}. ${esc(r.bar.en)} ${esc(r.next.en)}</p>
</li>`).join("\n");
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>חמשת התנאים · LikeLink Radar</title>
<meta name="description" content="חמשת התנאים שכלי טרנדים צריך לעמוד בהם כדי להוביל, ואיפה הרדאר של LikeLink עומד בכל אחד היום: המספרים מהרישום החתום, הרף שנכתב מראש והתוצאה כמו שהיא.">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${ORIGIN}/five">
<link rel="alternate" type="application/json" href="${ORIGIN}/five.json">
<style>
:root{--bg:#fbfbfd;--ink:#18181b;--mut:#52525b;--line:#e4e4e7;--ok:#047857;--warn:#b45309;--card:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#0b0b0d;--ink:#f4f4f5;--mut:#a1a1aa;--line:#27272a;--ok:#34d399;--warn:#fbbf24;--card:#141417}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 Heebo,system-ui,sans-serif}
main{max-width:880px;margin:0 auto;padding:24px 16px 64px}h1{font-size:30px;margin:0 0 6px}h2{font-size:20px;margin:4px 0}
.lead{color:var(--mut)}.sum{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.sum span{border:1px solid var(--line);padding:6px 12px;background:var(--card);border-radius:9999px}
ol{padding:0;margin:0;list-style:none;display:grid;gap:12px}.c{background:var(--card);border:1px solid var(--line);padding:14px 16px;border-radius:20px}
.c p{margin:3px 0}.st{font-size:14px}.c-pass .st b{color:var(--ok)}.c-below .st b{color:var(--warn)}.num{font-variant-numeric:tabular-nums;font-weight:600}
.bar,.nt,.en{color:var(--mut);font-size:14px}.en{text-align:left}a{color:inherit}
</style>
</head>
<body>
<main>
<h1>חמשת התנאים</h1>
<p class="lead">ביקורת חיצונית כתבה חמישה תנאים שכלי טרנדים צריך לעמוד בהם כדי להוביל את השוק. כאן כל תנאי נמדד כל יום מהרישום החתום של הרדאר: הרף שנכתב מראש, המספרים כמו שהם, והתוצאה. תוצאה מתחת לרף מוצגת כאן בדיוק כמו תוצאה שעברה.</p>
<p>עודכן: <time datetime="${esc(day)}" data-updated>${esc(day)}</time> · לוח הרדאר מ־${iso(String(five.boardAt || "—").slice(0, 10))}</p>
<div class="sum"><span>עבר: ${s.PASS}</span><span>בבדיקה: ${s.TEST}</span><span>מתחת לרף: ${s.BELOW}</span></div>
<ol>
${rows}
</ol>
<p class="lead">כל מספר כאן מחושב מחדש מ־<a href="${ORIGIN}/audit">ערכת הבודק</a> (<a href="${ORIGIN}/audit.json">audit.json</a> + <a href="${ORIGIN}/audit.py">audit.py</a>), מהלוח הציבורי ומ־<a href="${ORIGIN}/five.json">five.json</a>.</p>
<p><a href="${ORIGIN}/radar">הרדאר</a> · <a href="${ORIGIN}/ledger">ספר ההוכחות הפתוח</a> · <a href="${ORIGIN}/blindtest">המבחן העיוור</a></p>
</main>
</body>
</html>
`;
}
