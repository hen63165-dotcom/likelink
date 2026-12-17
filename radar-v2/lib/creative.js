// 🎬 Radar V2's creative factory, the pure core (the owner, 29.11: "a creative factory at the level of the world's
// top creators, zero dead days, approval-gated auto-publish, versioned templates that evolve on real results").
// One package a day, built only from public, verified records: a 9:16 reel script (a voice line and a big caption
// per scene), a carousel of six 1080×1350 slides and short posts per channel. Every text comes from a versioned
// template; the governed loop (radar-v2/edge/evolve.js) promotes a version only when it wins on the real funnel and
// rolls it back when it falls. Before a package reaches her approval queue the QA gate below checks every word:
// Hebrew direction, no hype, no leak, every number and date traceable to the facts, the SHA-256 shown is the
// verified root, no link or UTM in a post's body, the trigger word last, each channel's length.
// Never in a package: how a forecast is made (a weight, a threshold, a source), an open call's name, a secret.
// Pure: no I/O, no node module; the renderer (scripts/radar-v2/creative.mjs) and the function both import it.

export const SITE = "https://likelink2.vercel.app";
export const CREATIVE = Object.freeze({
  version: 2, // 2 (29.11): the 80/20 order — what is at stake first, the Bitcoin seal last; three formats (live, receipt, trap)
  trigger: "רדאר",
  minSec: 9,
  maxSec: 20,
  slides: 6,
  // The pre-registered 30-morning blind test of the existing radar (CLAUDE.md, the owner's plan).
  test: Object.freeze({ start: "2026-11-29", end: "2026-12-28", mornings: 30 }),
  voiceLabel: "קריינות: קול ממוחשב",
  // The owner's Telegram channel (29.11: "bring people to Telegram without my posting by hand"): every package's DM
  // carries it after the verification page, so each "רדאר" comment also brings a reader to the channel.
  telegram: "https://t.me/likelink_deals",
  hashtags: Object.freeze(["#רדאר", "#טרנדים", "#אליאקספרס", "#יזמות", "#ביטקוין"]),
});

/** The clean counted link's channel codes (likelink2.vercel.app/l/<post>.<code>). */
export const CHANNEL_CODES = Object.freeze({ ig: "instagram", tt: "tiktok", yt: "youtube", tg: "telegram", bs: "bluesky", ma: "mastodon", th: "threads", fb: "facebook", wa: "whatsapp" });
const CODE_OF = Object.freeze(Object.fromEntries(Object.entries(CHANNEL_CODES).map(([k, v]) => [v, k])));
/** Each channel's own length limit (characters). */
export const LIMITS = Object.freeze({ bluesky: 300, threads: 500, mastodon: 500, telegram: 1024, facebook: 900, whatsapp: 900, instagram: 2200, tiktok: 2200 });
/** The three kinds and the angle each is learned under in v2_growth_posts. */
export const KINDS = Object.freeze({ reel: "cr_reel", carousel: "cr_carousel", post: "cr_post" });
const SUFFIX = Object.freeze({ reel: "r", carousel: "c", post: "p" });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HEX64 = /^[0-9a-f]{64}$/;
/** "2026-11-28" → "28.11" (how she reads a date). */
export const dm = (d) => (DAY.test(String(d || "")) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");
/** 977779 → "977,779" (the comma groups are stripped again by the numbers check). */
export const num = (n) => Number(n).toLocaleString("en-US");
const dayNum = (d) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
const plusDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const packageId = (d) => `cr-${String(d).replace(/-/g, "")}`;
export const postId = (id, kind) => `${id}-${SUFFIX[kind]}`;
/** The clean link a person sees only in a DM, a bio or a pinned comment: no query string, no UTM. */
export const cleanLink = (id, kind, channel) => `${SITE}/l/${postId(id, kind)}.${CODE_OF[channel] || channel}`;
/** Reads a clean link's last part back: { post, channel } or null. */
export function parseCleanSlug(slug) {
  const m = /^(cr-\d{8}-[rcp])\.([a-z]{2})$/.exec(String(slug || ""));
  return m && CHANNEL_CODES[m[2]] ? { post: m[1], channel: CHANNEL_CODES[m[2]] } : null;
}

/** Israel's quiet hours: Saturday, and Friday from 15:00 (the same rule as feed.js quietNow; a test keeps them equal). */
export function quietIsrael(now = Date.now()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
  const wd = parts.find((p) => p.type === "weekday")?.value;
  const h = Number(parts.find((p) => p.type === "hour")?.value);
  return wd === "Sat" || (wd === "Fri" && h >= 15);
}

/* ---------------------------------------------------------------------------------------------- the facts */

/**
 * The day's facts, only from public records that were verified before this call (`verified`: what the renderer
 * recomputed — the root from its books, the signature with the pinned key, the V2 chain from its own hashes).
 * `pulse`: V2's public pulse; `board`: the existing radar's public board. Returns null when nothing verified exists.
 */
export function creativeFacts({ pulse = null, board = null, today, verified = {} } = {}) {
  if (!DAY.test(String(today || ""))) return null;
  const facts = { today, subject: null, anchor: null, open: null, graded: null, test: null };
  const l2 = pulse?.latest;
  // V2 first: a locked day whose whole chain recomputed (never a day after today).
  // A subject names its system (the existing radar, or Radar V2) so a reader never takes one for the other (29.11: a
  // reel said "the radar locked 13 books" from the existing radar's ledger while V2 had sealed nothing yet).
  if (verified.v2 === true && pulse?.chainOk === true && Number(pulse?.sealedDays) > 0 && l2 && DAY.test(String(l2.d)) && l2.d <= today && l2.lock === "LOCK" && HEX64.test(String(l2.root || "")) && Number(l2.claims) > 0) {
    facts.subject = { system: "V2", name: "רדאר V2", d: l2.d, root: l2.root, n: Number(l2.claims), unit: "תחזיות", signed: Boolean(l2.signed), verified: true };
    if (Number(pulse.unbrokenDays) > 0) facts.lockedDays = Number(pulse.unbrokenDays);
  } else {
    const L = board?.ledger;
    if (verified.v1Root === true && verified.v1Sig === true && L && DAY.test(String(L.d)) && L.d <= today && HEX64.test(String(L.sha256 || "")) && Number(L.count) > 0) {
      facts.subject = { system: "V1", name: "הרדאר", d: L.d, root: L.sha256, n: Number(L.count), unit: "נעילות מאומתות", signed: true, verified: true };
      const days = Number(board?.anchors?.days);
      if (Number.isInteger(days) && days > 0) facts.lockedDays = days;
    }
  }
  if (!facts.subject) return null;
  const a = Array.isArray(board?.anchors?.list) ? board.anchors.list.find((x) => DAY.test(String(x?.d)) && x.d <= today && Number.isInteger(Number(x?.height)) && Number(x.height) > 0) : null;
  if (a && verified.anchor === true) facts.anchor = { d: a.d, height: Number(a.height) };
  // The existing radar's own record (public behind the lock too): calls still open and the first due day; graded counts.
  const books = [board?.record, board?.fresh?.record].filter((r) => r && typeof r === "object");
  const pending = books.reduce((s, r) => s + (Number(r.pending) || 0), 0);
  const dues = books.map((r) => r.nextDue).filter((d) => DAY.test(String(d || "")) && d > today).sort();
  if (pending > 0 && dues.length) {
    facts.open = { pending, due: dues[0], inDays: Math.max(0, dayNum(dues[0]) - dayNum(today)) };
    const products = Number(board?.fresh?.record?.pending) || 0;
    const trends = Number(board?.record?.pending) || 0;
    if (products + trends === pending && products > 0 && trends > 0) Object.assign(facts.open, { products, trends });
  }
  // V2's own open claims, once V2 has sealed (they replace the existing radar's: one system per package).
  if (facts.subject.system === "V2" && DAY.test(String(pulse?.nextGrade || "")) && pulse.nextGrade > today) facts.open = { pending: Number(l2.claims), due: pulse.nextGrade, inDays: dayNum(pulse.nextGrade) - dayNum(today) };
  // A graded V2 claim, used only when its offline proof bundle verified on the runner (verified.hit / verified.trap).
  for (const k of ["hit", "trap"]) {
    const x = verified[k];
    if (x && x.ok === true && DAY.test(String(x.d)) && x.d < today && Number.isFinite(Number(x.pct)) && Number.isInteger(Number(x.h))) facts[k] = { d: x.d, h: Number(x.h), pct: Math.round(Number(x.pct)), line: Number(x.line) || null, graded: x.graded, ...(x.gold === true ? { gold: true } : {}), ...measuredOf(x) };
  }
  // V2's trap warnings sealed on its newest day (a count, the seal day and the first check day: never a product
  // before its reveal) and the day of the week in Israel (the warning package runs on Sundays and Wednesdays).
  if (facts.subject.system === "V2" && Number(l2?.traps) > 0) facts.trapsOpen = { n: Number(l2.traps), d: l2.d, due: plusDays(l2.d, 3) };
  facts.weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const graded = books.reduce((s, r) => s + (Number(r.graded) || 0), 0);
  const hits = books.reduce((s, r) => s + (Number(r.hits) || 0), 0);
  if (graded > 0) facts.graded = { graded, hits, misses: Math.max(0, graded - hits) };
  const t = CREATIVE.test;
  if (today >= t.start && today <= t.end) facts.test = { morning: dayNum(today) - dayNum(t.start) + 1, of: t.mornings };
  return facts;
}

/** A graded claim's measured counter, its sheet and its public proof (15.12, the owner: a package about one product
 *  says what was measured, from what to what, over which window, the whole sheet's result beside the ranking's under
 *  the same conditions, and the proof of that product). Kept only when every part is there and consistent. */
function measuredOf(x) {
  const base = Number(x?.base);
  const final = Number(x?.final);
  const sh = x?.sheet;
  const okN = (n) => Number.isInteger(n) && n >= 0;
  if (!(base > 0) || !(final >= 0) || !sh || !okN(sh.v2?.hits) || !okN(sh.v2?.closed) || !okN(sh.rank?.hits) || !okN(sh.rank?.closed) || !(sh.v2.closed > 0) || !(sh.rank.closed > 0)) return {};
  if (!/^https:\/\/[a-z0-9.-]+\/proof\/grade-\d{8}-h\d+$/.test(String(x.proofPage || "")) || !/^https:\/\/[a-z0-9.-]+\/api\/v2\/proof\/\d{4}-\d{2}-\d{2}\/\d+$/.test(String(x.bundle || ""))) return {};
  if (Math.abs(((final - base) / base) * 100 - Number(x.pct)) > 1) return {};
  return { base, final, window: 30, sheet: { v2: { hits: sh.v2.hits, closed: sh.v2.closed }, rank: { hits: sh.rank.hits, closed: sh.rank.closed } }, proofPage: x.proofPage, bundle: x.bundle, leaf: Number.isInteger(Number(x.leaf)) ? Number(x.leaf) : null };
}

/** The system's own name is a name, never a number the package says ("רדאר V2", like "SHA-256"): 2.12, a live V2
 *  package was refused for the 2 of its name on every day no fact happened to equal 2. */
const SYSTEM_NAME = /רדאר V2/g;

/** Every number and date a package may say, from the facts (the QA gate's whitelist). */
export function factWhitelist(f) {
  const numbers = new Set(["256"]);
  const past = new Set();
  const due = new Set();
  const addN = (n) => { if (Number.isFinite(Number(n))) numbers.add(String(Math.round(Number(n)))); };
  if (f?.subject) { addN(f.subject.n); past.add(dm(f.subject.d)); }
  if (f?.anchor) { addN(f.anchor.height); past.add(dm(f.anchor.d)); }
  if (f?.open) { addN(f.open.pending); due.add(dm(f.open.due)); }
  if (f?.graded) { addN(f.graded.graded); addN(f.graded.hits); addN(f.graded.misses); }
  if (f?.test) { addN(f.test.morning); addN(f.test.of); }
  if (f?.open) { addN(f.open.inDays); addN(f.open.products); addN(f.open.trends); }
  if (f?.lockedDays) addN(f.lockedDays);
  for (const k of ["hit", "trap"]) if (f?.[k]) { addN(Math.abs(f[k].pct)); addN(f[k].h); addN(f[k].line); past.add(dm(f[k].d)); if (DAY.test(String(f[k].graded || ""))) past.add(dm(f[k].graded)); }
  if (f?.hit?.sheet) { addN(f.hit.base); addN(f.hit.final); addN(f.hit.window); for (const c of ["v2", "rank"]) { addN(f.hit.sheet[c].hits); addN(f.hit.sheet[c].closed); } }
  if (f?.trapsOpen) { addN(f.trapsOpen.n); past.add(dm(f.trapsOpen.d)); due.add(dm(f.trapsOpen.due)); }
  if (f?.today) past.add(dm(f.today));
  return { numbers, past, due };
}

/* ---------------------------------------------------------------------------------------------- the templates */

const short = (root) => `${root.slice(0, 8)}…${root.slice(-4)}`;
const lockLine = (s) => `${dm(s.d)}: הרדאר נעל ${s.n} ${s.unit} לפני שהשוק זז.`;
function marketLines(f) {
  if (f.graded) {
    return {
      caption: `${f.graded.hits} פגיעות · ${f.graded.misses} החטאות\nמתוך ${f.graded.graded}`,
      say: `${f.graded.hits} פגיעות, ${f.graded.misses} החטאות, הכל נשאר בספר.`,
      post: `עד היום נבדקו ${f.graded.graded}: ${f.graded.hits} פגיעות, ${f.graded.misses} החטאות. ההחטאות נשארות בספר.`,
    };
  }
  if (f.open) {
    return {
      caption: `${f.open.pending} תחזיות פתוחות\nהציון הראשון ב־${dm(f.open.due)}`,
      say: `${f.open.pending} תחזיות פתוחות, הציון הראשון ב־${dm(f.open.due)}.`,
      post: `${f.open.pending} תחזיות עדיין פתוחות. הציון הראשון ב־${dm(f.open.due)}, גם אם זו החטאה.`,
    };
  }
  return { caption: "כל תחזית מקבלת ציון\nגם כשהיא מחטיאה", say: "כל תחזית מקבלת ציון בפומבי, גם כשהיא מחטיאה.", post: "כל תחזית מקבלת ציון בפומבי, גם כשהיא מחטיאה." };
}
const anchorScene = (f) => (f.anchor
  ? { key: "anchor", caption: `עוגן בביטקוין\nבלוק ${num(f.anchor.height)}`, say: f.anchor.d < f.subject.d ? "והספר הקודם כבר עוגן בביטקוין." : "והספר כבר עוגן בביטקוין." }
  : { key: "sign", caption: "חתום במפתח\nשל הרדאר", say: "והיום חתום במפתח של הרדאר." });
const proofScene = (f) => ({ key: "proof", caption: "טביעת אצבע SHA-256", mono: short(f.subject.root), say: "שינוי של אות אחת משנה הכל." });
const ctaScene = () => ({ key: "cta", caption: `כתבו "${CREATIVE.trigger}"\nונשלח לכם את דף האימות`, say: "כתבו רדאר, ושלחו למי שבודק לבד." });

/* ------------------------------------------------- version 2: the 80/20 order and three formats (29.11) */
// The owner, 29.11: never open on SHA-256, a block number or a count of books. The first 80% says what is at stake
// for the viewer — the products and trends locked before the market moves, the day the envelope opens (misses
// included), a product that took off after it was locked, a hyped product marked as a trap — and only the last 20%
// lands the Bitcoin seal as the proof nobody can fake. Three formats, each eligible only when its facts exist:
//   live     an open, sealed forecast set and the day it opens (format A, "הימור חי")
//   receipt  a graded claim that hit, its measured rise, and the seal that preceded it (format B, "הקבלה מהביטקוין")
//   trap     a graded trap warning that held: the product stayed under its line (format C, "אזהרת מלכודת")
// A date never shares a line with another number; every caption line has at least two words.
export const FORMATS = Object.freeze({
  live: (f) => Boolean(f?.open?.pending && f.open.due),
  receipt: (f) => Boolean(f?.hit && f.hit.pct > 0 && f.hit.sheet && f.hit.proofPage),
  trap: (f) => Boolean(f?.trap),
  // format D, "אזהרת מלכודת חתומה" (29.11): twice a week (Sunday and Wednesday, Israel), the count of trap warnings V2
  // sealed on its newest day, the day it sealed them and the first day they are checked; never which products.
  trapwarn: (f) => Boolean(f?.subject?.system === "V2" && f?.trapsOpen?.n > 0 && TRAPWARN_DAYS.includes(f.weekday)),
});
export const TRAPWARN_DAYS = Object.freeze([0, 3]);

/**
 * The format the day's facts call for before the bandit chooses (the owner, 29.11: a receipt the moment a forecast or a
 * trap warning is graded, a sealed trap warning twice a week): a hit graded in the last two days, then a trap that held
 * in the last two days, then the warning day, else null (the bandit's choice among what is eligible).
 */
export function forcedFormat(f) {
  const fresh = (x) => x && DAY.test(String(x.graded || "")) && dayNum(f.today) - dayNum(x.graded) <= 2;
  if (FORMATS.receipt(f) && fresh(f.hit)) return "receipt";
  if (FORMATS.trap(f) && fresh(f.trap)) return "trap";
  if (FORMATS.trapwarn(f)) return "trapwarn";
  return null;
}
const whatLocked = (f) => (f.open?.products && f.open?.trends ? `${f.open.products} מוצרים חדשים ו־${f.open.trends} טרנדים` : `${f.open.pending} תחזיות`);
const sealScene = (f) => ({
  key: "seal",
  caption: f.anchor ? `חתום ומעוגן בביטקוין\nבלוק ${num(f.anchor.height)}` : `חתום במפתח\nשל ${f.subject.name}`,
  mono: short(f.subject.root),
  say: f.anchor ? "הכל חתום בביטקוין, ואי אפשר לשנות בדיעבד." : "הכל חתום במפתח, ואי אפשר לשנות בדיעבד.",
  visual: "stamp",
});
const ctaV2 = () => ({ key: "cta", caption: `כתבו "${CREATIVE.trigger}"\nונשלח לכם את דף האימות`, say: "כתבו רדאר, ושלחו למי שמזמין מלאי.", visual: "cta" });
const REEL_V2 = [
  Object.freeze({
    id: "reel.live@1", retired: "2026-12-01", hook: "stake", format: "live",
    scenes: (f) => [
      { key: "hook", caption: "לפני שמזמינים מלאי\nבודקים מי צדק מראש", say: "לפני שמזמינים מלאי, בודקים מראש.", visual: "question" },
      { key: "stake", caption: `${f.open.pending} תחזיות נעולות\nעל מוצרים וטרנדים`, say: `${f.subject.name} נעל ${f.open.pending} תחזיות, לפני שהשוק זז.`, visual: "envelope" },
      { key: "open", caption: `המעטפה נפתחת ב־${dm(f.open.due)}\nגם אם זו החטאה`, say: `ב־${dm(f.open.due)} פותחים, גם את הטעויות.`, visual: "blur", countdown: f.open.inDays },
      sealScene(f),
      ctaV2(),
    ],
  }),
  Object.freeze({
    id: "reel.receipt@1", retired: "2026-12-01", hook: "result", format: "receipt",
    scenes: (f) => [
      { key: "hook", caption: `מוצר אחד זינק\nב־${f.hit.pct}% אחרי הנעילה`, say: `מוצר אחד זינק ב־${f.hit.pct} אחוז, אחרי הנעילה.`, visual: "curve" },
      { key: "when", caption: `ננעל ב־${dm(f.hit.d)}\nלפני שהשוק זז`, say: `הוא ננעל ב־${dm(f.hit.d)}, לפני כולם.`, visual: "envelope" },
      { key: "graded", caption: `הציון אחרי ${f.hit.h} ימים\nבאותו כלל לכולם`, say: `הציון אחרי ${f.hit.h} ימים, באותו כלל לכולם.`, visual: "curve" },
      sealScene(f),
      ctaV2(),
    ],
  }),
  Object.freeze({
    id: "reel.trap@1", hook: "warning", format: "trap",
    scenes: (f) => [
      { key: "hook", caption: "מוצר שנראה חם\nוהרדאר סימן כמלכודת", say: "מוצר שנראה חם, והרדאר סימן כמלכודת.", visual: "trap" },
      { key: "result", caption: `הוא נשאר מתחת לקו\nשל ${f.trap.line}% עלייה`, say: `הוא נשאר מתחת לקו של ${f.trap.line} אחוז.`, visual: "curve" },
      { key: "money", caption: "הכסף נשאר בכיס\nבמקום מלאי על המדף", say: "הכסף נשאר בכיס, במקום מלאי על המדף.", visual: "trap" },
      sealScene(f),
      ctaV2(),
    ],
  }),
  Object.freeze({
    id: "reel.trapwarn@1", hook: "warning", format: "trapwarn",
    scenes: (f) => [
      { key: "hook", caption: `${f.trapsOpen.n} מוצרים נראים חמים\nוהרדאר סימן אותם כמלכודת`, say: `${f.trapsOpen.n} מוצרים חמים, מסומנים כמלכודת.`, visual: "trap" },
      { key: "money", caption: "מלאי שמוזמן עכשיו\nעלול להישאר על המדף", say: "מלאי כזה עלול להישאר על המדף.", visual: "trap" },
      { key: "when", caption: `האזהרה ננעלה ב־${dm(f.trapsOpen.d)}\nהבדיקה הראשונה ב־${dm(f.trapsOpen.due)}`, say: `הבדיקה הראשונה ב־${dm(f.trapsOpen.due)}, גם אם הרדאר טועה.`, visual: "envelope" },
      sealScene(f),
      ctaV2(),
    ],
  }),
];
const CAROUSEL_V2 = [
  Object.freeze({
    id: "carousel.live@1", retired: "2026-12-01", hook: "stake", format: "live",
    slides: (f) => [
      { key: "hook", title: "מה יימכר בשבוע הבא?\nאת זה בודקים מראש", body: "נעול לפני שהשוק זז, ונבדק באותו כלל לכולם.", visual: "question" },
      { key: "stake", title: `${f.open.pending} תחזיות נעולות`, body: `${f.subject.name} נעל ${whatLocked(f)}. התוכן סגור עד יום הבדיקה.`, visual: "envelope" },
      { key: "open", title: `המעטפה נפתחת ב־${dm(f.open.due)}`, body: "גם אם זו החטאה, היא תתפרסם באותו מקום, ליד הפגיעות.", visual: "blur" },
      { key: "money", title: "למה זה חשוב למי שמוכר", body: "מלאי שהוזמן אחרי שכולם כבר יודעים נשאר על המדף.", visual: "question" },
      { key: "seal", title: f.anchor ? "חתום ומעוגן בביטקוין" : "חתום במפתח של הרדאר", mono: short(f.subject.root), body: f.anchor ? `שינוי של אות אחת משנה את כל החתימה. היום הקודם כבר בתוך בלוק ${num(f.anchor.height)}.` : "שינוי של אות אחת משנה את כל החתימה.", visual: "stamp" },
      { key: "cta", title: `כתבו "${CREATIVE.trigger}" בתגובות`, body: "ונשלח לכם את דף האימות. שתפו עם מי שמזמין מלאי.", visual: "cta" },
    ],
  }),
  Object.freeze({
    id: "carousel.receipt@1", retired: "2026-12-01", hook: "result", format: "receipt",
    slides: (f) => [
      { key: "hook", title: `מוצר אחד זינק ב־${f.hit.pct}%\nאחרי שנעלנו אותו`, body: "הקבלה נחתמה לפני שהשוק זז.", visual: "curve" },
      { key: "when", title: `ננעל ב־${dm(f.hit.d)}`, body: "השורה שלו נכנסה לעץ החתום של אותו בוקר.", visual: "envelope" },
      { key: "graded", title: `הציון אחרי ${f.hit.h} ימים`, body: "באותו כלל של הדירוג הפשוט וההגרלה, באותם ימים.", visual: "curve" },
      { key: "alone", title: "תחזית אחת מוכחת לבד", body: "אפשר להוריד את ההוכחה שלה בלי לפתוח אף תחזית אחרת.", visual: "envelope" },
      { key: "seal", title: f.anchor ? "חתום ומעוגן בביטקוין" : "חתום במפתח של הרדאר", mono: short(f.subject.root), body: "שינוי של אות אחת משנה את כל החתימה.", visual: "stamp" },
      { key: "cta", title: `כתבו "${CREATIVE.trigger}" בתגובות`, body: "ונשלח לכם את דף האימות וקובץ ההוכחה.", visual: "cta" },
    ],
  }),
  Object.freeze({
    id: "carousel.trap@1", retired: "2026-12-01", hook: "warning", format: "trap",
    slides: (f) => [
      { key: "hook", title: "מוצר שנראה חם\nוהרדאר סימן כמלכודת", body: "האזהרה ננעלה מראש, כמו כל תחזית.", visual: "trap" },
      { key: "when", title: `ננעל ב־${dm(f.trap.d)}`, body: "לפני שמישהו הזמין מלאי.", visual: "envelope" },
      { key: "result", title: `הוא נשאר מתחת לקו של ${f.trap.line}%`, body: `הבדיקה נעשתה אחרי ${f.trap.h} ימים, באותו כלל לכולם.`, visual: "curve" },
      { key: "money", title: "הכסף נשאר בכיס", body: "במקום מלאי תקוע על המדף.", visual: "trap" },
      { key: "seal", title: f.anchor ? "חתום ומעוגן בביטקוין" : "חתום במפתח של הרדאר", mono: short(f.subject.root), body: "שינוי של אות אחת משנה את כל החתימה.", visual: "stamp" },
      { key: "cta", title: `כתבו "${CREATIVE.trigger}" בתגובות`, body: "ונשלח לכם את דף האימות. שתפו עם מי שמזמין מלאי.", visual: "cta" },
    ],
  }),
  Object.freeze({
    id: "carousel.trapwarn@1", hook: "warning", format: "trapwarn",
    slides: (f) => [
      { key: "hook", title: `${f.trapsOpen.n} מוצרים נראים חמים\nוהרדאר סימן אותם כמלכודת`, body: "האזהרה ננעלה מראש, כמו כל תחזית.", visual: "trap" },
      { key: "money", title: "למה זה חשוב למי שמוכר", body: "מלאי שמוזמן כשכולם כבר מדברים על מוצר עלול להישאר על המדף.", visual: "question" },
      { key: "when", title: `ננעלה ב־${dm(f.trapsOpen.d)}`, body: "שמות המוצרים במעטפה, עד יום הבדיקה.", visual: "envelope" },
      { key: "check", title: `הבדיקה הראשונה ב־${dm(f.trapsOpen.due)}`, body: "באותו כלל לכולם. גם אם הרדאר טועה, הציון יתפרסם באותו מקום.", visual: "blur" },
      { key: "seal", title: f.anchor ? "חתום ומעוגן בביטקוין" : "חתום במפתח של הרדאר", mono: short(f.subject.root), body: "שינוי של אות אחת משנה את כל החתימה.", visual: "stamp" },
      { key: "cta", title: `כתבו "${CREATIVE.trigger}" בתגובות`, body: "ונשלח לכם את דף האימות. שתפו עם מי שמזמין מלאי.", visual: "cta" },
    ],
  }),
];
const POST_V2 = [
  Object.freeze({
    id: "post.live@1", retired: "2026-12-01", hook: "stake", format: "live",
    lines: (f) => ["מה יימכר בשבוע הבא? את זה נועלים מראש ובודקים בפומבי.", `${f.subject.name} נעל ${whatLocked(f)}, לפני שהשוק זז.`, `המעטפה הראשונה נפתחת ב־${dm(f.open.due)}, גם אם זו החטאה.`, f.anchor ? `הכל חתום ומעוגן בביטקוין, בבלוק ${num(f.anchor.height)}.` : "הכל חתום במפתח של הרדאר.", triggerLine()],
  }),
  Object.freeze({
    id: "post.receipt@1", retired: "2026-12-01", hook: "result", format: "receipt",
    lines: (f) => [`מוצר אחד זינק ב־${f.hit.pct}% אחרי שהרדאר נעל אותו.`, `התחזית ננעלה ב־${dm(f.hit.d)}, לפני שהשוק זז.`, `הציון ניתן אחרי ${f.hit.h} ימים, באותו כלל לכולם.`, f.anchor ? "הקבלה חתומה ומעוגנת בביטקוין." : "הקבלה חתומה במפתח של הרדאר.", triggerLine()],
  }),
  Object.freeze({
    id: "post.trap@1", retired: "2026-12-01", hook: "warning", format: "trap",
    lines: (f) => ["מוצר שנראה חם, והרדאר סימן אותו מראש כמלכודת.", `הוא נשאר מתחת לקו של ${f.trap.line}% עלייה.`, `האזהרה ננעלה ב־${dm(f.trap.d)}, לפני שמישהו הזמין מלאי.`, f.anchor ? "האזהרה חתומה ומעוגנת בביטקוין." : "האזהרה חתומה במפתח של הרדאר.", triggerLine()],
  }),
  Object.freeze({
    id: "post.trapwarn@1", hook: "warning", format: "trapwarn",
    lines: (f) => [`${f.trapsOpen.n} מוצרים נראים חמים עכשיו, והרדאר סימן אותם מראש כמלכודת.`, "מלאי שמוזמן כשכולם כבר מדברים על מוצר עלול להישאר על המדף.", `האזהרה ננעלה ב־${dm(f.trapsOpen.d)}, והבדיקה הראשונה ב־${dm(f.trapsOpen.due)}, גם אם הרדאר טועה.`, f.anchor ? "האזהרה חתומה ומעוגנת בביטקוין." : "האזהרה חתומה במפתח של הרדאר.", triggerLine()],
  }),
];
const triggerLine = () => `כתבו "${CREATIVE.trigger}" ונשלח לכם את דף האימות.`;

/* ---------------------------------------------- version 2 of the lead-free wording (1.12) */
// 1.12, an audit of the radar's own records: the race against Google's search had the radar first on 0 of 9 sealed
// calls, the news on 0, the open blog feeds on 0. "Before the market moves", "before everyone" and "before anyone
// ordered stock" are timing claims those records do not show yet, so these versions say what the seal proves — locked
// in advance, before its grading day — and the timing is left to the grade. The @1 versions are retired, never edited.
const LEAD_FREE = Object.freeze({
  reel: [
    Object.freeze({
      id: "reel.live@2", hook: "stake", format: "live",
      scenes: (f) => [
        { key: "hook", caption: "לפני שמזמינים מלאי\nבודקים מי צדק מראש", say: "לפני שמזמינים מלאי, בודקים מראש.", visual: "question" },
        { key: "stake", caption: `${f.open.pending} תחזיות נעולות\nעל מוצרים וטרנדים`, say: `${f.subject.name} נעל מראש ${f.open.pending} תחזיות.`, visual: "envelope" },
        { key: "open", caption: `המעטפה נפתחת ב־${dm(f.open.due)}\nגם אם זו החטאה`, say: `ב־${dm(f.open.due)} פותחים, גם את הטעויות.`, visual: "blur", countdown: f.open.inDays },
        sealScene(f),
        ctaV2(),
      ],
    }),
    Object.freeze({
      id: "reel.receipt@2", retired: "2026-12-15", hook: "result", format: "receipt",
      scenes: (f) => [
        { key: "hook", caption: `מוצר אחד זינק\nב־${f.hit.pct}% אחרי הנעילה`, say: `מוצר אחד זינק ב־${f.hit.pct} אחוז, אחרי הנעילה.`, visual: "curve" },
        { key: "when", caption: `ננעל ב־${dm(f.hit.d)}\nלפני יום הבדיקה`, say: `הוא ננעל מראש ב־${dm(f.hit.d)}.`, visual: "envelope" },
        { key: "graded", caption: `הציון אחרי ${f.hit.h} ימים\nבאותו כלל לכולם`, say: `הציון אחרי ${f.hit.h} ימים, באותו כלל לכולם.`, visual: "curve" },
        sealScene(f),
        ctaV2(),
      ],
    }),
  ],
  carousel: [
    Object.freeze({
      id: "carousel.live@2", hook: "stake", format: "live",
      slides: (f) => [
        { key: "hook", title: "מה יימכר בשבוע הבא?\nאת זה בודקים מראש", body: "נעול מראש, ונבדק באותו כלל לכולם.", visual: "question" },
        { key: "stake", title: `${f.open.pending} תחזיות נעולות`, body: `${f.subject.name} נעל ${whatLocked(f)}. התוכן סגור עד יום הבדיקה.`, visual: "envelope" },
        { key: "open", title: `המעטפה נפתחת ב־${dm(f.open.due)}`, body: "גם אם זו החטאה, היא תתפרסם באותו מקום, ליד הפגיעות.", visual: "blur" },
        { key: "money", title: "למה זה חשוב למי שמוכר", body: "מלאי שהוזמן אחרי שכולם כבר יודעים נשאר על המדף.", visual: "question" },
        { key: "seal", title: f.anchor ? "חתום ומעוגן בביטקוין" : "חתום במפתח של הרדאר", mono: short(f.subject.root), body: f.anchor ? `שינוי של אות אחת משנה את כל החתימה. היום הקודם כבר בתוך בלוק ${num(f.anchor.height)}.` : "שינוי של אות אחת משנה את כל החתימה.", visual: "stamp" },
        { key: "cta", title: `כתבו "${CREATIVE.trigger}" בתגובות`, body: "ונשלח לכם את דף האימות. שתפו עם מי שמזמין מלאי.", visual: "cta" },
      ],
    }),
    Object.freeze({
      id: "carousel.receipt@2", retired: "2026-12-15", hook: "result", format: "receipt",
      slides: (f) => [
        { key: "hook", title: `מוצר אחד זינק ב־${f.hit.pct}%\nאחרי שנעלנו אותו`, body: "הקבלה נחתמה מראש, לפני יום הבדיקה.", visual: "curve" },
        { key: "when", title: `ננעל ב־${dm(f.hit.d)}`, body: "השורה שלו נכנסה לעץ החתום של אותו בוקר.", visual: "envelope" },
        { key: "graded", title: `הציון אחרי ${f.hit.h} ימים`, body: "באותו כלל של הדירוג הפשוט וההגרלה, באותם ימים.", visual: "curve" },
        { key: "alone", title: "תחזית אחת מוכחת לבד", body: "אפשר להוריד את ההוכחה שלה בלי לפתוח אף תחזית אחרת.", visual: "envelope" },
        { key: "seal", title: f.anchor ? "חתום ומעוגן בביטקוין" : "חתום במפתח של הרדאר", mono: short(f.subject.root), body: "שינוי של אות אחת משנה את כל החתימה.", visual: "stamp" },
        { key: "cta", title: `כתבו "${CREATIVE.trigger}" בתגובות`, body: "ונשלח לכם את דף האימות וקובץ ההוכחה.", visual: "cta" },
      ],
    }),
    Object.freeze({
      id: "carousel.trap@2", hook: "warning", format: "trap",
      slides: (f) => [
        { key: "hook", title: "מוצר שנראה חם\nוהרדאר סימן כמלכודת", body: "האזהרה ננעלה מראש, כמו כל תחזית.", visual: "trap" },
        { key: "when", title: `ננעל ב־${dm(f.trap.d)}`, body: "השורה שלו נכנסה לעץ החתום של אותו בוקר.", visual: "envelope" },
        { key: "result", title: `הוא נשאר מתחת לקו של ${f.trap.line}%`, body: `הבדיקה נעשתה אחרי ${f.trap.h} ימים, באותו כלל לכולם.`, visual: "curve" },
        { key: "money", title: "הכסף נשאר בכיס", body: "במקום מלאי תקוע על המדף.", visual: "trap" },
        { key: "seal", title: f.anchor ? "חתום ומעוגן בביטקוין" : "חתום במפתח של הרדאר", mono: short(f.subject.root), body: "שינוי של אות אחת משנה את כל החתימה.", visual: "stamp" },
        { key: "cta", title: `כתבו "${CREATIVE.trigger}" בתגובות`, body: "ונשלח לכם את דף האימות. שתפו עם מי שמזמין מלאי.", visual: "cta" },
      ],
    }),
  ],
  post: [
    Object.freeze({
      id: "post.live@2", hook: "stake", format: "live",
      lines: (f) => ["מה יימכר בשבוע הבא? את זה נועלים מראש ובודקים בפומבי.", `${f.subject.name} נעל ${whatLocked(f)}.`, `המעטפה הראשונה נפתחת ב־${dm(f.open.due)}, גם אם זו החטאה.`, f.anchor ? `הכל חתום ומעוגן בביטקוין, בבלוק ${num(f.anchor.height)}.` : "הכל חתום במפתח של הרדאר.", triggerLine()],
    }),
    Object.freeze({
      id: "post.receipt@2", retired: "2026-12-15", hook: "result", format: "receipt",
      lines: (f) => [`מוצר אחד זינק ב־${f.hit.pct}% אחרי שהרדאר נעל אותו.`, `התחזית ננעלה מראש ב־${dm(f.hit.d)}.`, `הציון ניתן אחרי ${f.hit.h} ימים, באותו כלל לכולם.`, f.anchor ? "הקבלה חתומה ומעוגנת בביטקוין." : "הקבלה חתומה במפתח של הרדאר.", triggerLine()],
    }),
    Object.freeze({
      id: "post.trap@2", hook: "warning", format: "trap",
      lines: (f) => ["מוצר שנראה חם, והרדאר סימן אותו מראש כמלכודת.", `הוא נשאר מתחת לקו של ${f.trap.line}% עלייה.`, `האזהרה ננעלה מראש ב־${dm(f.trap.d)}.`, f.anchor ? "האזהרה חתומה ומעוגנת בביטקוין." : "האזהרה חתומה במפתח של הרדאר.", triggerLine()],
    }),
  ],
});
/* ------------------------------------------------- the receipt, version 3 (15.12) */
// The owner, 15.12: the 12.12 package said "one product jumped 21%" alone. A rise of a rolling 30-day order counter read
// twice, 3 days apart, is said as exactly that (never "21 sales in 3 days"), with the lock and check days, and beside it
// the whole sheet's growth result and the simple ranking's under the same day, horizon and line. The product's own
// public proof goes in the pinned comment and the DM (a post body carries no link).
const sheetLine = (f) => `רדאר V2 ${f.hit.sheet.v2.hits} מתוך ${f.hit.sheet.v2.closed} · הדירוג הפשוט ${f.hit.sheet.rank.hits} מתוך ${f.hit.sheet.rank.closed}`;
// Who hit more of the same sheet, said as it is (a loss included).
const sheetSay = (f) => {
  const a = f.hit.sheet.v2.hits / f.hit.sheet.v2.closed;
  const b = f.hit.sheet.rank.hits / f.hit.sheet.rank.closed;
  return a > b ? "ובאותו גיליון, רדאר V2 פגע יותר." : a < b ? "ובאותו גיליון, הדירוג הפשוט פגע יותר." : "ובאותו גיליון, שניהם פגעו באותה מידה.";
};
const RECEIPT_V3 = Object.freeze({
  reel: Object.freeze({
    id: "reel.receipt@3", hook: "result", format: "receipt",
    scenes: (f) => [
      { key: "hook", caption: `מונה ההזמנות של מוצר\nעלה ב־${f.hit.pct}%`, say: "מונה ההזמנות של מוצר עלה.", visual: "curve" },
      { key: "what", caption: `מ־${f.hit.base} ל־${f.hit.final} הזמנות\nמונה של ${f.hit.window} יום`, say: "מונה של שלושים יום, שנמדד פעמיים.", visual: "curve" },
      { key: "when", caption: `ננעל ב־${dm(f.hit.d)}\nנבדק ב־${dm(f.hit.graded)}`, say: "ננעל מראש, ונבדק בפומבי.", visual: "envelope" },
      { key: "sheet", caption: `באותו גיליון, רדאר V2\n${f.hit.sheet.v2.hits} מתוך ${f.hit.sheet.v2.closed} · הדירוג ${f.hit.sheet.rank.hits} מתוך ${f.hit.sheet.rank.closed}`, say: sheetSay(f), visual: "curve" },
      sealScene(f),
      ctaV2(),
    ],
  }),
  carousel: Object.freeze({
    id: "carousel.receipt@3", hook: "result", format: "receipt",
    slides: (f) => [
      { key: "hook", title: `מונה ההזמנות של מוצר אחד\nעלה ב־${f.hit.pct}%`, body: "המספר הזה נמדד, והתחזית עליו ננעלה מראש.", visual: "curve" },
      { key: "what", title: `מ־${f.hit.base} ל־${f.hit.final} הזמנות`, body: `המונה סופר הזמנות של ${f.hit.window} יום אחורה. הוא נמדד פעמיים, בהפרש של ${f.hit.h} ימים, וזה השינוי בין שתי המדידות.`, visual: "curve" },
      { key: "when", title: `ננעל ב־${dm(f.hit.d)}`, body: `ונבדק ב־${dm(f.hit.graded)}, באותו כלל לכל המתמודדים.`, visual: "envelope" },
      { key: "sheet", title: "צמיחה באותו גיליון", body: `${sheetLine(f)}. אותו יום, אותו אופק ואותו קו.`, visual: "curve" },
      { key: "seal", title: f.anchor ? "חתום ומעוגן בביטקוין" : "חתום במפתח של הרדאר", mono: short(f.subject.root), body: "שינוי של אות אחת משנה את כל החתימה.", visual: "stamp" },
      { key: "cta", title: `כתבו "${CREATIVE.trigger}" בתגובות`, body: "ונשלח לכם את ההוכחה של המוצר הזה ואת דף הגיליון.", visual: "cta" },
    ],
  }),
  post: Object.freeze({
    id: "post.receipt@3", hook: "result", format: "receipt",
    lines: (f) => [
      `מונה ההזמנות של מוצר אחד עלה ב־${f.hit.pct}%, מ־${f.hit.base} ל־${f.hit.final}.`,
      `המונה סופר הזמנות של ${f.hit.window} יום אחורה, ונמדד פעמיים בהפרש של ${f.hit.h} ימים.`,
      `התחזית ננעלה ב־${dm(f.hit.d)}.`,
      `היא נבדקה ב־${dm(f.hit.graded)}.`,
      `באותו גיליון, תחזיות הצמיחה: ${sheetLine(f)}.`,
      f.anchor ? "הקבלה חתומה ומעוגנת בביטקוין." : "הקבלה חתומה במפתח של הרדאר.",
      triggerLine(),
    ],
  }),
});

/** reel.receipt@4 (17.12): @3 with the sheet said on two short lines, one side each, whatever the counts. */
const RECEIPT_REEL_V4 = Object.freeze({
  id: "reel.receipt@4", hook: "result", format: "receipt",
  scenes: (f) => RECEIPT_V3.reel.scenes(f).map((s) => s.key === "sheet"
    ? { ...s, caption: `רדאר V2: ${f.hit.sheet.v2.hits} מתוך ${f.hit.sheet.v2.closed}\nהדירוג הפשוט: ${f.hit.sheet.rank.hits} מתוך ${f.hit.sheet.rank.closed}` }
    : s),
});

/** A timing claim the sealed records do not prove yet (1.12): the gate refuses it in every text. */
export const UNPROVEN_LEAD = /לפני\s+(?:ש?השוק|כולם|שכולם|שמישהו)|before\s+(?:the\s+market|everyone|anyone)/i;

/** The template indices a kind may use today: never a retired version, and only a format whose facts exist. */
export function eligible(kind, facts) {
  return (TEMPLATES[kind] || []).map((t, i) => [t, i]).filter(([t]) => !t.retired && (!t.format || FORMATS[t.format]?.(facts))).map(([, i]) => i);
}
/** The active (not retired) indices of a kind, for the bandit. */
export const activeIndices = (kind) => (TEMPLATES[kind] || []).map((t, i) => [t, i]).filter(([t]) => !t.retired).map(([, i]) => i);

/** The reel templates, by version. A new version is appended (never edited in place) so its record stays its own. */
export const REEL_TEMPLATES = Object.freeze([
  Object.freeze({
    id: "reel.number@1", hook: "number", retired: "2026-11-29",
    scenes: (f) => [
      { key: "hook", caption: `${f.subject.n} ${f.subject.unit}\nננעלו לפני שהשוק זז`, say: `הרדאר נעל ${f.subject.n} ${f.subject.unit}, לפני שהשוק זז.` },
      proofScene(f),
      anchorScene(f),
      { key: "market", ...marketLines(f) },
      ctaScene(),
    ],
  }),
  Object.freeze({
    id: "reel.question@1", hook: "question", retired: "2026-11-29",
    scenes: (f) => [
      { key: "hook", caption: "איך יודעים שתחזית\nלא נערכה בדיעבד?", say: "איך יודעים שתחזית לא נערכה בדיעבד?" },
      { key: "lock", caption: `${dm(f.subject.d)}: ${f.subject.n} ${f.subject.unit}\nננעלו מראש`, say: `הרדאר נעל ${f.subject.n} ${f.subject.unit} מראש.` },
      proofScene(f),
      { key: "market", ...marketLines(f) },
      ctaScene(),
    ],
  }),
  ...REEL_V2,
  ...LEAD_FREE.reel,
  // Retired 17.12: its sheet line grew past 28 letters once the sheet's counts reached two digits
  // ("12 מתוך 30 · הדירוג 15 מתוך 30"), so the gate refused the morning's package (captions_short).
  Object.freeze({ ...RECEIPT_V3.reel, retired: "2026-12-17" }),
  RECEIPT_REEL_V4,
]);

const hookSlides = Object.freeze({
  proof: { title: "תחזית שאפשר לערוך אחרי מעשה\nלא מוכיחה כלום", body: "ככה הרדאר נועל כל בוקר, ואיך בודקים לבד." },
  mistake: { title: "הטעות היקרה:\nלהזמין מלאי אחרי שכולם כבר יודעים", body: "הרדאר נועל את מה שהוא רואה לפני שהשוק זז, כדי שאפשר יהיה לבדוק אותו אחר כך." },
});
function carouselBody(f, hook) {
  const m = marketLines(f);
  return [
    { key: "hook", ...hookSlides[hook] },
    { key: "lock", title: `${dm(f.subject.d)}: ${f.subject.n} ${f.subject.unit}\nננעלו לפני שהשוק זז`, body: "הכל נכתב מראש ונשמר בספר אחד, בלי אפשרות לשנות." },
    { key: "proof", title: "טביעת אצבע SHA-256", mono: short(f.subject.root), body: "שינוי של אות אחת בספר משנה את כל הטביעה." },
    f.anchor
      ? { key: "anchor", title: `עוגן בביטקוין: בלוק ${num(f.anchor.height)}`, body: `הספר של ${dm(f.anchor.d)} נמצא בתוך הבלוק. כל אחד יכול לבדוק, בלי לסמוך עלינו.` }
      : { key: "sign", title: "חתום במפתח של הרדאר", body: "החתימה נבדקת בדפדפן, בלי לסמוך עלינו." },
    { key: "market", title: m.caption, body: f.graded ? "ההחטאות נשארות בספר, ליד הפגיעות." : "גם החטאה תתפרסם, באותו מקום." },
    { key: "cta", title: `כתבו "${CREATIVE.trigger}" בתגובות`, body: "ונשלח לכם את דף האימות. שתפו עם מי שאוהב לבדוק לבד." },
  ];
}
export const CAROUSEL_TEMPLATES = Object.freeze([
  Object.freeze({ id: "carousel.proof@1", hook: "proof", retired: "2026-11-29", slides: (f) => carouselBody(f, "proof") }),
  Object.freeze({ id: "carousel.mistake@1", hook: "mistake", retired: "2026-11-29", slides: (f) => carouselBody(f, "mistake") }),
  ...CAROUSEL_V2,
  ...LEAD_FREE.carousel,
  RECEIPT_V3.carousel,
]);

export const POST_TEMPLATES = Object.freeze([
  Object.freeze({
    id: "post.short@1", hook: "number", retired: "2026-11-29",
    lines: (f) => [lockLine(f.subject), `טביעת האצבע של ${dm(f.subject.d)}: ${short(f.subject.root)}`, f.anchor ? `הספר של ${dm(f.anchor.d)} כבר בבלוק ${num(f.anchor.height)} של ביטקוין.` : null, marketLines(f).post, triggerLine()],
  }),
  Object.freeze({
    id: "post.contrast@1", hook: "contrast", retired: "2026-11-29",
    lines: (f) => ["תחזית שאפשר לשנות אחר כך לא מוכיחה כלום.", lockLine(f.subject), `טביעת אצבע: ${short(f.subject.root)}`, marketLines(f).post, triggerLine()],
  }),
  ...POST_V2,
  ...LEAD_FREE.post,
  RECEIPT_V3.post,
]);
export const TEMPLATES = Object.freeze({ reel: REEL_TEMPLATES, carousel: CAROUSEL_TEMPLATES, post: POST_TEMPLATES });

/* ---------------------------------------------------------------------------------------------- the package */

/** Lines that fit a limit, keeping the trigger line last (never cut mid-line). */
export function fitLines(lines, max) {
  const all = lines.filter(Boolean);
  const last = all[all.length - 1];
  const keep = [];
  let used = last.length;
  for (const l of all.slice(0, -1)) {
    if (used + l.length + 1 > max) continue;
    keep.push(l);
    used += l.length + 1;
  }
  return [...keep, last].join("\n");
}

/** The bandit's choice when it is eligible today, else the first eligible version of the same format as the reel
 *  (one format per package), else the first eligible one. */
function choose(kind, facts, i, format = null) {
  const ok = eligible(kind, facts);
  if (!ok.length) return null;
  const list = TEMPLATES[kind];
  if (Number.isInteger(i) && ok.includes(i) && (!format || list[i].format === format)) return list[i];
  return list[ok.find((k) => !format || list[k].format === format) ?? ok[0]];
}

/** The day's package. `variants`: the template index per kind (the bandit's choice). */
export function buildPackage(facts, { variants = {} } = {}) {
  if (!facts?.subject) return null;
  const id = packageId(facts.today);
  const reelT = choose("reel", facts, variants.reel, forcedFormat(facts));
  if (!reelT) return null;
  const carT = choose("carousel", facts, variants.carousel, reelT.format);
  const postT = choose("post", facts, variants.post, reelT.format);
  if (!carT || !postT) return null;
  const lines = postT.lines(facts).filter(Boolean);
  const body = (max) => fitLines(lines, max);
  // "#ביטקוין" only when the Bitcoin anchor was checked against its block (word is word).
  const tags = CREATIVE.hashtags.filter((t) => facts.anchor || t !== "#ביטקוין");
  const social = (extra) => [body(1800), "", CREATIVE.voiceLabel, extra].filter((x) => x !== undefined).join("\n");
  const posts = {
    telegram: body(LIMITS.telegram),
    bluesky: body(LIMITS.bluesky),
    threads: body(LIMITS.threads),
    mastodon: body(LIMITS.mastodon),
    facebook: body(LIMITS.facebook),
    whatsapp: body(LIMITS.whatsapp),
    instagram: social(tags.join(" ")),
    tiktok: social(tags.slice(0, 4).join(" ")),
  };
  const links = Object.fromEntries(Object.keys(SUFFIX).map((k) => [k, Object.fromEntries(Object.values(CHANNEL_CODES).map((ch) => [ch, cleanLink(id, k, ch)]))]));
  return {
    id,
    d: facts.today,
    v: CREATIVE.version,
    variants: { reel: REEL_TEMPLATES.indexOf(reelT), carousel: CAROUSEL_TEMPLATES.indexOf(carT), post: POST_TEMPLATES.indexOf(postT) },
    templates: { reel: reelT.id, carousel: carT.id, post: postT.id },
    format: reelT.format || null,
    ...(reelT.format === "receipt" && facts.hit ? { claim: { d: facts.hit.d, h: facts.hit.h, leaf: facts.hit.leaf, base: facts.hit.base, final: facts.hit.final, pct: facts.hit.pct, sheet: facts.hit.sheet, proofPage: facts.hit.proofPage, bundle: facts.hit.bundle } } : {}),
    subject: { system: facts.subject.system, d: facts.subject.d, root: facts.subject.root },
    reel: { scenes: reelT.scenes(facts) },
    carousel: { slides: carT.slides(facts) },
    posts,
    youtube: { title: String(lines[0]).slice(0, 95), description: [body(1800), "", CREATIVE.voiceLabel, "#Shorts"].join("\n") },
    links,
    pinned: { reel: `דף האימות 👈 ${links.reel.instagram}`, carousel: `דף האימות 👈 ${links.carousel.instagram}`, ...(reelT.format === "receipt" && facts.hit?.bundle ? { proof: `ההוכחה של המוצר הזה 👈 ${facts.hit.bundle}\nהגיליון המלא 👈 ${facts.hit.proofPage}` } : {}) },
    dm: [`היי, הנה דף האימות של הרדאר: ${links.reel.instagram}`, reelT.format === "receipt" && facts.hit?.bundle ? `ההוכחה של המוצר הזה: ${facts.hit.bundle}\nהגיליון המלא: ${facts.hit.proofPage}` : null, `עדכוני הבוקר של הרדאר גם בערוץ הטלגרם: ${CREATIVE.telegram}`].filter(Boolean).join("\n"),
    trigger: CREATIVE.trigger,
    sound: {
      shorts: "קריינות בלבד, בלי מוזיקה.",
      reels: "באפליקציה: הוספת שמע ← טרנדי. הקריינות בעוצמה מלאה, השיר מתחת.",
      tiktok: "באפליקציה: צלילים ← טרנדי בישראל. הקריינות בעוצמה מלאה, השיר מתחת.",
    },
  };
}

/* ---------------------------------------------------------------------------------------------- the QA gate */

// The same words the function never lets out (radar-v2/edge/public.js FORBIDDEN; a test keeps them equal), plus
// the shapes of keys and secret names.
export const LEAK = /\b(weight|weights|score|scores|threshold|bias|feature|features|prior|calibrat\w*|items\.json|fresh\.json|world-gap|saturation|supabase|postgres|service_role|stack|exception|aliexpress\.affiliate|productdetail|AUTOPILOT|SECRET|apikey)\b/i;
const SECRET_SHAPES = [/\b(?:sk|pk|ghp|gho|ghs|xox[abp]|AKIA)[-_]?[A-Za-z0-9]{12,}/, /\b[A-Z][A-Z0-9]*_(?:KEY|SECRET|TOKEN|PASSWORD)\b/, /[A-Za-z0-9+/]{40,}={0,2}/];
export const HYPE = /(מטורף|מהפכ|הכי טוב|הטוב ביותר|מובטח|בטוח ש|100%|בלעדי|אל תפספס|מהרו|רק היום|הזדמנות אחרונה|ויראלי|מספר 1|היחיד בעולם|guarantee|viral)/i;
const FINALS = "ךםןףץ";
const NON_FINAL_OF = "כמנפצ";
/** Hebrew words that read as typed backwards: a final letter opening a word, or a non-final form closing it. */
export function reversedWords(text) {
  const out = [];
  for (const w of String(text || "").split(/[^א-ת'׳״"]+/)) {
    if (w.length < 2 || /['׳״"]/.test(w)) continue;
    if (FINALS.includes(w[0]) || NON_FINAL_OF.includes(w[w.length - 1])) out.push(w);
  }
  return out;
}
const HEB = /[א-ת]/;
// A hash as a package shows it: the first 8 and last 4 hex digits around an ellipsis.
const SHORT_HASH = /\b([0-9a-f]{8})…([0-9a-f]{4})\b/g;
const DATE_RE = /\b(\d{1,2})\.(\d{1,2})(?:\.\d{2,4})?\b/g;
const DATE_ALONE = /\b\d{1,2}\.\d{1,2}\b/;
// "ספרים" / "ספרי" with any one-letter prefix (ה, ו, ב, ל, מ, ש), never inside another word.
export const BOOKS_WORD = /(?:^|[^א-ת])[הובלמש]?ספרי(?:ם)?(?=[^א-ת]|$)/;
// "לא" / "אין" as a word, with up to two one-letter prefixes (שלא, ללא, כשאין): the owner, 16.11, "המילה לא כבר
// מרחיקה" — public copy says what IS (the proof, the next step), never what is not.
export const NO_WORD = /(?:^|[^א-ת])[ושכלבמה]{0,2}(?:לא|אין)(?=[^א-ת]|$)/;

/** Every text of a package, labelled, for the checks. */
export function packageTexts(pkg) {
  const t = [];
  for (const s of pkg?.reel?.scenes || []) { t.push({ where: `reel.${s.key}.caption`, text: s.caption, kind: "caption" }); t.push({ where: `reel.${s.key}.say`, text: s.say, kind: "say" }); if (s.mono) t.push({ where: `reel.${s.key}.mono`, text: s.mono, kind: "mono" }); }
  for (const s of pkg?.carousel?.slides || []) { t.push({ where: `carousel.${s.key}.title`, text: s.title, kind: "slide" }); t.push({ where: `carousel.${s.key}.body`, text: s.body, kind: "slide" }); if (s.mono) t.push({ where: `carousel.${s.key}.mono`, text: s.mono, kind: "mono" }); }
  for (const [ch, text] of Object.entries(pkg?.posts || {})) t.push({ where: `post.${ch}`, text, kind: "post", ch });
  if (pkg?.youtube) { t.push({ where: "youtube.title", text: pkg.youtube.title, kind: "post", ch: "youtube" }); t.push({ where: "youtube.description", text: pkg.youtube.description, kind: "post", ch: "youtube" }); }
  return t.filter((x) => typeof x.text === "string");
}

/** Estimated seconds of the reel, calibrated on the first real render (29.11, he-IL-HilaNeural at +6%: 2.1 words a
 *  second, a date or number read as about three words, a short breath per scene); the renderer measures the truth. */
export const estimateSeconds = (scenes = [], wps = 2.1) => scenes.reduce((s, x) => {
  const words = String(x.say || "").split(/\s+/).filter(Boolean).reduce((n, w) => n + (/\d/.test(w) ? 3 : 1), 0);
  return s + words / wps + 0.3;
}, 0);

/**
 * The gate. Returns { ok, checks: [{ id, ok, detail }] }; ok only when every check passed. Nothing reaches her
 * approval queue (or a channel) with ok false. `measured`: the renderer's own numbers (seconds, ocr, spelling).
 */
export function creativeQa(pkg, facts, { measured = null } = {}) {
  const checks = [];
  const add = (id, ok, detail = null) => checks.push({ id, ok: Boolean(ok), detail });
  if (!pkg || !facts?.subject) return { ok: false, checks: [{ id: "package", ok: false, detail: "no package or no verified subject" }] };
  const texts = packageTexts(pkg);
  const wl = factWhitelist(facts);
  // The subject is a verified root, and every hex shown is part of it.
  add("hash_verified", facts.subject.verified === true && HEX64.test(facts.subject.root) && pkg.subject?.root === facts.subject.root, facts.subject.system);
  const hexBad = [];
  for (const x of texts) {
    for (const m of String(x.text).matchAll(SHORT_HASH)) if (!facts.subject.root.startsWith(m[1]) || !facts.subject.root.endsWith(m[2])) hexBad.push(`${x.where}:${m[0]}`);
    for (const h of String(x.text).match(/\b[0-9a-f]{64}\b/g) || []) if (h !== facts.subject.root) hexBad.push(`${x.where}:${h.slice(0, 8)}`);
  }
  add("hash_matches", hexBad.length === 0, hexBad.slice(0, 5));
  // Hebrew reads the right way (a word typed backwards opens with a final letter or closes with a non-final form).
  const rev = texts.filter((x) => x.kind !== "mono").flatMap((x) => reversedWords(x.text).map((w) => `${x.where}:${w}`));
  add("hebrew_direction", rev.length === 0, rev.slice(0, 5));
  add("hebrew_present", texts.filter((x) => x.kind !== "mono").every((x) => HEB.test(x.text)), null);
  add("no_exclamation", texts.every((x) => !x.text.includes("!")), texts.filter((x) => x.text.includes("!")).map((x) => x.where));
  add("no_hype", texts.every((x) => !HYPE.test(x.text)), texts.filter((x) => HYPE.test(x.text)).map((x) => x.where));
  const leaks = texts.filter((x) => LEAK.test(x.text) || SECRET_SHAPES.some((re) => re.test(x.text.replace(/[0-9a-f]{64}/g, "")))).map((x) => x.where);
  add("no_leak", leaks.length === 0, leaks);
  // Posts carry no link, no UTM and no limit line; the link lives only in a DM, a bio or a pinned comment.
  const linked = texts.filter((x) => x.kind === "post" && /(https?:\/\/|www\.|utm_|\.app\/|\.com\/)/i.test(x.text)).map((x) => x.where);
  add("no_link_in_body", linked.length === 0, linked);
  add("no_limit_line", texts.every((x) => !/עד \d+ (מוצרים|פריטים|תחזיות)/.test(x.text)), null);
  // The owner's four Hebrew rules (29.11): never "ספרים" for locks (ימי נעילה / נעילות מאומתות), never "הטביעה" (החתימה),
  // a date never on one line with another number ("28.11: 13…" reads as a clock), and no caption line of one word.
  const books = texts.filter((x) => x.kind !== "mono" && BOOKS_WORD.test(x.text)).map((x) => x.where);
  add("no_books_word", books.length === 0, books);
  const tviah = texts.filter((x) => x.kind !== "mono" && /טביעה/.test(x.text)).map((x) => x.where);
  add("no_tviah_word", tviah.length === 0, tviah);
  const neg = texts.filter((x) => x.kind !== "mono" && NO_WORD.test(x.text)).map((x) => x.where);
  add("no_lo_word", neg.length === 0, neg);
  const lead = texts.filter((x) => x.kind !== "mono" && UNPROVEN_LEAD.test(x.text)).map((x) => x.where);
  add("no_unproven_lead", lead.length === 0, lead);
  const crowded = [];
  for (const x of texts) {
    if (x.kind === "mono") continue;
    for (const line of String(x.text).split("\n")) {
      if (!DATE_ALONE.test(line)) continue;
      const rest = line.replace(SHORT_HASH, " ").replace(/\b[0-9a-f]{64}\b/g, " ").replace(DATE_RE, " ").replace(/SHA-256/g, " ").replace(SYSTEM_NAME, " ");
      if (/\d/.test(rest) || /^\s*\d{1,2}\.\d{1,2}\s*:/.test(line)) crowded.push(`${x.where}:${line.slice(0, 24)}`);
    }
  }
  add("date_line_alone", crowded.length === 0, crowded.slice(0, 5));
  const lone = texts.filter((x) => (x.kind === "caption" || (x.kind === "slide" && /\.title$/.test(x.where))) && String(x.text).split("\n").some((l) => l.trim() && l.trim().split(/\s+/).length < 2)).map((x) => x.where);
  add("no_widow", lone.length === 0, lone);
  // Dates: only days that already happened, or the scheduled grading days the facts name.
  const badDates = [];
  for (const x of texts) {
    for (const m of String(x.text).matchAll(DATE_RE)) {
      const k = `${Number(m[1])}.${Number(m[2])}`;
      if (!wl.past.has(k) && !wl.due.has(k)) badDates.push(`${x.where}:${k}`);
    }
  }
  add("dates_traceable", badDates.length === 0, badDates.slice(0, 5));
  // Numbers: every number said is in the facts (dates and the hash removed first; "SHA-256" is a name).
  const badNums = [];
  for (const x of texts) {
    const clean = String(x.text).replace(SHORT_HASH, " ").replace(/\b[0-9a-f]{64}\b/g, " ").replace(DATE_RE, " ").replace(/SHA-256/g, " ").replace(SYSTEM_NAME, " ").replace(/(\d),(\d{3})/g, "$1$2");
    for (const n of clean.match(/\d+/g) || []) if (!wl.numbers.has(String(Number(n)))) badNums.push(`${x.where}:${n}`);
  }
  add("numbers_traceable", badNums.length === 0, badNums.slice(0, 5));
  // The trigger word closes every post, the reel and the carousel.
  const trig = `"${CREATIVE.trigger}"`;
  const lastLine = (t) => String(t).trim().split("\n").filter(Boolean).filter((l) => l !== CREATIVE.voiceLabel && !/^#/.test(l)).pop() || "";
  const noTrig = texts.filter((x) => x.kind === "post" && x.ch !== "youtube" && !lastLine(x.text).includes(trig)).map((x) => x.where);
  const scenes = pkg.reel?.scenes || [];
  const slides = pkg.carousel?.slides || [];
  if (!String(scenes[scenes.length - 1]?.caption || "").includes(trig)) noTrig.push("reel.last");
  if (!String(slides[slides.length - 1]?.title || "").includes(trig)) noTrig.push("carousel.last");
  add("trigger_last", noTrig.length === 0, noTrig);
  // Each channel's own length; captions short enough to read in a second; six slides.
  const tooLong = texts.filter((x) => x.kind === "post" && LIMITS[x.ch] && [...x.text].length > LIMITS[x.ch]).map((x) => `${x.where}:${[...x.text].length}`);
  add("lengths", tooLong.length === 0, tooLong);
  const longCaps = scenes.filter((s) => String(s.caption).split("\n").length > 2 || String(s.caption).split("\n").some((l) => [...l].length > 28)).map((s) => s.key);
  add("captions_short", longCaps.length === 0, longCaps);
  add("slides_count", slides.length === CREATIVE.slides, slides.length);
  // "Word is word": the label says a computer voice narrates only when the rendered reel has that voice.
  const silent = measured && measured.voice === "none";
  const labelled = ["instagram", "tiktok"].every((ch) => String(pkg.posts?.[ch] || "").includes(CREATIVE.voiceLabel)) && String(pkg.youtube?.description || "").includes(CREATIVE.voiceLabel);
  const anyLabel = Object.values(pkg.posts || {}).some((t) => String(t).includes(CREATIVE.voiceLabel)) || String(pkg.youtube?.description || "").includes(CREATIVE.voiceLabel);
  add("voice_label", silent ? !anyLabel : labelled, silent ? "silent reel: no voice label" : null);
  const secs = Number(measured?.seconds) || estimateSeconds(scenes);
  add("duration", secs >= CREATIVE.minSec && secs <= CREATIVE.maxSec, Math.round(secs * 10) / 10);
  if (measured) {
    add("render_format", measured.width === 1080 && measured.height === 1920 && measured.codec === "h264" && measured.audio === "aac", { w: measured.width, h: measured.height, v: measured.codec, a: measured.audio });
    add("ocr_hebrew", Array.isArray(measured.ocr) && measured.ocr.length > 0 && measured.ocr.every((o) => o.forward >= 0.6 && o.forward > o.backward), (measured.ocr || []).filter((o) => !(o.forward >= 0.6 && o.forward > o.backward)).map((o) => `${o.where}:${o.forward}/${o.backward}`).slice(0, 6));
    add("spelling", Array.isArray(measured.unknownWords) && measured.unknownWords.length === 0, (measured.unknownWords || []).slice(0, 10));
    add("slides_rendered", measured.slides === CREATIVE.slides, measured.slides);
    // As laid out by Chromium: no rendered line that holds one word alone (the browser's own line boxes).
    add("no_widow_rendered", Array.isArray(measured.widows) && measured.widows.length === 0, (measured.widows || []).slice(0, 6));
  }
  return { ok: checks.every((c) => c.ok), checks };
}

/** A package rendered without its voice: the voice label leaves every text that carried it (nothing else changes). */
export function withoutVoiceLabel(pkg) {
  const strip = (t) => String(t).split("\n").filter((l) => l !== CREATIVE.voiceLabel).join("\n").replace(/\n{3,}/g, "\n\n");
  return { ...pkg, posts: Object.fromEntries(Object.entries(pkg.posts || {}).map(([k, v]) => [k, strip(v)])), youtube: pkg.youtube ? { ...pkg.youtube, description: strip(pkg.youtube.description) } : pkg.youtube, voiced: false };
}

/** Hebrew letters only, finals folded, for comparing what the frame shows with what was meant (OCR). */
export const heLetters = (t) => String(t || "").replace(/[ךםןףץ]/g, (c) => "כמנפצ"["ךםןףץ".indexOf(c)]).replace(/[^א-ת]/g, "");
/** How much of `meant` appears in `read`, in order (longest common subsequence / meant's length): the frame may
 *  carry more words (the brand line, the label), so this measures containment, not equality. */
export function similarity(meant, read) {
  const s = heLetters(meant); const t = heLetters(read);
  if (!s.length) return 1;
  let prev = new Array(t.length + 1).fill(0);
  for (let i = 1; i <= s.length; i++) {
    const cur = new Array(t.length + 1).fill(0);
    for (let j = 1; j <= t.length; j++) cur[j] = s[i - 1] === t[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    prev = cur;
  }
  return Math.round((prev[t.length] / s.length) * 1000) / 1000;
}
/** What OCR read against what was meant, and against the same letters reversed (a reversed render reads closer to that). */
export function ocrVerdict(where, meant, read) {
  const backward = [...heLetters(meant)].reverse().join("");
  return { where, forward: similarity(meant, read), backward: similarity(backward, read) };
}

/* ---------------------------------------------------------------------------------------------- versions */

/**
 * A worn template: its last `recent` published posts bring less than half the value per post of its earlier ones
 * (both sides with `recent` posts). The daily run then writes the next version; the bandit and the proof gate
 * decide between them on real results. `value(p)`: a post's funnel value (feed.js postValue).
 */
export function wornTemplates(posts = [], value, { recent = 10 } = {}) {
  const by = new Map();
  for (const p of Array.isArray(posts) ? posts : []) {
    if (!p || !Object.values(KINDS).includes(p.angle) || !Number.isInteger(p.variant)) continue;
    const k = `${p.angle}|${p.variant}`;
    by.set(k, [...(by.get(k) || []), p]);
  }
  const out = [];
  for (const [k, list] of by) {
    const sorted = [...list].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    if (sorted.length < recent * 2) continue;
    const mean = (xs) => xs.reduce((s, p) => s + value(p), 0) / xs.length;
    const late = mean(sorted.slice(-recent));
    const early = mean(sorted.slice(0, -recent));
    if (early > 0 && late < early / 2) { const [angle, variant] = k.split("|"); out.push({ angle, variant: Number(variant), early: Math.round(early * 100) / 100, late: Math.round(late * 100) / 100 }); }
  }
  return out;
}
