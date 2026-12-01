// The blind-test vote (/blindtest, /en/blindtest): a side project of its own (the owner, 1.12).
// Pure and isomorphic: the server handler (api/_utils/blindTestHandler.mjs) and the tests use it.
// It reads nothing of the radar and writes nothing the radar reads: three server-only kv keys of
// its own, anonymous counts only. The question is the sealed blind test's own (radarVersus.js
// VERSUS_PROTOCOL, 29.11–28.12, read once on 29.12); the vote is graded by that rule, mirrored.

export const BT = Object.freeze({
  votesKey: "blindtest:votes",
  eventsKey: "blindtest:events",
  notesKey: "blindtest:notes",
  choices: Object.freeze(["radar", "ranking", "tie"]),
  langs: Object.freeze(["he", "en"]),
  kinds: Object.freeze(["view", "share", "telegram", "verify"]),
  networks: Object.freeze(["whatsapp", "telegram", "linkedin", "x", "facebook", "copy", "native"]),
  lastVoteDay: "2026-12-28", // the blind test's last morning (Israel day)
  report: "2026-12-29",
  minMs: 1200, // a person reads the question before answering
  nicheMax: 80,
  maxVoters: 50_000,
  maxNotes: 2_000,
  keepDays: 120,
  telegram: "https://t.me/likelink_deals",
  protocolSha: "6f6f753964bd6b5a9975bf585ed0ffab2f468ca4855b292efc38b4c2223c2b40",
});

const TOKEN = /^[0-9a-f]{32}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const BOT_UA = /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|embedly|headlesschrome|lighthouse|pagespeed|bingpreview|preview/i;

const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const int = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);

/** Today's day in Israel (the blind test's own clock). */
export function israelDay(now = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
}

export const votingOpen = (day) => DAY.test(String(day || "")) && day <= BT.lastVoteDay;

/** The browser's random id → the only thing kept about a voter (24 hex of SHA-256). */
export async function voterId(token) {
  if (!TOKEN.test(String(token || ""))) return null;
  const bytes = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(`blindtest|${token}`));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 24);
}

/** Where the visit came from: a utm_source or a referrer host, letters only, else "direct". */
export function cleanSrc(src) {
  const s = String(src || "").toLowerCase().replace(/^www\./, "").slice(0, 60);
  const ok = s.replace(/[^a-z0-9._-]/g, "").slice(0, 40);
  return ok || "direct";
}

const lang = (l) => (BT.langs.includes(l) ? l : "he");

/** A vote as the page sends it → a clean vote, or the reason it is refused. */
export function parseVote(body = {}) {
  const b = obj(body);
  if (String(b.hp || "").trim()) return { ok: false, error: "refused" };
  if (!TOKEN.test(String(b.token || ""))) return { ok: false, error: "invalid_token" };
  if (!BT.choices.includes(b.choice)) return { ok: false, error: "invalid_choice" };
  if (!(Number(b.ms) >= BT.minMs)) return { ok: false, error: "too_fast" };
  return { ok: true, token: b.token, choice: b.choice, lang: lang(b.lang), src: cleanSrc(b.src) };
}

export function emptyVotes() {
  return { v: 1, counts: { radar: 0, ranking: 0, tie: 0 }, voters: {} };
}

function votesDoc(doc) {
  const d = obj(doc);
  const base = emptyVotes();
  for (const c of BT.choices) base.counts[c] = int(obj(d.counts)[c]);
  base.voters = obj(d.voters);
  return base;
}

/** One vote per browser: a known voter keeps the first answer (nothing is written). */
export function applyVote(doc, { id, choice, lang: l, src, day }) {
  const d = votesDoc(doc);
  const known = d.voters[id];
  if (known && BT.choices.includes(known.c)) return { write: false, doc: d, choice: known.c, existing: true };
  if (Object.keys(d.voters).length >= BT.maxVoters) return { write: false, doc: d, error: "full" };
  d.counts[choice] += 1;
  d.voters[id] = { c: choice, d: day, l: lang(l), s: cleanSrc(src) };
  return { write: true, doc: d, choice, existing: false };
}

/** Percentages that add up to 100 (largest remainder); null before the first vote. */
export function tallyOf(doc) {
  const d = votesDoc(doc);
  const total = BT.choices.reduce((s, c) => s + d.counts[c], 0);
  if (!total) return { total: 0, counts: d.counts, pct: null };
  const raw = BT.choices.map((c) => ({ c, x: (d.counts[c] * 100) / total }));
  const pct = Object.fromEntries(raw.map((r) => [r.c, Math.floor(r.x)]));
  let left = 100 - raw.reduce((s, r) => s + Math.floor(r.x), 0);
  for (const r of [...raw].sort((a, b) => (b.x - Math.floor(b.x)) - (a.x - Math.floor(a.x)) || BT.choices.indexOf(a.c) - BT.choices.indexOf(b.c))) {
    if (left <= 0) break;
    pct[r.c] += 1; left -= 1;
  }
  return { total, counts: d.counts, pct };
}

/** The early-access tick, on the voter's own row only. */
export function applyEarly(doc, id, early) {
  const d = votesDoc(doc);
  const v = d.voters[id];
  if (!v) return { write: false, doc: d, error: "vote_first" };
  const ea = Boolean(early);
  if (Boolean(v.ea) === ea) return { write: false, doc: d, early: ea };
  d.voters[id] = { ...v, ea };
  return { write: true, doc: d, early: ea };
}

const URLISH = /https?:|www\.|[a-z0-9-]+\.(?:com|net|org|co|il|io|me|ly|to|app|shop|store|link)\b/i;
const PHONEISH = /\d[\d\s().-]{6,}\d/;

/** The optional "what should the next round check" line: a product or a niche, nothing personal. */
export function cleanNiche(text) {
  const s = String(text ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return { ok: true, text: "" };
  if (s.includes("@") || URLISH.test(s) || PHONEISH.test(s)) return { ok: false, error: "niche_refused" };
  if (s.split(" ").length > 12) return { ok: false, error: "niche_refused" };
  let cut = s.slice(0, BT.nicheMax);
  if (s.length > BT.nicheMax && cut.includes(" ")) cut = cut.slice(0, cut.lastIndexOf(" "));
  return { ok: true, text: cut };
}

/** One note per voter (a new one replaces the old), newest first, capped. */
export function applyNote(doc, { id, text, lang: l, day }) {
  const d = obj(doc);
  const notes = (Array.isArray(d.notes) ? d.notes : []).filter((n) => n && n.id !== id);
  if (text) notes.unshift({ id, t: text, l: lang(l), d: day });
  return { write: true, doc: { v: 1, notes: notes.slice(0, BT.maxNotes) } };
}

/** Raw counters per Israel day: views (first visits apart), shares per network, Telegram, the seal link. */
export function parseEvent(body = {}) {
  const b = obj(body);
  if (!BT.kinds.includes(b.kind)) return { ok: false, error: "invalid_kind" };
  const net = b.kind === "share" ? (BT.networks.includes(b.net) ? b.net : null) : null;
  if (b.kind === "share" && !net) return { ok: false, error: "invalid_network" };
  return { ok: true, kind: b.kind, net, first: b.first === true, lang: lang(b.lang), src: cleanSrc(b.src) };
}

export function applyEvent(doc, ev, day) {
  const d = obj(doc);
  const days = { ...obj(d.days) };
  const cur = obj(days[day]);
  const add = (o, k) => ({ ...obj(o), [k]: int(obj(o)[k]) + 1 });
  const next = { ...cur };
  if (ev.kind === "view") {
    next.view = int(cur.view) + 1;
    if (ev.first) next.first = int(cur.first) + 1;
    next.src = add(cur.src, ev.src);
    next.lang = add(cur.lang, ev.lang);
  } else if (ev.kind === "share") {
    next.share = add(cur.share, ev.net);
  } else {
    next[ev.kind] = int(cur[ev.kind]) + 1;
  }
  days[day] = next;
  const kept = Object.keys(days).filter((k) => DAY.test(k)).sort().slice(-BT.keepDays);
  return { write: true, doc: { v: 1, days: Object.fromEntries(kept.map((k) => [k, days[k]])) } };
}

const sumInto = (into, o) => { for (const [k, v] of Object.entries(obj(o))) into[k] = (into[k] || 0) + int(v); return into; };

/** The owner's raw numbers, from the three keys as they are (no target, no forecast). */
export function statsOf(votesRaw, eventsRaw, notesRaw) {
  const votes = votesDoc(votesRaw);
  const voters = Object.values(votes.voters).filter((v) => v && BT.choices.includes(v.c));
  const by = (f) => voters.reduce((m, v) => { const k = f(v); m[k] = (m[k] || 0) + 1; return m; }, {});
  const days = obj(obj(eventsRaw).days);
  const ev = { view: 0, first: 0, telegram: 0, verify: 0, share: {}, src: {}, lang: {} };
  for (const d of Object.values(days)) {
    ev.view += int(d.view); ev.first += int(d.first); ev.telegram += int(d.telegram); ev.verify += int(d.verify);
    sumInto(ev.share, d.share); sumInto(ev.src, d.src); sumInto(ev.lang, d.lang);
  }
  const notes = Array.isArray(obj(notesRaw).notes) ? obj(notesRaw).notes : [];
  const shares = Object.values(ev.share).reduce((s, n) => s + n, 0);
  return {
    visits: ev.view,
    firstVisits: ev.first,
    votes: voters.length,
    tally: tallyOf(votes),
    voteRate: ev.first ? Math.round((voters.length / ev.first) * 1000) / 10 : null,
    byLang: by((v) => v.l || "he"),
    bySource: by((v) => v.s || "direct"),
    byDay: by((v) => v.d || "?"),
    early: voters.filter((v) => v.ea).length,
    niches: notes.map((n) => ({ text: String(n.t || ""), lang: n.l, day: n.d })),
    shares,
    sharesBy: ev.share,
    telegram: ev.telegram,
    verify: ev.verify,
    visitSources: ev.src,
  };
}
