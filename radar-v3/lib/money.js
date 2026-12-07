// 💸 The promotion-money study: does the money a seller commits to promotion, before any order shows it, tell the
// radar something the simple ranking cannot know? (the owner, 5.12 night: "find, from everything I wrote, the way
// that is above everyone"; her text: whoever puts money into promotion decides what scales, so be before that
// money becomes sales.) On AliExpress a seller pays the affiliates who promote a product a commission it chooses
// per product, and a seller can join the platform's hot programme to pay them more; creators, coupon and cashback
// sites follow that money before the orders come. The owner's own affiliate API returns the rate for every item it reads
// (aliexpress.affiliate.productdetail.get: commission_rate, and hot_product_commission_rate for a product in the
// platform's hot programme). Until now the radar kept only "pays commission: yes/no".
//
// What the probe of 5.12 night found (Radar V3 probe, run 47582221524, one morning's rates, no outcome read): the
// ordinary rate is the category's, never the seller's — 7% or 9%, one rate in every one of the 52 categories with
// 10+ read items of the race's pool (2,199 read). The seller's own choice is the platform's hot programme: 208 of
// the 2,199 pay a hot rate, from 8% to 90%. That is the money this study follows.
//
// Written before its first sheet, after that probe and before any outcome was read, and never moved after it:
//   • the pool: the race's own pool (this year's listings the radar measures, 10+ orders in 30 days, a pace, no
//     holiday listing), read whole by item number each morning by the hunter's own morning run only (never a
//     push): orders, the ordinary rate, the hot rate, the top category.
//   • two tests, the sharper first; an item enters the study once, on the first morning it is paired:
//       joined — this morning the item pays a hot rate above its ordinary rate, and its last reading in the 3
//                days before paid none: the seller has just decided to pay more for promotion. Its twin had no
//                hot rate on both readings.
//       more   — the item pays a hot rate above its ordinary rate this morning; its twin pays none.
//   • the twin: from the same top category, the same morning, its orders within half to twice the item's, the
//     closest pace by the radar's own readings up to that morning (ties by item number), without replacement.
//     Items take their turn in an order seeded by the day (never by an outcome), at most 200 pairs a test a
//     morning.
//   • the outcome: the store's 30-day orders read by item number on the due day or the day after, the duel's own
//     lines from the base — +10% in 3 days, +25% in 7 (`reached`); an unread side drops the pair.
//   • the verdict: the seller's money is information the ranking lacks only when the pairs where the item hit and
//     its twin missed outnumber the reverse, two-sided sign test p ≤ 0.05. Printed raw either way.
// Look only: the hunter's own encrypted file, never public, never sealed, never a pick. Pure: no network, no file.
import { reached, signTest } from "../../src/lib/growth/radarBacktest.js";

const DAYMS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAYMS);
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
const mix = (s) => { let h = fnv(s); h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; };

export const MONEY = Object.freeze({
  tests: Object.freeze(["joined", "more"]),
  minOrders: 10,
  lastDays: 3,
  band: 2,
  pairs: 200,
  lines: Object.freeze([Object.freeze({ h: 3, line: 10 }), Object.freeze({ h: 7, line: 25 })]),
  slack: 1,
  keepDays: 30,
  p: 0.05,
  // 🥊 The money duel (the owner, 7.12: "how does the radar beat the simple ranking, for real, without lies"),
  // written before its first sheet: the duel's own question on the same pool — 20 picks a morning, +10% in 3
  // days, +25% in 7 — the simple ranking's top 20 by pace against the same ranking told one thing it cannot see:
  // within its top 40, the products whose seller pays more for promotion come first (pace order kept on each
  // side), then the rest; the first 20. Won only with more graded mornings won than lost, two-sided sign test
  // p ≤ 0.05, and a higher hit share; ties and losses printed.
  duel: Object.freeze({ k: 20, wide: 40 }),
  // ⚖️ The decisive forward test (the owner, 7.12: "every forecast sealed before the outcome, every method on the
  // same pool and the same dates: 3, 7 and 14 days, categories and markets, every miss kept, significant"), written
  // before the duel's first sheet: the duel's own lines plus 14 days (+50%, the new products' line); a chance side
  // (the day's hash order); each pick's top category; the sheet's SHA-256 printed in the public run log before any
  // outcome; per side and line a sign test over mornings AND a one-sided Fisher test over all picks; a category is
  // judged only with `catMin` graded picks a side.
  duelLines: Object.freeze([Object.freeze({ h: 3, line: 10 }), Object.freeze({ h: 7, line: 25 }), Object.freeze({ h: 14, line: 50 })]),
  catMin: 20,
});

/** A store answer's rate ("7.0%", "7", 7) as a number, or null. */
export function rateOf(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = parseFloat(String(v).replace("%", ""));
  return Number.isFinite(n) ? n : null;
}

const paysHot = (r) => Number.isFinite(r?.hot) && r.hot > 0;
const paysMore = (r) => paysHot(r) && Number.isFinite(r.rate) && r.hot > r.rate;

/** Which side of a test an item is on this morning: "item", "twin" or null. prev = its hot rate at its last reading (or undefined). */
export function sideOf(test, r, prev) {
  if (!r || !Number.isFinite(r.o)) return null;
  const noHot = !paysHot(r) && (r.hot === 0 || r.hot === null);
  if (test === "more") return paysMore(r) ? "item" : noHot ? "twin" : null;
  if (test === "joined") {
    if (prev === undefined || (Number.isFinite(prev) && prev > 0)) return null;
    return paysMore(r) ? "item" : noHot ? "twin" : null;
  }
  return null;
}

/** The hot rate each item paid at its last reading within `lastDays` before today: { [id]: rate|null }. */
export function lastHot(book = {}, today, { rules = MONEY } = {}) {
  const out = {};
  for (const [id, v] of Object.entries(book.last || {})) {
    if (!Array.isArray(v) || !DAY.test(String(v[0])) || v[0] >= today || dayNum(today) - dayNum(v[0]) > rules.lastDays) continue;
    out[id] = Number.isFinite(v[1]) ? v[1] : null;
  }
  return out;
}

/** This morning's hot rates remembered for tomorrow's "joined" (only the pool's items, the newest reading). */
export function rememberHot(book = {}, reads = {}, today) {
  const last = {};
  for (const [id, r] of Object.entries(reads)) last[id] = [today, Number.isFinite(r?.hot) ? r.hot : null];
  return { ...book, last };
}

/**
 * The morning's sheet: reads = { [id]: { o, rate, hot, cat, cat1 } } (the store's answer by item number),
 * paces = { [id]: weekly pace by the radar's own readings }, seen = ids already in the study.
 * prev = each item's hot rate at its last reading (lastHot). Returns { day, pairs, counts }.
 */
export function moneySheet(day, reads = {}, paces = {}, seen = {}, { rules = MONEY, prev = {} } = {}) {
  const used = new Set(Object.keys(seen));
  const pairs = [];
  const counts = {};
  for (const test of rules.tests) {
    const items = [], twins = [];
    for (const [id, r] of Object.entries(reads)) {
      if (used.has(id) || !Number.isFinite(paces[id]) || !(r?.o >= rules.minOrders) || !r.cat1) continue;
      const s = sideOf(test, r, prev[id]);
      const row = { id, o: r.o, pace: paces[id], cat1: r.cat1, rate0: Number.isFinite(r.rate) ? r.rate : null };
      if (s === "item") items.push(row);
      else if (s === "twin") twins.push(row);
    }
    items.sort((a, b) => mix(`money|${test}|${day}|${a.id}`) - mix(`money|${test}|${day}|${b.id}`) || (a.id < b.id ? -1 : 1));
    twins.sort((a, b) => (a.id < b.id ? -1 : 1));
    let made = 0;
    for (const it of items) {
      if (made >= rules.pairs) break;
      if (used.has(it.id)) continue;
      let best = null;
      for (const t of twins) {
        if (used.has(t.id) || t.cat1 !== it.cat1 || t.o < it.o / rules.band || t.o > it.o * rules.band) continue;
        if (!best || Math.abs(t.pace - it.pace) < Math.abs(best.pace - it.pace)) best = t;
      }
      if (!best) continue;
      used.add(it.id); used.add(best.id);
      pairs.push({ test, a: { id: it.id, o: it.o, pace: it.pace, rate0: it.rate0 }, b: { id: best.id, o: best.o, pace: best.pace, rate0: best.rate0 } });
      made++;
    }
    counts[test] = { items: items.length, twins: twins.length, pairs: made };
  }
  return { day, pairs, counts };
}

/** Adds a sheet and remembers its items (each item enters the study once). */
export function addSheet(book = {}, sheet) {
  const seen = { ...(book.seen || {}) };
  for (const p of sheet.pairs) { seen[p.a.id] = sheet.day; seen[p.b.id] = sheet.day; }
  return { ...book, sheets: { ...(book.sheets || {}), [sheet.day]: { pairs: sheet.pairs, counts: sheet.counts } }, seen };
}

/** The item numbers to read this morning: every pair side whose due day is today or yesterday and still unread. */
export function dueIds(book = {}, today, { rules = MONEY } = {}) {
  const ids = new Set();
  for (const [day, s] of Object.entries(book.sheets || {})) {
    for (const { h } of rules.lines) {
      const late = dayNum(today) - (dayNum(day) + h);
      if (late < 0 || late > rules.slack) continue;
      for (const p of s.pairs) for (const side of [p.a, p.b]) if (!Number.isFinite(side[`y${h}`])) ids.add(side.id);
    }
  }
  return [...ids].sort();
}

/** This morning's readings written into the pairs that are due. orders = { [id]: orders }, rates likewise. */
export function recordOutcomes(book = {}, orders = {}, today, { rules = MONEY, rates = {} } = {}) {
  const sheets = {};
  for (const [day, s] of Object.entries(book.sheets || {})) {
    const pairs = s.pairs.map((p) => {
      const q = { ...p, a: { ...p.a }, b: { ...p.b } };
      for (const { h } of rules.lines) {
        const late = dayNum(today) - (dayNum(day) + h);
        if (late < 0 || late > rules.slack) continue;
        for (const side of [q.a, q.b]) {
          if (!Number.isFinite(side[`y${h}`]) && Number.isFinite(orders[side.id])) side[`y${h}`] = orders[side.id];
          if (side.r === undefined && Number.isFinite(rates[side.id])) side.r = rates[side.id];
        }
      }
      return q;
    });
    sheets[day] = { ...s, pairs };
  }
  return { ...book, sheets };
}

/** Old sheets and old memory dropped. */
export function pruneBook(book = {}, today, { rules = MONEY } = {}) {
  const sheets = {}, seen = {};
  for (const [d, s] of Object.entries(book.sheets || {})) if (DAY.test(d) && dayNum(today) - dayNum(d) <= rules.keepDays) sheets[d] = s;
  for (const [id, d] of Object.entries(book.seen || {})) if (DAY.test(d) && dayNum(today) - dayNum(d) <= rules.keepDays) seen[id] = d;
  const duel = {};
  for (const [d, x] of Object.entries(book.duel || {})) if (DAY.test(d) && dayNum(today) - dayNum(d) <= rules.keepDays) duel[d] = x;
  return { ...book, sheets, seen, ...(book.duel ? { duel } : {}) };
}

/** One test at one line, over every sheet: wins (the item hit, its twin missed) against losses, sign test. */
export function moneyVerdict(book = {}, test, { h, line }, { rules = MONEY } = {}) {
  let pairs = 0, graded = 0, hits = 0, twinHits = 0, wins = 0, losses = 0;
  for (const s of Object.values(book.sheets || {})) {
    for (const p of s.pairs) {
      if (p.test !== test) continue;
      pairs++;
      const ya = p.a[`y${h}`], yb = p.b[`y${h}`];
      if (!Number.isFinite(ya) || !Number.isFinite(yb)) continue;
      graded++;
      const ha = reached(p.a.o, ya, line), hb = reached(p.b.o, yb, line);
      if (ha) hits++;
      if (hb) twinHits++;
      if (ha && !hb) wins++; else if (!ha && hb) losses++;
    }
  }
  const p = signTest(wins, losses);
  return { pairs, graded, hits, twinHits, wins, losses, p, leads: wins > losses && p !== null && p <= rules.p };
}

/**
 * 🥊 The money duel's sheet for one morning: ranking = the pool by weekly pace (ties by item number); money = the
 * ranking's top `wide`, the sellers who pay more first, then the rest, the first `k`. base = each pick's orders.
 * From the sheet of 8.12 (written 7.12, before the duel's first sheet; the owner: "find a way it does win, without
 * lying"), two more sides when the run passes each item's noise z (radarModels.js richFeatures `z`, the growth that
 * beats the counting noise — the existing radar's own 7-day leader since 3.12): `noise` = the pool by that z, the
 * first `k`; `noiseMoney` = its top `wide`, the sellers who pay more first, the first `k`. Same pool, same reads,
 * same lines, each graded against the same simple ranking by the same rule.
 */
export function duelSheet(reads = {}, paces = {}, { rules = MONEY, zs = null, day = "" } = {}) {
  const pool = Object.keys(reads).filter((id) => Number.isFinite(paces[id]) && reads[id]?.o >= rules.minOrders)
    .sort((a, b) => paces[b] - paces[a] || (a < b ? -1 : 1));
  const { k, wide } = rules.duel;
  const payFirst = (ids) => [...ids.filter((id) => paysMore(reads[id])), ...ids.filter((id) => !paysMore(reads[id]))];
  const rank = pool.slice(0, k);
  const top = pool.slice(0, wide);
  const money = payFirst(top).slice(0, k);
  const out = { rank, money };
  if (zs && typeof zs === "object") {
    const byZ = pool.filter((id) => Number.isFinite(zs[id])).sort((a, b) => zs[b] - zs[a] || paces[b] - paces[a] || (a < b ? -1 : 1));
    if (byZ.length >= wide) { out.noise = byZ.slice(0, k); out.noiseMoney = payFirst(byZ.slice(0, wide)).slice(0, k); }
  }
  if (day) out.random = [...pool].sort((a, b) => mix(`${day}|${a}`) - mix(`${day}|${b}`) || (a < b ? -1 : 1)).slice(0, k);
  const base = {}, cat = {};
  for (const ids of Object.values(out)) for (const id of ids) { base[id] = reads[id].o; if (reads[id].cat1) cat[id] = String(reads[id].cat1).slice(0, 40); }
  return { ...out, base, cat, paying: top.filter((id) => paysMore(reads[id])).length, pool: pool.length };
}

/** The duel's challengers, in the order they are printed (random is the chance yardstick). */
export const DUEL_SIDES = Object.freeze(["money", "noise", "noiseMoney", "random"]);

/** The exact text whose SHA-256 is printed before any outcome: day, then each side's item numbers, then the bases. */
export function duelText(day, sheet) {
  const sides = ["rank", ...DUEL_SIDES].filter((k) => Array.isArray(sheet?.[k]));
  const lines = [`duel|${day}`, ...sides.map((k) => `${k}|${sheet[k].join(",")}`)];
  for (const id of Object.keys(sheet?.base || {}).sort()) lines.push(`base|${id}|${sheet.base[id]}`);
  return lines.join("\n");
}

/** One-sided Fisher exact test: P(the side's hits ≥ a) under no difference. */
export function fisherGreater(a, n1, b, n2) {
  const N = n1 + n2, K = a + b;
  if (!n1 || !n2) return null;
  const lf = (n) => { let x = 0; for (let i = 2; i <= n; i++) x += Math.log(i); return x; };
  const lc = (n, k) => lf(n) - lf(k) - lf(n - k);
  let p = 0;
  for (let x = a; x <= Math.min(n1, K); x++) p += Math.exp(lc(n1, x) + lc(n2, K - x) - lc(N, K));
  return Math.min(1, p);
}

/** Adds the morning's duel sheet. */
export function addDuel(book = {}, day, sheet) {
  return { ...book, duel: { ...(book.duel || {}), [day]: { ...sheet, y: {} } } };
}

/** The duel's picks due today or yesterday and still unread. */
export function duelDueIds(book = {}, today, { rules = MONEY } = {}) {
  const ids = new Set();
  for (const [day, s] of Object.entries(book.duel || {})) {
    for (const { h } of rules.duelLines || rules.lines) {
      const late = dayNum(today) - (dayNum(day) + h);
      if (late < 0 || late > rules.slack) continue;
      for (const id of Object.keys(s.base || {})) if (!Number.isFinite(s.y?.[h]?.[id])) ids.add(id);
    }
  }
  return [...ids].sort();
}

/** This morning's readings written into the duel's due picks. */
export function recordDuel(book = {}, orders = {}, today, { rules = MONEY } = {}) {
  const duel = {};
  for (const [day, s] of Object.entries(book.duel || {})) {
    const y = { ...(s.y || {}) };
    for (const { h } of rules.duelLines || rules.lines) {
      const late = dayNum(today) - (dayNum(day) + h);
      if (late < 0 || late > rules.slack) continue;
      const row = { ...(y[h] || {}) };
      for (const id of Object.keys(s.base || {})) if (!Number.isFinite(row[id]) && Number.isFinite(orders[id])) row[id] = orders[id];
      y[h] = row;
    }
    duel[day] = { ...s, y };
  }
  return { ...book, duel };
}

/** The duel at one line: per graded morning the hits of a side against the simple ranking's (a pick read on its day), mornings won/lost, sign test. */
export function duelVerdict(book = {}, { h, line }, { rules = MONEY, side = "money", today = null } = {}) {
  let mornings = 0, wins = 0, losses = 0, ties = 0, rank = 0, rankOf = 0, money = 0, moneyOf = 0, same = 0, unread = 0;
  const cats = {};
  for (const [day, s] of Object.entries(book.duel || {})) {
    const y = s.y?.[h];
    if (today && DAY.test(day) && dayNum(today) - dayNum(day) > h + rules.slack) {
      for (const id of [...(s[side] || []), ...(s.rank || [])]) if (!Number.isFinite(y?.[id])) unread++;
    }
    if (!y || !Object.keys(y).length || !Array.isArray(s[side])) continue;
    const score = (ids, who) => { let hits = 0, of = 0; for (const id of ids) { if (!Number.isFinite(y[id])) continue; of++; const hit = reached(s.base[id], y[id], line); if (hit) hits++; const c = s.cat?.[id] || "?"; const e = (cats[c] ||= { side: 0, sideOf: 0, rank: 0, rankOf: 0 }); e[who + "Of"]++; if (hit) e[who]++; } return { hits, of }; };
    const a = score(s[side], "side"), b = score(s.rank, "rank");
    if (!a.of || !b.of) continue;
    mornings++;
    money += a.hits; moneyOf += a.of; rank += b.hits; rankOf += b.of;
    if (s[side].join() === s.rank.join()) same++;
    if (a.hits > b.hits) wins++; else if (a.hits < b.hits) losses++; else ties++;
  }
  const p = signTest(wins, losses);
  const rate = (x, n) => (n ? Math.round((x / n) * 1000) / 10 : null);
  const leads = wins > losses && p !== null && p <= rules.p && rate(money, moneyOf) > rate(rank, rankOf);
  const fisher = fisherGreater(money, moneyOf, rank, rankOf);
  const byCat = Object.entries(cats).filter(([, e]) => e.sideOf >= rules.catMin && e.rankOf >= rules.catMin)
    .map(([c, e]) => ({ cat: c, side: e.side, sideOf: e.sideOf, rank: e.rank, rankOf: e.rankOf, ahead: e.side / e.sideOf > e.rank / e.rankOf }))
    .sort((a, b) => b.sideOf - a.sideOf);
  return { side, mornings, wins, losses, ties, same, money, moneyOf, rank, rankOf, moneyRate: rate(money, moneyOf), rankRate: rate(rank, rankOf), p, leads, fisher, unread, byCat };
}

/** The log's lines: counts only, never an item number or a title. */
export function moneyLines(book = {}, today, { rules = MONEY } = {}) {
  const out = [];
  const days = Object.keys(book.sheets || {}).sort();
  out.push(`money: ${days.length} sheets (${days[0] || "-"} … ${days.at(-1) || "-"}), ${Object.keys(book.seen || {}).length} items in the study`);
  for (const test of rules.tests) {
    for (const ln of rules.lines) {
      const v = moneyVerdict(book, test, ln, { rules });
      const word = !v.graded ? "waiting for its first due day" : v.leads ? "the seller's money PREDICTS growth beyond the pace (sign test p ≤ 0.05)" : "no lead over pace-matched twins";
      out.push(`money ${test} ${ln.h} days +${ln.line}%: ${v.pairs} pairs, graded ${v.graded}, item hits ${v.hits}, twin hits ${v.twinHits}, pairs won ${v.wins}, lost ${v.losses} (p ${v.p === null ? "-" : Math.round(v.p * 1000) / 1000}) · ${word}`);
    }
  }
  let read = 0, moved = 0;
  for (const s of Object.values(book.sheets || {})) for (const p of s.pairs) for (const side of [p.a, p.b]) {
    if (!Number.isFinite(side.r) || !Number.isFinite(side.rate0)) continue;
    read++; if (side.r !== side.rate0) moved++;
  }
  const dd = Object.keys(book.duel || {}).sort();
  out.push(`money duel: ${dd.length} sheets (${dd[0] || "-"} … ${dd.at(-1) || "-"}) · the ranking's top ${rules.duel.k} against the same ranking with the sellers who pay more first (within its top ${rules.duel.wide})${dd.length ? ` · paying in the top ${rules.duel.wide} this morning ${book.duel[dd.at(-1)].paying}` : ""}`);
  const NAME = { money: "the money pick", noise: "the noise pick", noiseMoney: "the noise + money pick", random: "the random pick" };
  for (const side of DUEL_SIDES) for (const ln of rules.duelLines || rules.lines) {
    const v = duelVerdict(book, ln, { rules, side, today });
    if (side !== "money" && !v.mornings && !dd.some((d) => Array.isArray(book.duel[d][side]))) continue;
    out.push(`money duel ${side} ${ln.h} days +${ln.line}%: ${v.mornings ? `${v.mornings} mornings graded (${v.same} with identical picks) · ${NAME[side]} ${v.money}/${v.moneyOf} (${v.moneyRate}%) against the simple ranking ${v.rank}/${v.rankOf} (${v.rankRate}%) · mornings ${v.wins}-${v.losses}-${v.ties} (p ${v.p === null ? "-" : Math.round(v.p * 1000) / 1000}) · pooled Fisher p ${v.fisher === null ? "-" : Math.round(v.fisher * 1000) / 1000} · unread ${v.unread} · categories judged ${v.byCat.length}, ahead in ${v.byCat.filter((c) => c.ahead).length} · ${v.leads ? `${NAME[side].toUpperCase()} LEADS` : "no lead shown"}` : "waiting for its first due day"}`);
  }
  if (read) out.push(`money: the rate read again on its due day for ${read} items, changed since the base on ${moved} (a description, never a result)`);
  return out;
}

