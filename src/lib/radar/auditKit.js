// 🔍 The reviewer's kit (the owner, 6.12, over an outside AI review that wrote "not proven enough" without seeing one
// number: "find the genius way so the answer is the data"). Any reviewer, a person or an AI with a Python sandbox,
// downloads /audit.json and runs /audit.py (standard library only) and recomputes, from the radar's own public records,
// which of its statements the bars written in advance already prove and which are still in test, with the numbers.
// The kit judges nothing by itself beyond those bars, and a reviewer's own run is the answer.
//
// The bars (the same ones /radar's "what you can rely on today" box and the frozen proof rule use, never moved by a
// result): momentum — the sealed duel's simple ranking against a random pick from the same sealed sample, ≥ 50 graded
// a side, one-sided Fisher exact p ≤ 0.01 (proven.js PROVEN_BAR); a range or a chance — ≥ 100 graded, the range held
// within 2 points of its level, the chance's Brier skill above 0 (radarPromise.js PROVEN); the radar's own pick against
// the ranking — the blind test's sealed rule (protocol SHA-256 6f6f7539…), read once on 29.12.2026. The open races (Google's own search, the trend
// companies' blogs) have no bar written in advance, so they are shown raw.
//
// The seal: the day's root text, its SHA-256, the Ed25519 signature and the radar's pinned public key, and the
// Bitcoin blocks the roots were verified in, so the reviewer checks that the board's day was issued by the radar.
// One door for both radars (the owner, 6.12: "unify everything, nothing left in shadow or unconnected"): when the
// build passes Radar 2's public proof manifest and that day's offline bundle, the kit carries them too, audit.py
// checks Radar 2's chain from its genesis, the key sealed on its first day, the day's Ed25519 signature, its Merkle book
// and its OpenTimestamps digests, and Radar 2's own statements join the claims, in test until the blind test's
// reading day (the same sealed rule). Its engine is read only, nothing of it is imported here.
// Read only: it imports the frozen proof rule and changes nothing of either radar. Pure: no network, no file.
import { PROVEN_BAR, fisherGreater, highCalls, radarPickOf } from "./proven.js";
import { PROVEN } from "../growth/radarPromise.js";

export const AUDIT_FORMAT = "likelink-radar-audit/1";
// The address people see (16.12, the completion audit: /audit named the old host as its canonical).
export const ORIGIN = "https://likelink.ai";
export const BLIND_TEST_READ = "2026-12-29";
export const PINNED_KEY = Object.freeze({ kid: "8bf2d5afd249affc", pub: "4oMcOPLvIm7cQy+BLSTx41xox397CuEkvCloqZuI/tw=", since: "2026-11-27" });
// Radar 2's key, sealed in its genesis key book on 30.11.2026 (that day's root is in Bitcoin); audit.py pins the same.
export const PINNED_KEY_2 = Object.freeze({ kid: "c6149feaa7faac2c", pub: "wY6ZTXH7LhwMhyvVdlV+6ZYs6INE5NTtQ0CPOa5yRvI=", sealedOn: "2026-11-30" });
export const BUNDLE_SPEC = "likelink-proof-bundle/1";

export const STATUS = Object.freeze({
  PROVEN: { he: "מוכח", en: "Proven" },
  NOT_MET: { he: "מתחת לרף", en: "Below its bar" },
  IN_TEST: { he: "בבדיקה", en: "In test" },
  RAW: { he: "גולמי", en: "Raw" },
});

const num = (x) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const pct = (hits, of) => (of > 0 ? Math.round((1000 * hits) / of) / 10 : null);
const iso = (x) => `⁦${x}⁩`;
const he = (n) => Number(n).toLocaleString("he-IL");
const en = (n) => Number(n).toLocaleString("en-US");
const r4 = (p) => (p === null ? null : Number(p.toPrecision(4)));

/** Two-sided sign test on won and lost mornings (ties left out). */
export function signTest(wins, losses) {
  if (!Number.isInteger(wins) || !Number.isInteger(losses) || wins < 0 || losses < 0) return null;
  const n = wins + losses;
  if (!n) return null;
  const k = Math.min(wins, losses);
  let tail = 0;
  let c = 1; // C(n, 0)
  for (let i = 0; i <= k; i++) {
    tail += c;
    c = (c * (n - i)) / (i + 1);
  }
  return Math.min(1, (2 * tail) / 2 ** n);
}

const side = (x) => ({ hits: Number.isInteger(x?.hits) ? x.hits : null, of: Number.isInteger(x?.of) ? x.of : null });

function momentumClaim(row) {
  const h = row.h;
  const rank = side(row.rank);
  const random = side(row.random);
  const line = h === 3 ? "+10%" : "+25%";
  const enough = rank.of >= PROVEN_BAR.minGraded && random.of >= PROVEN_BAR.minGraded;
  const p = enough ? fisherGreater(rank.hits, rank.of, random.hits, random.of) : null;
  const rr = pct(rank.hits, rank.of);
  const xr = pct(random.hits, random.of);
  const status = !enough ? "IN_TEST" : p !== null && p <= PROVEN_BAR.p && rr > xr ? "PROVEN" : "NOT_MET";
  return {
    id: `momentum-${h}`,
    kind: "momentum",
    h,
    statement: {
      he: `מוצרים שההזמנות שלהם גדלות הכי מהר עכשיו ממשיכים לגדול (${iso(line)} תוך ${h} ימים) יותר מבחירה אקראית מאותו מדגם חתום.`,
      en: `Products whose orders grow fastest now keep growing (${line} within ${h} days) more than a random pick from the same sealed sample.`,
    },
    data: { rank, random, rankRate: rr, randomRate: xr },
    test: { name: "fisher_one_sided_greater", p: r4(p) },
    bar: { minGraded: PROVEN_BAR.minGraded, p: PROVEN_BAR.p },
    status,
    note: {
      he: "זה הדירוג הפשוט, קו הייחוס של המבחן העיוור. התוצאה מראה שהמומנטום נמדד נכון, והיתרון של הרדאר עצמו נבדק בשורה של הבחירה שלו.",
      en: "This is the simple ranking, the blind test's yardstick. It shows the momentum is measured right; the radar's own edge is the pick's row.",
    },
  };
}

function pickClaim(row) {
  const h = row.h;
  // The protocol's own pick (proven.js radarPickOf): the leader, as the frozen 30-day report reads it.
  const mine = radarPickOf(row);
  const radar = side(mine.side);
  const rank = side(row.rank);
  const { wins, losses, ties } = mine.duel;
  const p = signTest(wins, losses);
  const direction = wins > losses ? "ahead" : wins < losses ? "behind" : "even";
  const rr = pct(radar.hits, radar.of);
  const kr = pct(rank.hits, rank.of);
  return {
    id: `radar-pick-${h}`,
    kind: "pick",
    h,
    statement: {
      he: `הבחירה של הרדאר עצמו מנצחת את הדירוג הפשוט ב־${h} ימים, לפי הכלל החתום של המבחן העיוור.`,
      en: `The radar's own pick beats the simple ranking at ${h} days, by the blind test's sealed rule.`,
    },
    data: { rule: mine.rule, radar, rank, radarRate: rr, rankRate: kr, mornings: { wins, losses, ties }, direction, leads: mine.leads },
    test: { name: "sign_test_two_sided", p: r4(p) },
    bar: { rule: "more mornings won than lost at both 3 and 7 days, two-sided sign test p <= 0.05", readOn: BLIND_TEST_READ },
    status: "IN_TEST",
    note: {
      he: `נקרא פעם אחת ב־29.12.2026 ומתפרסם כמו שהוא, גם הפסד. היום: הרדאר ${rr ?? "—"}% מול הדירוג ${kr ?? "—"}%, בקרים ${wins} ניצחו, ${losses} הפסידו, ${ties} בתיקו.`,
      en: `Read once on 29 Dec 2026 and published as it is, a loss included. Today: the radar ${rr ?? "—"}% against the ranking ${kr ?? "—"}%, mornings ${wins} won, ${losses} lost, ${ties} tied.`,
    },
  };
}

function rangeClaim(c) {
  const held = Number.isInteger(c.held) ? c.held : null;
  const n = Number.isInteger(c.n) ? c.n : null;
  const rate = n ? pct(held, n) : null;
  const status = !(n >= PROVEN.minGraded) ? "IN_TEST" : rate >= c.level - PROVEN.tolerance ? "PROVEN" : "NOT_MET";
  return {
    id: `range-${c.h}-${c.level}`,
    kind: "range",
    h: c.h,
    statement: {
      he: `טווח ${c.level}% ל־${c.h} ימים: הזמנות 30 הימים של מוצר נופלות בתוך הטווח שהרדאר נתן מראש לפחות ${c.level - PROVEN.tolerance}% מהפעמים.`,
      en: `The ${c.level}% range at ${c.h} days: a product's 30-day orders land inside the range the radar issued in advance at least ${c.level - PROVEN.tolerance}% of the time.`,
    },
    data: { n, held, rate, level: c.level },
    test: { name: "coverage_at_least_level_minus_tolerance" },
    bar: { minGraded: PROVEN.minGraded, atLeast: c.level - PROVEN.tolerance },
    status,
  };
}

/** Brier skill against always saying the base rate, in percent: 1 − Brier / (b·(1 − b)). */
export function skillFromBrier(brier, baseRatePct) {
  const b = num(baseRatePct) === null ? null : baseRatePct / 100;
  if (num(brier) === null || b === null || !(b > 0 && b < 1)) return null;
  return Math.round((1 - brier / (b * (1 - b))) * 1000) / 10;
}

function chanceClaim(c) {
  const n = Number.isInteger(c.n) ? c.n : null;
  // The public board drops a negative skill (radarBoard.js keeps a record only when it proves its level); the kit
  // computes it from the published Brier score and base rate, so a failing chance reads as below its bar, never as
  // still in test.
  const published = num(c.skill);
  const derived = published === null ? skillFromBrier(num(c.brier), num(c.baseRate)) : null;
  const skill = published ?? derived;
  const high = highCalls(c);
  const status = !(n >= PROVEN.minGraded) || skill === null ? "IN_TEST" : skill > PROVEN.minSkill ? "PROVEN" : "NOT_MET";
  const line = num(c.line);
  return {
    id: `chance-${c.h}`,
    kind: "chance",
    h: c.h,
    statement: {
      he: `הסיכוי המכויל ל־${c.h} ימים (צמיחה של ${iso(`+${line ?? "?"}%`)}) מדויק יותר מניחוש קבוע של שיעור הבסיס.`,
      en: `The calibrated chance at ${c.h} days (growth of +${line ?? "?"}%) is more accurate than always guessing the base rate.`,
    },
    data: { n, skill, skillFrom: published !== null ? "published" : derived !== null ? "brier_and_base_rate" : null, brier: num(c.brier), baseRate: num(c.baseRate), likelyCalls: high },
    test: { name: "brier_skill_above_zero" },
    bar: { minGraded: PROVEN.minGraded, skillAbove: PROVEN.minSkill },
    status,
    note: high.n
      ? { he: `מתוך ${he(high.n)} מקרים שבהם אמר 50% ומעלה, ${he(high.hits)} קרו.`, en: `Of ${en(high.n)} cases it called at 50% or more, ${en(high.hits)} happened.` }
      : undefined,
  };
}

function raceClaims(board) {
  const out = [];
  const g = board.googleRace?.all;
  if (g && Number.isInteger(g.calls)) {
    out.push({
      id: "race-google",
      kind: "race",
      statement: { he: "מי אמר ראשון: הרדאר או החיפוש של גוגל (תיבת ההשלמות, ההד והחיפושים החמים).", en: "Who said it first: the radar or Google's own search (the suggestion box, the echo and the trending searches)." },
      data: { calls: g.calls, read: g.read, radarFirst: g.ahead, googleFirst: g.googleFirst, quiet: g.quiet, lateRead: g.lateRead, unread: g.unread },
      test: { name: "raw_counts" },
      bar: null,
      status: "RAW",
      note: { he: `"נקראו מאוחר" (${he(g.lateRead ?? 0)}) הן קביעות שבקריאה הראשונה גוגל כבר הראתה אותן, ונספרות בנפרד.`, en: `"Late read" (${en(g.lateRead ?? 0)}) are calls Google already showed at their first reading, counted apart.` },
    });
  }
  const r = board.rivals?.all;
  if (r && Number.isInteger(r.calls)) {
    out.push({
      id: "race-trend-blogs",
      kind: "race",
      statement: { he: "מי אמר ראשון: הרדאר או הבלוגים הפתוחים של חברות הטרנדים.", en: "Who said it first: the radar or the trend companies' open blogs." },
      data: { calls: r.calls, compared: r.compared, radarFirst: r.ahead, theyFirst: r.rivalFirst, quiet: r.quiet, sealedBeforeTracking: r.beforeTracking },
      test: { name: "raw_counts" },
      bar: null,
      status: "RAW",
    });
  }
  const n = board.news?.all;
  if (n && Number.isInteger(n.calls)) {
    out.push({
      id: "race-news",
      kind: "race",
      statement: { he: "מי אמר ראשון: הרדאר או החדשות בעולם.", en: "Who said it first: the radar or the world's news." },
      data: { calls: n.calls, read: n.read, radarFirst: n.ahead, newsFirst: n.newsFirst, quiet: n.quiet },
      test: { name: "raw_counts" },
      bar: null,
      status: "RAW",
    });
  }
  return out;
}

function sealOf(board) {
  const L = board.ledger || {};
  const sig = L.sig || null;
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(String(L.d || "")) && /^[0-9a-f]{64}$/.test(String(L.sha256 || ""));
  if (!ok) return null;
  return {
    day: L.d,
    rootSha256: L.sha256,
    rootText: typeof L.text === "string" ? L.text : null,
    books: Number.isInteger(L.count) ? L.count : null,
    signature: sig && sig.alg === "Ed25519" ? { alg: "Ed25519", kid: sig.kid || null, b64: sig.b64 || null, message: `likelink2-radar|root|v1|${L.d}|${L.sha256}` } : null,
    key: { ...PINNED_KEY, file: `${ORIGIN}/radar-key.json` },
    bitcoin: (Array.isArray(board.anchors?.list) ? board.anchors.list : [])
      .filter((a) => /^\d{4}-\d{2}-\d{2}$/.test(String(a?.d || "")) && Number.isInteger(a?.height))
      .map((a) => ({ day: a.d, root: a.sha256 || null, height: a.height, block: a.block || null })),
  };
}

const HEX64 = /^[0-9a-f]{64}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const int = (x) => (Number.isInteger(x) ? x : null);
const day = (x) => (DAY_RE.test(String(x || "")) ? x : null);

/** Radar 2's part of the kit, from its public proof manifest and that day's offline bundle. The bundle is kept only
 *  when it is the manifest's own newest day (same root, same chain link); audit.py does the cryptography. */
export function radar2Of(manifest, bundle = null) {
  const m = manifest && typeof manifest === "object" ? manifest : null;
  if (!m || !day(m.latest_date) || !HEX64.test(String(m.latest_sha256_root || ""))) return null;
  const b = bundle && typeof bundle === "object" && bundle.spec === BUNDLE_SPEC && bundle.day === m.latest_date
    && bundle.entry?.root === m.latest_sha256_root && bundle.entry?.chain === m.latest_chain ? bundle : null;
  const a = m.bitcoin_anchor;
  const kid = typeof m.public_key_kid === "string" ? m.public_key_kid : null;
  const pub = typeof m.public_key_ed25519 === "string" ? m.public_key_ed25519 : null;
  return {
    name: "Radar 2",
    engine: typeof m.engine_version === "string" ? m.engine_version : null,
    firstDay: day(m.first_date),
    latestDay: m.latest_date,
    latestRoot: m.latest_sha256_root,
    latestChain: HEX64.test(String(m.latest_chain || "")) ? m.latest_chain : null,
    latestLock: ["LOCK", "NO_LOCK"].includes(m.latest_lock) ? m.latest_lock : null,
    sealedDays: int(m.sealed_days),
    unbrokenChainDays: int(m.unbroken_chain_days),
    chainOk: typeof m.chain_ok === "boolean" ? m.chain_ok : null,
    tamperedRecords: int(m.tampered_records_count),
    key: { kid, pub, sealedOn: day(m.public_key_sealed_on), pinned: kid === PINNED_KEY_2.kid && pub === PINNED_KEY_2.pub },
    bitcoin: a && day(a.d) && Number.isInteger(a.height) ? { day: a.d, height: a.height, block: HEX64.test(String(a.block || "")) ? a.block : null } : null,
    manifestAt: typeof m.generated_at === "string" ? m.generated_at : null,
    bundle: b,
  };
}

/** Radar 2's own statements: its picks and its traps are read by the blind test's sealed rule on its reading day,
 *  its lead time is shown raw (no bar was written for it). */
function radar2Claims(m) {
  const min = int(m.sample_min);
  return [
    {
      id: "radar2-picks",
      kind: "radar2-pick",
      statement: { he: "הבחירות של רדאר 2 מול המזל (סדר הגיבוב של אותו יום, אותה קבוצה, אותו כלל) ומול הדירוג הפשוט, על כל קביעות הצמיחה שנסגרו.", en: "Radar 2's own picks against chance (the same day's hash order, same pool, same rule) and against the simple ranking, on every closed growth claim." },
      data: { closed: int(m.sample_size_closed), minClosedASide: min, sampleStatus: typeof m.sample_status === "string" ? m.sample_status : null, spreadVsChance: num(m.verified_alpha_spread), spreadVsRanking: num(m.verified_alpha_spread_vs_ranking) },
      test: { name: "sealed_rule", p: null },
      bar: { minClosedASide: min, rule: "the blind test's sealed rule, Radar 2 by the same rule", readOn: BLIND_TEST_READ },
      status: "IN_TEST",
    },
    {
      id: "radar2-traps",
      kind: "radar2-trap",
      statement: { he: "המלכודות של רדאר 2: מוצרים מהירים שרדאר 2 קבע מראש שיישארו מתחת לקו שלהם, נבדקים לפי הכלל ההפוך.", en: "Radar 2's traps: fast products Radar 2 sealed in advance as staying under their line, graded by the inverted rule." },
      data: { closed: int(m.trap_closed), minClosed: min, accuracy: num(m.trap_accuracy) },
      test: { name: "sealed_rule", p: null },
      bar: { minClosed: min, readOn: BLIND_TEST_READ },
      status: "IN_TEST",
    },
    {
      id: "radar2-lead",
      kind: "radar2-lead",
      statement: { he: "זמן ההקדמה המאומת של רדאר 2: חציון הימים מהחתימה עד הפגיעה, על הפגיעות שנבדקו.", en: "Radar 2's verified lead time: the median days from the seal to the hit, over its graded hits." },
      data: { medianDays: num(m.verified_lead_time_days), hits: int(m.verified_lead_time_n) },
      test: { name: "raw_counts" },
      bar: null,
      status: "RAW",
    },
  ];
}

/** The kit from a sanitized public board (and, when the build read them, Radar 2's manifest and bundle). */
export function auditKit(board, { generatedAt = new Date().toISOString(), v2 = null, v2Bundle = null } = {}) {
  const radar2 = radar2Of(v2, v2Bundle);
  const claims = [];
  if (board && typeof board === "object") {
    const rows = Array.isArray(board.versus?.horizons) ? board.versus.horizons.filter((r) => Number.isInteger(r?.h)) : [];
    for (const row of rows) claims.push(momentumClaim(row));
    for (const row of rows) claims.push(pickClaim(row));
    for (const c of Array.isArray(board.promise?.coverage) ? board.promise.coverage : []) {
      if (Number.isInteger(c?.h) && [80, 90].includes(c?.level)) claims.push(rangeClaim(c));
    }
    for (const c of Array.isArray(board.promise?.chance) ? board.promise.chance : []) {
      if (Number.isInteger(c?.h)) claims.push(chanceClaim(c));
    }
    claims.push(...raceClaims(board));
  }
  if (radar2) claims.push(...radar2Claims(v2));
  const summary = { PROVEN: 0, NOT_MET: 0, IN_TEST: 0, RAW: 0 };
  for (const c of claims) summary[c.status] += 1;
  return {
    format: AUDIT_FORMAT,
    generatedAt,
    boardAt: board?.at || null,
    seal: board ? sealOf(board) : null,
    radar2,
    bars: {
      momentum: { minGraded: PROVEN_BAR.minGraded, p: PROVEN_BAR.p, test: "one-sided Fisher exact" },
      range: { minGraded: PROVEN.minGraded, tolerance: PROVEN.tolerance },
      chance: { minGraded: PROVEN.minGraded, skillAbove: PROVEN.minSkill },
      blindTest: { rule: "more mornings won than lost at both 3 and 7 days, two-sided sign test p <= 0.05", readOn: BLIND_TEST_READ },
      writtenIn: ["src/lib/radar/proven.js", "src/lib/growth/radarPromise.js", "the blind test's sealed protocol, SHA-256 6f6f753964bd6b5a9975bf585ed0ffab2f468ca4855b292efc38b4c2223c2b40"],
    },
    claims,
    summary,
    verify: {
      script: `${ORIGIN}/audit.py`,
      run: "python3 audit.py https://likelink2.vercel.app/audit.json",
      checks: [
        "SHA-256 of seal.rootText equals seal.rootSha256",
        "the Ed25519 signature of seal.signature.message verifies with the radar's pinned public key",
        "every claim's statistic and status recomputed from its counts by the bars above",
        "every seal.bitcoin block can be checked on any Bitcoin explorer; the full proofs are at /ledger",
        "Radar 2, from the bundle in radar2.bundle: its key book against its sealed SHA-256 and the pinned key, every chain link from its genesis, the day's root from its books, the Ed25519 signature, the Merkle book and the OpenTimestamps digests",
      ],
    },
    limits: [
      {
        he: "התוצאות נקראות מספירת ההזמנות של החנות עצמה, אחרי שהבחירות ננעלו מראש בשורש היומי החתום והמעוגן בביטקוין. את הקביעות על מוצרים חדשים אפשר לחשב מחדש מהקריאות היומיות שלהן בקובץ הראיות הפתוח.",
        en: "Outcomes are read from the store's own order counts after the picks were locked in the day's signed, Bitcoin-anchored root. The new-product calls can be re-graded from their daily readings in the open evidence file.",
      },
      {
        he: "השוואה למאגרים הסגורים של חברות אחרות אפשרית רק עם הנתונים שלהן. המרוצים הפתוחים (החיפוש של גוגל, הבלוגים של חברות הטרנדים, החדשות) מוצגים גולמית.",
        en: "A comparison with other companies' closed datasets needs their data. The open races (Google's search, the trend companies' blogs, the news) are shown raw.",
      },
      {
        he: "רדאר 2 פעיל: חותם כל בוקר בשרשרת אחת רציפה מהיום הראשון שלו, בחתימת Ed25519 ובעוגן בביטקוין, והסקריפט הזה מאמת את השרשרת. הבחירות שלו נקראות מול המזל ומול הדירוג הפשוט לפי הכלל החתום, ב־29.12.2026.",
        en: "Radar 2 is live: it seals every morning in one unbroken chain from its first day, signed with Ed25519 and anchored in Bitcoin, and this script verifies the chain. Its picks are read against chance and the simple ranking by the sealed rule on 29 Dec 2026.",
      },
    ],
    links: {
      board: `${ORIGIN}/radar/board.json`,
      evidence: "https://hen63165-dotcom.github.io/likelink/radar/evidence.json",
      ledger: `${ORIGIN}/ledger`,
      radarKey: `${ORIGIN}/radar-key.json`,
      v2Manifest: `${ORIGIN}/.well-known/likelink-proof.json`,
      v2Bundle: radar2?.bundle ? `${ORIGIN}/api/v2/bundle/${radar2.latestDay}` : null,
      v2Check: `${ORIGIN}/v2`,
      blindTest: `${ORIGIN}/en/blindtest`,
    },
  };
}

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function dataLine(c) {
  const d = c.data || {};
  if (c.kind === "momentum") return { he: `הדירוג ${d.rank.hits}/${d.rank.of} (${d.rankRate ?? "—"}%) · אקראי ${d.random.hits}/${d.random.of} (${d.randomRate ?? "—"}%)${c.test.p !== null ? ` · ${iso(`p = ${c.test.p}`)}` : ""}`, en: `ranking ${d.rank.hits}/${d.rank.of} (${d.rankRate ?? "—"}%) · random ${d.random.hits}/${d.random.of} (${d.randomRate ?? "—"}%)${c.test.p !== null ? ` · p = ${c.test.p}` : ""}` };
  if (c.kind === "pick") return { he: `הרדאר ${d.radar.hits}/${d.radar.of} (${d.radarRate ?? "—"}%) · הדירוג ${d.rank.hits}/${d.rank.of} (${d.rankRate ?? "—"}%) · בקרים ${d.mornings.wins}–${d.mornings.losses}–${d.mornings.ties}`, en: `radar ${d.radar.hits}/${d.radar.of} (${d.radarRate ?? "—"}%) · ranking ${d.rank.hits}/${d.rank.of} (${d.rankRate ?? "—"}%) · mornings ${d.mornings.wins}–${d.mornings.losses}–${d.mornings.ties}` };
  if (c.kind === "range") return { he: `${d.held ?? "—"} מתוך ${d.n ?? "—"} (${d.rate ?? "—"}%) · הרף ${c.bar.atLeast}% מ־${c.bar.minGraded} בדיקות`, en: `${d.held ?? "—"} of ${d.n ?? "—"} (${d.rate ?? "—"}%) · bar ${c.bar.atLeast}% from ${c.bar.minGraded} graded` };
  if (c.kind === "radar2-pick") return { he: `נסגרו ${d.closed ?? "—"} קביעות · הפער מול המזל: ${d.spreadVsChance ?? `נבנה עד ${d.minClosedASide ?? "—"} לכל צד`} · מול הדירוג: ${d.spreadVsRanking ?? "נבנה"} · נקרא ב־${c.bar.readOn}`, en: `${d.closed ?? "—"} closed · spread vs chance: ${d.spreadVsChance ?? `building to ${d.minClosedASide ?? "—"} a side`} · vs ranking: ${d.spreadVsRanking ?? "building"} · read on ${c.bar.readOn}` };
  if (c.kind === "radar2-trap") return { he: `מלכודות שנסגרו: ${d.closed ?? "—"} · דיוק: ${d.accuracy ?? `נבנה עד ${d.minClosed ?? "—"}`}`, en: `traps closed: ${d.closed ?? "—"} · accuracy: ${d.accuracy ?? `building to ${d.minClosed ?? "—"}`}` };
  if (c.kind === "radar2-lead") return { he: `חציון ${d.medianDays ?? "—"} ימים · על ${d.hits ?? "—"} פגיעות`, en: `median ${d.medianDays ?? "—"} days · over ${d.hits ?? "—"} hits` };
  if (c.kind === "chance") return { he: `${d.n ?? "—"} בדיקות · מיומנות ${d.skill ?? "—"}% · Brier ${d.brier ?? "—"} · שיעור בסיס ${d.baseRate ?? "—"}%`, en: `${d.n ?? "—"} graded · skill ${d.skill ?? "—"}% · Brier ${d.brier ?? "—"} · base rate ${d.baseRate ?? "—"}%` };
  const parts = Object.entries(d).map(([k, v]) => `${k} ${v ?? "—"}`).join(" · ");
  return { he: parts, en: parts };
}

/** The static page /audit: the same kit, readable without running anything (no script on the page). */
export function auditHtml(kit) {
  const s = kit.summary;
  const rows = kit.claims.map((c) => {
    const st = STATUS[c.status];
    const dl = dataLine(c);
    return `<li class="c c-${c.status.toLowerCase()}" id="${esc(c.id)}">
  <p class="st"><b>${esc(st.he)}</b> · ${esc(st.en)}</p>
  <p class="he">${esc(c.statement.he)}</p>
  <p class="num">${esc(dl.he)}</p>
  ${c.note ? `<p class="nt">${esc(c.note.he)}</p>` : ""}
  <p class="en" dir="ltr" lang="en">${esc(c.statement.en)}<br>${esc(dl.en)}${c.note ? `<br>${esc(c.note.en)}` : ""}</p>
</li>`;
  }).join("\n");
  const seal = kit.seal;
  const sealHtml = seal
    ? `<p>השורש של ${esc(seal.day)}: <code dir="ltr">${esc(seal.rootSha256)}</code> · ${esc(seal.books ?? "")} רשימות · חתימת Ed25519 במפתח <code dir="ltr">${esc(seal.key.kid)}</code>.</p>
<p>בלוקים של ביטקוין שבהם השורשים אומתו: ${seal.bitcoin.map((b) => `<span dir="ltr">${esc(b.day)} → ${esc(b.height)}</span>`).join(" · ") || "בדרך לבלוק"}.</p>`
    : "<p>החותם היומי נטען מהלוח הציבורי בבנייה הבאה.</p>";
  const r2 = kit.radar2;
  const r2Html = r2
    ? `<p>${esc(r2.sealedDays ?? "—")} ימים חתומים מ־<span dir="ltr">${esc(r2.firstDay ?? "—")}</span> עד <span dir="ltr">${esc(r2.latestDay)}</span> · שרשרת רציפה של ${esc(r2.unbrokenChainDays ?? "—")} ימים · ${esc(r2.tamperedRecords ?? "—")} רשומות שנערכו בדיעבד · מפתח <code dir="ltr">${esc(r2.key.kid ?? "—")}</code>${r2.bitcoin ? ` · בלוק ביטקוין <span dir="ltr">${esc(r2.bitcoin.height)}</span>` : ""}.</p>
<p>${r2.bundle ? "קובץ ההוכחה של היום כלול בערכה, והסקריפט מאמת אותו: השרשרת מהיום הראשון, ספר המפתח, השורש, החתימה, ספר מרקל וחותמות הזמן." : `קובץ ההוכחה של היום נמצא ב־<a href="${ORIGIN}/v2">/v2</a>.`}</p>`
    : `<p>המניפסט של רדאר 2: <a href="${ORIGIN}/.well-known/likelink-proof.json">likelink-proof.json</a>.</p>`;
  const limits = kit.limits.map((l) => `<li><p>${esc(l.he)}</p><p class="en" dir="ltr" lang="en">${esc(l.en)}</p></li>`).join("\n");
  const day = String(kit.generatedAt || "").slice(0, 10);
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ערכת הבודק · LikeLink Radar</title>
<meta name="description" content="ערכת הבודק של רדאר LikeLink: כל טענה של הרדאר עם המספרים שלה, הרף שנכתב מראש והסטטוס, וסקריפט שכל בודק מריץ בעצמו כדי לחשב הכול מחדש מהרישום החתום.">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${ORIGIN}/audit">
<link rel="alternate" type="application/json" href="${ORIGIN}/audit.json">
<style>
:root{--bg:#fbfbfd;--ink:#18181b;--mut:#52525b;--line:#e4e4e7;--ok:#047857;--warn:#b45309;--card:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#0b0b0d;--ink:#f4f4f5;--mut:#a1a1aa;--line:#27272a;--ok:#34d399;--warn:#fbbf24;--card:#141417}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 Heebo,system-ui,sans-serif}
main{max-width:880px;margin:0 auto;padding:24px 16px 64px}h1{font-size:30px;margin:0 0 6px}h2{font-size:20px;margin:28px 0 8px}
.lead{color:var(--mut)}.sum{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.sum span{border:1px solid var(--line);padding:6px 10px;background:var(--card)}
ol,ul{padding:0;margin:0;list-style:none;display:grid;gap:10px}.c,.lim li{background:var(--card);border:1px solid var(--line);padding:12px 14px}
.c p{margin:2px 0}.st{font-size:14px}.c-proven .st b{color:var(--ok)}.c-not_met .st b{color:var(--warn)}.num{font-variant-numeric:tabular-nums;font-weight:600}
.nt,.en{color:var(--mut);font-size:14px}.en{text-align:left}code{font-size:13px;word-break:break-all}pre{background:var(--card);border:1px solid var(--line);padding:10px;overflow:auto;direction:ltr;text-align:left}
a{color:inherit}
</style>
</head>
<body>
<main>
<h1>ערכת הבודק של הרדאר</h1>
<p class="lead">שני הרדארים בדלת אחת. כל טענה של הרדאר, עם המספרים שלה, הרף שנכתב מראש והסטטוס. בודק חיצוני, אדם או בינה מלאכותית, מוריד את הקובץ ומריץ את הסקריפט, וכך מחשב בעצמו הכול מחדש מהרישום החתום.</p>
<p class="lead" dir="ltr" lang="en" style="text-align:left">Every statement the radar makes, with its numbers, the bar written in advance and its status. Any reviewer, a person or an AI with a Python sandbox, downloads <a href="${ORIGIN}/audit.json">audit.json</a> and runs <a href="${ORIGIN}/audit.py">audit.py</a> (standard library only) to recompute everything from the sealed record.</p>
<p>עודכן: <time datetime="${esc(day)}" data-updated>${esc(day)}</time> · לוח הרדאר מ־<span dir="ltr">${esc(kit.boardAt || "—")}</span></p>
<div class="sum"><span>מוכח: ${s.PROVEN}</span><span>בבדיקה: ${s.IN_TEST}</span><span>מתחת לרף: ${s.NOT_MET}</span><span>גולמי: ${s.RAW}</span></div>
<h2>איך בודקים בעצמך</h2>
<pre>curl -sO ${ORIGIN}/audit.py
python3 audit.py ${ORIGIN}/audit.json</pre>
<p>הסקריפט בודק שה־SHA-256 של טקסט השורש שווה לשורש, מאמת את חתימת Ed25519 במפתח הקבוע של הרדאר, ומחשב מחדש כל מבחן וכל סטטוס מהספירות לפי הרפים.</p>
<h2>הטענות</h2>
<ol>
${rows}
</ol>
<h2>החותם של היום</h2>
${sealHtml}
<h2>רדאר 2: השרשרת החתומה</h2>
${r2Html}
<h2>מה הערכה מראה, ומה בודקים במקום אחר</h2>
<ul class="lim">
${limits}
</ul>
<p><a href="${ORIGIN}/ledger">ספר ההוכחות הפתוח</a> · <a href="${ORIGIN}/radar">הרדאר</a> · <a href="${ORIGIN}/en/blindtest">המבחן העיוור</a> · <a href="${ORIGIN}/.well-known/likelink-proof.json">רדאר 2: מניפסט ההוכחה</a></p>
</main>
</body>
</html>
`;
}
