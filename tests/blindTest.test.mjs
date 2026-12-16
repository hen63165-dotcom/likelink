// The blind-test vote page (/blindtest, /en/blindtest), a side project of its own (the owner, 1.12:
// "a real, clean check of demand… without hype and without getting ahead of the proof").
// Pins: one vote per browser, percentages that add up to 100, anonymous storage (counts and a hash
// of a random id), the optional line refuses anything personal, every write is a compare-and-swap,
// robots and foreign pages are refused, the copy is true to the sealed protocol and free of
// "לא"/"אין"/"ללא", hype and exclamation marks, and nothing here touches the radar.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { BT, applyEarly, applyEvent, applyNote, applyVote, cleanNiche, cleanSrc, emptyVotes, israelDay, parseEvent, parseVote, statsOf, tallyOf, voterId, votingOpen } from "../blindtest/core.js";
import { createBlindTestHandler, updateKv } from "../api/_utils/blindTestHandler.mjs";
import { VERSUS_PROTOCOL, PROTOCOL_DAYS } from "../src/lib/growth/radarVersus.js";

const read = (f) => readFileSync(f, "utf8");
const TOKEN = "0123456789abcdef0123456789abcdef";
const TOKEN2 = "fedcba9876543210fedcba9876543210";

// ── The pure core ──
test("a vote needs a random id, one of the three answers, a human pause and an empty honeypot", () => {
  assert.deepEqual(parseVote({ token: TOKEN, choice: "radar", ms: 5000, lang: "en", src: "WhatsApp" }), { ok: true, token: TOKEN, choice: "radar", lang: "en", src: "whatsapp" });
  assert.equal(parseVote({ token: "abc", choice: "radar", ms: 5000 }).error, "invalid_token");
  assert.equal(parseVote({ token: TOKEN, choice: "both", ms: 5000 }).error, "invalid_choice");
  assert.equal(parseVote({ token: TOKEN, choice: "tie", ms: 200 }).error, "too_fast");
  assert.equal(parseVote({ token: TOKEN, choice: "tie", ms: 5000, hp: "x" }).error, "refused");
  assert.equal(parseVote({ token: TOKEN, choice: "tie", ms: 5000, lang: "fr" }).lang, "he");
  assert.equal(cleanSrc("www.Facebook.com"), "facebook.com");
  assert.equal(cleanSrc("<script>"), "script");
  assert.equal(cleanSrc(""), "direct");
});

test("one vote per browser: a known id keeps its first answer and nothing is written", async () => {
  const id = await voterId(TOKEN);
  assert.match(id, /^[0-9a-f]{24}$/);
  assert.equal(await voterId("nope"), null);
  const a = applyVote(emptyVotes(), { id, choice: "radar", lang: "he", src: "direct", day: "2026-12-02" });
  assert.equal(a.write, true);
  const b = applyVote(a.doc, { id, choice: "tie", lang: "he", src: "direct", day: "2026-12-03" });
  assert.equal(b.write, false);
  assert.equal(b.existing, true);
  assert.equal(b.choice, "radar");
  assert.deepEqual(b.doc.counts, { radar: 1, ranking: 0, tie: 0 });
  // The row keeps the answer, the day, the language and the source; nothing else.
  assert.deepEqual(Object.keys(a.doc.voters[id]).sort(), ["c", "d", "l", "s"]);
});

test("the percentages add up to 100 and say nothing before the first vote", () => {
  assert.equal(tallyOf(emptyVotes()).pct, null);
  for (const counts of [{ radar: 1, ranking: 1, tie: 1 }, { radar: 2, ranking: 1, tie: 0 }, { radar: 7, ranking: 5, tie: 3 }, { radar: 0, ranking: 0, tie: 9 }, { radar: 333, ranking: 333, tie: 334 }]) {
    const t = tallyOf({ counts, voters: {} });
    assert.equal(Object.values(t.pct).reduce((s, x) => s + x, 0), 100, JSON.stringify(counts));
    assert.equal(t.total, counts.radar + counts.ranking + counts.tie);
  }
  assert.deepEqual(tallyOf({ counts: { radar: 1, ranking: 1, tie: 1 } }).pct, { radar: 34, ranking: 33, tie: 33 });
});

test("the early-access tick needs a vote and stays on the voter's own row", async () => {
  const id = await voterId(TOKEN);
  assert.equal(applyEarly(emptyVotes(), id, true).error, "vote_first");
  const voted = applyVote(emptyVotes(), { id, choice: "ranking", lang: "he", src: "x", day: "2026-12-02" }).doc;
  const r = applyEarly(voted, id, true);
  assert.equal(r.write, true);
  assert.equal(r.doc.voters[id].ea, true);
  assert.equal(applyEarly(r.doc, id, true).write, false);
});

test("the next-round line keeps a product or niche only: links, e-mails and phone numbers are refused", () => {
  assert.deepEqual(cleanNiche("  אביזרי   מטבח קטנים "), { ok: true, text: "אביזרי מטבח קטנים" });
  assert.deepEqual(cleanNiche(""), { ok: true, text: "" });
  for (const bad of ["https://x.com/a", "www.shop.co.il", "myshop.com", "dana@gmail.com", "050-1234567", "+972 50 123 4567", "a b c d e f g h i j k l m"]) {
    assert.equal(cleanNiche(bad).ok, false, bad);
  }
  const long = cleanNiche("מילה ".repeat(11) + "ארוכהארוכהארוכהארוכהארוכהארוכהארוכהארוכה");
  assert.ok(long.ok && long.text.length <= BT.nicheMax);
  const n = applyNote({ notes: [{ id: "a", t: "ישן" }] }, { id: "a", text: "חדש", lang: "he", day: "2026-12-02" });
  assert.deepEqual(n.doc.notes.map((x) => x.t), ["חדש"]);
  assert.deepEqual(applyNote(n.doc, { id: "a", text: "", lang: "he", day: "2026-12-02" }).doc.notes, []);
});

test("raw counters per Israel day: views, first visits, shares by network, Telegram, the seal link", () => {
  assert.equal(parseEvent({ kind: "click" }).error, "invalid_kind");
  assert.equal(parseEvent({ kind: "share", net: "myspace" }).error, "invalid_network");
  let doc = {};
  for (const ev of [{ kind: "view", first: true, src: "whatsapp", lang: "he" }, { kind: "view", src: "direct", lang: "en" }, { kind: "share", net: "whatsapp" }, { kind: "telegram" }, { kind: "verify" }]) {
    doc = applyEvent(doc, parseEvent(ev), "2026-12-02").doc;
  }
  assert.deepEqual(doc.days["2026-12-02"], { view: 2, first: 1, src: { whatsapp: 1, direct: 1 }, lang: { he: 1, en: 1 }, share: { whatsapp: 1 }, telegram: 1, verify: 1 });
  for (let i = 0; i < BT.keepDays + 5; i++) doc = applyEvent(doc, parseEvent({ kind: "telegram" }), new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)).doc;
  assert.equal(Object.keys(doc.days).length, BT.keepDays);
});

test("the vote follows the blind test's own clock: open through 28.12 in Israel, closed from 29.12", () => {
  assert.equal(BT.lastVoteDay, PROTOCOL_DAYS.to);
  assert.equal(BT.report, PROTOCOL_DAYS.report);
  assert.equal(votingOpen("2026-12-28"), true);
  assert.equal(votingOpen("2026-12-29"), false);
  assert.equal(israelDay(Date.parse("2026-12-28T22:30:00Z")), "2026-12-29"); // 00:30 in Israel
  assert.equal(israelDay(Date.parse("2026-12-28T21:30:00Z")), "2026-12-28");
});

test("the owner's raw numbers: visits, votes, the split, sources, early access, niches, shares", async () => {
  const id1 = await voterId(TOKEN); const id2 = await voterId(TOKEN2);
  let v = applyVote(emptyVotes(), { id: id1, choice: "radar", lang: "he", src: "whatsapp", day: "2026-12-02" }).doc;
  v = applyVote(v, { id: id2, choice: "tie", lang: "en", src: "linkedin", day: "2026-12-03" }).doc;
  v = applyEarly(v, id2, true).doc;
  let e = applyEvent({}, parseEvent({ kind: "view", first: true }), "2026-12-02").doc;
  e = applyEvent(e, parseEvent({ kind: "view", first: true }), "2026-12-02").doc;
  e = applyEvent(e, parseEvent({ kind: "share", net: "copy" }), "2026-12-02").doc;
  const s = statsOf(v, e, { notes: [{ id: id1, t: "צעצועי חול", l: "he", d: "2026-12-02" }] });
  assert.equal(s.votes, 2);
  assert.equal(s.firstVisits, 2);
  assert.equal(s.voteRate, 100);
  assert.equal(s.early, 1);
  assert.deepEqual(s.byLang, { he: 1, en: 1 });
  assert.deepEqual(s.bySource, { whatsapp: 1, linkedin: 1 });
  assert.deepEqual(s.niches, [{ text: "צעצועי חול", lang: "he", day: "2026-12-02" }]);
  assert.equal(s.shares, 1);
  assert.equal(statsOf(null, null, null).voteRate, null);
});

// ── The server handler, on an in-memory kv with versions ──
function memKv({ failSwaps = 0 } = {}) {
  const rows = new Map();
  let clock = 0;
  let fails = failSwaps;
  const writes = [];
  return {
    rows, writes, configured: true,
    async read(k) { const r = rows.get(k); return { ok: true, value: r ? JSON.parse(r.value) : null, version: r ? r.version : null }; },
    async swap(k, value, version) {
      if (fails > 0) { fails -= 1; rows.set(k, { value: rows.get(k)?.value ?? "null", version: `v${++clock}` }); return false; }
      const cur = rows.get(k);
      if ((cur?.version ?? null) !== version) return false;
      rows.set(k, { value: JSON.stringify(value), version: `v${++clock}` });
      writes.push(k);
      return true;
    },
  };
}
// 16.12, the owner: page heads, robots, sitemaps and llms.txt name likelink.ai (src/lib/siteHosts.js CANONICAL_ORIGIN).
const ORIGIN = "https://likelink.ai";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1";
function req(method, op, body, headers = {}) {
  return { method, url: `/api/store?mode=blindtest&op=${op}`, headers: { origin: ORIGIN, "user-agent": UA, "x-forwarded-for": "203.0.113.9", ...headers }, body };
}
const fakeRes = () => { const r = { code: 0, body: null, headers: {} }; return Object.assign(r, { status(c) { r.code = c; return r; }, setHeader(k, v) { r.headers[k] = v; }, json(b) { r.body = b; } }); };
const DEC2 = Date.parse("2026-12-02T10:00:00Z");
async function run(h, rq) { const res = fakeRes(); await h(rq, res); return res; }

test("vote → the tally right away; the same browser again keeps its first answer", async () => {
  const kv = memKv();
  const h = createBlindTestHandler({ kv, now: () => DEC2 });
  const a = await run(h, req("POST", "vote", { token: TOKEN, choice: "ranking", ms: 4000, lang: "he", src: "whatsapp" }));
  assert.equal(a.code, 200);
  assert.deepEqual({ choice: a.body.choice, total: a.body.total, pct: a.body.pct }, { choice: "ranking", total: 1, pct: { radar: 0, ranking: 100, tie: 0 } });
  const b = await run(h, req("POST", "vote", { token: TOKEN, choice: "radar", ms: 4000 }));
  assert.equal(b.body.choice, "ranking");
  assert.equal(b.body.existing, true);
  assert.equal(b.body.total, 1);
  const c = await run(h, req("POST", "vote", { token: TOKEN2, choice: "radar", ms: 4000 }));
  assert.deepEqual(c.body.pct, { radar: 50, ranking: 50, tie: 0 });
  const t = await run(h, req("GET", "tally", null, { origin: "" }));
  assert.equal(t.code, 200);
  assert.deepEqual(Object.keys(t.body).sort(), ["counts", "ok", "open", "pct", "report", "total"]);
  assert.equal(t.headers["Cache-Control"], "no-store");
});

test("every write is a compare-and-swap: a row changed meanwhile is read again, never overwritten", async () => {
  const kv = memKv({ failSwaps: 2 });
  const h = createBlindTestHandler({ kv, now: () => DEC2 });
  const a = await run(h, req("POST", "vote", { token: TOKEN, choice: "tie", ms: 4000 }));
  assert.equal(a.code, 200);
  assert.equal(a.body.total, 1);
  const stuck = { configured: true, read: async () => ({ ok: true, value: null, version: null }), swap: async () => false };
  assert.deepEqual(await updateKv(stuck, "k", () => ({ write: true, doc: {} }), { attempts: 3 }), { ok: false, error: "busy" });
  const down = { configured: true, read: async () => ({ ok: false }), swap: async () => { throw new Error("never"); } };
  assert.equal((await updateKv(down, "k", () => ({ write: true, doc: {} }))).error, "unavailable");
});

test("robots, foreign pages and calls without a page are refused; a robot's visit is never counted", async () => {
  const kv = memKv();
  const h = createBlindTestHandler({ kv, now: () => DEC2 });
  assert.equal((await run(h, req("POST", "vote", { token: TOKEN, choice: "tie", ms: 4000 }, { origin: "https://evil.example" }))).code, 403);
  assert.equal((await run(h, req("POST", "vote", { token: TOKEN, choice: "tie", ms: 4000 }, { origin: "" }))).code, 403);
  assert.equal((await run(h, req("POST", "vote", { token: TOKEN, choice: "tie", ms: 4000 }, { "user-agent": "python-requests/2.31" }))).code, 403);
  assert.equal((await run(h, req("POST", "vote", { token: TOKEN, choice: "tie", ms: 4000 }, { "user-agent": "Mozilla/5.0 HeadlessChrome/120" }))).code, 403);
  const ev = await run(h, req("POST", "event", { kind: "view", first: true }, { "user-agent": "facebookexternalhit/1.1" }));
  assert.deepEqual(ev.body, { ok: true, counted: false });
  assert.equal(kv.writes.length, 0);
});

test("the rate limit answers 429; the vote closes after 28.12 in Israel", async () => {
  const h = createBlindTestHandler({ kv: memKv(), now: () => DEC2 });
  let last;
  for (let i = 0; i < 22; i++) last = await run(h, req("POST", "vote", { token: TOKEN, choice: "tie", ms: 4000 }));
  assert.equal(last.code, 429);
  const late = createBlindTestHandler({ kv: memKv(), now: () => Date.parse("2026-12-29T06:00:00Z") });
  const r = await run(late, req("POST", "vote", { token: TOKEN, choice: "tie", ms: 4000 }));
  assert.equal(r.code, 409);
  assert.equal(r.body.error, "closed");
  const t = await run(late, req("GET", "tally", null));
  assert.equal(t.body.open, false);
});

test("after the vote: the tick and the line are saved for voters only, and nothing personal is ever answered", async () => {
  const kv = memKv();
  const h = createBlindTestHandler({ kv, now: () => DEC2 });
  const before = await run(h, req("POST", "after", { token: TOKEN, early: true, niche: "צעצועי חול" }));
  assert.equal(before.code, 409);
  assert.equal(before.body.error, "vote_first");
  await run(h, req("POST", "vote", { token: TOKEN, choice: "radar", ms: 4000 }));
  const refused = await run(h, req("POST", "after", { token: TOKEN, early: true, niche: "dana@gmail.com" }));
  assert.equal(refused.code, 400);
  assert.equal(refused.body.error, "niche_refused");
  const ok = await run(h, req("POST", "after", { token: TOKEN, early: true, niche: "צעצועי חול", lang: "he" }));
  assert.deepEqual(ok.body, { ok: true, early: true, niche: true });
  const stored = JSON.parse(kv.rows.get(BT.notesKey).value);
  assert.equal(stored.notes[0].t, "צעצועי חול");
  // No answer ever carries a note, a voter's row or the random id.
  const t = await run(h, req("GET", "tally", null));
  const out = JSON.stringify([t.body, ok.body]);
  for (const secret of ["צעצועי", TOKEN, Object.keys(JSON.parse(kv.rows.get(BT.votesKey).value).voters)[0]]) assert.ok(!out.includes(secret), secret);
  assert.equal((await run(h, req("PUT", "vote", {}))).code, 400);
  assert.equal((await run(h, req("POST", "stats", {}))).body.error, "invalid_op");
});

// ── The pages ──
const PAGES = ["public/blindtest.html", "public/en/blindtest.html"];
const FILES = [...PAGES, "public/blindtest.js"];
const NEGATION = /(^|[^֐-׿])(?:ו|ש|וש|כש|ה|מ)?(?:לא|אין|ללא)(?=[^֐-׿]|$)/;
const EN_NEGATION = /\b(?:no|not|never|none|nothing|without|cannot)\b|n't\b/i;
const HYPE = /מטורף|מדהים|מובטח|בטוח|הכי טוב|מהפכ|guarantee|revolution|amazing|incredible|best ever|100%/i;
// The pages carry no inline script or style (pinned below), so their text is what lies between the tags.
const visibleText = (html) => html.split(/<[^>]*>/).join("\n").split(/&[a-z]+;/).join(" ").replace(/\u00a0/g, " ");
const metaText = (html) => [...html.matchAll(/(?:content|placeholder|alt|aria-label)="([^"]*)"/g)].map((m) => m[1]);
const jsLiterals = (src) => [...src.replace(/^\s*\/\/.*$/gm, "").matchAll(/"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2]);

test("every word the pages print is free of לא / אין / ללא, the English is positive, no hype and no exclamation mark", () => {
  const lines = [];
  for (const f of PAGES) lines.push(...visibleText(read(f)).split("\n"), ...metaText(read(f)));
  lines.push(...jsLiterals(read("public/blindtest.js")).filter((s) => /[֐-׿]|[a-z]{3,} [a-z]{3,}/i.test(s) && !/^(?:https?:|\/|\[|ll\.)/.test(s)));
  const text = lines.map((s) => s.trim()).filter(Boolean);
  assert.ok(text.length > 60, `the scan read the pages (${text.length})`);
  for (const s of text) {
    if (/[֐-׿]/.test(s)) assert.ok(!NEGATION.test(s), `negation in: ${s}`);
    else assert.ok(!EN_NEGATION.test(s), `negative English in: ${s}`);
    assert.ok(!s.includes("!"), `exclamation mark in: ${s}`);
    assert.ok(!HYPE.test(s), `hype in: ${s}`);
  }
});

test("the pages say what the sealed protocol says: 30 mornings, 20 picks a side from up to 400, +10% in 3 days, +25% in 7, 29.12", () => {
  for (const s of ["30 mornings", "up to 400 AliExpress listings", "20 picks for each contender", "+10%", "+25%", "two-sided sign test", "p <= 0.05", "2026-11-29", "2026-12-28", "2026-12-29"]) assert.ok(VERSUS_PROTOCOL.includes(s), s);
  const he = visibleText(read("public/blindtest.html"));
  const en = visibleText(read("public/en/blindtest.html"));
  for (const s of ["האם אלגוריתם יבחר מוצרים שההזמנות שלהם יזנקו, טוב יותר מדירוג פשוט?", "מבחן עיוור של 30 בקרים, נעול מראש בביטקוין.", "עד 400 מוצרים", "הרדאר בוחר 20 והדירוג הפשוט בוחר 20", "10% תוך 3 ימים", "25% תוך 7 ימים", "29.12", "p ≤ 0.05", "גם אם הרדאר מפסיד"]) assert.ok(he.includes(s), s);
  for (const s of ["30-morning blind test", "up to 400 AliExpress listings", "the radar picks 20 and the simple ranking picks 20", "10% within 3 days", "25% within 7 days", "29 December", "p ≤ 0.05", "a loss for the radar included"]) assert.ok(en.includes(s), s);
  // Three answers, the same three on both pages and in the core.
  for (const f of PAGES) assert.deepEqual([...read(f).matchAll(/data-choice="(\w+)"/g)].map((m) => m[1]), [...BT.choices]);
  assert.deepEqual([...BT.choices], ["radar", "ranking", "tie"]);
  // The report channel is the one the page links, and the protocol fingerprint is the frozen one.
  for (const f of PAGES) assert.ok(read(f).includes(`href="${BT.telegram}"`), f);
  assert.ok(read("docs/radar-v2/FREEZE.md").includes(BT.protocolSha));
});

test("the pages run under the strict security policy: one script from the site, no inline script, own headers", () => {
  for (const f of PAGES) {
    const html = read(f);
    // One script from the site, plus structured data (a data block the browser never runs).
    assert.deepEqual([...html.matchAll(/<script\b([^>]*)>/gi)].map((m) => m[1].trim()), ['type="application/ld+json"', 'src="/blindtest.js" defer'], f);
    assert.ok(!/\son[a-z]+=/i.test(html), `${f}: no inline handler`);
    assert.ok(!/style="/.test(html), `${f}: no inline style`);
    assert.ok(!/<style\b/i.test(html), `${f}: no style block`);
    assert.match(html, /<link rel="canonical" href="https:\/\/likelink\.ai\/(?:en\/)?blindtest">/);  // 16.12: likelink.ai is the canonical host
  }
  const v = JSON.parse(read("vercel.json"));
  const rule = v.headers.find((h) => h.source === "/(blindtest|en/blindtest)");
  assert.ok(rule, "the strict headers cover both pages");
  const csp = rule.headers.find((h) => h.key === "Content-Security-Policy").value;
  for (const d of ["default-src 'self'", "script-src 'self'", "connect-src 'self'", "frame-ancestors 'none'", "object-src 'none'"]) assert.ok(csp.includes(d), d);
  assert.ok(!/unsafe-eval|script-src[^;]*unsafe-inline/.test(csp));
  assert.ok(v.headers.find((h) => h.source === "/(v2|en)"), "the /v2 and /en rule stays as it was");
});

const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });

test("a side project of its own: it loads nothing of the radar, writes only its own keys, adds no function", () => {
  const own = ["blindtest/core.js", "api/_utils/blindTestHandler.mjs", "public/blindtest.js"];
  for (const f of own) {
    const src = read(f);
    for (const m of src.matchAll(/(?:import|from)\s*\(?\s*["']([^"']+)["']/g)) {
      assert.ok(!/radar-v2|lib\/growth|trendRadar|radarVersus|radarBoard/.test(m[1]), `${f} loads ${m[1]}`);
    }
    assert.ok(!/["'`](?:radar[:-]|v2_|marketplace:|channel:|deals:)/.test(src.replace(/^\s*\/\/.*$/gm, "")), `${f}: only blindtest:* keys`);
  }
  for (const k of [BT.votesKey, BT.eventsKey, BT.notesKey]) assert.match(k, /^blindtest:/);
  // Dispatched from the existing store function; the 12-function limit holds.
  assert.match(read("api/store.mjs"), /=== 'blindtest'\) \{\s*const \{ default: blindTestHandler \} = await import\('\.\/_utils\/blindTestHandler\.mjs'\)/);
  assert.ok(walk("api").filter((q) => /\.(mjs|js)$/.test(q) && !q.split("/").some((x) => x.startsWith("_"))).length <= 12);
});
