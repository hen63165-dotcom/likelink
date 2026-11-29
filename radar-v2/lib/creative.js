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
  version: 1,
  trigger: "רדאר",
  minSec: 9,
  maxSec: 20,
  slides: 6,
  // The pre-registered 30-morning blind test of the existing radar (CLAUDE.md, the owner's plan).
  test: Object.freeze({ start: "2026-11-29", end: "2026-12-28", mornings: 30 }),
  voiceLabel: "קריינות: קול ממוחשב",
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
  if (verified.v2 === true && pulse?.chainOk === true && Number(pulse?.sealedDays) > 0 && l2 && DAY.test(String(l2.d)) && l2.d <= today && l2.lock === "LOCK" && HEX64.test(String(l2.root || "")) && Number(l2.claims) > 0) {
    facts.subject = { system: "V2", d: l2.d, root: l2.root, n: Number(l2.claims), unit: "תחזיות", signed: Boolean(l2.signed), verified: true };
  } else {
    const L = board?.ledger;
    if (verified.v1Root === true && verified.v1Sig === true && L && DAY.test(String(L.d)) && L.d <= today && HEX64.test(String(L.sha256 || "")) && Number(L.count) > 0) {
      facts.subject = { system: "V1", d: L.d, root: L.sha256, n: Number(L.count), unit: "ספרים", signed: true, verified: true };
    }
  }
  if (!facts.subject) return null;
  const a = Array.isArray(board?.anchors?.list) ? board.anchors.list.find((x) => DAY.test(String(x?.d)) && x.d <= today && Number.isInteger(Number(x?.height)) && Number(x.height) > 0) : null;
  if (a && verified.anchor === true) facts.anchor = { d: a.d, height: Number(a.height) };
  // The existing radar's own record (public behind the lock too): calls still open and the first due day; graded counts.
  const books = [board?.record, board?.fresh?.record].filter((r) => r && typeof r === "object");
  const pending = books.reduce((s, r) => s + (Number(r.pending) || 0), 0);
  const dues = books.map((r) => r.nextDue).filter((d) => DAY.test(String(d || "")) && d > today).sort();
  if (pending > 0 && dues.length) facts.open = { pending, due: dues[0] };
  const graded = books.reduce((s, r) => s + (Number(r.graded) || 0), 0);
  const hits = books.reduce((s, r) => s + (Number(r.hits) || 0), 0);
  if (graded > 0) facts.graded = { graded, hits, misses: Math.max(0, graded - hits) };
  const t = CREATIVE.test;
  if (today >= t.start && today <= t.end) facts.test = { morning: dayNum(today) - dayNum(t.start) + 1, of: t.mornings };
  return facts;
}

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

/** The reel templates, by version. A new version is appended (never edited in place) so its record stays its own. */
export const REEL_TEMPLATES = Object.freeze([
  Object.freeze({
    id: "reel.number@1", hook: "number",
    scenes: (f) => [
      { key: "hook", caption: `${f.subject.n} ${f.subject.unit}\nננעלו לפני שהשוק זז`, say: `הרדאר נעל ${f.subject.n} ${f.subject.unit}, לפני שהשוק זז.` },
      proofScene(f),
      anchorScene(f),
      { key: "market", ...marketLines(f) },
      ctaScene(),
    ],
  }),
  Object.freeze({
    id: "reel.question@1", hook: "question",
    scenes: (f) => [
      { key: "hook", caption: "איך יודעים שתחזית\nלא נערכה בדיעבד?", say: "איך יודעים שתחזית לא נערכה בדיעבד?" },
      { key: "lock", caption: `${dm(f.subject.d)}: ${f.subject.n} ${f.subject.unit}\nננעלו מראש`, say: `הרדאר נעל ${f.subject.n} ${f.subject.unit} מראש.` },
      proofScene(f),
      { key: "market", ...marketLines(f) },
      ctaScene(),
    ],
  }),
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
  Object.freeze({ id: "carousel.proof@1", hook: "proof", slides: (f) => carouselBody(f, "proof") }),
  Object.freeze({ id: "carousel.mistake@1", hook: "mistake", slides: (f) => carouselBody(f, "mistake") }),
]);

const triggerLine = () => `כתבו "${CREATIVE.trigger}" ונשלח לכם את דף האימות.`;
export const POST_TEMPLATES = Object.freeze([
  Object.freeze({
    id: "post.short@1", hook: "number",
    lines: (f) => [lockLine(f.subject), `טביעת האצבע של ${dm(f.subject.d)}: ${short(f.subject.root)}`, f.anchor ? `הספר של ${dm(f.anchor.d)} כבר בבלוק ${num(f.anchor.height)} של ביטקוין.` : null, marketLines(f).post, triggerLine()],
  }),
  Object.freeze({
    id: "post.contrast@1", hook: "contrast",
    lines: (f) => ["תחזית שאפשר לשנות אחר כך לא מוכיחה כלום.", lockLine(f.subject), `טביעת אצבע: ${short(f.subject.root)}`, marketLines(f).post, triggerLine()],
  }),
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

const pick = (list, i) => list[Number.isInteger(i) && list[i] ? i : 0];

/** The day's package. `variants`: the template index per kind (the bandit's choice). */
export function buildPackage(facts, { variants = {} } = {}) {
  if (!facts?.subject) return null;
  const id = packageId(facts.today);
  const reelT = pick(REEL_TEMPLATES, variants.reel);
  const carT = pick(CAROUSEL_TEMPLATES, variants.carousel);
  const postT = pick(POST_TEMPLATES, variants.post);
  const lines = postT.lines(facts).filter(Boolean);
  const body = (max) => fitLines(lines, max);
  const social = (extra) => [body(1800), "", CREATIVE.voiceLabel, extra].filter((x) => x !== undefined).join("\n");
  const posts = {
    telegram: body(LIMITS.telegram),
    bluesky: body(LIMITS.bluesky),
    threads: body(LIMITS.threads),
    mastodon: body(LIMITS.mastodon),
    facebook: body(LIMITS.facebook),
    whatsapp: body(LIMITS.whatsapp),
    instagram: social(CREATIVE.hashtags.join(" ")),
    tiktok: social(CREATIVE.hashtags.slice(0, 4).join(" ")),
  };
  const links = Object.fromEntries(Object.keys(SUFFIX).map((k) => [k, Object.fromEntries(Object.values(CHANNEL_CODES).map((ch) => [ch, cleanLink(id, k, ch)]))]));
  return {
    id,
    d: facts.today,
    v: CREATIVE.version,
    variants: { reel: REEL_TEMPLATES.indexOf(reelT), carousel: CAROUSEL_TEMPLATES.indexOf(carT), post: POST_TEMPLATES.indexOf(postT) },
    templates: { reel: reelT.id, carousel: carT.id, post: postT.id },
    subject: { system: facts.subject.system, d: facts.subject.d, root: facts.subject.root },
    reel: { scenes: reelT.scenes(facts) },
    carousel: { slides: carT.slides(facts) },
    posts,
    youtube: { title: `${dm(facts.subject.d)}: ${facts.subject.n} ${facts.subject.unit} ננעלו לפני שהשוק זז`.slice(0, 95), description: [body(1800), "", CREATIVE.voiceLabel, "#Shorts"].join("\n") },
    links,
    pinned: { reel: `דף האימות 👈 ${links.reel.instagram}`, carousel: `דף האימות 👈 ${links.carousel.instagram}` },
    dm: `היי, הנה דף האימות של הרדאר: ${links.reel.instagram}`,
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
    const clean = String(x.text).replace(SHORT_HASH, " ").replace(/\b[0-9a-f]{64}\b/g, " ").replace(DATE_RE, " ").replace(/SHA-256/g, " ").replace(/(\d),(\d{3})/g, "$1$2");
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
  add("voice_label", ["instagram", "tiktok"].every((ch) => String(pkg.posts?.[ch] || "").includes(CREATIVE.voiceLabel)) && String(pkg.youtube?.description || "").includes(CREATIVE.voiceLabel), null);
  const secs = Number(measured?.seconds) || estimateSeconds(scenes);
  add("duration", secs >= CREATIVE.minSec && secs <= CREATIVE.maxSec, Math.round(secs * 10) / 10);
  if (measured) {
    add("render_format", measured.width === 1080 && measured.height === 1920 && measured.codec === "h264" && measured.audio === "aac", { w: measured.width, h: measured.height, v: measured.codec, a: measured.audio });
    add("ocr_hebrew", Array.isArray(measured.ocr) && measured.ocr.length > 0 && measured.ocr.every((o) => o.forward >= 0.6 && o.forward > o.backward), (measured.ocr || []).filter((o) => !(o.forward >= 0.6 && o.forward > o.backward)).map((o) => `${o.where}:${o.forward}/${o.backward}`).slice(0, 6));
    add("spelling", Array.isArray(measured.unknownWords) && measured.unknownWords.length === 0, (measured.unknownWords || []).slice(0, 10));
    add("slides_rendered", measured.slides === CREATIVE.slides, measured.slides);
  }
  return { ok: checks.every((c) => c.ok), checks };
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
