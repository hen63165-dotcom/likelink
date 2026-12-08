// 🛃 The customs echo (the owner, 8.12: "find a way that works now and gives real results, without lying"). The
// radar reads three customs offices — the EU (Eurostat), the UK (HMRC) and the US (Census) — and keeps, per partner,
// the consumer lines whose imports at least doubled against a year earlier (src/lib/growth/tradeSignal.js; frozen
// radar, read only). The question here: does a kind the radar measures on AliExpress grow more in the next week
// when its own goods are among those lines? Two answers, kept apart and never mixed:
//   • the look back (`customsBacktest`): every past morning of the radar's own readings, the kinds that match a
//     doubled line against the kinds that match none, graded by the same readings a week later. A look back is a
//     direction, never a proof: the customs lines read today were not known on those mornings.
//   • the forward test (`customsSheet` → `gradeCustoms`): from today, each morning seals the matched kinds and a
//     control of as many unmatched kinds (the day's hash order) BEFORE the outcome, graded at 7 days by the same
//     rule. The rule, written before the first sheet: the echo leads only when its kinds beat the control on more
//     graded mornings than they lose, two-sided sign test p ≤ 0.05, and a higher share reached the line.
// The match is strict on purpose: a kind matches a line only when the kind's own head noun (its last content word,
// singular, never a generic word) is a whole word of the customs label. A kind left unmatched is never guessed in.
// Pure: no network, no storage. Nothing of either radar changes.
import { signTest } from "../../src/lib/growth/radarBacktest.js";

export const CUSTOMS = Object.freeze({
  h: 7, // days to the grade
  line: 10, // % growth of the kind's demand (median item growth) counted as a hit
  minPaired: 3, // items seen in both readings for a growth to count
  minItemOrders: 10, // an item below this at the start is noise
  keepDays: 60,
  alpha: 0.05,
  minHead: 4, // letters in a head noun
});

// Words that name no thing of their own, so a match on them is noise.
const GENERIC = new Set(["set", "sets", "kit", "kits", "case", "cases", "part", "parts", "item", "items", "accessory", "accessories",
  "holder", "holders", "cover", "covers", "piece", "pieces", "pack", "packs", "tool", "tools", "product", "products", "thing",
  "women", "woman", "men", "kids", "girls", "boys", "baby", "style", "fashion", "new", "mini", "small", "large", "big", "home",
  "decor", "gift", "gifts", "other", "type", "article", "articles", "equipment", "machine", "machines", "device", "devices"]);

const singular = (w) => {
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
};
const words = (s) => String(s || "").toLowerCase().replace(/[^a-z\s-]/g, " ").split(/[\s-]+/).filter(Boolean).map(singular);

/** A kind's head noun: its last content word, singular; null for a generic or too short word. */
export function headNoun(en, { rules = CUSTOMS } = {}) {
  // The last word names the thing ("glasses case" is a case, never glasses): a generic last word names nothing.
  const h = words(en).at(-1);
  return h && h.length >= rules.minHead && !GENERIC.has(h) ? h : null;
}

/** Every doubled consumer line the three customs files hold: { market, partner, code, label, valuePct }. */
export function customsLines({ eu = null, uk = null, us = null } = {}) {
  const out = [];
  for (const [market, t] of [["EU", eu], ["UK", uk], ["US", us]]) {
    for (const p of Array.isArray(t?.partners) ? t.partners : []) {
      for (const r of Array.isArray(p?.top) ? p.top : []) {
        if (r?.code && r?.label && Number(r.valuePct) >= 100) out.push({ market, partner: String(p.id), code: String(r.code), label: String(r.label), valuePct: Number(r.valuePct) });
      }
    }
  }
  return out;
}

/** The customs lines a kind's own head noun names, and in how many markets. → { head, lines, markets } | null. */
export function matchKind(en, lines = [], { rules = CUSTOMS } = {}) {
  const head = headNoun(en, { rules });
  if (!head) return null;
  const hit = lines.filter((l) => words(l.label).includes(head));
  if (!hit.length) return null;
  return { head, lines: hit.map((l) => `${l.market}:${l.partner}:${l.code}`), markets: [...new Set(hit.map((l) => l.market))].sort() };
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** A kind's demand growth from day d to day d+h: the median growth of the items its two readings share. */
export function kindGrowth(readings = [], d, h, { rules = CUSTOMS } = {}) {
  const rs = Array.isArray(readings) ? readings : [];
  const at = (day) => rs.find((r) => r?.d === day && Array.isArray(r.top));
  const a = at(d);
  const b = at(addDays(d, h)) || at(addDays(d, h + 1)) || at(addDays(d, h - 1));
  if (!a || !b) return null;
  const before = new Map(a.top.map((x) => [String(x[0]), Number(x[1])]));
  const gs = b.top.filter((x) => before.get(String(x[0])) >= rules.minItemOrders).map((x) => Number(x[1]) / before.get(String(x[0])) - 1);
  return gs.length >= rules.minPaired ? median(gs) : null;
}

/**
 * The look back over the radar's own readings: per morning, the matched kinds' hit share against the unmatched
 * kinds' (a hit = demand grew at least `line` % in `h` days). → { mornings, wins, losses, ties, p, echo, rest }.
 */
export function customsBacktest(kinds = [], readings = {}, lines = [], { rules = CUSTOMS } = {}) {
  const matched = new Map();
  for (const k of kinds) { const m = matchKind(k.en, lines, { rules }); if (m) matched.set(k.id, m); }
  const days = [...new Set(Object.values(readings).flatMap((rs) => (Array.isArray(rs) ? rs.map((r) => r?.d) : [])).filter(Boolean))].sort();
  let wins = 0, losses = 0, ties = 0, mornings = 0;
  const echo = { n: 0, hits: 0 }, rest = { n: 0, hits: 0 };
  for (const d of days) {
    const side = { echo: { n: 0, hits: 0 }, rest: { n: 0, hits: 0 } };
    for (const k of kinds) {
      const g = kindGrowth(readings[k.id], d, rules.h, { rules });
      if (g === null) continue;
      const s = matched.has(k.id) ? side.echo : side.rest;
      s.n++; if (g * 100 >= rules.line) s.hits++;
    }
    if (!side.echo.n || !side.rest.n) continue;
    mornings++;
    echo.n += side.echo.n; echo.hits += side.echo.hits; rest.n += side.rest.n; rest.hits += side.rest.hits;
    const a = side.echo.hits / side.echo.n, b = side.rest.hits / side.rest.n;
    if (a > b) wins++; else if (a < b) losses++; else ties++;
  }
  return { matchedKinds: matched.size, kinds: kinds.length, mornings, wins, losses, ties, p: signTest(wins, losses), echo, rest, pairs: [...matched.entries()].map(([id, m]) => ({ id, head: m.head, markets: m.markets })) };
}

// FNV-1a: the day's own order for the control, so nobody chooses it.
const fnv = (s) => { let h = 0x811c9dc5; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h; };

/** This morning's sheet: the matched kinds, and as many unmatched kinds by the day's hash order (at least one). */
export function customsSheet(day, kinds = [], lines = [], { rules = CUSTOMS } = {}) {
  const echo = [], others = [];
  for (const k of kinds) (matchKind(k.en, lines, { rules }) ? echo : others).push(String(k.id));
  echo.sort();
  const control = others.sort((a, b) => fnv(`${day}|${a}`) - fnv(`${day}|${b}`) || (a < b ? -1 : 1)).slice(0, Math.max(1, echo.length));
  return { d: day, echo, control };
}

/** The sheet's exact text, whose SHA-256 the run prints the morning it is made. */
export const sheetText = (s) => [`customs|${s.d}`, ...s.echo.map((id) => `echo|${id}`), ...s.control.map((id) => `control|${id}`)].join("\n");

/** Grades every sheet whose day is due by the radar's readings; an unread kind is left out, never counted as a miss. */
export function gradeCustoms(book = {}, readings = {}, today, { rules = CUSTOMS } = {}) {
  const out = { ...book };
  for (const [d, s] of Object.entries(book)) {
    if (s.graded || addDays(d, rules.h + 1) > today) continue;
    const side = (ids) => {
      let n = 0, hits = 0;
      for (const id of ids) { const g = kindGrowth(readings[id], d, rules.h, { rules }); if (g === null) continue; n++; if (g * 100 >= rules.line) hits++; }
      return { n, hits };
    };
    out[d] = { ...s, graded: today, echoGrade: side(s.echo), controlGrade: side(s.control) };
  }
  return out;
}

/** The forward record by the rule written before the first sheet. */
export function customsVerdict(book = {}, { rules = CUSTOMS } = {}) {
  let wins = 0, losses = 0, ties = 0, eh = 0, en = 0, ch = 0, cn = 0, graded = 0;
  for (const s of Object.values(book)) {
    if (!s.graded || !s.echoGrade?.n || !s.controlGrade?.n) continue;
    graded++;
    eh += s.echoGrade.hits; en += s.echoGrade.n; ch += s.controlGrade.hits; cn += s.controlGrade.n;
    const a = s.echoGrade.hits / s.echoGrade.n, b = s.controlGrade.hits / s.controlGrade.n;
    if (a > b) wins++; else if (a < b) losses++; else ties++;
  }
  const p = signTest(wins, losses);
  const leads = graded > 0 && wins > losses && p <= rules.alpha && en > 0 && cn > 0 && eh / en > ch / cn;
  return { graded, wins, losses, ties, p, echo: { n: en, hits: eh }, control: { n: cn, hits: ch }, leads };
}

/** Sheets older than keepDays leave the book. */
export const pruneCustoms = (book = {}, today, { rules = CUSTOMS } = {}) => Object.fromEntries(Object.entries(book).filter(([d]) => addDays(d, rules.keepDays) >= today));
