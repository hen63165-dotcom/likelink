// 📖 The open ledger of LikeLink Radar — "the LikeLink Global Standard" (the owner, 30.11). Pure: every number
// on /ledger is computed here from the radar's own sealed and graded records, never typed in:
//   · the public board (radarBoard.js sanitizeBoard; behind the lock, radarGate.js teaserBoard),
//   · the open evidence file (radarEvidence.js: every graded new-product call with the store's own daily order
//     counts from 14 days before the call),
//   · the Bitcoin anchors of the days' roots (otsUpgrade.js anchorsBoard, kept by /ledger/anchors.json),
//   · V2's public pulse.
// A number with no graded record behind it is null, and the page says the day its first grade opens. Read
// only: nothing here changes a call, a grade or a seal (the frozen engine makes and grades them).
// Voice: skill-zero-hype-authority; the owner's rule of 16.11 (what IS, never "לא"/"אין"/"ללא").
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const ITEM = /^\d{6,20}$/;
const day = (x) => (DAY.test(String(x || "")) ? String(x) : null);
const num = (x) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const round1 = (x) => Math.round(x * 10) / 10;
const pct = (a, b) => (b > 0 ? round1((a / b) * 100) : null);

export const SITE = "https://likelink2.vercel.app";
export const LEDGER_PATH = "/ledger";
export const ROLLING_DAYS = 30;

export const dayMs = (d) => Date.parse(`${d}T00:00:00Z`);
export const daysBetween = (a, b) => Math.round((dayMs(b) - dayMs(a)) / 86_400_000);
export const addDays = (d, n) => new Date(dayMs(d) + n * 86_400_000).toISOString().slice(0, 10);
export const israelDay = (now = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now));
export const dmy = (d) => (day(d) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}` : "");
export const dm = (d) => (day(d) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");
const nf = new Intl.NumberFormat("he-IL");
export const fmt = (n) => (Number.isFinite(n) ? nf.format(n) : "");
// A signed number kept left-to-right inside Hebrew (radarCore.js findFacts does the same).
export const signed = (n) => (Number.isFinite(n) ? `⁦${n > 0 ? "+" : ""}${round1(n)}%⁩` : "");

/**
 * The radar's own trend calls whose graded record is public to everyone (behind the lock too): the headline
 * hit rate is computed over exactly these, each by its own sealed rule. Other books (the ranges, the duel,
 * the yardsticks) are graded by other definitions and are listed apart, never blended into this number.
 */
export const TREND_BOOKS = Object.freeze({
  early: { he: "קביעות לפני כולם", en: "Before-everyone calls", ruleHe: "הזמנות +15% תוך 14 יום", ruleEn: "Orders +15% within 14 days" },
  stages: { he: "קביעות עלייה", en: "Rising calls", ruleHe: "הזמנות +15% תוך 14 יום", ruleEn: "Orders +15% within 14 days" },
  fresh: { he: "מוצרים חדשים שמתחילים לרוץ", en: "New products starting to run", ruleHe: "הזמנות +50% בקריאה של היום ה־14", ruleEn: "Orders +50% at the day-14 reading", hitPct: 50 },
  prelaunch: { he: "לפני המכירה הראשונה", en: "Before the first sale", ruleHe: "פי 3 בהזמנות, 300 לפחות, תוך 21 יום", ruleEn: "3× orders, 300 or more, within 21 days" },
});

/** The shop areas a call can sit in, in Hebrew (radarAreas.js AREA_HE plus the watch list's own kinds). */
export const KIND_HE = Object.freeze({
  rings: "טבעות", earrings: "עגילים", necklaces: "שרשראות", bracelets: "צמידים", watches: "שעונים", bags: "תיקים",
  beauty: "איפור וטיפוח", makeup: "איפור", hair: "שיער", home: "בית ועיצוב", kitchen: "מטבח", kids: "ילדים ותינוקות",
  tech: "גאדג'טים", gadgets: "גאדג'טים", fitness: "ספורט וכושר", pets: "חיות מחמד", men: "לגברים", clothing: "בגדים",
  car: "לרכב", squishy: "סקווישי וצעצועי לחץ", smartwatch: "שעונים חכמים", earbuds: "אוזניות אלחוטיות", shoes: "נעליים",
  sunglasses: "משקפי שמש", hats: "כובעים", scarves: "צעיפים", belts: "חגורות", style: "אופנה וסטייל",
});
export const KIND_EN = Object.freeze({
  rings: "Rings", earrings: "Earrings", necklaces: "Necklaces", bracelets: "Bracelets", watches: "Watches", bags: "Bags",
  beauty: "Beauty", makeup: "Makeup", hair: "Hair", home: "Home", kitchen: "Kitchen", kids: "Kids", tech: "Gadgets",
  gadgets: "Gadgets", fitness: "Fitness", pets: "Pets", men: "Men", clothing: "Clothing", car: "Car", squishy: "Squishy toys",
  smartwatch: "Smartwatches", earbuds: "Earbuds", shoes: "Shoes", sunglasses: "Sunglasses", hats: "Hats", scarves: "Scarves",
  belts: "Belts", style: "Fashion & style",
});

const slugWords = (s) => String(s || "").replace(/[-_]+/g, " ").trim();

/** Graded again from its own readings: the first reading on or after its due day, against its sealed base. */
export function regradeFresh(c, hitPct = TREND_BOOKS.fresh.hitPct) {
  if (!(Number(c?.base) > 0) || !day(c?.due)) return null;
  const after = (Array.isArray(c.readings) ? c.readings : []).filter((r) => Array.isArray(r) && day(r[0]) && Number.isFinite(Number(r[1])) && r[0] >= c.due).sort((a, b) => (a[0] < b[0] ? -1 : 1))[0];
  if (!after) return null;
  const growth = round1(((Number(after[1]) - Number(c.base)) / Number(c.base)) * 100);
  return { result: growth >= hitPct ? "HIT" : "MISS", growth, on: after[0], orders: Number(after[1]) };
}

/**
 * The measured surge of a graded hit: the first daily reading after the seal day on which the store's own
 * order count reached the call's hit line (base × (1 + hitPct)). Lead = the days from the seal to that reading.
 */
export function surgeOf(row, hitPct = TREND_BOOKS.fresh.hitPct) {
  if (row?.result !== "HIT" || !(Number(row.base) > 0) || !day(row.sealed)) return null;
  const line = Number(row.base) * (1 + hitPct / 100);
  const hit = (Array.isArray(row.readings) ? row.readings : [])
    .filter((r) => Array.isArray(r) && day(r[0]) && r[0] > row.sealed && Number.isFinite(Number(r[1])))
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .find((r) => Number(r[1]) >= line);
  if (!hit) return null;
  return { day: hit[0], days: daysBetween(row.sealed, hit[0]), orders: Number(hit[1]), line: Math.ceil(line) };
}

/**
 * Every resolved prediction the public records name, newest grade first: the new products from the open
 * evidence (with their daily readings), then whatever the board itself lists (rising calls, before-everyone
 * calls, before-the-first-sale waves, and on a full board the new products the evidence did not carry).
 */
export function resolvedRows({ board = null, evidence = null } = {}) {
  const rows = [];
  const seen = new Set();
  const push = (r) => { if (r && !seen.has(r.key)) { seen.add(r.key); rows.push(r); } };
  const nameOf = (id) => (board?.concepts || []).find((c) => c?.id === id)?.he || null;
  const hitPct = Number(evidence?.rule?.hitPct) || TREND_BOOKS.fresh.hitPct;
  for (const c of Array.isArray(evidence?.calls) ? evidence.calls : []) {
    if ((c?.result !== "HIT" && c?.result !== "MISS") || !ITEM.test(String(c.id || "")) || !day(c.at)) continue;
    const readings = (Array.isArray(c.readings) ? c.readings : []).filter((r) => Array.isArray(r) && day(r[0]) && Number.isFinite(Number(r[1]))).map((r) => [r[0], Number(r[1])]);
    const row = {
      key: `fresh-${c.id}-${c.at}`, book: "fresh", id: String(c.id), title: String(c.title || "").slice(0, 160) || null,
      sealed: c.at, due: day(c.due), gradedAt: day(c.gradedAt), result: c.result, growth: num(c.growth),
      base: num(c.base), page: `https://www.aliexpress.com/item/${c.id}.html`, readings,
    };
    const again = regradeFresh(row, hitPct);
    row.regrade = again ? (again.result === row.result ? "MATCH" : "DIFFERS") : "UNREADABLE";
    row.final = again ? again.orders : null;
    row.surge = surgeOf(row, hitPct);
    push(row);
  }
  for (const c of Array.isArray(board?.fresh?.recent) ? board.fresh.recent : []) {
    if (!ITEM.test(String(c?.id || "")) || !day(c.at)) continue;
    push({ key: `fresh-${c.id}-${c.at}`, book: "fresh", id: String(c.id), title: c.title || null, sealed: c.at, due: addDays(c.at, 14), gradedAt: null, result: c.result, growth: num(c.growth), base: null, page: `https://www.aliexpress.com/item/${c.id}.html`, readings: [], regrade: "UNREADABLE", final: null, surge: null });
  }
  for (const c of Array.isArray(board?.record?.recent) ? board.record.recent : []) {
    if (!c?.concept || !day(c.at)) continue;
    push({ key: `stages-${c.concept}-${c.at}`, book: "stages", concept: c.concept, title: nameOf(c.concept) || slugWords(c.concept), sealed: c.at, due: addDays(c.at, 14), gradedAt: day(c.gradedAt), result: c.result, growth: num(c.growth), base: null, readings: [], regrade: null, final: null, surge: null });
  }
  for (const c of Array.isArray(board?.early?.ledger) ? board.early.ledger : []) {
    if ((c?.result !== "HIT" && c?.result !== "MISS") || !c.concept || !day(c.at)) continue;
    push({ key: `early-${c.concept}-${c.at}`, book: "early", concept: c.concept, title: nameOf(c.concept) || slugWords(c.concept), sealed: c.at, due: day(c.due), gradedAt: day(c.due), result: c.result, growth: num(c.growth), base: null, readings: [], regrade: null, final: null, surge: null, firsts: c.firsts || {} });
  }
  for (const c of Array.isArray(board?.prelaunch?.graded) ? board.prelaunch.graded : []) {
    if ((c?.result !== "HIT" && c?.result !== "MISS") || !c.phrase || !day(c.at)) continue;
    push({ key: `prelaunch-${slugWords(c.phrase).replace(/\s+/g, "-")}-${c.at}`, book: "prelaunch", title: String(c.phrase), sealed: c.at, due: day(c.due), gradedAt: day(c.graded), result: c.result, growth: Number(c.base) > 0 && Number.isFinite(c.orders) ? round1(((c.orders - c.base) / c.base) * 100) : null, base: num(c.base), final: num(c.orders), readings: [], regrade: null, surge: null });
  }
  const gradedOn = (r) => r.gradedAt || r.due || r.sealed;
  return rows.sort((a, b) => (gradedOn(a) < gradedOn(b) ? 1 : gradedOn(a) > gradedOn(b) ? -1 : 0));
}

/** Per trend book: the graded record exactly as the radar published it, and its open calls. */
export function bookRecords({ board = null, evidence = null } = {}) {
  const rec = (r) => ({ graded: num(r?.graded) ?? 0, hits: num(r?.hits) ?? 0, pending: num(r?.pending) ?? 0, nextDue: day(r?.nextDue) });
  const env = Array.isArray(board?.envelopes) ? board.envelopes : [];
  const freshOpen = board?.fresh ? (board.fresh.watch || []).length + (board.fresh.risers || []).filter((r) => !(board.fresh.watch || []).some((w) => w.id === r.id)).length : env.filter((e) => e.book === "fresh").length;
  const freshDue = board?.fresh?.record?.nextDue || env.filter((e) => e.book === "fresh").map((e) => e.due).filter(Boolean).sort()[0] || null;
  const fresh = board?.fresh?.record
    ? { ...rec(board.fresh.record), pending: num(board.fresh.record.pending) ?? freshOpen, nextDue: freshDue }
    : { graded: num(evidence?.record?.graded) ?? 0, hits: num(evidence?.record?.hits) ?? 0, pending: freshOpen, nextDue: freshDue, capped: !board?.fresh && env.length >= 12 };
  const earlyOpen = (board?.early?.ledger || []).filter((e) => !e.result);
  const early = { ...rec(board?.early?.record), pending: Math.max(num(board?.early?.record?.pending) ?? 0, num(board?.early?.open) ?? 0, earlyOpen.length), nextDue: earlyOpen.map((e) => e.due).filter(Boolean).sort()[0] || day(board?.early?.record?.nextDue) };
  return { early, stages: rec(board?.record), fresh, prelaunch: rec(board?.prelaunch?.record) };
}

/** The headline: all-time and rolling-30-day hit rate, the lead time, and when the first grade opens. */
export function ledgerSummary({ board = null, evidence = null, today = israelDay() } = {}) {
  const books = bookRecords({ board, evidence });
  const rows = resolvedRows({ board, evidence });
  const graded = Object.values(books).reduce((s, b) => s + b.graded, 0);
  const hits = Object.values(books).reduce((s, b) => s + b.hits, 0);
  const open = Object.values(books).reduce((s, b) => s + b.pending, 0);
  const from = addDays(today, -(ROLLING_DAYS - 1));
  const inWindow = rows.filter((r) => { const d = r.gradedAt || r.due || r.sealed; return d >= from && d <= today; });
  // A book's list is capped: when the record has more graded calls than the list and the list's oldest row
  // still sits inside the window, older rows of the window may be outside the published list.
  const partial = Object.keys(books).filter((k) => {
    const list = rows.filter((r) => r.book === k);
    const oldest = list.map((r) => r.gradedAt || r.due || r.sealed).sort()[0];
    return books[k].graded > list.length && oldest && oldest >= from;
  });
  const w30 = { graded: inWindow.length, hits: inWindow.filter((r) => r.result === "HIT").length };
  const surges = rows.filter((r) => r.result === "HIT" && r.surge).map((r) => r.surge.days).sort((a, b) => a - b);
  const hitsWithReadings = rows.filter((r) => r.result === "HIT" && r.book === "fresh" && r.readings.length).length;
  const median = surges.length ? (surges.length % 2 ? surges[(surges.length - 1) / 2] : round1((surges[surges.length / 2 - 1] + surges[surges.length / 2]) / 2)) : null;
  const firstGrade = Object.values(books).map((b) => b.nextDue).filter(Boolean).sort()[0] || null;
  return {
    today,
    allTime: { graded, hits, rate: pct(hits, graded) },
    rolling: { days: ROLLING_DAYS, from, ...w30, rate: pct(w30.hits, w30.graded), partial },
    lead: { n: surges.length, mean: surges.length ? round1(surges.reduce((s, x) => s + x, 0) / surges.length) : null, median, hits: hitsWithReadings },
    open, firstGrade, books, rows,
    regrade: { match: rows.filter((r) => r.regrade === "MATCH").length, differs: rows.filter((r) => r.regrade === "DIFFERS").map((r) => r.key), unreadable: rows.filter((r) => r.regrade === "UNREADABLE").length },
  };
}

// ───────────────────────────── Bitcoin anchors ─────────────────────────────

/** An anchor as the page may use it (the same shape and limits as radarBoard.js cleanAnchors). */
export function cleanAnchor(x) {
  if (!x || !day(x.d) || !HEX64.test(String(x.sha256 || "")) || !HEX64.test(String(x.block || "")) || !Number.isInteger(x.height) || x.height <= 0 || x.height >= 10_000_000) return null;
  return { d: x.d, sha256: x.sha256, height: x.height, block: x.block, time: Number.isFinite(x.time) && x.time > 1_200_000_000 ? x.time : null, b64: /^[A-Za-z0-9+/]+=*$/.test(String(x.b64 || "")) && String(x.b64).length <= 20_000 ? x.b64 : null };
}

/** Every anchored day the page knows: today's board first (newest), then the archive, one per day, newest first. */
export function mergeAnchors(...lists) {
  const byDay = new Map();
  for (const list of lists) for (const x of Array.isArray(list) ? list : []) { const a = cleanAnchor(x); if (a && !byDay.has(a.d)) byDay.set(a.d, a); }
  return [...byDay.values()].sort((a, b) => (a.d < b.d ? 1 : -1));
}

/** The Bitcoin state of a seal day: ANCHORED (its block), SEALED (sent today, on its way to a block), or KNOWN_ROOT. */
export function bitcoinOfDay(d, anchors = [], board = null) {
  const a = (anchors || []).find((x) => x.d === d);
  if (a) return { state: "ANCHORED", height: a.height, block: a.block, url: `https://mempool.space/block/${a.block}`, anchor: a };
  if (board?.ledger?.d === d && HEX64.test(String(board.ledger.sha256 || ""))) return { state: "SEALED", root: board.ledger.sha256 };
  return { state: "ROOT_OF_DAY", day: d };
}

// ───────────────────────────── Certificates ─────────────────────────────

export const leadHe = (n) => (n === 1 ? "יום אחד" : n === 2 ? "יומיים" : `${n} ימים`);
export const leadEn = (n) => (n === 1 ? "1 day" : `${n} days`);

/** The certificate of a graded hit: "ננעל מראש ב־LikeLink Radar · X ימים לפני הזינוק · מאומת בביטקוין". */
export function hitCertificate(row, { anchors = [], board = null } = {}) {
  if (row?.result !== "HIT" || !row.surge) return null;
  const btc = bitcoinOfDay(row.sealed, anchors, board);
  const verified = btc.state === "ANCHORED";
  return {
    key: row.key, kind: "HIT", book: row.book, title: row.title, sealed: row.sealed, surgeDay: row.surge.day, lead: row.surge.days,
    base: row.base, final: row.final, growth: row.growth, btc,
    he: `ננעל מראש ב־LikeLink Radar · ${leadHe(row.surge.days)} לפני הזינוק · ${verified ? "מאומת בביטקוין" : "חותמת הזמן בדרך לבלוק ביטקוין"}`,
    en: `Locked in advance on LikeLink Radar · ${leadEn(row.surge.days)} before the surge · ${verified ? "verified in Bitcoin" : "timestamp on its way to a Bitcoin block"}`,
    url: certificateUrl(row.key),
  };
}

/** The certificate of a call sealed and still open: the day it was locked, its Bitcoin block, its grading day. */
export function sealCertificate(env, i, { anchors = [], board = null } = {}) {
  if (!env || !day(env.sealed)) return null;
  const btc = bitcoinOfDay(env.sealed, anchors, board);
  const key = `seal-${env.book}-${env.sealed}-${i}`;
  const book = TREND_BOOKS[env.book] || { he: "קביעה", en: "Call" };
  const tail = btc.state === "ANCHORED" ? { he: `מאומת בביטקוין, בלוק ${fmt(btc.height)}`, en: `verified in Bitcoin, block ${btc.height}` } : { he: "חותמת הזמן בדרך לבלוק ביטקוין", en: "timestamp on its way to a Bitcoin block" };
  return {
    key, kind: "SEALED", book: env.book, sealed: env.sealed, due: day(env.due), dayN: num(env.dayN), change: num(env.change), area: env.area || null, btc,
    he: `ננעל ב־LikeLink Radar ב־${dmy(env.sealed)} · ${tail.he}${day(env.due) ? ` · הציון בפומבי ב־${dmy(env.due)}` : ""}`,
    en: `Locked on LikeLink Radar on ${env.sealed} · ${tail.en}${day(env.due) ? ` · graded in public on ${env.due}` : ""}`,
    bookHe: book.he, bookEn: book.en,
    url: certificateUrl(key),
  };
}

export const certificateUrl = (key) => `${SITE}${LEDGER_PATH}?c=${encodeURIComponent(key)}#cert`;

/** The text a creator, a seller or a deals group pastes: the certificate line, what was measured, the link. */
export function shareText(cert, lang = "he") {
  if (!cert) return "";
  const he = lang !== "en";
  const lines = [he ? cert.he : cert.en];
  if (cert.kind === "HIT") {
    if (cert.title) lines.push(cert.title);
    if (Number.isFinite(cert.base) && Number.isFinite(cert.final)) lines.push(he ? `הזמנות בחנות ב־30 יום: ${fmt(cert.base)} ביום החתימה → ${fmt(cert.final)} ביום הציון (${signed(cert.growth)})` : `Store orders in 30 days: ${cert.base} on the seal day → ${cert.final} on the grading day (${cert.growth > 0 ? "+" : ""}${cert.growth}%)`);
    lines.push(he ? `נחתם ב־${dmy(cert.sealed)} · ההזמנות עברו את קו ההצלחה ב־${dmy(cert.surgeDay)}` : `Sealed ${cert.sealed} · orders crossed the hit line on ${cert.surgeDay}`);
  } else {
    lines.push(he ? `${cert.bookHe} · יום ${cert.dayN ?? "?"} מתוך 14` : `${cert.bookEn} · day ${cert.dayN ?? "?"} of 14`);
  }
  lines.push(he ? `ספר ההוכחות הפתוח: ${cert.url}` : `The open proof ledger: ${cert.url}`);
  return lines.join("\n");
}

export const whatsappUrl = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const telegramUrl = (url, text) => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;

// ───────────────────────────── The market's pulse today ─────────────────────────────

/** A concept's weekly pace from its own orders series: the newest reading against the one closest to 7 days earlier (3+ days apart). */
export function weeklyPace(series = []) {
  const pts = (Array.isArray(series) ? series : []).filter((p) => Array.isArray(p) && day(p[0]) && Number(p[1]) > 0).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const earlier = pts.filter((p) => { const g = daysBetween(p[0], last[0]); return g >= 3 && g <= 14; });
  if (!earlier.length) return null;
  const ref = earlier.reduce((best, p) => (Math.abs(daysBetween(p[0], last[0]) - 7) < Math.abs(daysBetween(best[0], last[0]) - 7) ? p : best));
  const span = daysBetween(ref[0], last[0]);
  return round1((Math.pow(Number(last[1]) / Number(ref[1]), 7 / span) - 1) * 100);
}

/** The area whose watched kinds accelerate fastest today: the median weekly pace of its kinds (2+ measured). */
export function fastestArea(concepts = []) {
  const groups = new Map();
  for (const c of Array.isArray(concepts) ? concepts : []) {
    const k = String(c?.kind || "");
    const p = weeklyPace(c?.series);
    if (!k || p === null) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : round1((s[s.length / 2 - 1] + s[s.length / 2]) / 2); };
  const rows = [...groups.entries()].filter(([, xs]) => xs.length >= 2).map(([k, xs]) => ({ key: k, he: KIND_HE[k] || k, en: KIND_EN[k] || k, medianWeekPct: med(xs), kinds: xs.length }));
  rows.sort((a, b) => b.medianWeekPct - a.medianWeekPct);
  return rows[0] || null;
}

/** Today's pulse, from the morning reading only; every field null when the board does not carry it. */
export function marketPulse(board = null, { locked = false } = {}) {
  if (!board) return null;
  const readAt = board.lastDaily || board.at || null;
  const readDay = readAt ? israelDay(Date.parse(readAt)) : null;
  const env = Array.isArray(board.envelopes) ? board.envelopes : [];
  const risersToday = Array.isArray(board.fresh?.risers) ? board.fresh.risers.filter((r) => !r.called || r.called === readDay || r.called === String(board.at || "").slice(0, 10)).length : null;
  const sealedToday = risersToday !== null ? risersToday : env.filter((e) => e.sealed === readDay || e.sealed === String(board.at || "").slice(0, 10)).length;
  const g = board.callGate || null;
  const p = board.prelaunch || null;
  const s = board.supply || null;
  const fastest = fastestArea(board.concepts);
  return {
    readAt, readDay,
    fastest, fastestLocked: !fastest && locked === true,
    flaggedToday: sealedToday,
    rising: g ? num(g.rising) : null, passed: g ? num(g.called) : null,
    keptOut: g ? { world: (num(g.world_known) ?? 0) + (num(g.world_spreading) ?? 0), israel: num(g.israel_arrived) ?? 0, saturated: (num(g.saturated) ?? 0) + (num(g.buzz) ?? 0), fading: num(g.fading) ?? 0, noise: num(g.noise) ?? 0 } : null,
    firstListings: p ? num(p.fresh) : null, stores: p ? num(p.stores) : null, areasRead: p ? num(p.read) : null,
    demandFaster: s ? num(s.under) : null, supplyMeasured: s ? num(s.measured) : null,
    kindsRead: num(board.scan?.concepts?.kept), worldCategories: num(board.scan?.world?.withData),
  };
}

// ───────────────────────────── Before everyone ─────────────────────────────

/** One plain line of why the radar flagged a new product early, from the facts printed on its card. */
export function whyLine(r, lang = "he") {
  const he = lang !== "en";
  const parts = [];
  if (r?.age?.state === "NEW" && day(r.age.firstDay) && Number.isFinite(r.age.firstOrders)) parts.push(he ? `נקרא לראשונה ב־${dm(r.age.firstDay)} עם ${fmt(r.age.firstOrders)} הזמנות` : `first read on ${r.age.firstDay} at ${r.age.firstOrders} orders`);
  if (Number.isFinite(r?.weekPct)) parts.push(he ? `קצב הזמנות ${signed(r.weekPct)} בשבוע` : `orders ${r.weekPct > 0 ? "+" : ""}${r.weekPct}% a week`);
  if (Number.isFinite(r?.known?.similar)) parts.push(he ? `${fmt(r.known.similar)} מודעות דומות בכל אליאקספרס` : `${r.known.similar} similar listings on all of AliExpress`);
  const w = r?.known?.world;
  if (w && Number(w.measured) > 0) parts.push(Number(w.searched) > 0 ? (he ? `מחפשים אותו ב־${w.searched} מתוך ${w.measured} מדינות` : `searched in ${w.searched} of ${w.measured} countries`) : (he ? `${w.measured} מדינות נבדקו, החיפוש עוד שקט` : `${w.measured} countries read, search still quiet`));
  return parts.slice(0, 3).join(" · ");
}

/**
 * The "before everyone" spotlight. A full board (members, the trial): today's new products starting to run,
 * each with its own facts. A locked board: the same calls as sealed envelopes — sealed day, shop area, weekly
 * pace and how far orders moved since the seal — never the product before its grading day.
 */
export function spotlight(board = null, lang = "he", { locked = false } = {}) {
  if (!board) return { mode: "EMPTY", items: [] };
  const risers = Array.isArray(board.fresh?.risers) ? board.fresh.risers : null;
  if (risers && !locked) {
    return {
      mode: "OPEN",
      items: risers.slice(0, 8).map((r) => ({
        id: r.id, title: r.title, image: r.image, buy: r.buy, check: r.check, called: r.called, due: r.due,
        weekPct: num(r.weekPct), orders: num(r.orders), similar: num(r.known?.similar), why: whyLine(r, lang),
      })),
    };
  }
  const env = (Array.isArray(board.envelopes) ? board.envelopes : []).filter((e) => e.book === "fresh" || e.book === "early" || e.book === "kinds");
  return {
    mode: "SEALED",
    items: env.slice(0, 8).map((e, i) => ({
      key: `seal-${e.book}-${e.sealed}-${i}`, book: e.book, sealed: e.sealed, due: e.due, dayN: num(e.dayN), change: num(e.change), pace: num(e.pace),
      area: e.area || null, areaHe: e.area ? KIND_HE[e.area] || null : null, similar: num(e.similar), countries: num(e.countries), measured: num(e.measured),
    })),
  };
}

// ───────────────────────────── The rest of the record ─────────────────────────────

/** The Brier score of always saying the base rate (the reference a calibrated chance has to beat). */
export const constantBrier = (baseRatePct) => (Number.isFinite(Number(baseRatePct)) ? Math.round((Number(baseRatePct) / 100) * (1 - Number(baseRatePct) / 100) * 1000) / 1000 : null);

/** The other graded books, each by its own definition and its own record (radarCore.js recordView's numbers). */
export function otherRecords(board = null) {
  if (!board) return [];
  const out = [];
  const p = board.promise;
  for (const c of Array.isArray(p?.coverage) ? p.coverage : []) {
    if (!(c?.n > 0)) continue;
    out.push({ id: `range-${c.h}-${c.level}`, kind: "range", h: c.h, level: c.level, n: c.n, held: c.held, rate: num(c.rate), atLevel: num(c.rate) !== null && c.rate >= c.level });
  }
  for (const c of Array.isArray(p?.chance) ? p.chance : []) {
    if (!(c?.n > 0) || num(c.brier) === null) continue;
    out.push({ id: `chance-${c.h}`, kind: "chance", h: c.h, line: c.line, n: c.n, hits: c.hits, brier: c.brier, baseRate: num(c.baseRate), constant: constantBrier(c.baseRate) });
  }
  for (const c of Array.isArray(board.window?.record) ? board.window.record : []) {
    if (!(c?.n > 0) || num(c.brier) === null) continue;
    out.push({ id: `window-${c.h}`, kind: "window", h: c.h, n: c.n, hits: c.hits, brier: c.brier, baseRate: num(c.baseRate), constant: constantBrier(c.baseRate) });
  }
  for (const h of Array.isArray(board.versus?.horizons) ? board.versus.horizons : []) {
    const r = h?.radar?.of ? h.radar : h?.pick;
    if (!(r?.of > 0)) continue;
    out.push({ id: `versus-${h.h}`, kind: "versus", h: h.h, days: num(h.days), radar: { hits: r.hits, of: r.of }, rank: { hits: h.rank?.hits ?? 0, of: h.rank?.of ?? 0 }, random: { hits: h.random?.hits ?? 0, of: h.random?.of ?? 0 } });
  }
  return out;
}

/** V2's public pulse, only what it says: sealed days, the newest day's claims, the chain, Bitcoin proofs, the first grade. */
export function v2Status(p = null) {
  if (!p || typeof p !== "object" || !(Number(p.sealedDays) >= 0)) return null;
  const l = p.latest || {};
  return { sealedDays: Number(p.sealedDays), first: day(p.first), latest: day(l.d), claims: num(l.claims), lock: l.lock === "LOCK" || l.lock === "NO_LOCK" ? l.lock : null, chainOk: p.chainOk === true, tampered: num(p.tampered), bitcoin: num(l.bitcoin), graded: p.graded === true, nextGrade: day(p.nextGrade) };
}

// ───────────────────────────── The page's words ─────────────────────────────

export const COPY = Object.freeze({
  kicker: { he: "LikeLink Radar · הסטנדרט הפתוח", en: "LikeLink Radar · The open standard" },
  title: { he: "ספר ההוכחות הפתוח", en: "The Open Proof Ledger" },
  lead: { he: "כל קביעה של הרדאר נחתמת מראש, נעגנת בבלוק ביטקוין ומקבלת ציון בפומבי, כולל הטעויות. כל מספר בעמוד מחושב מהרשומות החתומות עצמן.", en: "Every radar call is sealed in advance, anchored in a Bitcoin block and graded in public, misses included. Every number on this page is computed from the sealed records themselves." },
  pulse: { he: "דופק השוק היום", en: "The market's pulse today" },
  before: { he: "לפני כולם", en: "Before everyone" },
  beforeLead: { he: "מוצרים חדשים שהרדאר חתם היום ובימים האחרונים: קטנים, בקצב עלייה, עם מעט מודעות דומות בעולם.", en: "New products the radar sealed today and in recent days: small, rising, with few similar listings worldwide." },
  sealedLead: { he: "התוכן של כל קביעה נפתח לכולם ביום הציון שלה. עד אז מוצגים יום החתימה, התחום, הקצב והשינוי בהזמנות מאז החתימה.", en: "Each call's content opens to everyone on its grading day. Until then: the seal day, the shop area, the pace and the change in orders since the seal." },
  rate: { he: "אחוז פגיעה מאומת", en: "Verified hit rate" },
  rolling: { he: "30 הימים האחרונים", en: "Last 30 days" },
  allTime: { he: "מאז ההתחלה", en: "All time" },
  lead2: { he: "זמן הקדמה ממוצע", en: "Average lead time" },
  leadHow: { he: "מיום החתימה ועד הקריאה היומית שבה ההזמנות בחנות עברו את קו ההצלחה של הקביעה", en: "From the seal day to the daily reading on which the store's orders crossed the call's hit line" },
  btc: { he: "ימים עגונים בביטקוין", en: "Days anchored in Bitcoin" },
  log: { he: "יומן הקביעות שקיבלו ציון", en: "Every graded call" },
  certs: { he: "תעודות חתימה", en: "Seal certificates" },
  share: { he: "שיתוף תעודת הוכחה", en: "Share the proof certificate" },
  copy: { he: "העתקת הטקסט", en: "Copy the text" },
  copied: { he: "הועתק", en: "Copied" },
  image: { he: "שמירת התעודה כתמונה", en: "Save the certificate as an image" },
  verify: { he: "בדיקה עצמאית בביטקוין", en: "Independent Bitcoin check" },
  others: { he: "מה עוד כבר קיבל ציון", en: "What else is already graded" },
  v2: { he: "רדאר V2", en: "Radar V2" },
  method: { he: "איך כל מספר מחושב", en: "How every number is computed" },
});

/** Every Hebrew word the page prints from this module, for the language test. */
export function allHebrew() {
  const out = [];
  for (const v of Object.values(COPY)) out.push(v.he);
  for (const b of Object.values(TREND_BOOKS)) out.push(b.he, b.ruleHe);
  out.push(...Object.values(KIND_HE));
  return out;
}
