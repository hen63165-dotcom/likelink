// 🛡️ What you can rely on today (the owner, 5.12: "everything reliable and without lies… so people have someone to
// really lean on, naturally and reliably, one tool, the radar"). The radar's page has dozens of instruments; this
// box says, in one place, which of its statements the sealed and graded records already prove, each with its own
// numbers, and which are still being tested, each with its result as it is and its next grading day.
//
// The bars are written here, before anyone reads the box, and never move with the results:
//   • momentum: the sealed daily duel's simple ranking (the fastest order growth now) against a random pick from the
//     same sealed sample, at least `minGraded` graded picks a side, one-sided Fisher exact test p ≤ `p`;
//   • the range: the existing proof rule (radarPromise.js provenOf: ≥ 100 graded, held within 2 points of its level);
//   • the chance: the same rule's skill (≥ 100 graded, Brier skill above 0), and the cases it called "more likely than
//     not" (said ≥ `highSaid`%) printed with their count once there are `highMin` of them;
//   • everything else on the board that makes a call (the radar's own pick in the blind test, the early calls, the
//     new products against the yardsticks, the takeoff) stays "in test", with its numbers and its next day.
// Read only: it imports the frozen radar's own proof rule and changes nothing of it. Pure: no network, no file.
import { provenOf } from "../growth/radarPromise.js";

/**
 * The radar's own pick in the sealed blind test, by its sealed protocol (radarVersus.js VERSUS_PROTOCOL: "the radar's
 * pick: each morning the rule with the best graded record so far … the simple ranking when it leads") — the `leader`
 * row, exactly as the frozen 30-day report reads it (radarScorecard.js: the leader's duel once it has a graded
 * morning, else the v1 sheets' pick). Never the `radar` row: that is the retired low-end rule ("it orders nothing
 * since 28.11"); on 6.12 the reviewer's kit showed it as the radar's pick (19% against 32.3%) by mistake.
 */
export function radarPickOf(row = {}) {
  const ld = row.leaderDuel || {};
  const hasLeader = (Number(ld.wins) || 0) + (Number(ld.losses) || 0) + (Number(ld.ties) || 0) > 0;
  const rule = hasLeader ? "leader" : "pick";
  const raw = row[rule] || {};
  const of = Number.isFinite(raw.of) ? raw.of : 0;
  const hits = Number.isFinite(raw.hits) ? raw.hits : 0;
  const d = (hasLeader ? row.leaderDuel : row.pickDuel) || {};
  const int = (x) => (Number.isInteger(x) ? x : 0);
  return {
    rule,
    side: { hits, of, rate: Number.isFinite(raw.rate) ? raw.rate : of ? Math.round((hits / of) * 1000) / 10 : null },
    duel: { wins: int(d.wins), losses: int(d.losses), ties: int(d.ties) },
    leads: Array.isArray(row.leads) ? row.leads.filter((x) => typeof x === "string").slice(-10) : [],
  };
}

export const PROVEN_BAR = Object.freeze({
  minGraded: 50, // graded picks a side before momentum is a statement
  p: 0.01, // one-sided Fisher exact test, the ranking above chance
  highSaid: 50, // "more likely than not"
  highMin: 20, // cases said at or above it before that line is printed
});

const num = (x) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const fmt = (x) => (Number.isInteger(x) ? String(x) : String(Math.round(x * 10) / 10));
const he = (n) => Number(n).toLocaleString("he-IL");
const en = (n) => Number(n).toLocaleString("en-US");
const iso = (x) => `\u2066${x}\u2069`; // a signed number or a formula, left to right inside Hebrew
const dm = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : null);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmEn = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}` : null);

/** log n! */
const lf = (() => { const c = [0]; return (n) => { for (let i = c.length; i <= n; i++) c[i] = c[i - 1] + Math.log(i); return c[n]; }; })();

/** One-sided Fisher exact test: the chance of a ≥ `a` successes in group 1 (a of n1) given b of n2, under no difference. */
export function fisherGreater(a, n1, b, n2) {
  if (![a, n1, b, n2].every((x) => Number.isInteger(x) && x >= 0) || a > n1 || b > n2 || n1 + n2 === 0) return null;
  const k = a + b;
  const N = n1 + n2;
  const logC = (n, r) => lf(n) - lf(r) - lf(n - r);
  const denom = logC(N, k);
  let p = 0;
  for (let x = a; x <= Math.min(k, n1); x++) p += Math.exp(logC(n1, x) + logC(n2, k - x) - denom);
  return Math.min(1, p);
}

/** The cases the radar called "more likely than not" at one horizon: { n, hits } from its graded reliability bins. */
export function highCalls(chance, { bar = PROVEN_BAR } = {}) {
  let n = 0, hits = 0;
  for (const b of Array.isArray(chance?.bins) ? chance.bins : []) {
    if (!(num(b?.from) >= bar.highSaid) || !(num(b?.n) > 0) || num(b?.happened) === null) continue;
    n += b.n;
    hits += Math.round((b.n * b.happened) / 100);
  }
  return { n, hits };
}

/**
 * The box's content from a sanitized board: { proven: [{ id, he, en }], testing: [{ id, he, en }] }.
 * A statement enters `proven` only when its own record passes its bar today; the rest of the board's calls are listed
 * under `testing` with their numbers as they are.
 */
export function provenFacts(board, { bar = PROVEN_BAR } = {}) {
  const proven = [];
  const testing = [];
  if (!board || typeof board !== "object") return { proven, testing };

  // 1. What grows now keeps growing: the sealed duel's ranking against a random pick from the same sample.
  for (const row of Array.isArray(board.versus?.horizons) ? board.versus.horizons : []) {
    const h = num(row?.h);
    const r = row?.rank, x = row?.random;
    if (!h || !(num(r?.of) >= bar.minGraded) || !(num(x?.of) >= bar.minGraded)) continue;
    const p = fisherGreater(r.hits, r.of, x.hits, x.of);
    if (p === null || p > bar.p || !(r.rate > x.rate)) continue;
    const line = h === 3 ? "+10%" : "+25%";
    proven.push({
      id: `momentum-${h}`,
      he: `מוצרים שההזמנות שלהם גדלות הכי מהר עכשיו המשיכו לגדול (${iso(line)} תוך ${h} ימים) ב־${fmt(r.rate)}% מהמקרים, מול ${fmt(x.rate)}% בבחירה אקראית מאותו מדגם. ${he(r.of)} בחירות חתומות לכל צד, מבחן פישר ${iso(`p < ${bar.p}`)}. זה הדירוג הפשוט, קו הייחוס של המבחן העיוור.`,
      en: `Products whose orders grow fastest now kept growing (${line} within ${h} days) in ${fmt(r.rate)}% of cases, against ${fmt(x.rate)}% for a random pick from the same sample. ${en(r.of)} sealed picks a side, Fisher's test p < ${bar.p}. This is the simple ranking, the blind test's yardstick.`,
    });
  }

  // 2 and 3. The ranges and the chance, by the frozen radar's own proof rule.
  const prom = board.promise;
  const rule = provenOf({ coverage: prom?.coverage, chance: prom?.chance });
  for (const h of [3, 7, 14]) {
    const pr = rule[h];
    if (!pr) continue;
    const r = pr.r90 ? { level: 90, ...pr.r90 } : pr.r80 ? { level: 80, ...pr.r80 } : null;
    if (r) proven.push({
      id: `range-${h}`,
      he: `טווח ההזמנות ל־${h} ימים שהרדאר נותן ב־${r.level}% ביטחון התקיים ב־${fmt(r.rate)}% מ־${he(r.n)} מקרים שקיבלו ציון.`,
      en: `The ${h}-day order range the radar gives at ${r.level}% held in ${fmt(r.rate)}% of ${en(r.n)} graded cases.`,
    });
    const c = (Array.isArray(prom?.chance) ? prom.chance : []).find((x) => x?.h === h);
    if (pr.chance && c) {
      const hi = highCalls(c, { bar });
      const tail = hi.n >= bar.highMin ? { he: ` כשהרדאר אמר ${bar.highSaid}% ומעלה, זה קרה ב־${hi.hits} מתוך ${hi.n}.`, en: ` When it said ${bar.highSaid}% or more, it happened in ${hi.hits} of ${hi.n}.` } : { he: "", en: "" };
      proven.push({
        id: `chance-${h}`,
        he: `הסיכוי המכויל ל־${h} ימים מדויק ב־${fmt(pr.chance.skill)}% יותר מאשר לומר תמיד את השיעור הבסיסי (${he(pr.chance.n)} מקרים, ציון ברייר).${tail.he}`,
        en: `The ${h}-day calibrated chance is ${fmt(pr.chance.skill)}% more accurate than always saying the base rate (${en(pr.chance.n)} cases, Brier score).${tail.en}`,
      });
    }
  }
  // The ranges and chances graded but below their bar: in test, as they are.
  for (const c of Array.isArray(prom?.coverage) ? prom.coverage : []) {
    if (c?.level !== 90 || !(num(c?.n) > 0) || rule[c.h]?.r90 || rule[c.h]?.r80) continue;
    testing.push({ id: `range-${c.h}`, he: `טווח ל־${c.h} ימים: התקיים ב־${fmt(c.rate)}% מ־${he(c.n)} כשנאמר 90%. נמדד כל בוקר עד שיעמוד ברף.`, en: `The ${c.h}-day range: held in ${fmt(c.rate)}% of ${en(c.n)} when 90% was said. Measured every morning until it meets its bar.` });
  }
  for (const c of Array.isArray(prom?.chance) ? prom.chance : []) {
    if (!(num(c?.n) > 0) || rule[c.h]?.chance) continue;
    // The board keeps a skill only between 0 and 100; below 0 it is read from the Brier score and the base rate.
    const base = num(c.baseRate) !== null ? c.baseRate / 100 : null;
    const below = num(c.skill) === null && num(c.brier) !== null && base !== null && c.brier >= base * (1 - base);
    if (num(c.skill) !== null) testing.push({ id: `chance-${c.h}`, he: `הסיכוי ל־${c.h} ימים: ציון ברייר ${fmt(c.skill)}% מול השיעור הבסיסי, על ${he(c.n)} מקרים. נמדד עד שיעמוד ברף.`, en: `The ${c.h}-day chance: Brier skill ${fmt(c.skill)}% against the base rate, over ${en(c.n)} cases. Measured until it meets its bar.` });
    else if (below) testing.push({ id: `chance-${c.h}`, he: `הסיכוי ל־${c.h} ימים: על ${he(c.n)} מקרים שקיבלו ציון הוא עדיין פחות מדויק מהשיעור הבסיסי (${fmt(c.baseRate)}%). נמדד כל בוקר.`, en: `The ${c.h}-day chance: over ${en(c.n)} graded cases it is still less accurate than the base rate (${fmt(c.baseRate)}%). Measured every morning.` });
  }

  // 4. The radar's own pick in the sealed blind test, against the simple ranking: the protocol's pick (radarPickOf).
  const v3 = (Array.isArray(board.versus?.horizons) ? board.versus.horizons : []).find((x) => x?.h === 3);
  const mine = v3 ? radarPickOf(v3) : null;
  if (num(mine?.side?.of) > 0 && num(v3?.rank?.of) > 0) {
    const d = mine.duel;
    const pr = num(mine.side.rate);
    const lead = d.wins > d.losses ? { he: "הבחירה של הרדאר מובילה כרגע", en: "the radar's pick leads for now" } : d.wins < d.losses ? { he: "הדירוג הפשוט מוביל כרגע", en: "the simple ranking leads for now" } : { he: "שוויון כרגע", en: "level for now" };
    const report = dm(board.versus?.protocol?.report);
    const reportEn = dmEn(board.versus?.protocol?.report);
    testing.push({
      id: "blind-test",
      he: `המבחן העיוור, 3 ימים: הבחירה של הרדאר ${fmt(pr)}% מול הדירוג הפשוט ${fmt(v3.rank.rate)}%, ${lead.he} (בקרים: ${d.wins} ניצחונות, ${d.losses} הפסדים, ${d.ties} תיקו).${report ? ` הדוח החתום ב־${report}.` : ""}`,
      en: `The blind test, 3 days: the radar's pick ${fmt(pr)}% against the simple ranking ${fmt(v3.rank.rate)}%, ${lead.en} (mornings: ${d.wins} won, ${d.losses} lost, ${d.ties} tied).${reportEn ? ` The sealed report on ${reportEn}.` : ""}`,
    });
  }

  // 5. The early calls ("before everyone").
  const rec = board.record;
  if (num(rec?.calls) > 0) {
    const next = dm(rec.nextDue);
    const nextEn = dmEn(rec.nextDue);
    testing.push({
      id: "early",
      he: `קביעות "לפני כולם": נחתמו ${rec.calls}, קיבלו ציון ${rec.graded}, פגיעות ${rec.hits}.${next ? ` הציון הבא ב־${next}.` : ""}`,
      en: `"Before everyone" calls: ${rec.calls} sealed, ${rec.graded} graded, ${rec.hits} of them hits.${nextEn ? ` The next grade on ${nextEn}.` : ""}`,
    });
  }

  // 6. New products against the yardsticks.
  const bv = board.baseline?.versus;
  if (num(bv?.radar?.graded) > 0) {
    const s = (x) => `${x?.hits ?? 0}/${x?.graded ?? 0}`;
    testing.push({
      id: "new-products",
      he: `מוצרים חדשים (${iso("+50%")} תוך 14 יום): הרדאר ${s(bv.radar)}, הדירוג הפשוט ${s(bv.naive)}, בחירה אקראית ${s(bv.random)}. כל צד צריך לפחות ${bv.minGraded ?? 3} ציונים לפני השוואה.`,
      en: `New products (+50% within 14 days): the radar ${s(bv.radar)}, the simple ranking ${s(bv.naive)}, a random pick ${s(bv.random)}. Each side needs at least ${bv.minGraded ?? 3} grades before a comparison.`,
    });
  }

  // 7. The takeoff (at least doubled within 7 days).
  const t = board.takeoff;
  if (num(t?.graded) > 0) {
    const s = (x) => `${x?.hits ?? 0}/${x?.of ?? 0}`;
    testing.push({
      id: "takeoff",
      he: `הזינוק (פי 2 תוך 7 ימים): הרדאר ${s(t.radar)}, הדירוג הפשוט ${s(t.rank)}, בחירה אקראית ${s(t.random)}.`,
      en: `The takeoff (doubled within 7 days): the radar ${s(t.radar)}, the simple ranking ${s(t.rank)}, a random pick ${s(t.random)}.`,
    });
  }
  return { proven, testing };
}
