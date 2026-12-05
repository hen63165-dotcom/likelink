// 🎪 The campaign study: does knowing what AliExpress itself is about to push tell the radar something the simple
// ranking cannot know? (the owner, 5.12 night: "find a way ahead even of Meta, something that knows long before").
// The probe of 5.12 (Radar V3 probe, run 47575443697) found the door open: the store's official affiliate API lists
// its own dated campaigns (aliexpress.affiliate.featuredpromo.get) with their products, and "1207-1213 Gift Season"
// — about 8,400 products — was already listed on 5.12, two days before it starts. Its "Bestsellers" and "Big Save"
// lists hold products already selling (a median of 1,190–1,932 orders in 30 days on their first pages) and its
// "Top Brands" lists hold brand goods; the radar measured almost none of them. So this is never a find and never
// "before everyone": it asks one question only, whether the platform's own plan predicts growth beyond the pace.
//
// Written before its first reading, and never moved after it:
//   • the campaigns: a dated name "MMDD-MMDD <name>- Bestsellers|Big Save" (Top Brands never: the brand rule)
//     whose start is 1–7 days ahead on the morning it is first seen; its first `pages` pages of 50 products.
//   • the readings: one a day, by the hunter's own morning run only (never a push), the store's 30-day orders
//     read by item number.
//   • the base: E = the first reading day, P = the next reading day (the morning nearest the start). The
//     campaign's start time of day is unknown, so P may already hold a few hours of it: that lifts the
//     campaign items' own pace and makes their pairs harder to beat (the conservative side).
//   • the pairs: every campaign item with ≥ 10 orders on P is paired with ONE item the radar measures that is in
//     no campaign list, read on the same E and P, its orders within half to twice the campaign item's, the
//     closest weekly pace over the same days (ties by item number), without replacement, campaign items in
//     item-number order.
//   • the outcome: the duel's own lines from P — +10% in 3 days, +25% in 7 (`reached`), the reading on the due
//     day or the day after; an unread side drops the pair.
//   • the verdict: the platform's plan is information the ranking lacks only when the pairs where the campaign
//     item hit and its twin missed outnumber the reverse, two-sided sign test p ≤ 0.05. Printed raw either way.
// Look only: the hunter's own encrypted file, never public, never sealed, never a pick. Pure: no network, no file.
import { reached, signTest } from "../../src/lib/growth/radarBacktest.js";

const DAYMS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAYMS);
const dayStr = (n) => new Date(n * DAYMS).toISOString().slice(0, 10);

export const CAMPAIGN = Object.freeze({
  kinds: Object.freeze(["Bestsellers", "Big Save"]),
  ahead: 7,
  pages: 10,
  pageSize: 50,
  minOrders: 10,
  band: 2,
  slack: 1,
  lines: Object.freeze([Object.freeze({ h: 3, line: 10 }), Object.freeze({ h: 7, line: 25 })]),
  keepDays: 30,
  p: 0.05,
});

/** A dated campaign's window from its name ("1207-1213 Gift Season- Big Save"), in the year nearest today. */
export function campaignOf(name, today) {
  const m = /^(\d{2})(\d{2})-(\d{2})(\d{2})\s+(.+?)\s*-\s*(Bestsellers|Big Save|Top Brands)\s*$/.exec(String(name || ""));
  if (!m || !DAY.test(String(today || ""))) return null;
  const y = Number(today.slice(0, 4));
  const near = (mm, dd) => {
    const cands = [y - 1, y, y + 1].map((yy) => `${yy}-${mm}-${dd}`).filter((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)));
    return cands.sort((a, b) => Math.abs(dayNum(a) - dayNum(today)) - Math.abs(dayNum(b) - dayNum(today)))[0] || null;
  };
  const start = near(m[1], m[2]);
  let end = near(m[3], m[4]);
  if (!start || !end) return null;
  if (end < start) end = dayStr(dayNum(end) + 365);
  return { name: String(name), event: m[5].trim(), kind: m[6], start, end };
}

/** The campaigns to start following this morning: dated, of the kinds studied, starting 1–7 days ahead. */
export function upcoming(names = [], today, { rules = CAMPAIGN } = {}) {
  return names.map((n) => campaignOf(n, today)).filter((c) => c && rules.kinds.includes(c.kind)
    && dayNum(c.start) - dayNum(today) >= 1 && dayNum(c.start) - dayNum(today) <= rules.ahead);
}

/** One morning's readings added: { [campaign]: { start, end, kind, ids: [...], reads: { day: { id: orders } } } }. */
export function addReadings(study = {}, campaign, day, orders = {}) {
  const prev = study[campaign.name] || { start: campaign.start, end: campaign.end, kind: campaign.kind, ids: [], reads: {} };
  const ids = prev.ids.length ? prev.ids : Object.keys(orders).filter((id) => /^\d{6,20}$/.test(id)).sort();
  const kept = {};
  for (const id of ids) if (Number.isFinite(orders[id])) kept[id] = orders[id];
  return { ...study, [campaign.name]: { ...prev, ids, reads: { ...prev.reads, [day]: kept } } };
}

/** Campaigns whose last useful reading day has passed long ago are dropped. */
export function pruneStudy(study = {}, today, { rules = CAMPAIGN } = {}) {
  const out = {};
  for (const [k, v] of Object.entries(study)) if (dayNum(today) - dayNum(v.start) <= rules.keepDays) out[k] = v;
  return out;
}

const at = (series, d, slack = 0) => {
  const s = Array.isArray(series) ? series : [];
  for (let k = 0; k <= slack; k++) { const r = s.find((x) => Array.isArray(x) && x[0] === dayStr(dayNum(d) + k)); if (r && Number.isFinite(r[1])) return r[1]; }
  return null;
};
const weekPace = (a, b, days) => (days > 0 && a !== null && b !== null ? ((b + 1) / (a + 1)) ** (7 / days) - 1 : null);

/** The base days of one campaign: E = its first reading, P = the next one (both by the hunter). */
export function baseDays(entry) {
  const days = Object.keys(entry?.reads || {}).filter((d) => DAY.test(d)).sort();
  return days.length >= 2 ? { E: days[0], P: days[1] } : null;
}

/** The matched pairs of one campaign at one line, and their outcome. */
export function campaignPairs(entry, items = {}, { h, line }, { exclude = new Set(), rules = CAMPAIGN } = {}) {
  const base = baseDays(entry);
  if (!base) return { base: null, pairs: [] };
  const { E, P } = base;
  const span = dayNum(P) - dayNum(E);
  const due = dayStr(dayNum(P) + h);
  const dueReads = (d) => { for (let k = 0; k <= rules.slack; k++) { const r = entry.reads[dayStr(dayNum(d) + k)]; if (r) return r; } return null; };
  const outRead = dueReads(due);
  const controls = [];
  for (const [id, s] of Object.entries(items)) {
    if (exclude.has(id)) continue;
    const e = at(s, E), p = at(s, P);
    if (e === null || p === null || p < rules.minOrders) continue;
    controls.push({ id, o: p, pace: weekPace(e, p, span), y: at(s, due, rules.slack) });
  }
  controls.sort((a, b) => (a.id < b.id ? -1 : 1));
  const used = new Set();
  const pairs = [];
  for (const id of [...entry.ids].sort()) {
    const e = entry.reads[E]?.[id], p = entry.reads[P]?.[id];
    if (!Number.isFinite(e) || !Number.isFinite(p) || p < rules.minOrders) continue;
    const pace = weekPace(e, p, span);
    let best = null;
    for (const c of controls) {
      if (used.has(c.id) || c.o < p / rules.band || c.o > p * rules.band || !Number.isFinite(c.pace)) continue;
      if (!best || Math.abs(c.pace - pace) < Math.abs(best.pace - pace)) best = c;
    }
    if (!best) continue;
    used.add(best.id);
    const y = outRead ? outRead[id] : null;
    const pair = { o: p, pace, twin: { o: best.o, pace: best.pace } };
    if (Number.isFinite(y) && Number.isFinite(best.y)) { pair.hit = reached(p, y, line); pair.twin.hit = reached(best.o, best.y, line); }
    pairs.push(pair);
  }
  return { base, due, pairs };
}

/** The verdict over graded pairs: wins (the campaign item hit, its twin missed) against losses, sign test. */
export function campaignVerdict(pairs = [], { rules = CAMPAIGN } = {}) {
  const graded = pairs.filter((x) => typeof x.hit === "boolean" && typeof x.twin?.hit === "boolean");
  let wins = 0, losses = 0;
  for (const x of graded) { if (x.hit && !x.twin.hit) wins++; else if (!x.hit && x.twin.hit) losses++; }
  const p = signTest(wins, losses);
  return {
    pairs: pairs.length, graded: graded.length,
    hits: graded.filter((x) => x.hit).length, twinHits: graded.filter((x) => x.twin.hit).length,
    wins, losses, p, leads: wins > losses && p !== null && p <= rules.p,
  };
}

/** The log's lines: counts only, never an item number or a title. */
export function campaignLines(study = {}, items = {}, today, { rules = CAMPAIGN } = {}) {
  const out = [];
  const all = new Set(Object.values(study).flatMap((v) => v.ids || []));
  for (const [name, entry] of Object.entries(study)) {
    const days = Object.keys(entry.reads || {}).sort();
    out.push(`campaign ${name.slice(0, 48)}: ${entry.ids.length} products followed, read on ${days.length} mornings (${days.join(", ") || "-"}), starts ${entry.start}`);
    for (const ln of rules.lines) {
      const { base, due, pairs } = campaignPairs(entry, items, ln, { exclude: all, rules });
      if (!base) { out.push(`campaign ${name.slice(0, 48)} ${ln.h} days +${ln.line}%: waiting for its second reading`); continue; }
      const v = campaignVerdict(pairs, { rules });
      const word = !v.graded ? (due > today ? `graded from ${due}` : "unread") : v.leads ? "the platform's plan PREDICTS growth beyond the pace (sign test p ≤ 0.05)" : "no lead over pace-matched twins";
      out.push(`campaign ${name.slice(0, 48)} ${ln.h} days +${ln.line}%: base ${base.E}→${base.P}, ${v.pairs} pairs, graded ${v.graded}, campaign hits ${v.hits}, twin hits ${v.twinHits}, pairs won ${v.wins}, lost ${v.losses} (p ${v.p === null ? "-" : Math.round(v.p * 1000) / 1000}) · ${word}`);
    }
  }
  if (!out.length) out.push("campaign: no dated campaign followed yet");
  return out;
}
